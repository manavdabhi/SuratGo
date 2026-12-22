using Core.Domain;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata;
using Npgsql;

namespace Infrastructure.Base
{
    /// <summary>
    /// One context for everything: ASP.NET Identity tables (renamed to aspnet_* snake_case)
    /// plus every SuratGo table. Tables are created by DBScript/00_create_tables.sql, not by migrations.
    /// </summary>
    public class DBContext : IdentityDbContext<AspNetUsers, IdentityRole, string>
    {
        public DBContext(DbContextOptions<DBContext> options) : base(options) { }

        /// <summary>Same connection EF uses. Repositories run Dapper queries (PostgreSQL functions) on it.</summary>
        internal NpgsqlConnection Connection => (NpgsqlConnection)Database.GetDbConnection();

        public DbSet<RefreshToken> RefreshTokens { get; set; }

        // Reference data
        public DbSet<DataSource> DataSources { get; set; }
        public DbSet<TransportMode> TransportModes { get; set; }
        public DbSet<Operator> Operators { get; set; }
        public DbSet<DayType> DayTypes { get; set; }
        public DbSet<Area> Areas { get; set; }
        public DbSet<ServiceCategory> ServiceCategories { get; set; }

        // Transport data
        public DbSet<Stop> Stops { get; set; }
        public DbSet<StopMode> StopModes { get; set; }
        public DbSet<Route> Routes { get; set; }
        public DbSet<RouteStop> RouteStops { get; set; }
        public DbSet<RouteFrequency> RouteFrequencies { get; set; }
        public DbSet<FareRule> FareRules { get; set; }

        // Information
        public DbSet<CityService> CityServices { get; set; }
        public DbSet<Notice> Notices { get; set; }
        public DbSet<TransitMap> TransitMaps { get; set; }

        // User data
        public DbSet<FavouriteStop> FavouriteStops { get; set; }
        public DbSet<FavouriteRoute> FavouriteRoutes { get; set; }
        public DbSet<Feedback> Feedbacks { get; set; }

        protected override void OnModelCreating(ModelBuilder builder)
        {
            base.OnModelCreating(builder);

            #region ASP.NET Identity tables

            builder.Entity<AspNetUsers>(user =>
            {
                user.ToTable("aspnet_users");
                user.Property(field => field.Id).HasColumnName("id");
                user.Property(field => field.UserName).HasColumnName("username");
                user.Property(field => field.NormalizedUserName).HasColumnName("normalized_username");
                user.Property(field => field.Email).HasColumnName("email");
                user.Property(field => field.NormalizedEmail).HasColumnName("normalized_email");
                user.Property(field => field.EmailConfirmed).HasColumnName("email_confirmed");
                user.Property(field => field.PasswordHash).HasColumnName("password");
                user.Property(field => field.SecurityStamp).HasColumnName("security_stamp");
                user.Property(field => field.ConcurrencyStamp).HasColumnName("concurrency_stamp");
                user.Property(field => field.PhoneNumber).HasColumnName("phone");
                user.Property(field => field.PhoneNumberConfirmed).HasColumnName("phone_confirmed");
                user.Property(field => field.TwoFactorEnabled).HasColumnName("two_factor_enabled");
                user.Property(field => field.LockoutEnd).HasColumnName("lockout_end");
                user.Property(field => field.LockoutEnabled).HasColumnName("lockout_enabled");
                user.Property(field => field.AccessFailedCount).HasColumnName("access_failed_count");
                user.Property(field => field.Name).HasColumnName("name");
                user.Property(field => field.Is_active).HasColumnName("is_active");
                user.Property(field => field.Created_date).HasColumnName("created_date");
                user.Property(field => field.Modified_date).HasColumnName("modified_date");
                user.Property(field => field.Last_login_date).HasColumnName("last_login_date");

                // user_id is filled by the database and must never be sent in an INSERT or UPDATE.
                user.Property(field => field.User_id).HasColumnName("user_id").ValueGeneratedOnAdd();
                user.Property(field => field.User_id).Metadata.SetBeforeSaveBehavior(PropertySaveBehavior.Ignore);
                user.Property(field => field.User_id).Metadata.SetAfterSaveBehavior(PropertySaveBehavior.Ignore);
            });

            builder.Entity<IdentityRole>(role =>
            {
                role.ToTable("aspnet_roles");
                role.Property(field => field.Id).HasColumnName("id");
                role.Property(field => field.Name).HasColumnName("name");
                role.Property(field => field.NormalizedName).HasColumnName("normalized_name");
                role.Property(field => field.ConcurrencyStamp).HasColumnName("concurrency_stamp");
            });

            builder.Entity<IdentityUserRole<string>>(userRole =>
            {
                userRole.ToTable("aspnet_user_roles");
                userRole.Property(field => field.UserId).HasColumnName("user_id");
                userRole.Property(field => field.RoleId).HasColumnName("role_id");
            });

            builder.Entity<IdentityUserClaim<string>>(claim =>
            {
                claim.ToTable("aspnet_user_claims");
                claim.Property(field => field.Id).HasColumnName("id");
                claim.Property(field => field.UserId).HasColumnName("user_id");
                claim.Property(field => field.ClaimType).HasColumnName("claim_type");
                claim.Property(field => field.ClaimValue).HasColumnName("claim_value");
            });

            builder.Entity<IdentityUserLogin<string>>(login =>
            {
                login.ToTable("aspnet_user_logins");
                login.Property(field => field.LoginProvider).HasColumnName("login_provider");
                login.Property(field => field.ProviderKey).HasColumnName("provider_key");
                login.Property(field => field.ProviderDisplayName).HasColumnName("provider_display_name");
                login.Property(field => field.UserId).HasColumnName("user_id");
            });

            builder.Entity<IdentityUserToken<string>>(token =>
            {
                token.ToTable("aspnet_user_tokens");
                token.Property(field => field.UserId).HasColumnName("user_id");
                token.Property(field => field.LoginProvider).HasColumnName("login_provider");
                token.Property(field => field.Name).HasColumnName("name");
                token.Property(field => field.Value).HasColumnName("value");
            });

            builder.Entity<IdentityRoleClaim<string>>(claim =>
            {
                claim.ToTable("aspnet_role_claims");
                claim.Property(field => field.Id).HasColumnName("id");
                claim.Property(field => field.RoleId).HasColumnName("role_id");
                claim.Property(field => field.ClaimType).HasColumnName("claim_type");
                claim.Property(field => field.ClaimValue).HasColumnName("claim_value");
            });

            #endregion ASP.NET Identity tables

            builder.Entity<StopMode>().HasKey(stopMode => new { stopMode.Stop_id, stopMode.Transport_mode_id });
        }
    }
}
