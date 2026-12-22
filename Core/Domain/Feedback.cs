using System.ComponentModel.DataAnnotations.Schema;

namespace Core.Domain
{
    [Table("feedback")]
    public class Feedback
    {
        [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
        [Column("id")]
        public int Id { get; set; }

        /// <summary>Empty when a visitor (not logged in) sends feedback.</summary>
        [Column("user_id")]
        public string? User_id { get; set; }

        /// <summary>WrongTiming, WrongStop, WrongFare, Suggestion or Other (see Enumeration.FeedbackType).</summary>
        [Column("feedback_type")]
        public string Feedback_type { get; set; } = string.Empty;

        [Column("route_id")]
        public int? Route_id { get; set; }

        [Column("stop_id")]
        public int? Stop_id { get; set; }

        [Column("message")]
        public string Message { get; set; } = string.Empty;

        /// <summary>New, InProgress, Resolved or Rejected (see Enumeration.FeedbackStatus).</summary>
        [Column("status")]
        public string Status { get; set; } = "New";

        [DatabaseGenerated(DatabaseGeneratedOption.Computed)]
        [Column("created_at")]
        public DateTime Created_at { get; set; }

        [Column("resolved_at")]
        public DateTime? Resolved_at { get; set; }

        [Column("modified_by")]
        public string? Modified_by { get; set; }

        [Column("modified_date")]
        public DateTime? Modified_date { get; set; }
    }
}
