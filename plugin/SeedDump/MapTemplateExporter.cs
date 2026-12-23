// Copyright (c) 2026 kldhsh123. Licencia GPL-3.0 (ver LICENSE).
// Archivo modificado por iLxnOz en 2026.
// Basado en SCPSL_Template_export 1.0.0 de kldhsh123 (GPL-3.0).
// Cambios para SCP:SL 15.0: salas sin cuadrícula (MainCoords nulo), generadores desconocidos,
// y la plantilla se guarda aunque falle el volcado de la seed.
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Security.Cryptography;

namespace SeedDump
{
    internal sealed class ExportSummary
    {
        public int GeneratorCount { get; set; }
        public int GlyphCount { get; set; }
        public int TemplateCount { get; set; }
        public int RoomCount { get; set; }
        public string AtlasCounts { get; set; }
        public string RawPath { get; set; }
        public string SnapshotPath { get; set; }
    }

    internal sealed class MapTemplateExporter
    {
        public readonly List<string> Warnings = new List<string>();
        private readonly string _outputDirectory;
        private readonly Dictionary<object, string> _templateIds =
            new Dictionary<object, string>(ReferenceEqualityComparer.Instance);
        private readonly List<object> _templateOrder = new List<object>();

        private Type _seedSynchronizerType;
        private Type _roomIdentifierType;
        private Type _spawnableRoomType;
        private Type _connectorSpawnpointType;
        private object _seedSynchronizer;
        private List<object> _generators;
        private Dictionary<object, int> _generatorIndexes;
        private int _seed;
        private DateTime _exportedAtUtc;
        private string _gameVersion;
        private object _gameBuildType;
        private object _activeHoliday;

        public MapTemplateExporter(string outputDirectory)
        {
            _outputDirectory = outputDirectory ?? throw new ArgumentNullException(nameof(outputDirectory));
        }

        public ExportSummary Export()
        {
            LoadRuntimeRoots();
            CollectRoomTemplates();

            Directory.CreateDirectory(_outputDirectory);
            string versionToken = SafeFileToken(_gameVersion);
            int glyphCount;
            Dictionary<string, object> raw = BuildRawDocument(out glyphCount);
            string rawPath = Path.Combine(_outputDirectory, "mapgen-raw-" + versionToken + ".json");
            JsonFileWriter.WriteAtomically(rawPath, raw, false, true);

            int roomCount = 0;
            string snapshotPath = null;
            try
            {
                Dictionary<string, object> snapshot = BuildSnapshotDocument(out roomCount);
                string path = Path.Combine(
                    _outputDirectory,
                    "mapgen-snapshot-" + versionToken + "-seed-" + _seed.ToString(CultureInfo.InvariantCulture) + ".json");
                JsonFileWriter.WriteAtomically(path, snapshot, false, true);
                snapshotPath = path;
            }
            catch (Exception exception)
            {
                Warnings.Add("No se pudo volcar la seed: " + exception.Message);
            }

            return new ExportSummary
            {
                GeneratorCount = _generators.Count,
                GlyphCount = glyphCount,
                TemplateCount = _templateOrder.Count,
                RoomCount = roomCount,
                AtlasCounts = BuildAtlasCountSummary(),
                RawPath = rawPath,
                SnapshotPath = snapshotPath
            };
        }

        private void LoadRuntimeRoots()
        {
            _seedSynchronizerType = ReflectionAccess.RequireType("MapGeneration.SeedSynchronizer");
            _roomIdentifierType = ReflectionAccess.RequireType("MapGeneration.RoomIdentifier");
            _spawnableRoomType = ReflectionAccess.RequireType("MapGeneration.SpawnableRoom");
            _connectorSpawnpointType = ReflectionAccess.RequireType("MapGeneration.RoomConnectors.Spawners.RoomConnectorSpawnpointBase");
            Type versionType = ReflectionAccess.RequireType("GameCore.Version");

            _seedSynchronizer = ReflectionAccess.RequireStatic(_seedSynchronizerType, "_singleton");
            _generators = ReflectionAccess.Items(ReflectionAccess.Require(_seedSynchronizer, "_zoneGenerators"));
            if (_generators.Count == 0)
            {
                throw new InvalidOperationException("SeedSynchronizer._zoneGenerators is empty.");
            }

            _generatorIndexes = new Dictionary<object, int>(ReferenceEqualityComparer.Instance);
            for (int index = 0; index < _generators.Count; index++)
            {
                if (_generators[index] == null)
                {
                    throw new InvalidOperationException("SeedSynchronizer._zoneGenerators contains null at index " + index + ".");
                }

                _generatorIndexes.Add(_generators[index], index);
            }

            _seed = Convert.ToInt32(ReflectionAccess.RequireStatic(_seedSynchronizerType, "Seed"), CultureInfo.InvariantCulture);
            _gameVersion = Convert.ToString(ReflectionAccess.RequireStatic(versionType, "VersionString"), CultureInfo.InvariantCulture);
            _gameBuildType = ReflectionAccess.RequireStatic(versionType, "BuildType");
            _activeHoliday = ReflectionAccess.RequireStatic(versionType, "ActiveHoliday");
            _exportedAtUtc = DateTime.UtcNow;
        }

