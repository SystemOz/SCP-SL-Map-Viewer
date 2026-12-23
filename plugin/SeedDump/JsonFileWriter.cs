// Copyright (c) 2026 kldhsh123. Licencia GPL-3.0 (ver LICENSE).
// Archivo modificado por iLxnOz en 2026.
using System;
using System.Collections;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Text;

namespace SeedDump
{
    internal static class JsonFileWriter
    {
        public static void WriteAtomically(string path, object value, bool prettyPrint, bool overwrite)
        {
            string directory = Path.GetDirectoryName(path);
            if (string.IsNullOrEmpty(directory))
            {
                throw new ArgumentException("The JSON output path has no directory.", nameof(path));
            }

            Directory.CreateDirectory(directory);
            if (!overwrite && File.Exists(path))
            {
                return;
            }

            string temporaryPath = path + ".tmp-" + Guid.NewGuid().ToString("N");
            try
            {
                using (FileStream stream = new FileStream(temporaryPath, FileMode.CreateNew, FileAccess.Write, FileShare.None))
                using (StreamWriter writer = new StreamWriter(stream, new UTF8Encoding(false)))
                {
                    new JsonValueWriter(writer, prettyPrint).Write(value);
                    writer.Flush();
                    stream.Flush(true);
                }

                if (File.Exists(path))
                {
                    File.Replace(temporaryPath, path, null);
                }
                else
                {
                    File.Move(temporaryPath, path);
                }
            }
            finally
            {
                if (File.Exists(temporaryPath))
                {
                    File.Delete(temporaryPath);
                }
            }
        }
    }

    internal sealed class JsonValueWriter
    {
        private readonly TextWriter _writer;
        private readonly bool _pretty;
        private int _depth;

        public JsonValueWriter(TextWriter writer, bool pretty)
        {
            _writer = writer;
            _pretty = pretty;
        }

        public void Write(object value)
        {
            WriteValue(value);
            if (_pretty)
            {
                _writer.WriteLine();
            }
        }

        private void WriteValue(object value)
        {
            if (value == null)
            {
                _writer.Write("null");
                return;
            }

            string text = value as string;
            if (text != null)
            {
                WriteString(text);
                return;
            }

            if (value is bool)
            {
                _writer.Write((bool)value ? "true" : "false");
                return;
            }

            if (IsNumber(value))
            {
                WriteNumber(value);
                return;
            }

            IDictionary dictionary = value as IDictionary;
            if (dictionary != null)
            {
                WriteObject(dictionary);
                return;
            }

            IEnumerable enumerable = value as IEnumerable;
            if (enumerable != null)
            {
                WriteArray(enumerable);
                return;
            }

            throw new InvalidOperationException("Unsupported JSON value type: " + value.GetType().FullName);
        }

        private void WriteObject(IDictionary dictionary)
        {
            _writer.Write('{');
            _depth++;
            bool first = true;
            foreach (DictionaryEntry entry in dictionary)
            {
                string key = entry.Key as string;
                if (key == null)
                {
                    throw new InvalidOperationException("JSON object keys must be strings.");
                }

                WriteSeparator(ref first);
                WriteString(key);
                _writer.Write(_pretty ? ": " : ":");
                WriteValue(entry.Value);
            }

            _depth--;
            WriteClosingIndent(first);
            _writer.Write('}');
        }

        private void WriteArray(IEnumerable enumerable)
        {
            _writer.Write('[');
            _depth++;
            bool first = true;
            foreach (object value in enumerable)
            {
                WriteSeparator(ref first);
                WriteValue(value);
            }

            _depth--;
            WriteClosingIndent(first);
            _writer.Write(']');
        }

        private void WriteSeparator(ref bool first)
        {
            if (!first)
            {
                _writer.Write(',');
            }

            if (_pretty)
            {
                _writer.WriteLine();
                _writer.Write(new string(' ', _depth * 2));
            }

            first = false;
        }

        private void WriteClosingIndent(bool empty)
        {
            if (_pretty && !empty)
            {
                _writer.WriteLine();
                _writer.Write(new string(' ', _depth * 2));
            }
        }

        private void WriteString(string value)
        {
            _writer.Write('"');
            foreach (char character in value)
            {
                switch (character)
                {
                    case '"': _writer.Write("\\\""); break;
                    case '\\': _writer.Write("\\\\"); break;
                    case '\b': _writer.Write("\\b"); break;
                    case '\f': _writer.Write("\\f"); break;
                    case '\n': _writer.Write("\\n"); break;
                    case '\r': _writer.Write("\\r"); break;
                    case '\t': _writer.Write("\\t"); break;
                    default:
                        if (character < 0x20)
                        {
                            _writer.Write("\\u");
                            _writer.Write(((int)character).ToString("x4", CultureInfo.InvariantCulture));
                        }
                        else
                        {
                            _writer.Write(character);
                        }
                        break;
                }
            }
            _writer.Write('"');
        }

        private void WriteNumber(object value)
        {
            double number = Convert.ToDouble(value, CultureInfo.InvariantCulture);
            if (double.IsNaN(number) || double.IsInfinity(number))
            {
                throw new InvalidOperationException("JSON cannot represent non-finite numbers.");
            }

            IFormattable formattable = (IFormattable)value;
            string format = value is float || value is double ? "R" : null;
            _writer.Write(formattable.ToString(format, CultureInfo.InvariantCulture));
        }

        private static bool IsNumber(object value)
        {
            TypeCode code = Type.GetTypeCode(value.GetType());
            return code == TypeCode.Byte || code == TypeCode.SByte ||
                   code == TypeCode.Int16 || code == TypeCode.UInt16 ||
                   code == TypeCode.Int32 || code == TypeCode.UInt32 ||
                   code == TypeCode.Int64 || code == TypeCode.UInt64 ||
                   code == TypeCode.Single || code == TypeCode.Double ||
                   code == TypeCode.Decimal;
        }
    }
}
