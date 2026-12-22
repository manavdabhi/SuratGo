using System.ComponentModel.DataAnnotations;

namespace Core.Request
{
    /// <summary>Route details. The stops, start, end and length are saved separately (RouteStopsRequest).</summary>
    public class RouteRequest
    {
        public int? Id { get; set; }

        [Required(ErrorMessage = "Please enter Route number.")]
        [MaxLength(20, ErrorMessage = "Max length reached for Route number.")]
        public string Route_number { get; set; } = string.Empty;

        [MaxLength(150, ErrorMessage = "Max length reached for Route name.")]
        public string? Name { get; set; }

        [MaxLength(150, ErrorMessage = "Max length reached for Gujarati name.")]
        public string? Name_gu { get; set; }

        [MaxLength(150, ErrorMessage = "Max length reached for Hindi name.")]
        public string? Name_hi { get; set; }

        [Range(1, short.MaxValue, ErrorMessage = "Please choose Transport Mode.")]
        public short Transport_mode_id { get; set; }

        [Range(1, int.MaxValue, ErrorMessage = "Please choose Operator.")]
        public int Operator_id { get; set; }

        public bool Is_circular { get; set; }

        public int? Data_source_id { get; set; }

        public bool Is_active { get; set; } = true;

        public bool Mark_verified { get; set; }
    }
}