        private void CollectRoomTemplates()
        {
            foreach (object generator in _generators)
            {
                if (ReflectionAccess.IsType(generator, "MapGeneration.SingleRoomZoneGenerator"))
                {
                    CollectTemplate(ReflectionAccess.Require(generator, "Prefab"));
                    continue;
                }

                if (ReflectionAccess.IsType(generator, "MapGeneration.AtlasZoneGenerator"))
                {
                    List<object> compatibleRooms = ReflectionAccess.Items(ReflectionAccess.Require(generator, "CompatibleRooms"));
                    if (compatibleRooms.Count == 0)
                    {
                        throw new InvalidOperationException(ReflectionAccess.RuntimeName(generator) + ".CompatibleRooms is empty.");
                    }

                    foreach (object room in compatibleRooms)
                    {
                        CollectTemplate(room);
                    }
                    continue;
                }

                Warnings.Add("Generador de zona desconocido: " + ReflectionAccess.RuntimeName(generator));
            }
        }

        private void CollectTemplate(object template)
        {
            if (template == null)
            {
                throw new InvalidOperationException("A room template reference is null.");
            }

            if (_templateIds.ContainsKey(template))
            {
                return;
            }

            string id = "room-template-" + _templateOrder.Count.ToString("D3", CultureInfo.InvariantCulture);
            _templateIds.Add(template, id);
            _templateOrder.Add(template);

            object rawVariants;
            if (!ReflectionAccess.TryGet(template, "HolidayVariants", out rawVariants))
            {
                throw new MissingMemberException(template.GetType().FullName, "HolidayVariants");
            }

            foreach (object variant in ReflectionAccess.Items(rawVariants))
            {
                object result;
                if (!ReflectionAccess.TryGet(variant, "Result", out result))
                {
                    throw new MissingMemberException(variant.GetType().FullName, "Result");
                }

                if (result != null)
                {
                    CollectTemplate(result);
                }
            }
        }

        private Dictionary<string, object> BuildRawDocument(out int glyphCount)
        {
            Type interpreterType = ReflectionAccess.RequireType("MapGeneration.MapAtlasInterpreter");
            object interpreter = ReflectionAccess.RequireStatic(interpreterType, "Singleton");
            List<object> pairDefinitions = ReflectionAccess.Items(ReflectionAccess.Require(interpreter, "PairDefinitions"));
            if (pairDefinitions.Count == 0)
            {
                throw new InvalidOperationException("MapAtlasInterpreter.PairDefinitions is empty.");
            }

            List<object> glyphs = new List<object>();
            for (int index = 0; index < pairDefinitions.Count; index++)
            {
                object pair = pairDefinitions[index];
                List<object> specificRooms = new List<object>();
                List<object> specificRoomEntries = new List<object>();
                List<object> sourceSpecificRooms = ReflectionAccess.Items(ReflectionAccess.Require(pair, "SpecificRooms"));
                for (int roomIndex = 0; roomIndex < sourceSpecificRooms.Count; roomIndex++)
                {
                    Dictionary<string, object> roomName = EnumObject(sourceSpecificRooms[roomIndex]);
                    specificRooms.Add(roomName);
                    specificRoomEntries.Add(Object("index", roomIndex, "room", roomName));
                }

                List<object> rotations = new List<object>();
                List<object> rotationEntries = new List<object>();
                List<object> sourceRotations = ReflectionAccess.Items(ReflectionAccess.Require(pair, "RoomRotations"));
                for (int rotationIndex = 0; rotationIndex < sourceRotations.Count; rotationIndex++)
                {
                    float rotation = Convert.ToSingle(sourceRotations[rotationIndex], CultureInfo.InvariantCulture);
                    rotations.Add(rotation);
                    rotationEntries.Add(Object("index", rotationIndex, "value", rotation));
                }

                if (rotations.Count == 0)
                {
                    throw new InvalidOperationException("GlyphShapePair.RoomRotations is empty at index " + index + ".");
                }

                glyphs.Add(Object(
                    "index", index,
                    "color", Color32(ReflectionAccess.Require(pair, "GlyphColor")),
                    "centerOffset", Vector2(ReflectionAccess.Require(pair, "GlyphCenterOffset")),
                    "shape", EnumObject(ReflectionAccess.Require(pair, "RoomShape")),
                    "specificRooms", specificRooms,
                    "specificRoomEntries", specificRoomEntries,
                    "rotations", rotations,
                    "rotationEntries", rotationEntries));
            }

            List<object> generators = new List<object>();
            for (int index = 0; index < _generators.Count; index++)
            {
                generators.Add(BuildGenerator(_generators[index], index));
            }

            List<object> templates = new List<object>();
            foreach (object template in _templateOrder)
            {
                templates.Add(BuildRoomTemplate(template));
            }

            glyphCount = glyphs.Count;
            return Object(
                "schemaVersion", 1,
                "game", GameObject(),
                "exportedAtUtc", _exportedAtUtc.ToString("O", CultureInfo.InvariantCulture),
                "seedUsedForExport", _seed,
                "pixelLayout", "RGBA8,row-major,bottom-left-origin",
                "gridScale", Vector3(ReflectionAccess.RequireStatic(_roomIdentifierType, "GridScale")),
                "glyphShapePairs", glyphs,
                "generators", generators,
                "roomTemplates", templates);
        }

