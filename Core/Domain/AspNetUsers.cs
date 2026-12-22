using Microsoft.AspNetCore.Identity;
using System.ComponentModel.DataAnnotations.Schema;

namespace Core.Domain
{
    /// <summary>
    /// Login user (table aspnet_users). Replaces app_user from the project definition.
    /// Roles (Admin, User) live in aspnet_roles / aspnet_user_roles.
    /// </summary>
    public class AspNetUsers : IdentityUser
    {
        [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
        public int User_id { get; set; }
        public string Name { get; set; } = string.Empty;
        public bool Is_active { get; set; } = true;
        public DateTime Created_date { get; set; }
        public DateTime? Modified_date { get; set; }
        public DateTime? Last_login_date { get; set; }
    }
}
