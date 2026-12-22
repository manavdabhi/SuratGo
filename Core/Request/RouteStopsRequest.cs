using System.ComponentModel.DataAnnotations;

namespace Core.Request
{
    /// <summary>The full, ordered list of stops for one direction of a route. Replaces what was there.</summary>
    public class RouteStopsRequest
    {
        [Range(1, 2, ErrorMessage = "Direction must be 1 (outbound) or 2 (return).")]
        public short Direction { get; set; }

        [MaxLength(200, ErrorMessage = "A route can have at most 200 stops.")]
        public List<RouteStopItem> Stops { get; set; } = new();
    }

    public class RouteStopItem
    {
        [Range(1, int.MaxValue, ErrorMessage = "Please choose a stop in every row.")]
        public int Stop_id { get; set; }

        [Range(0, 999, ErrorMessage = "Distance must be between 0 and 999 km.")]
        public decimal? Distance_from_start_km { get; set; }

        [Range(0, 1440, ErrorMessage = "Minutes must be between 0 and 1440.")]
        public int? Minutes_from_start { get; set; }
    }
}