        private Dictionary<string, object> BuildGenerator(object generator, int index)
        {
            if (ReflectionAccess.IsType(generator, "MapGeneration.EntranceZoneGenerator"))
            {
                Dictionary<string, object> result = BuildAtlasGenerator(generator, index, "entrance");
                object hcz = ReflectionAccess.Require(generator, "_hcz");
                int hczIndex;
                if (!_generatorIndexes.TryGetValue(hcz, out hczIndex))
                {
                    throw new InvalidOperationException("EntranceZoneGenerator._hcz is not in SeedSynchronizer._zoneGenerators.");
                }

                result.Add("hczGeneratorIndex", hczIndex);
                result.Add("hardPositionOffset", Vector3(ReflectionAccess.Require(generator, "_hardPositionOffset")));
                result.Add("hardRotationOffset", Number(ReflectionAccess.Require(generator, "_hardRotationOffset")));
                return result;
            }

            if (ReflectionAccess.IsType(generator, "MapGeneration.AtlasZoneGenerator"))
            {
                return BuildAtlasGenerator(generator, index, "atlas");
            }

            if (ReflectionAccess.IsType(generator, "MapGeneration.SingleRoomZoneGenerator"))
            {
                object pose = ReflectionAccess.Require(generator, "_spawnPosition");
                object rawRotation = ReflectionAccess.Require(pose, "rotation");
                Dictionary<string, object> effectiveRotation;
                double effectiveRotationY;
                NormalizeQuaternion(rawRotation, out effectiveRotation, out effectiveRotationY);
                return Object(
                    "index", index,
                    "kind", "single-room",
                    "runtimeType", ReflectionAccess.RuntimeName(generator),
                    "targetZone", EnumObject(ReflectionAccess.Require(generator, "TargetZone")),
                    "prefabTemplateId", TemplateId(ReflectionAccess.Require(generator, "Prefab")),
                    "spawnPosition", Vector3(ReflectionAccess.Require(pose, "position")),
                    "spawnRotation", Quaternion(rawRotation),
                    "effectiveRotation", effectiveRotation,
                    "effectiveRotationY", effectiveRotationY);
            }

            return Object(
                "index", index,
                "kind", "unknown",
                "runtimeType", ReflectionAccess.RuntimeName(generator),
                "targetZone", EnumObject(ReflectionAccess.Require(generator, "TargetZone")));
        }

        private Dictionary<string, object> BuildAtlasGenerator(object generator, int index, string kind)
        {
            List<object> atlasObjects = ReflectionAccess.Items(ReflectionAccess.Require(generator, "Atlases"));
            if (atlasObjects.Count == 0)
            {
                throw new InvalidOperationException(ReflectionAccess.RuntimeName(generator) + ".Atlases is empty.");
            }

            List<object> atlases = new List<object>();
            for (int atlasIndex = 0; atlasIndex < atlasObjects.Count; atlasIndex++)
            {
                atlases.Add(BuildAtlas(atlasObjects[atlasIndex], atlasIndex));
            }

            List<object> compatibleRoomIds = new List<object>();
            List<object> compatibleRooms = new List<object>();
            List<object> sourceRooms = ReflectionAccess.Items(ReflectionAccess.Require(generator, "CompatibleRooms"));
            for (int roomIndex = 0; roomIndex < sourceRooms.Count; roomIndex++)
            {
                string templateId = TemplateId(sourceRooms[roomIndex]);
                compatibleRoomIds.Add(templateId);
                compatibleRooms.Add(Object("index", roomIndex, "templateId", templateId));
            }

            return Object(
                "index", index,
                "kind", kind,
                "runtimeType", ReflectionAccess.RuntimeName(generator),
                "targetZone", EnumObject(ReflectionAccess.Require(generator, "TargetZone")),
                "zoneHeight", Number(ReflectionAccess.Require(generator, "_zoneHeight")),
                "atlases", atlases,
                "compatibleRoomTemplateIds", compatibleRoomIds,
                "compatibleRooms", compatibleRooms);
        }

        private Dictionary<string, object> BuildAtlas(object atlas, int index)
        {
            if (atlas == null)
            {
                throw new InvalidOperationException("Atlas reference is null at index " + index + ".");
            }

            int width = Convert.ToInt32(ReflectionAccess.Require(atlas, "width"), CultureInfo.InvariantCulture);
            int height = Convert.ToInt32(ReflectionAccess.Require(atlas, "height"), CultureInfo.InvariantCulture);
            bool isReadable = Convert.ToBoolean(ReflectionAccess.Require(atlas, "isReadable"), CultureInfo.InvariantCulture);
            if (!isReadable)
            {
                throw new InvalidOperationException("Atlas '" + UnityName(atlas) + "' is not readable.");
            }

            List<object> pixels = ReflectionAccess.Items(ReflectionAccess.Invoke(atlas, "GetPixels32", 0));
            if (pixels.Count != checked(width * height))
            {
                throw new InvalidOperationException(string.Format(
                    CultureInfo.InvariantCulture,
                    "Atlas '{0}' returned {1} pixels; expected {2}.",
                    UnityName(atlas), pixels.Count, width * height));
            }

            byte[] rgba = new byte[checked(pixels.Count * 4)];
            for (int pixelIndex = 0; pixelIndex < pixels.Count; pixelIndex++)
            {
                object pixel = pixels[pixelIndex];
                int offset = pixelIndex * 4;
                rgba[offset] = Convert.ToByte(ReflectionAccess.Require(pixel, "r"), CultureInfo.InvariantCulture);
                rgba[offset + 1] = Convert.ToByte(ReflectionAccess.Require(pixel, "g"), CultureInfo.InvariantCulture);
                rgba[offset + 2] = Convert.ToByte(ReflectionAccess.Require(pixel, "b"), CultureInfo.InvariantCulture);
                rgba[offset + 3] = Convert.ToByte(ReflectionAccess.Require(pixel, "a"), CultureInfo.InvariantCulture);
            }

            return Object(
                "index", index,
                "name", UnityName(atlas),
                "width", width,
                "height", height,
                "isReadable", isReadable,
                "encoding", "rgba8-base64",
                "origin", "bottom-left",
                "rgbaBase64", Convert.ToBase64String(rgba),
                "sha256", Sha256(rgba));
        }

