using System.ComponentModel.DataAnnotations.Schema;

namespace Core.Domain
{
    [Table("notice")]
    public class Notice
    {
        [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
        [Column("id")]
        public int Id { get; set; }

        [Column("title")]
        public string Title { get; set; } = string.Empty;

        [Column("message")]
        public string Message { get; set; } = string.Empty;

        /// <summary>Diversion, Delay, Cancellation or General (see Enumeration.NoticeType).</summary>
        [Column("notice_type")]
        public string Notice_type { get; set; } = string.Empty;

        [Column("route_id")]
        public int? Route_id { get; set; }

        [Column("stop_id")]
        public int? Stop_id { get; set; }

        [Column("starts_at")]
        public DateTime Starts_at { get; set; }

        [Column("ends_at")]
        public DateTime? Ends_at { get; set; }

        [Column("is_active")]
        public bool Is_active { get; set; }

        [Column("created_by_user_id")]
        public string? Created_by_user_id { get; set; }

        [DatabaseGenerated(DatabaseGeneratedOption.Computed)]
        [Column("created_at")]
        public DateTime Created_at { get; set; }

        [Column("modified_by")]
        public string? Modified_by { get; set; }

        [Column("modified_date")]
        public DateTime? Modified_date { get; set; }
    }
}
