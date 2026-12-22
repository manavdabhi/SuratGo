using Core.Response;
using Dapper;
using Infrastructure.Base;
using Microsoft.EntityFrameworkCore;
using System.Text.Json.Nodes;

namespace Infrastructure
{
    /// <summary>Small lists for admin dropdowns, and the dashboard numbers.</summary>
    public class LookupRepository : BaseRepository
    {
        public LookupRepository(DBContext dbContext) : base(dbContext) { }

        public async Task<List<SelectListResponse>> Operators() =>
            await dbContext.Operators.Where(x => x.Is_active).OrderBy(x => x.Name)
                .Select(x => new SelectListResponse { id = x.Id, name = x.Name }).ToListAsync();

        public async Task<List<SelectListResponse>> Areas() =>
            await dbContext.Areas.Where(x => x.Is_active).OrderBy(x => x.Name)
                .Select(x => new SelectListResponse { id = x.Id, name = x.Name }).ToListAsync();

        public async Task<List<SelectListResponse>> DataSources() =>
            await dbContext.DataSources.Where(x => x.Is_active).OrderBy(x => x.Name)
                .Select(x => new SelectListResponse { id = x.Id, name = x.Name }).ToListAsync();

        public async Task<bool> OperatorExists(int id) => await dbContext.Operators.AnyAsync(x => x.Id == id);
        public async Task<bool> TransportModeExists(short id) => await dbContext.TransportModes.AnyAsync(x => x.Id == id);
        public async Task<bool> DayTypeExists(short id) => await dbContext.DayTypes.AnyAsync(x => x.Id == id);
        public async Task<bool> RouteExists(int id) => await dbContext.Routes.AnyAsync(x => x.Id == id);
        public async Task<bool> StopExists(int id) => await dbContext.Stops.AnyAsync(x => x.Id == id);
        public async Task<bool> AreaExists(int id) => await dbContext.Areas.AnyAsync(x => x.Id == id);
        public async Task<bool> DataSourceExists(int id) => await dbContext.DataSources.AnyAsync(x => x.Id == id);

        /// <summary>Calls DBScript/dashboard_counts.sql.</summary>
        public async Task<JsonNode?> DashboardCounts() =>
            await QueryJsonObject("SELECT dashboard_counts()", new DynamicParameters());
    }
}