        private Dictionary<string, object> BuildRoomTemplate(object template)
        {
            object room = ReflectionAccess.Require(template, "Room");
            List<object> variants = new List<object>();
            object rawVariants;
            if (!ReflectionAccess.TryGet(template, "HolidayVariants", out rawVariants))
            {
                throw new MissingMemberException(template.GetType().FullName, "HolidayVariants");
            }

            List<object> sourceVariants = ReflectionAccess.Items(rawVariants);
            for (int index = 0; index < sourceVariants.Count; index++)
            {
                object variant = sourceVariants[index];
                object result;
                if (!ReflectionAccess.TryGet(variant, "Result", out result))
                {
                    throw new MissingMemberException(variant.GetType().FullName, "Result");
                }

                variants.Add(Object(
                    "index", index,
                    "holiday", EnumObject(ReflectionAccess.Require(variant, "Holiday")),
                    "resultState", result == null ? "serialized-null" : "resolved",
                    "templateId", result == null ? null : TemplateId(result)));
            }

            return Object(
                "id", TemplateId(template),
                "prefabName", UnityName(template),
                "name", EnumObject(ReflectionAccess.Require(room, "Name")),
                "shape", EnumObject(ReflectionAccess.Require(room, "Shape")),
                "zone", EnumObject(ReflectionAccess.Require(room, "Zone")),
                "specialRoom", Convert.ToBoolean(ReflectionAccess.Require(template, "SpecialRoom"), CultureInfo.InvariantCulture),
                "minAmount", Convert.ToInt32(ReflectionAccess.Require(template, "MinAmount"), CultureInfo.InvariantCulture),
                "maxAmount", Convert.ToInt32(ReflectionAccess.Require(template, "MaxAmount"), CultureInfo.InvariantCulture),
                "chanceMultiplier", Number(ReflectionAccess.Require(template, "ChanceMultiplier")),
                "adjacentChanceMultiplier", Number(ReflectionAccess.Require(template, "AdjacentChanceMultiplier")),
                "firstChanceMultiplier", Number(ReflectionAccess.Require(template, "FirstChanceMultiplier")),
                "connectorPoints", BuildTemplateConnectorPoints(template),
                "holidayVariants", variants);
        }

        private List<object> BuildTemplateConnectorPoints(object template)
        {
            object rootTransform = ConnectorField(template, template, "transform");
            List<object> connectors;
            try
            {
                connectors = ComponentsInChildren(template, _connectorSpawnpointType);
            }
            catch (Exception exception)
            {
                throw ConnectorFailure(template, template, "connectorPoints", exception);
            }
            List<object> result = new List<object>();
            for (int index = 0; index < connectors.Count; index++)
            {
                object connector = connectors[index];
                try
                {
                    result.Add(BuildConnectorPoint(template, rootTransform, connector, index));
                }
                catch (Exception exception)
                {
                    throw ConnectorFailure(template, connector, "connector", exception);
                }
            }

            return result;
        }

        private Dictionary<string, object> BuildConnectorPoint(
            object prefab,
            object rootTransform,
            object connector,
            int index)
        {
            object connectorTransform = ConnectorField(prefab, connector, "transform");
            object worldPosition = ConnectorField(prefab, connectorTransform, "position");
            object localPosition;
            try
            {
                localPosition = ReflectionAccess.Invoke(rootTransform, "InverseTransformPoint", worldPosition);
            }
            catch (Exception exception)
            {
                throw ConnectorFailure(prefab, connector, "localPosition", exception);
            }
            object rootRotation = ConnectorField(prefab, rootTransform, "rotation");
            object connectorRotation = ConnectorField(prefab, connectorTransform, "rotation");

            Dictionary<string, object> localRotation;
            try
            {
                localRotation = LocalQuaternion(rootRotation, connectorRotation);
            }
            catch (Exception exception)
            {
                throw ConnectorFailure(prefab, connector, "localRotation", exception);
            }

            Dictionary<string, object> result = Object(
                "index", index,
                "runtimeType", ReflectionAccess.RuntimeName(connector),
                "activeSelf", Convert.ToBoolean(ConnectorField(prefab, ConnectorField(prefab, connector, "gameObject"), "activeSelf"), CultureInfo.InvariantCulture),
                "localPosition", Vector3(localPosition),
                "localRotation", localRotation,
                "fallbackType", EnumObject(ConnectorField(prefab, connector, "FallbackType")),
                "connectorPriority", Convert.ToInt32(ConnectorField(prefab, connector, "ConnectorPriority"), CultureInfo.InvariantCulture),
                "spawnPriority", Convert.ToInt32(ConnectorField(prefab, connector, "SpawnPriority"), CultureInfo.InvariantCulture));

            if (ReflectionAccess.IsType(connector, "MapGeneration.RoomConnectors.Spawners.SimpleRoomConnectorSpawnpoint"))
            {
                result.Add("allowedTypes", EnumObjects(ConnectorField(prefab, connector, "RoomConnectorTypes")));
            }
            else if (ReflectionAccess.IsType(connector, "MapGeneration.RoomConnectors.Spawners.AdvancedRoomConnectorSpawnpoint"))
            {
                List<object> pairs = ReflectionAccess.Items(ConnectorField(prefab, connector, "Connectors"));
                List<object> exportedPairs = new List<object>();
                for (int pairIndex = 0; pairIndex < pairs.Count; pairIndex++)
                {
                    object pair = pairs[pairIndex];
                    exportedPairs.Add(Object(
                        "index", pairIndex,
                        "chance", Number(ConnectorField(prefab, pair, "Chance")),
                        "allowedTypes", EnumObjects(ConnectorField(prefab, pair, "RoomConnectorTypes"))));
                }
                result.Add("connectors", exportedPairs);
            }

            return result;
        }

