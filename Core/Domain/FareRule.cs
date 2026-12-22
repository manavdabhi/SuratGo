using System.ComponentModel.DataAnnotations.Schema;

namespace Core.Domain
{
    [Table("fare_rule")]
    public class FareRule
    {
        [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
        [Column("id")]
        public int Id { get; set; }

        [Column("transport_mode_id")]
        public short Transport_mode_id { get; set; }

        /// <summary>Empty = the rule applies to the whole transport mode.</summary>
        [Column("route_id")]
        public int? Route_id { get; set; }

        [Column("from_km")]
        public decimal From_km { get; set; }

        [Column("to_km")]
        public decimal To_km { get; set; }

        [Column("fare_amount")]
        public decimal Fare_amount { get; set; }

        [Column("effective_from")]
        public DateOnly Effective_from { get; set; }

        [Column("effective_to")]
        public DateOnly? Effective_to { get; set; }

        [Column("data_source_id")]
        public int? Data_source_id { get; set; }

        [Column("modified_by")]
        public string? Modified_by { get; set; }

        [Column("modified_date")]
        public DateTime? Modified_date { get; set; }
    }
}
