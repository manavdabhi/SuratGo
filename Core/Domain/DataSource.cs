using System.ComponentModel.DataAnnotations.Schema;

namespace Core.Domain
{
    [Table("data_source")]
    public class DataSource
    {
        [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
        [Column("id")]
        public int Id { get; set; }

        [Column("name")]
        public string Name { get; set; } = string.Empty;

        [Column("url")]
        public string? Url { get; set; }

        [Column("description")]
        public string? Description { get; set; }

        [Column("last_imported_at")]
        public DateTime? Last_imported_at { get; set; }

        [Column("is_active")]
        public bool Is_active { get; set; }

        [Column("modified_by")]
        public string? Modified_by { get; set; }

        [Column("modified_date")]
        public DateTime? Modified_date { get; set; }
    }
}
