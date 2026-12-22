using System.ComponentModel.DataAnnotations.Schema;

namespace Core.Domain
{
    /// <summary>Which transport modes serve a stop. Composite key (stop_id, transport_mode_id).</summary>
    [Table("stop_mode")]
    public class StopMode
    {
        [Column("stop_id")]
        public int Stop_id { get; set; }

        [Column("transport_mode_id")]
        public short Transport_mode_id { get; set; }
    }
}
