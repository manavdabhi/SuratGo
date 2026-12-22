namespace Core
{
    /// <summary>Bound from the "JWT" section of API settings. Keep Secret in User Secrets, never in appsettings.json.</summary>
    public class JwtSettings
    {
        public string Secret { get; set; } = string.Empty;
        public string Issuer { get; set; } = string.Empty;
        public string Audience { get; set; } = string.Empty;

        /// <summary>Minutes an access token is valid.</summary>
        public int AccessTokenExpirationMinutes { get; set; } = 60;

        /// <summary>Days a refresh token is valid.</summary>
        public int RefreshTokenExpirationDays { get; set; } = 7;
    }
}