        private Dictionary<string, object> BuildSnapshotDocument(out int roomCount)
        {
            List<object> rooms = ReflectionAccess.Items(ReflectionAccess.RequireStatic(_roomIdentifierType, "AllRoomIdentifiers"));
            if (rooms.Count == 0)
            {
                throw new InvalidOperationException("RoomIdentifier.AllRoomIdentifiers is empty.");
            }

            List<RoomSortData> sortedRooms = new List<RoomSortData>();
            foreach (object room in rooms)
            {
                object transform = ReflectionAccess.Require(room, "transform");
                object position = ReflectionAccess.Require(transform, "position");
                object eulerAngles = ReflectionAccess.Require(transform, "eulerAngles");
                sortedRooms.Add(new RoomSortData
                {
                    Room = room,
                    Zone = ReflectionAccess.EnumValue(ReflectionAccess.Require(room, "Zone")),
                    Name = ReflectionAccess.EnumValue(ReflectionAccess.Require(room, "Name")),
                    X = Component(position, "x"),
                    Y = Component(position, "y"),
                    Z = Component(position, "z"),
                    RotationY = Component(eulerAngles, "y")
                });
            }

            sortedRooms.Sort(RoomSortData.Compare);
            Dictionary<object, string> roomIds = new Dictionary<object, string>(ReferenceEqualityComparer.Instance);
            for (int index = 0; index < sortedRooms.Count; index++)
            {
                roomIds.Add(sortedRooms[index].Room, "room-" + index.ToString("D3", CultureInfo.InvariantCulture));
            }

            ValidateConnections(sortedRooms, roomIds);

            List<object> roomDocuments = new List<object>();
            Dictionary<object, List<SnapshotConnector>> roomConnectors =
                new Dictionary<object, List<SnapshotConnector>>(ReferenceEqualityComparer.Instance);
            List<SnapshotConnector> allConnectors = new List<SnapshotConnector>();
            foreach (RoomSortData roomData in sortedRooms)
            {
                object room = roomData.Room;
                object transform = ReflectionAccess.Require(room, "transform");
                object spawnableRoom = ReflectionAccess.Invoke(room, "GetComponentInParent", _spawnableRoomType);

                List<object> connectedIds = new List<object>();
                foreach (object connected in ReflectionAccess.Items(ReflectionAccess.Require(room, "ConnectedRooms")))
                {
                    connectedIds.Add(RequireRoomId(roomIds, connected));
                }
                connectedIds.Sort((left, right) => string.CompareOrdinal((string)left, (string)right));

                List<SnapshotConnector> connectors = BuildSnapshotConnectors(room);
                List<object> connectorDocuments = new List<object>();
                foreach (SnapshotConnector connector in connectors)
                {
                    connectorDocuments.Add(connector.Document);
                }
                roomConnectors.Add(room, connectors);
                allConnectors.AddRange(connectors);

                roomDocuments.Add(Object(
                    "id", roomIds[room],
                    "position", Vector3(ReflectionAccess.Require(transform, "position")),
                    "rotationY", roomData.RotationY,
                    "rotation", Quaternion(ReflectionAccess.Require(transform, "rotation")),
                    "mainCoords", OptionalVector3(ReflectionAccess.Optional(room, "MainCoords")),
                    "name", EnumObject(ReflectionAccess.Require(room, "Name")),
                    "shape", EnumObject(ReflectionAccess.Require(room, "Shape")),
                    "zone", EnumObject(ReflectionAccess.Require(room, "Zone")),
                    "spawnableRoomName", UnityName(spawnableRoom ?? room),
                    "duplicateId", Convert.ToInt32(ReflectionAccess.Optional(spawnableRoom, "DuplicateId") ?? 0, CultureInfo.InvariantCulture),
                    "connectorInstances", connectorDocuments,
                    "connectedRoomIds", connectedIds));
            }

            PopulateSnapshotConnectorConnections(allConnectors, roomIds);
            ValidateSnapshotConnectorConnections(sortedRooms, roomIds, roomConnectors);

            List<object> spawnTrace = BuildSpawnTrace(roomIds);
            roomCount = roomDocuments.Count;
            return Object(
                "schemaVersion", 1,
                "game", GameObject(),
                "exportedAtUtc", _exportedAtUtc.ToString("O", CultureInfo.InvariantCulture),
                "seed", _seed,
                "rooms", roomDocuments,
                "spawnTrace", spawnTrace);
        }

        private List<SnapshotConnector> BuildSnapshotConnectors(object room)
        {
            List<object> source;
            try
            {
                source = ComponentsInChildren(room, _connectorSpawnpointType);
            }
            catch (Exception exception)
            {
                throw ConnectorFailure(room, room, "connectorInstances", exception);
            }
            List<SnapshotConnector> result = new List<SnapshotConnector>();
            for (int index = 0; index < source.Count; index++)
            {
                object connector = source[index];
                try
                {
                    object connectorTransform = ConnectorField(room, connector, "transform");
                    object gameObject = ConnectorField(room, connector, "gameObject");
                    result.Add(new SnapshotConnector
                    {
                        Room = room,
                        ActiveInHierarchy = Convert.ToBoolean(ConnectorField(room, gameObject, "activeInHierarchy"), CultureInfo.InvariantCulture),
                        WorldPosition = ConnectorField(room, connectorTransform, "position"),
                        Document = Object(
                            "index", index,
                            "runtimeType", ReflectionAccess.RuntimeName(connector),
                            "worldPosition", Vector3(ConnectorField(room, connectorTransform, "position")),
                            "worldRotation", Quaternion(ConnectorField(room, connectorTransform, "rotation")),
                            "connectedRoomIds", new List<object>())
                    });
                }
                catch (Exception exception)
                {
                    throw ConnectorFailure(room, connector, "connector", exception);
                }
            }
            return result;
        }

