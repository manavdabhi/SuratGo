using System.ComponentModel.DataAnnotations.Schema;

namespace Core.Domain
{
    [Table("refresh_token")]
    public class RefreshToken
    {
        [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
        [Column("id")]
        public int Id { get; set; }

        [Column("aspnet_users_id")]
        public string Aspnet_users_id { get; set; } = string.Empty;

        [Column("token")]
        public string Token { get; set; } = string.Empty;

        [Column("expires")]
        public DateTime Expires { get; set; }

        [Column("created_date")]
        public DateTime Created_date { get; set; }

        [Column("created_by_ip")]
        public string? Created_by_ip { get; set; }

        [Column("revoked")]
        public DateTime? Revoked { get; set; }

        [Column("revoked_by_ip")]
        public string? Revoked_by_ip { get; set; }

        [Column("replaced_by_token")]
        public string? Replaced_by_token { get; set; }

        [NotMapped]
        public bool Is_expired => DateTime.UtcNow >= Expires.ToUniversalTime();

        [NotMapped]
        public bool Is_revoked => Revoked != null;

        [NotMapped]
        public bool Is_active => !Is_revoked && !Is_expired;
    }
}
