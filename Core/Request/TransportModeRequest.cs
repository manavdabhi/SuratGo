using System.ComponentModel.DataAnnotations;

namespace Core.Request
{
    public class TransportModeRequest
    {
        public short? Id { get; set; }

        [Required(ErrorMessage = "Please enter Transport Mode name.")]
        [MaxLength(50, ErrorMessage = "Max length reached for Transport Mode name.")]
        public string Name { get; set; } = string.Empty;

        [MaxLength(50, ErrorMessage = "Max length reached for Gujarati name.")]
        public string? Name_gu { get; set; }

        [Required(ErrorMessage = "Please specify if transport mode is active.")]
        public bool Is_active { get; set; }
    }
}
