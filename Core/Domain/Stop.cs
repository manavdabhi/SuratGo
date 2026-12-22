using System.ComponentModel.DataAnnotations.Schema;

namespace Core.Domain
{
    [Table("stop")]
    public class Stop
    {
        [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
        [Column("id")]
        public int Id { get; set; }

        [Column("name")]
        public string Name { get; set; } = string.Empty;

        [Column("name_gu")]
        public string? Name_gu { get; set; }

        [Column("name_hi")]
        public string? Name_hi { get; set; }

        [Column("stop_code")]
        public string? Stop_code { get; set; }

        [Column("area_id")]
        public int? Area_id { get; set; }

        [Column("latitude")]
        public double? Latitude { get; set; }

        [Column("longitude")]
        public double? Longitude { get; set; }

        /// <summary>Where the position came from: "OpenStreetMap" or "Admin".</summary>
        [Column("location_source")]
        public string? Location_source { get; set; }

        [Column("osm_id")]
        public long? Osm_id { get; set; }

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
