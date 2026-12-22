using Core.Enumeration;
using System.ComponentModel.DataAnnotations;

namespace Core.Request
{
    public class NoticeRequest
    {
        public int? Id { get; set; }

        [Required(ErrorMessage = "Please enter Title.")]
        [MaxLength(150, ErrorMessage = "Max length reached for Title.")]
        public string Title { get; set; } = string.Empty;

        [Required(ErrorMessage = "Please enter Message.")]
        [MaxLength(2000, ErrorMessage = "Message can be at most 2000 characters.")]
        public string Message { get; set; } = string.Empty;

        /// <summary>Diversion, Delay, Cancellation or General.</summary>
        [Required(ErrorMessage = "Please choose Notice type.")]
        [EnumDataType(typeof(NoticeType), ErrorMessage = "Please choose a valid Notice type.")]
        public string Notice_type { get; set; } = string.Empty;

        public int? Route_id { get; set; }

        public int? Stop_id { get; set; }

        [Required(ErrorMessage = "Please enter Start date and time.")]
        public DateTime? Starts_at { get; set; }

        public DateTime? Ends_at { get; set; }

        public bool Is_active { get; set; } = true;
    }
}