        private void PopulateSnapshotConnectorConnections(List<SnapshotConnector> connectors, Dictionary<object, string> roomIds)
        {
            for (int index = 0; index < connectors.Count; index++)
            {
                SnapshotConnector connector = connectors[index];
                List<object> connectedIds = (List<object>)connector.Document["connectedRoomIds"];
                HashSet<string> uniqueConnectedIds = new HashSet<string>(StringComparer.Ordinal);
                foreach (SnapshotConnector candidate in connectors)
                {
                    if (ReferenceEquals(connector.Room, candidate.Room) || !candidate.ActiveInHierarchy || !connector.ActiveInHierarchy)
                    {
                        continue;
                    }

                    if (!AreRoomsConnected(connector.Room, candidate.Room))
                    {
                        continue;
                    }

                    if (DistanceSquared(connector.WorldPosition, candidate.WorldPosition) <= 1d)
                    {
                        uniqueConnectedIds.Add(RequireRoomId(roomIds, candidate.Room));
                    }
                }
                foreach (string connectedId in uniqueConnectedIds)
                {
                    connectedIds.Add(connectedId);
                }
                connectedIds.Sort((left, right) => string.CompareOrdinal((string)left, (string)right));
            }
        }

        private void ValidateSnapshotConnectorConnections(
            List<RoomSortData> rooms,
            Dictionary<object, string> roomIds,
            Dictionary<object, List<SnapshotConnector>> roomConnectors)
        {
            foreach (RoomSortData roomData in rooms)
            {
                HashSet<string> actual = new HashSet<string>(StringComparer.Ordinal);
                foreach (SnapshotConnector connector in roomConnectors[roomData.Room])
                {
                    foreach (string connectedId in (List<object>)connector.Document["connectedRoomIds"])
                    {
                        actual.Add(connectedId);
                    }
                }

                HashSet<string> expected = new HashSet<string>(StringComparer.Ordinal);
                foreach (object connected in ReflectionAccess.Items(ReflectionAccess.Require(roomData.Room, "ConnectedRooms")))
                {
                    expected.Add(RequireRoomId(roomIds, connected));
                }

                if (!actual.SetEquals(expected))
                {
                    Warnings.Add("Conectores y ConnectedRooms no coinciden en " + ReflectionAccess.Require(roomData.Room, "Name") + ".");
                }
            }
        }

        private bool AreRoomsConnected(object left, object right)
        {
            foreach (object connected in ReflectionAccess.Items(ReflectionAccess.Require(left, "ConnectedRooms")))
            {
                if (ReferenceEquals(connected, right))
                {
                    return true;
                }
            }
            return false;
        }

        private static double DistanceSquared(object leftVector, object rightVector)
        {
            double dx = Component(leftVector, "x") - Component(rightVector, "x");
            double dy = Component(leftVector, "y") - Component(rightVector, "y");
            double dz = Component(leftVector, "z") - Component(rightVector, "z");
            return dx * dx + dy * dy + dz * dz;
        }

        private List<object> BuildSpawnTrace(Dictionary<object, string> roomIds)
        {
            List<object> traces = new List<object>();
            for (int generatorIndex = 0; generatorIndex < _generators.Count; generatorIndex++)
            {
                object generator = _generators[generatorIndex];
                if (!ReflectionAccess.IsType(generator, "MapGeneration.AtlasZoneGenerator"))
                {
                    continue;
                }

                List<object> spawned = ReflectionAccess.Items(ReflectionAccess.Require(generator, "Spawned"));
                for (int spawnedIndex = 0; spawnedIndex < spawned.Count; spawnedIndex++)
                {
                    object spawnedData = spawned[spawnedIndex];
                    object interpretation = ReflectionAccess.Require(spawnedData, "Interpretation");
                    object instance = ReflectionAccess.Require(spawnedData, "Instance");
                    object instanceRoom = ReflectionAccess.Require(instance, "Room");
                    List<object> specificRooms = new List<object>();
                    foreach (object specificRoom in ReflectionAccess.Items(ReflectionAccess.Require(interpretation, "SpecificRooms")))
                    {
                        specificRooms.Add(EnumObject(specificRoom));
                    }

                    traces.Add(Object(
                        "generatorIndex", generatorIndex,
                        "spawnedIndex", spawnedIndex,
                        "coords", Vector2(ReflectionAccess.Require(interpretation, "Coords")),
                        "roomShape", EnumObject(ReflectionAccess.Require(interpretation, "RoomShape")),
                        "specificRooms", specificRooms,
                        "rotationY", Number(ReflectionAccess.Require(interpretation, "RotationY")),
                        "chosenCandidateTemplateId", TemplateId(ReflectionAccess.Require(spawnedData, "ChosenCandidate")),
                        "instanceRoomId", RequireRoomId(roomIds, instanceRoom)));
                }
            }

            return traces;
        }

        private void ValidateConnections(List<RoomSortData> rooms, Dictionary<object, string> roomIds)
        {
            foreach (RoomSortData roomData in rooms)
            {
                object room = roomData.Room;
                foreach (object connected in ReflectionAccess.Items(ReflectionAccess.Require(room, "ConnectedRooms")))
                {
                    RequireRoomId(roomIds, connected);
                    bool reverseFound = false;
                    foreach (object reverse in ReflectionAccess.Items(ReflectionAccess.Require(connected, "ConnectedRooms")))
                    {
                        if (ReferenceEquals(reverse, room))
                        {
                            reverseFound = true;
                            break;
                        }
                    }

                    if (!reverseFound)
                    {
                        Warnings.Add("ConnectedRooms no es bidireccional entre " + roomIds[room] + " y " + roomIds[connected] + ".");
                    }
                }
            }
        }

