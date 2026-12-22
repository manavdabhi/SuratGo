using System.ComponentModel.DataAnnotations.Schema;

namespace Core.Domain
{
    [Table("city_service")]
    public class CityService
    {
        [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
        [Column("id")]
        public int Id { get; set; }

        [Column("service_category_id")]
        public short Service_category_id { get; set; }

        [Column("name")]
        public string Name { get; set; } = string.Empty;

        [Column("name_gu")]
        public string? Name_gu { get; set; }

        [Column("address")]
        public string? Address { get; set; }

        [Column("area_id")]
        public int? Area_id { get; set; }

        [Column("phone")]
        public string? Phone { get; set; }

        [Column("latitude")]
        public double Latitude { get; set; }

        [Column("longitude")]
        public double Longitude { get; set; }

        [Column("osm_id")]
        public long? Osm_id { get; set; }

        [Column("data_source_id")]
        public int? Data_source_id { get; set; }

        [Column("is_active")]
        public bool Is_active { get; set; }

        [Column("modified_by")]
        public string? Modified_by { get; set; }

        [Column("modified_date")]
        public DateTime? Modified_date { get; set; }
    }
}
