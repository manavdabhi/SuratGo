using Core.Request;

namespace Core.Response
{
    // What the admin "edit" endpoints return: the request fields plus who changed the row last.

    public class StopResponse : StopRequest
    {
        /// <summary>Where the position came from: "OpenStreetMap" or "Admin".</summary>
        public string? Location_source { get; set; }

        public DateTime? Last_verified_at { get; set; }
        public string? Modified_by { get; set; }
        public DateTime? Modified_date { get; set; }
    }

    public class RouteResponse : RouteRequest
    {
        public int? Origin_stop_id { get; set; }
        public int? Destination_stop_id { get; set; }
        public decimal? Total_distance_km { get; set; }
        public DateTime? Last_verified_at { get; set; }
        public string? Modified_by { get; set; }
        public DateTime? Modified_date { get; set; }
    }

    public class RouteFrequencyResponse : RouteFrequencyRequest
    {
        public string? Modified_by { get; set; }
        public DateTime? Modified_date { get; set; }
    }

    public class FareRuleResponse : FareRuleRequest
    {
        public string? Modified_by { get; set; }
        public DateTime? Modified_date { get; set; }
    }

    public class NoticeResponse : NoticeRequest
    {
        public string? Modified_by { get; set; }
        public DateTime? Modified_date { get; set; }
    }

    /// <summary>One row of the route stops editor.</summary>
    public class RouteStopResponse
    {
        public short Direction { get; set; }
        public int Stop_sequence { get; set; }
        public int Stop_id { get; set; }
        public string Stop_name { get; set; } = string.Empty;
        public decimal? Distance_from_start_km { get; set; }
        public int? Minutes_from_start { get; set; }
    }
}
