using System.ComponentModel.DataAnnotations;

namespace Core.Request
{
    public class StopRequest
    {
        public int? Id { get; set; }

        [Required(ErrorMessage = "Please enter Stop name.")]
        [MaxLength(150, ErrorMessage = "Max length reached for Stop name.")]
        public string Name { get; set; } = string.Empty;

        [MaxLength(150, ErrorMessage = "Max length reached for Gujarati name.")]
        public string? Name_gu { get; set; }

        [MaxLength(150, ErrorMessage = "Max length reached for Hindi name.")]
        public string? Name_hi { get; set; }

        [MaxLength(20, ErrorMessage = "Max length reached for Stop code.")]
        public string? Stop_code { get; set; }

        public int? Area_id { get; set; }

        /// <summary>Optional (official route lists have no locations). When given, must be inside the Surat area.</summary>
        [Range(20.8, 21.5, ErrorMessage = "Latitude must be inside Surat (between 20.8 and 21.5).")]
        public double? Latitude { get; set; }

        [Range(72.5, 73.2, ErrorMessage = "Longitude must be inside Surat (between 72.5 and 73.2).")]
        public double? Longitude { get; set; }

        public long? Osm_id { get; set; }

        public int? Data_source_id { get; set; }

        public bool Is_active { get; set; } = true;

        /// <summary>City Bus / BRTS ids that stop here.</summary>
        public List<short> Transport_mode_ids { get; set; } = new();

        /// <summary>True = set "last verified" to now.</summary>
        public bool Mark_verified { get; set; }
    }
}
