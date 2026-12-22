using System.ComponentModel.DataAnnotations.Schema;

namespace Core.Domain
{
    [Table("route")]
    public class Route
    {
        [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
        [Column("id")]
        public int Id { get; set; }

        [Column("route_number")]
        public string Route_number { get; set; } = string.Empty;

        [Column("name")]
        public string? Name { get; set; }

        [Column("name_gu")]
        public string? Name_gu { get; set; }

        [Column("name_hi")]
        public string? Name_hi { get; set; }

        [Column("transport_mode_id")]
        public short Transport_mode_id { get; set; }

        [Column("operator_id")]
        public int Operator_id { get; set; }

        [Column("origin_stop_id")]
        public int? Origin_stop_id { get; set; }

        [Column("destination_stop_id")]
        public int? Destination_stop_id { get; set; }

        [Column("is_circular")]
        public bool Is_circular { get; set; }

        [Column("total_distance_km")]
        public decimal? Total_distance_km { get; set; }

        [Column("data_source_id")]
        public int? Data_source_id { get; set; }

        [Column("is_active")]
        public bool Is_active { get; set; }

        [Column("last_verified_at")]
        public DateTime? Last_verified_at { get; set; }

        [DatabaseGenerated(DatabaseGeneratedOption.Computed)]
        [Column("created_at")]
        public DateTime Created_at { get; set; }

        [Column("modified_by")]
        public string? Modified_by { get; set; }

        [Column("modified_date")]
        public DateTime? Modified_date { get; set; }
    }
}
