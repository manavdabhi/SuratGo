using Core;
using Core.Domain;
using Core.Response;
using Infrastructure.Base;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;

namespace Infrastructure
{
    /// <summary>Creates, refreshes and revokes JWT access tokens and refresh tokens (same flow as Mulyankan).</summary>
    public class TokenRepository
    {
        private readonly UserManager<AspNetUsers> userManager;
        private readonly DBContext dbContext;
        private readonly JwtSettings jwtSettings;

        public TokenRepository(UserManager<AspNetUsers> userManager, DBContext dbContext, IOptions<JwtSettings> jwtOptions)
        {
            this.userManager = userManager;
            this.dbContext = dbContext;
            jwtSettings = jwtOptions.Value;
        }

        public async Task<LoginResponse> GenerateTokensAsync(AspNetUsers user, string ipAddress)
        {
            List<string> roles = (await userManager.GetRolesAsync(user)).ToList();

            var accessToken = GenerateJwtToken(user, roles);
            RefreshToken refreshToken = GenerateRefreshToken(user.Id, ipAddress);

            dbContext.RefreshTokens.Add(refreshToken);
            await RemoveOldRefreshTokens(user.Id);
            await dbContext.SaveChangesAsync();

            return BuildResponse(user, roles, accessToken, refreshToken);
        }

        public async Task<LoginResponse?> RefreshTokenAsync(string token, string ipAddress)
        {
            RefreshToken? refreshToken = await dbContext.RefreshTokens.FirstOrDefaultAsync(t => t.Token == token);
            if (refreshToken == null || !refreshToken.Is_active)
                return null;

            AspNetUsers? user = await userManager.FindByIdAsync(refreshToken.Aspnet_users_id);
            if (user == null || !user.Is_active)
                return null;

            List<string> roles = (await userManager.GetRolesAsync(user)).ToList();
            var accessToken = GenerateJwtToken(user, roles);
            RefreshToken newRefreshToken = GenerateRefreshToken(user.Id, ipAddress);

            // Rotate: the old refresh token can't be used again.
            refreshToken.Revoked = DateTime.UtcNow;
            refreshToken.Revoked_by_ip = ipAddress;
            refreshToken.Replaced_by_token = newRefreshToken.Token;

            dbContext.RefreshTokens.Add(newRefreshToken);
            await RemoveOldRefreshTokens(user.Id);
            await dbContext.SaveChangesAsync();

            return BuildResponse(user, roles, accessToken, newRefreshToken);
        }

        public async Task<bool> RevokeTokenAsync(string token, string ipAddress)
        {
            RefreshToken? refreshToken = await dbContext.RefreshTokens.FirstOrDefaultAsync(t => t.Token == token);
            if (refreshToken == null || !refreshToken.Is_active)
                return false;

            refreshToken.Revoked = DateTime.UtcNow;
            refreshToken.Revoked_by_ip = ipAddress;
            await dbContext.SaveChangesAsync();
            return true;
        }

        #region Helpers

        private static LoginResponse BuildResponse(AspNetUsers user, List<string> roles,
            (string Token, DateTime Expires) accessToken, RefreshToken refreshToken) => new()
            {
                Id = user.Id,
                User_id = user.User_id,
                Name = user.Name,
                Email = user.Email ?? string.Empty,
                Phone = user.PhoneNumber,
                Role = roles,
                Token = accessToken.Token,
                Expiry = accessToken.Expires,
                RefreshToken = refreshToken.Token,
                RefreshTokenExpiresAt = refreshToken.Expires
            };

        private (string Token, DateTime Expires) GenerateJwtToken(AspNetUsers user, List<string> roles)
        {
            List<Claim> claims = new()
            {
                new Claim(JwtRegisteredClaimNames.Sub, user.Id),
                new Claim(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString()),
                new Claim("Id", user.Id),
                new Claim("UserId", user.User_id.ToString()),
                new Claim("Name", user.Name)
            };
            claims.AddRange(roles.Select(role => new Claim(ClaimTypes.Role, role)));

            DateTime expires = DateTime.UtcNow.AddMinutes(jwtSettings.AccessTokenExpirationMinutes);

            SecurityTokenDescriptor descriptor = new()
            {
                Subject = new ClaimsIdentity(claims),
                Expires = expires,
                Issuer = jwtSettings.Issuer,
                Audience = jwtSettings.Audience,
                SigningCredentials = new SigningCredentials(
                    new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtSettings.Secret)),
                    SecurityAlgorithms.HmacSha256Signature)
            };

            JwtSecurityTokenHandler handler = new();
            return (handler.WriteToken(handler.CreateToken(descriptor)), expires);
        }

        private RefreshToken GenerateRefreshToken(string userId, string ipAddress) => new()
        {
            Aspnet_users_id = userId,
            Token = Convert.ToBase64String(RandomNumberGenerator.GetBytes(64)),
            Expires = DateTime.UtcNow.AddDays(jwtSettings.RefreshTokenExpirationDays),
            Created_date = DateTime.UtcNow,
            Created_by_ip = ipAddress
        };

        /// <summary>Deletes this user's revoked or expired refresh tokens older than the refresh lifetime.</summary>
        private async Task RemoveOldRefreshTokens(string userId)
        {
            DateTime now = DateTime.UtcNow;
            DateTime cutoff = now.AddDays(-jwtSettings.RefreshTokenExpirationDays);

            List<RefreshToken> oldTokens = await dbContext.RefreshTokens
                .Where(t => t.Aspnet_users_id == userId
                            && (t.Revoked != null || t.Expires <= now)
                            && t.Created_date <= cutoff)
                .ToListAsync();

            dbContext.RefreshTokens.RemoveRange(oldTokens);
        }

        #endregion Helpers
    }
}
