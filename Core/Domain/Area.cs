using System.ComponentModel.DataAnnotations.Schema;

namespace Core.Domain
{
    [Table("area")]
    public class Area
    {
        [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
        [Column("id")]
        public int Id { get; set; }

        [Column("name")]
        public string Name { get; set; } = string.Empty;

        [Column("name_gu")]
        public string? Name_gu { get; set; }

        [Column("zone")]
        public string? Zone { get; set; }

        [Column("pincode")]
        public string? Pincode { get; set; }

        [Column("latitude")]
        public double? Latitude { get; set; }

        [Column("longitude")]
        public double? Longitude { get; set; }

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
