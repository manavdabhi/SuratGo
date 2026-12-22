using System.ComponentModel.DataAnnotations.Schema;

namespace Core.Domain
{
    /// <summary>The ordered list of stops on a route, per direction.</summary>
    [Table("route_stop")]
    public class RouteStop
    {
        [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
        [Column("id")]
        public int Id { get; set; }

        [Column("route_id")]
        public int Route_id { get; set; }

        [Column("stop_id")]
        public int Stop_id { get; set; }

        /// <summary>1 = outbound, 2 = return</summary>
        [Column("direction")]
        public short Direction { get; set; }

        [Column("stop_sequence")]
        public int Stop_sequence { get; set; }

        [Column("distance_from_start_km")]
        public decimal? Distance_from_start_km { get; set; }

        [Column("minutes_from_start")]
        public int? Minutes_from_start { get; set; }
    }
}
