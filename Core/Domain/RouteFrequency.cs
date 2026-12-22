using System.ComponentModel.DataAnnotations.Schema;

namespace Core.Domain
{
    /// <summary>Time windows with the gap (headway) between buses.</summary>
    [Table("route_frequency")]
    public class RouteFrequency
    {
        [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
        [Column("id")]
        public int Id { get; set; }

        [Column("route_id")]
        public int Route_id { get; set; }

        [Column("day_type_id")]
        public short Day_type_id { get; set; }

        [Column("direction")]
        public short Direction { get; set; }

        [Column("window_start")]
        public TimeOnly Window_start { get; set; }

        [Column("window_end")]
        public TimeOnly Window_end { get; set; }

        [Column("headway_minutes")]
        public short Headway_minutes { get; set; }

        [Column("modified_by")]
        public string? Modified_by { get; set; }

        [Column("modified_date")]
        public DateTime? Modified_date { get; set; }
    }
}
