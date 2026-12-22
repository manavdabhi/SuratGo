using Core.Response;
using Infrastructure.Base;
using Microsoft.EntityFrameworkCore;

namespace Infrastructure
{
    public class DayTypeRepository : BaseRepository
    {
        public DayTypeRepository(DBContext dbContext) : base(dbContext) { }

        /// <summary>Active day types for dropdowns, in id order (Weekday, Saturday, Sunday and Holiday).</summary>
        public async Task<List<SelectListResponse>> SelectName() =>
            await dbContext.DayTypes
                .Where(dayType => dayType.Is_active)
                .OrderBy(dayType => dayType.Id)
                .Select(dayType => new SelectListResponse { id = dayType.Id, name = dayType.Name })
                .ToListAsync();
    }
}