        private Dictionary<string, object> GameObject()
        {
            return Object(
                "version", _gameVersion,
                "buildType", _gameBuildType.ToString(),
                "activeHoliday", _activeHoliday.ToString());
        }

        private string BuildAtlasCountSummary()
        {
            List<string> counts = new List<string>();
            for (int index = 0; index < _generators.Count; index++)
            {
                object generator = _generators[index];
                if (!ReflectionAccess.IsType(generator, "MapGeneration.AtlasZoneGenerator"))
                {
                    continue;
                }

                string zone = ReflectionAccess.Require(generator, "TargetZone").ToString();
                int atlasCount = ReflectionAccess.Items(ReflectionAccess.Require(generator, "Atlases")).Count;
                counts.Add(index.ToString(CultureInfo.InvariantCulture) + ":" + zone + "=" + atlasCount.ToString(CultureInfo.InvariantCulture));
            }

            return string.Join(", ", counts.ToArray());
        }

        private string TemplateId(object template)
        {
            string id;
            if (template == null || !_templateIds.TryGetValue(template, out id))
            {
                throw new InvalidOperationException("A room template reference cannot be resolved.");
            }

            return id;
        }

        private static string RequireRoomId(Dictionary<object, string> roomIds, object room)
        {
            string id;
            if (room == null || !roomIds.TryGetValue(room, out id))
            {
                throw new InvalidOperationException("A snapshot room reference cannot be resolved.");
            }

            return id;
        }

        private static Dictionary<string, object> EnumObject(object value)
        {
            if (value == null || !value.GetType().IsEnum)
            {
                throw new InvalidOperationException("Expected an enum value, got " + (value == null ? "null" : value.GetType().FullName) + ".");
            }

            return Object("name", value.ToString(), "value", ReflectionAccess.EnumValue(value));
        }

        private static List<object> EnumObjects(object values)
        {
            List<object> result = new List<object>();
            foreach (object value in ReflectionAccess.Items(values))
            {
                result.Add(EnumObject(value));
            }
            return result;
        }

        private static List<object> ComponentsInChildren(object owner, Type componentType)
        {
            return ReflectionAccess.Items(ReflectionAccess.Invoke(owner, "GetComponentsInChildren", componentType, true));
        }

        private static object ConnectorField(object prefab, object connector, string field)
        {
            try
            {
                return ReflectionAccess.Require(connector, field);
            }
            catch (Exception exception)
            {
                string prefabName;
                try
                {
                    prefabName = UnityName(prefab);
                }
                catch
                {
                    prefabName = ReflectionAccess.RuntimeName(prefab);
                }

                throw new InvalidOperationException(
                    "Failed to read connector field '" + field + "' for prefab '" + prefabName + "', connector type '" + ReflectionAccess.RuntimeName(connector) + "'.",
                    exception);
            }
        }

        private static InvalidOperationException ConnectorFailure(object prefab, object connector, string field, Exception exception)
        {
            string prefabName;
            try
            {
                prefabName = UnityName(prefab);
            }
            catch
            {
                prefabName = ReflectionAccess.RuntimeName(prefab);
            }

            return new InvalidOperationException(
                "Failed to export connector field '" + field + "' for prefab '" + prefabName + "', connector type '" + ReflectionAccess.RuntimeName(connector) + "'.",
                exception);
        }

        private static Dictionary<string, object> Color32(object value)
        {
            return Object(
                "r", Convert.ToByte(ReflectionAccess.Require(value, "r"), CultureInfo.InvariantCulture),
                "g", Convert.ToByte(ReflectionAccess.Require(value, "g"), CultureInfo.InvariantCulture),
                "b", Convert.ToByte(ReflectionAccess.Require(value, "b"), CultureInfo.InvariantCulture),
                "a", Convert.ToByte(ReflectionAccess.Require(value, "a"), CultureInfo.InvariantCulture));
        }

        private static Dictionary<string, object> Vector2(object value)
        {
            return Object("x", Number(ReflectionAccess.Require(value, "x")), "y", Number(ReflectionAccess.Require(value, "y")));
        }

        private static Dictionary<string, object> Vector3(object value)
        {
            return Object(
                "x", Number(ReflectionAccess.Require(value, "x")),
                "y", Number(ReflectionAccess.Require(value, "y")),
                "z", Number(ReflectionAccess.Require(value, "z")));
        }

        // En 15.0 las salas de superficie no están alineadas con la cuadrícula y MainCoords es nulo.
        private static Dictionary<string, object> OptionalVector3(object value)
        {
            return value == null ? null : Vector3(value);
        }

        private static Dictionary<string, object> Quaternion(object value)
        {
            return Object(
                "x", Number(ReflectionAccess.Require(value, "x")),
                "y", Number(ReflectionAccess.Require(value, "y")),
                "z", Number(ReflectionAccess.Require(value, "z")),
                "w", Number(ReflectionAccess.Require(value, "w")));
        }

        private static Dictionary<string, object> LocalQuaternion(object root, object world)
        {
            double[] rootQuaternion = QuaternionComponents(root);
            double[] worldQuaternion = QuaternionComponents(world);
            double length = Math.Sqrt(rootQuaternion[0] * rootQuaternion[0] + rootQuaternion[1] * rootQuaternion[1] + rootQuaternion[2] * rootQuaternion[2] + rootQuaternion[3] * rootQuaternion[3]);
            if (length <= 1e-12)
            {
                rootQuaternion[0] = 0d;
                rootQuaternion[1] = 0d;
                rootQuaternion[2] = 0d;
                rootQuaternion[3] = 1d;
            }
            else
            {
                for (int index = 0; index < rootQuaternion.Length; index++)
                {
                    rootQuaternion[index] /= length;
                }
            }

            double ix = -rootQuaternion[0];
            double iy = -rootQuaternion[1];
            double iz = -rootQuaternion[2];
            double iw = rootQuaternion[3];
            double wx = worldQuaternion[0];
            double wy = worldQuaternion[1];
            double wz = worldQuaternion[2];
            double ww = worldQuaternion[3];
            return Object(
                "x", ix * ww + iw * wx + iy * wz - iz * wy,
                "y", iy * ww + iw * wy + iz * wx - ix * wz,
                "z", iz * ww + iw * wz + ix * wy - iy * wx,
                "w", iw * ww - ix * wx - iy * wy - iz * wz);
        }

