using Core.Domain;
using Infrastructure.Base;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace Infrastructure
{
    /// <summary>Users and roles, through ASP.NET Identity's UserManager.</summary>
    public class UserRepository : BaseRepository
    {
        private readonly UserManager<AspNetUsers> userManager;

        public UserRepository(UserManager<AspNetUsers> userManager, DBContext dbContext) : base(dbContext)
        {
            this.userManager = userManager;
        }

        public async Task<AspNetUsers?> SelectOne(string id) =>
            await userManager.FindByIdAsync(id);

        public async Task<AspNetUsers?> SelectByEmail(string email) =>
            await userManager.FindByEmailAsync(email);

        public async Task<bool> AnyInRole(string role) =>
            (await userManager.GetUsersInRoleAsync(role)).Count > 0;

        public async Task<bool> CheckPassword(AspNetUsers user, string password) =>
            await userManager.CheckPasswordAsync(user, password);

        public async Task<IList<string>> SelectUserRole(AspNetUsers user) =>
            await userManager.GetRolesAsync(user);

        /// <summary>Creates the user (password is hashed by Identity) and adds the role, in one transaction.</summary>
        public async Task<IdentityResult> InsertUser(AspNetUsers user, string password, string role)
        {
            await using var transaction = await dbContext.Database.BeginTransactionAsync();

            IdentityResult result = await userManager.CreateAsync(user, password);
            if (!result.Succeeded)
                return result;

            result = await userManager.AddToRoleAsync(user, role);
            if (!result.Succeeded)
                return result;

            await transaction.CommitAsync();
            return result;
        }

        public async Task<IdentityResult> Update(AspNetUsers user) =>
            await userManager.UpdateAsync(user);

        public async Task<bool> EmailExists(string email) =>
            await dbContext.Users.AnyAsync(user => user.NormalizedEmail == email.ToUpperInvariant());
    }
}
