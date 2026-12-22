using Core.Enumeration;
using System.ComponentModel.DataAnnotations;

namespace Core.Request
{
    /// <summary>Feedback from the public Help page. Visitors and logged-in users can send it.</summary>
    public class FeedbackRequest
    {
        /// <summary>WrongTiming, WrongStop, WrongFare, Suggestion or Other.</summary>
        [Required(ErrorMessage = "Please choose a feedback type.")]
        [EnumDataType(typeof(FeedbackType), ErrorMessage = "Please choose a valid feedback type.")]
        public string Feedback_type { get; set; } = string.Empty;

        public int? Route_id { get; set; }

        public int? Stop_id { get; set; }

        [Required(ErrorMessage = "Please write your feedback.")]
        [MinLength(10, ErrorMessage = "Please write at least 10 characters.")]
        [MaxLength(1000, ErrorMessage = "Feedback can be at most 1000 characters.")]
        public string Message { get; set; } = string.Empty;
    }
}
