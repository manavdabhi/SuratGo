namespace Core.Response
{
    public class LoginResponse
    {
        public string Id { get; set; } = string.Empty;
        public int User_id { get; set; }
        public string Name { get; set; } = string.Empty;
        public string Email { get; set; } = string.Empty;
        public string? Phone { get; set; }
        public List<string> Role { get; set; } = new();

        public string Token { get; set; } = string.Empty;
        public DateTime Expiry { get; set; }

        public string RefreshToken { get; set; } = string.Empty;
        public DateTime RefreshTokenExpiresAt { get; set; }
    }
}
