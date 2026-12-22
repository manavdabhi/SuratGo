using System.ComponentModel.DataAnnotations.Schema;

namespace Core.Domain
{
    [Table("service_category")]
    public class ServiceCategory
    {
        [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
        [Column("id")]
        public short Id { get; set; }

        [Column("name")]
        public string Name { get; set; } = string.Empty;

        [Column("name_gu")]
        public string? Name_gu { get; set; }

        [Column("icon")]
        public string? Icon { get; set; }

        [Column("is_active")]
        public bool Is_active { get; set; }

        [Column("modified_by")]
        public string? Modified_by { get; set; }

        [Column("modified_date")]
        public DateTime? Modified_date { get; set; }
    }
}
