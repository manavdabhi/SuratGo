using Core.Domain;
using Core.Enumeration;
using Infrastructure;

namespace Api.Provider
{
    /// <summary>
    /// Creates the first Admin user on startup when none exists, from the "SeedAdmin" settings
    /// (keep them in User Secrets). Identity has to hash the password, so this can't be plain SQL.
    /// </summary>
    public static class AdminSeeder
    {
        public static async Task SeedAsync(IServiceProvider services, IConfiguration configuration, ILogger logger)
        {
            string? email = configuration["SeedAdmin:Email"];
            string? password = configuration["SeedAdmin:Password"];
            if (string.IsNullOrWhiteSpace(email) || string.IsNullOrWhiteSpace(password))
                return;

            try
            {
                using IServiceScope scope = services.CreateScope();
                UserRepository repoUser = scope.ServiceProvider.GetRequiredService<UserRepository>();

                string adminRole = RoleType.Admin.ToString();
                if (await repoUser.AnyInRole(adminRole))
                    return;

                AspNetUsers admin = new()
                {
                    Name = configuration["SeedAdmin:Name"] ?? "SuratGo Admin",
                    UserName = email,
                    Email = email,
                    Is_active = true,
                    Created_date = DateTime.Now
                };

                var result = await repoUser.InsertUser(admin, password, adminRole);
                if (result.Succeeded)
                    logger.LogInformation("Seeded first Admin user {Email}.", email);
                else
                    logger.LogWarning("Could not seed Admin user: {Errors}", string.Join(", ", result.Errors.Select(e => e.Description)));
            }
            catch (Exception ex)
            {
                // Usually the database isn't created yet. The API still starts.
                logger.LogWarning(ex, "Admin seeding skipped. Is the database created and the connection string set?");
            }
        }
    }
}