        private static double[] QuaternionComponents(object value)
        {
            return new[]
            {
                Convert.ToDouble(ReflectionAccess.Require(value, "x"), CultureInfo.InvariantCulture),
                Convert.ToDouble(ReflectionAccess.Require(value, "y"), CultureInfo.InvariantCulture),
                Convert.ToDouble(ReflectionAccess.Require(value, "z"), CultureInfo.InvariantCulture),
                Convert.ToDouble(ReflectionAccess.Require(value, "w"), CultureInfo.InvariantCulture)
            };
        }

        private static void NormalizeQuaternion(
            object value,
            out Dictionary<string, object> normalized,
            out double effectiveRotationY)
        {
            double x = Convert.ToDouble(ReflectionAccess.Require(value, "x"), CultureInfo.InvariantCulture);
            double y = Convert.ToDouble(ReflectionAccess.Require(value, "y"), CultureInfo.InvariantCulture);
            double z = Convert.ToDouble(ReflectionAccess.Require(value, "z"), CultureInfo.InvariantCulture);
            double w = Convert.ToDouble(ReflectionAccess.Require(value, "w"), CultureInfo.InvariantCulture);
            double length = Math.Sqrt(x * x + y * y + z * z + w * w);
            if (length <= 1e-12)
            {
                x = 0d;
                y = 0d;
                z = 0d;
                w = 1d;
            }
            else
            {
                x /= length;
                y /= length;
                z /= length;
                w /= length;
            }

            normalized = Object(
                "x", x,
                "y", y,
                "z", z,
                "w", w);

            double sinYaw = 2d * (w * y + z * x);
            double cosYaw = 1d - 2d * (y * y + z * z);
            effectiveRotationY = Math.Atan2(sinYaw, cosYaw) * (180d / Math.PI);
            if (effectiveRotationY < 0d)
            {
                effectiveRotationY += 360d;
            }
            else if (effectiveRotationY >= 360d)
            {
                effectiveRotationY %= 360d;
            }
        }

        private static object Number(object value)
        {
            TypeCode code = Type.GetTypeCode(value.GetType());
            if (code == TypeCode.Single)
            {
                return Convert.ToSingle(value, CultureInfo.InvariantCulture);
            }
            if (code == TypeCode.Double)
            {
                return Convert.ToDouble(value, CultureInfo.InvariantCulture);
            }
            if (code == TypeCode.Decimal)
            {
                return Convert.ToDecimal(value, CultureInfo.InvariantCulture);
            }
            return Convert.ToInt64(value, CultureInfo.InvariantCulture);
        }

        private static double Component(object vector, string name)
        {
            return Convert.ToDouble(ReflectionAccess.Require(vector, name), CultureInfo.InvariantCulture);
        }

        private static string UnityName(object value)
        {
            return Convert.ToString(ReflectionAccess.Require(value, "name"), CultureInfo.InvariantCulture);
        }

        private static string Sha256(byte[] bytes)
        {
            using (SHA256 algorithm = SHA256.Create())
            {
                byte[] hash = algorithm.ComputeHash(bytes);
                char[] result = new char[hash.Length * 2];
                const string digits = "0123456789abcdef";
                for (int index = 0; index < hash.Length; index++)
                {
                    result[index * 2] = digits[hash[index] >> 4];
                    result[index * 2 + 1] = digits[hash[index] & 0x0f];
                }
                return new string(result);
            }
        }

        private static string SafeFileToken(string value)
        {
            char[] invalid = Path.GetInvalidFileNameChars();
            char[] result = value.ToCharArray();
            for (int index = 0; index < result.Length; index++)
            {
                if (Array.IndexOf(invalid, result[index]) >= 0)
                {
                    result[index] = '_';
                }
            }
            return new string(result);
        }

        private static Dictionary<string, object> Object(params object[] values)
        {
            if (values.Length % 2 != 0)
            {
                throw new ArgumentException("Object requires alternating key/value arguments.", nameof(values));
            }

            Dictionary<string, object> result = new Dictionary<string, object>();
            for (int index = 0; index < values.Length; index += 2)
            {
                result.Add((string)values[index], values[index + 1]);
            }
            return result;
        }

        private sealed class RoomSortData
        {
            public object Room;
            public long Zone;
            public long Name;
            public double X;
            public double Y;
            public double Z;
            public double RotationY;

            public static int Compare(RoomSortData left, RoomSortData right)
            {
                int result = left.Zone.CompareTo(right.Zone);
                if (result != 0) return result;
                result = left.Y.CompareTo(right.Y);
                if (result != 0) return result;
                result = left.X.CompareTo(right.X);
                if (result != 0) return result;
                result = left.Z.CompareTo(right.Z);
                if (result != 0) return result;
                result = left.RotationY.CompareTo(right.RotationY);
                if (result != 0) return result;
                return left.Name.CompareTo(right.Name);
            }
        }

        private sealed class SnapshotConnector
        {
            public object Room;
            public bool ActiveInHierarchy;
            public object WorldPosition;
            public Dictionary<string, object> Document;
        }
    }
}
