using Core.Domain;
using Infrastructure.Base;
using Microsoft.EntityFrameworkCore;

namespace Infrastructure
{
    public class FeedbackRepository : BaseRepository
    {
        public FeedbackRepository(DBContext dbContext) : base(dbContext) { }

        public async Task<int> Insert(Feedback feedback)
        {
            await dbContext.Feedbacks.AddAsync(feedback);
            return await dbContext.SaveChangesAsync();
        }

        public async Task<bool> RouteExists(int id) => await dbContext.Routes.AnyAsync(route => route.Id == id);

        public async Task<bool> StopExists(int id) => await dbContext.Stops.AnyAsync(stop => stop.Id == id);
    }
}
