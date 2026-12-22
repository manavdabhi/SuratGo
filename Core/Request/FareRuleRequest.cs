using System.ComponentModel.DataAnnotations;

namespace Core.Request
{
    /// <summary>One fare slab: journeys from From_km up to (not including) To_km cost Fare_amount.</summary>
    public class FareRuleRequest
    {
        public int? Id { get; set; }

        [Range(1, short.MaxValue, ErrorMessage = "Please choose Transport Mode.")]
        public short Transport_mode_id { get; set; }

        /// <summary>Empty = the slab applies to every route of the mode.</summary>
        public int? Route_id { get; set; }

        [Range(0, 999, ErrorMessage = "From km must be between 0 and 999.")]
        public decimal From_km { get; set; }

        [Range(0.01, 999, ErrorMessage = "To km must be between 0.01 and 999.")]
        public decimal To_km { get; set; }

        [Range(0, 9999, ErrorMessage = "Fare must be between 0 and 9999.")]
        public decimal Fare_amount { get; set; }

        [Required(ErrorMessage = "Please enter Effective from date.")]
        public DateOnly? Effective_from { get; set; }

        public DateOnly? Effective_to { get; set; }

        public int? Data_source_id { get; set; }
    }
}
