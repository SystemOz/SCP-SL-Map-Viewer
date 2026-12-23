// Copyright (c) 2026 iLxnOz. Licencia GPL-3.0 (ver LICENSE).
using System;
using System.IO;
using LabApi.Events.Handlers;
using LabApi.Features.Console;
using LabApi.Loader.Features.Plugins;

namespace SeedDump
{
    // Exporta lo que necesita SCP-SL Map Viewer cada vez que el servidor genera un mapa:
    //   mapgen-raw-<versión>.json                  plantillas (sirven para TODAS las seeds de esa versión)
    //   mapgen-snapshot-<versión>-seed-<seed>.json mapa real, para comprobar que el visor acierta
    public sealed class SeedDumpPlugin : Plugin
    {
        public override string Name { get { return "SeedDump"; } }
        public override string Description { get { return "Exporta plantillas y seeds para SCP-SL Map Viewer"; } }
        public override string Author { get { return "iLxnOz"; } }
        public override Version Version { get { return new Version(2, 0, 0); } }

        // Se lee del LabAPI cargado: LabAPI 2.x rechaza los plugins que piden la 1.x.
        public override Version RequiredApiVersion { get { return typeof(Plugin).Assembly.GetName().Version; } }

        public static string OutputFolder
        {
            get
            {
                return Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),
                    "SCP Secret Laboratory", "SeedDump");
            }
        }

        public override void Enable()
        {
            ServerEvents.WaitingForPlayers += OnWaitingForPlayers;
            Logger.Info("[SeedDump] Listo. Exportará a " + OutputFolder);
        }

        public override void Disable()
        {
            ServerEvents.WaitingForPlayers -= OnWaitingForPlayers;
        }

        private static void OnWaitingForPlayers()
        {
            try
            {
                MapTemplateExporter exporter = new MapTemplateExporter(OutputFolder);
                ExportSummary summary = exporter.Export();
                foreach (string warning in exporter.Warnings)
                {
                    Logger.Warn("[SeedDump] " + warning);
                }
                Logger.Info("[SeedDump] Plantillas: " + summary.RawPath + " (layouts " + summary.AtlasCounts + ")");
                if (summary.SnapshotPath != null)
                {
                    Logger.Info("[SeedDump] Seed: " + summary.SnapshotPath + " (" + summary.RoomCount + " salas)");
                }
            }
            catch (Exception exception)
            {
                Logger.Error("[SeedDump] Error al exportar: " + exception);
            }
        }
    }
}
