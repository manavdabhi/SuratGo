using System.ComponentModel.DataAnnotations.Schema;

namespace Core.Domain
{
    /// <summary>One saved version of the transit map. The newest is live; empty data = the original map.</summary>
    [Table("transit_map")]
    public class TransitMap
    {
        [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
        [Column("id")]
        public int Id { get; set; }

        [Column("data", TypeName = "jsonb")]
        public string? Data { get; set; }

        [Column("note")]
        public string? Note { get; set; }

        [Column("modified_by")]
        public string? Modified_by { get; set; }

        [Column("modified_date")]
        public DateTime Modified_date { get; set; }
    }
}
