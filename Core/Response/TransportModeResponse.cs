using Core.Request;

namespace Core.Response
{
    public class TransportModeResponse : TransportModeRequest
    {
        public string? Modified_by { get; set; }
        public DateTime? Modified_date { get; set; }
    }
}
