using System.ComponentModel.DataAnnotations;

namespace Core.Request
{
    public class RegisterRequest
    {
        [Required(ErrorMessage = "Please enter Name.")]
        [StringLength(100, ErrorMessage = "Name must be 100 characters or fewer.")]
        public string Name { get; set; } = string.Empty;

        [Required(ErrorMessage = "Please enter Email.")]
        [EmailAddress(ErrorMessage = "Please enter a valid Email.")]
        [StringLength(150, ErrorMessage = "Email must be 150 characters or fewer.")]
        public string Email { get; set; } = string.Empty;

        [StringLength(15, ErrorMessage = "Phone must be 15 characters or fewer.")]
        public string? Phone { get; set; }

        [Required(ErrorMessage = "Please enter Password.")]
        [MinLength(6, ErrorMessage = "Password must be at least 6 characters.")]
        public string Password { get; set; } = string.Empty;
    }
}
