using Core.Domain;
using Dapper;
using Infrastructure.Base;
using Microsoft.EntityFrameworkCore;
using System.Data;
using System.Text.Json.Nodes;

namespace Infrastructure
{
    /// <summary>Route timetable rows (bus every N minutes between two times).</summary>
    public class RouteFrequencyRepository : BaseRepository
    {
        public RouteFrequencyRepository(DBContext dbContext) : base(dbContext) { }

        /// <summary>Admin list. Calls DBScript/route_frequency_selectall.sql.</summary>
        public async Task<JsonNode> SelectAll(int? routeId)
        {
            DynamicParameters parameter = new();
            parameter.Add("_route_id", routeId, DbType.Int32);
            return await QueryJsonArray("SELECT route_frequency_selectall(@_route_id)", parameter);
        }

        public async Task<RouteFrequency?> SelectOne(int id) => await dbContext.RouteFrequencies.FirstOrDefaultAsync(x => x.Id == id);

        public async Task<int> Insert(IEnumerable<RouteFrequency> rows)
        {
            await dbContext.RouteFrequencies.AddRangeAsync(rows);
            return await dbContext.SaveChangesAsync();
        }

        public async Task<int> Update(RouteFrequency row)
        {
            dbContext.RouteFrequencies.Update(row);
            return await dbContext.SaveChangesAsync();
        }

        public async Task<int> Delete(RouteFrequency row)
        {
            dbContext.RouteFrequencies.Remove(row);
            return await dbContext.SaveChangesAsync();
        }

        /// <summary>True when another row for the same route, day and direction overlaps this time window.</summary>
        public async Task<bool> Overlaps(RouteFrequency row) =>
            await dbContext.RouteFrequencies.AnyAsync(x =>
                x.Id != row.Id
                && x.Route_id == row.Route_id
                && x.Day_type_id == row.Day_type_id
                && x.Direction == row.Direction
                && x.Window_start < row.Window_end && row.Window_start < x.Window_end);
    }
}
