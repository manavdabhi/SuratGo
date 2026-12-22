using System.ComponentModel.DataAnnotations;

namespace Core.Request
{
    /// <summary>"Between Window_start and Window_end, a bus every Headway_minutes."</summary>
    public class RouteFrequencyRequest
    {
        public int? Id { get; set; }

        [Range(1, int.MaxValue, ErrorMessage = "Please choose Route.")]
        public int Route_id { get; set; }

        [Range(1, short.MaxValue, ErrorMessage = "Please choose Day.")]
        public short Day_type_id { get; set; }

        [Range(1, 2, ErrorMessage = "Direction must be 1 (outbound) or 2 (return).")]
        public short Direction { get; set; }

        /// <summary>HH:mm</summary>
        [Required(ErrorMessage = "Please enter From time.")]
        [RegularExpression(@"^([01]\d|2[0-3]):[0-5]\d$", ErrorMessage = "From time must be HH:mm.")]
        public string Window_start { get; set; } = string.Empty;

        /// <summary>HH:mm</summary>
        [Required(ErrorMessage = "Please enter To time.")]
        [RegularExpression(@"^([01]\d|2[0-3]):[0-5]\d$", ErrorMessage = "To time must be HH:mm.")]
        public string Window_end { get; set; } = string.Empty;

        [Range(1, 240, ErrorMessage = "Bus every ... minutes must be between 1 and 240.")]
        public short Headway_minutes { get; set; }

        /// <summary>Only when adding: also add the same row for the other direction.</summary>
        public bool Both_directions { get; set; }
    }
}
