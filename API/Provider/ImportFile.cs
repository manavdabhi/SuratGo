using ExcelDataReader;
using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;

namespace Api.Provider
{
    /// <summary>A problem the admin can fix in the file. The message is shown to them.</summary>
    public class ImportException : Exception
    {
        public ImportException(string message) : base(message) { }
    }

    /// <summary>One column an import understands. Aliases are other headings that mean the same.</summary>
    public record ImportColumn(string Name, bool Required, string Help, string Example, params string[] Aliases);

    /// <summary>One data row. Line is the row number the admin sees in Excel.</summary>
    public class ImportRow
    {
        private readonly Dictionary<string, object?> cells;

        public ImportRow(int line, Dictionary<string, object?> cells)
        {
            Line = line;
            this.cells = cells;
        }

        public int Line { get; }

        /// <summary>Cell as text, or null when empty or when the file has no such column.</summary>
        public string? Text(string column)
        {
            string? text = cells.GetValueOrDefault(column) switch
            {
                null => null,
                DateTime d when d.Year < 1901 => d.ToString("HH:mm", CultureInfo.InvariantCulture),
                DateTime d => d.ToString(d.TimeOfDay == TimeSpan.Zero ? "dd-MM-yyyy" : "dd-MM-yyyy HH:mm", CultureInfo.InvariantCulture),
                TimeSpan t => t.ToString(@"hh\:mm", CultureInfo.InvariantCulture),
                bool b => b ? "Yes" : "No",
                double n => n.ToString("0.##########", CultureInfo.InvariantCulture),
                object other => Convert.ToString(other, CultureInfo.InvariantCulture)
            };
            text = text?.Replace('\u00A0', ' ').Trim();
            return string.IsNullOrEmpty(text) ? null : text;
        }

        /// <summary>Text with repeated spaces and line breaks made into one space, for names.</summary>
        public string? Name(string column) => Text(column) is string text ? Regex.Replace(text, @"\s+", " ") : null;

        /// <summary>A Gujarati or Hindi name. Excel's plain "CSV" format turns these letters into question marks.</summary>
        public string? LocalName(string column)
        {
            string? text = Name(column);
            if (text != null && (text.Contains('?') || text.Contains('\uFFFD')))
                throw new ImportException($"{column} lost its letters (\"{text}\"). Save the file as Excel (.xlsx) or \"CSV UTF-8\".");
            return text;
        }

        public string Need(string column) => Name(column) ?? throw new ImportException($"{column} is empty.");

        public decimal? Number(string column)
        {
            string? text = Text(column);
            if (text == null) return null;
            string cleaned = Regex.Replace(text, @"^(₹|Rs\.?)\s*|\s*(km|min|mins|minutes)$", "", RegexOptions.IgnoreCase);
            return decimal.TryParse(cleaned, NumberStyles.Number, CultureInfo.InvariantCulture, out decimal number)
                ? number
                : throw new ImportException($"{column} \"{text}\" is not a number.");
        }

        public int? Whole(string column)
        {
            decimal? number = Number(column);
            if (number == null) return null;
            if (number != Math.Truncate(number.Value) || Math.Abs(number.Value) > int.MaxValue)
                throw new ImportException($"{column} must be a whole number.");
            return (int)number.Value;
        }

        public bool? YesNo(string column) => Text(column)?.ToLowerInvariant() switch
        {
            null => null,
            "yes" or "y" or "true" or "1" or "active" or "on" => true,
            "no" or "n" or "false" or "0" or "inactive" or "off" => false,
            _ => throw new ImportException($"{column} must be Yes or No.")
        };

        /// <summary>Dates are day first (25-12-2026), or 2026-12-25. A time after it is optional.</summary>
        public DateTime? DateAndTime(string column)
        {
            if (cells.GetValueOrDefault(column) is DateTime value && value.Year >= 1901) return value;
            string? text = Text(column);
            if (text == null) return null;

            string[] dates = { "d-M-yyyy", "yyyy-M-d", "d MMM yyyy", "d MMMM yyyy" };
            string[] times = { "", " H:mm", " H:mm:ss", " h:mm tt" };
            string[] formats = dates.SelectMany(d => times.Select(t => d + t)).ToArray();
            string cleaned = Regex.Replace(text, @"(?<=\d)[/.](?=\d)", "-");
            return DateTime.TryParseExact(cleaned, formats, CultureInfo.InvariantCulture, DateTimeStyles.AllowWhiteSpaces, out DateTime date)
                ? date
                : throw new ImportException($"{column} \"{text}\" is not a date. Write it like 25-12-2026.");
        }

        public DateOnly? Date(string column) => DateAndTime(column) is DateTime date ? DateOnly.FromDateTime(date) : null;

