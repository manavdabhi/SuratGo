using System.ComponentModel.DataAnnotations;
using System.Text.Json.Serialization;

namespace Core.Request
{
    public class TransitMapRequest
    {
        /// <summary>The version the admin was editing (0 = the original), so two admins cannot overwrite each other.</summary>
        public int Base_id { get; set; }

        [Required]
        public TransitMapData Data { get; set; } = new();
    }

    /// <summary>What can be edited: place names and the three bus lines. Positions are map units.</summary>
    public class TransitMapData
    {
        public const double MIN_X = 6, MAX_X = 730, MIN_Y = 6, MAX_Y = 649;

        [JsonPropertyName("labels")]
        public List<TransitMapLabel> Labels { get; set; } = new();

        /// <summary>cbs, brts and hmc: each a list of lines, each line a list of [x, y] points.</summary>
        [JsonPropertyName("lines")]
        public Dictionary<string, List<List<double[]>>> Lines { get; set; } = new();

        /// <summary>Returns what is wrong, or null when the map can be saved.</summary>
        public string? Check()
        {
            static bool Inside(double x, double y) => x >= MIN_X && x <= MAX_X && y >= MIN_Y && y <= MAX_Y;

            if (Labels.Count > 500) return "The map can have at most 500 place names.";
            foreach (TransitMapLabel label in Labels)
            {
                if (string.IsNullOrWhiteSpace(label.Name)) return "Every place needs a name in English.";
                if (new[] { label.Name, label.Name_gu, label.Name_hi, label.Search }.Any(x => x?.Length > 80)) return $"A name of \"{label.Name[..Math.Min(20, label.Name.Length)]}\" is longer than 80 characters.";
                if (!Inside(label.X, label.Y)) return $"\"{label.Name}\" is outside the map.";
            }
            if (Lines.Count != 3 || !Lines.ContainsKey("cbs") || !Lines.ContainsKey("brts") || !Lines.ContainsKey("hmc")) return "The map must have BRTS, City Bus and HMC lines.";
            if (Lines.Values.Any(x => x == null || x.Any(l => l == null || l.Any(p => p == null || p.Length != 2)))) return "A line on the map is not valid.";
            if (Lines.Values.Sum(x => x.Sum(l => l.Count)) > 20000) return "The map has too many points.";
            if (Lines.Values.Any(x => x.Any(l => l.Count < 2))) return "Every line needs at least 2 points.";
            if (Lines.Values.Any(x => x.Any(l => l.Any(p => !Inside(p[0], p[1]))))) return "A line goes outside the map.";
            return null;
        }
    }

    public class TransitMapLabel
    {
        [JsonPropertyName("name")]
        public string Name { get; set; } = string.Empty;

        [JsonPropertyName("name_gu")]
        public string? Name_gu { get; set; }

        [JsonPropertyName("name_hi")]
        public string? Name_hi { get; set; }

        /// <summary>Stop name to look for when the place is tapped. Null = same as the name, empty = no stop here.</summary>
        [JsonPropertyName("search")]
        public string? Search { get; set; }

        [JsonPropertyName("x")]
        public double X { get; set; }

        [JsonPropertyName("y")]
        public double Y { get; set; }
    }
}
