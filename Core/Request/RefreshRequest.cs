using System.ComponentModel.DataAnnotations;

namespace Core.Request
{
    public class RefreshRequest
    {
        [Required(ErrorMessage = "Refresh token is required.")]
        public string RefreshToken { get; set; } = string.Empty;
    }
}