        /// <summary>Time as HH:mm.</summary>
        public string? Time(string column)
        {
            string? text = Text(column);
            if (text == null) return null;
            return DateTime.TryParseExact(text, new[] { "H:mm", "H:mm:ss", "h:mm tt", "h:mmtt", "h tt", "H.mm" },
                CultureInfo.InvariantCulture, DateTimeStyles.AllowWhiteSpaces, out DateTime time)
                ? time.ToString("HH:mm", CultureInfo.InvariantCulture)
                : throw new ImportException($"{column} \"{text}\" is not a time. Write it like 06:30.");
        }
    }

    /// <summary>Reads the first sheet with data from a .csv, .xlsx or .xls file. The first filled row holds the headings.</summary>
    public class ImportFile
    {
        public const int MAX_ROWS = 5000;
        public const int MAX_BYTES = 5 * 1024 * 1024;

        public List<ImportColumn> Columns { get; } = new();
        public List<string> Ignored { get; } = new();
        public List<ImportRow> Rows { get; } = new();

        static ImportFile() => Encoding.RegisterProvider(CodePagesEncodingProvider.Instance);

        /// <summary>Letters and digits only, lower case, so "Route No." and "route_no" are the same.</summary>
        public static string Key(string? text) =>
            new((text ?? string.Empty).Where(c => char.IsLetterOrDigit(c) || char.GetUnicodeCategory(c) is UnicodeCategory.NonSpacingMark or UnicodeCategory.SpacingCombiningMark)
                .Select(char.ToLowerInvariant).ToArray());

        public static ImportFile Read(Stream stream, string fileName, IReadOnlyList<ImportColumn> known)
        {
            string extension = Path.GetExtension(fileName).ToLowerInvariant();
            if (extension is not (".csv" or ".xlsx" or ".xls"))
                throw new ImportException("Please choose a .csv, .xlsx or .xls file.");

            try
            {
                using IExcelDataReader reader = extension == ".csv"
                    ? ExcelReaderFactory.CreateCsvReader(stream, new ExcelReaderConfiguration
                    {
                        FallbackEncoding = Encoding.GetEncoding(1252),
                        AutodetectSeparators = new[] { ',', ';', '\t' }
                    })
                    : ExcelReaderFactory.CreateReader(stream);

                do
                {
                    ImportFile file = new();
                    if (file.ReadSheet(reader, known)) return file;
                } while (reader.NextResult());
            }
            catch (ImportException) { throw; }
            catch (Exception)
            {
                throw new ImportException("This file could not be read. Check that it opens in Excel, has no password, and save it again as .xlsx or .csv.");
            }
            throw new ImportException("The file is empty.");
        }

        /// <summary>Returns false when the sheet has nothing in it.</summary>
        private bool ReadSheet(IExcelDataReader reader, IReadOnlyList<ImportColumn> known)
        {
            Dictionary<int, string>? headings = null;
            int line = 0;

            while (reader.Read())
            {
                line++;
                object?[] values = Enumerable.Range(0, Math.Min(reader.FieldCount, 100)).Select(reader.GetValue).ToArray();
                if (values.All(v => string.IsNullOrWhiteSpace(v?.ToString()))) continue;

                if (headings == null)
                {
                    headings = ReadHeadings(values, known);
                    continue;
                }

                if (Rows.Count >= MAX_ROWS)
                    throw new ImportException($"The file has more than {MAX_ROWS} rows. Split it into smaller files.");
                Rows.Add(new ImportRow(line, headings.ToDictionary(h => h.Value, h => h.Key < values.Length ? values[h.Key] : null)));
            }

            if (headings == null) return false;
            if (Rows.Count == 0) throw new ImportException("The file has headings but no rows under them.");
            return true;
        }

        private Dictionary<int, string> ReadHeadings(object?[] values, IReadOnlyList<ImportColumn> known)
        {
            Dictionary<int, string> headings = new();
            for (int i = 0; i < values.Length; i++)
            {
                string heading = values[i]?.ToString()?.Trim() ?? string.Empty;
                if (heading.Length == 0) continue;

                ImportColumn? column = known.FirstOrDefault(c => Key(c.Name) == Key(heading) || c.Aliases.Any(a => Key(a) == Key(heading)));
                if (column == null) { Ignored.Add(heading); continue; }
                if (headings.ContainsValue(column.Name)) throw new ImportException($"The file has two \"{column.Name}\" columns.");
                headings.Add(i, column.Name);
                Columns.Add(column);
            }

            List<string> missing = known.Where(c => c.Required && !Columns.Contains(c)).Select(c => c.Name).ToList();
            if (missing.Count > 0)
                throw new ImportException($"The first row must have the column headings. Missing: {string.Join(", ", missing)}.");
            return headings;
        }
    }
}
