using System.ComponentModel.DataAnnotations;

namespace Core.Request
{
    public class LoginRequest
    {
        /// <summary>(Required) Email address used at registration.</summary>
        /// <example>admin@suratgo.local</example>
        [Required(ErrorMessage = "Please enter Email.")]
        [MaxLength(150, ErrorMessage = "Max length reached for Email.")]
        public string Email { get; set; } = string.Empty;

        [Required(ErrorMessage = "Please enter Password.")]
        public string Password { get; set; } = string.Empty;
    }
}
