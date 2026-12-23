using Microsoft.EntityFrameworkCore;
using Core.Response;
using Core.Domain;
using Dapper;
using Infrastructure.Base;
using System.Data;
using System.Text.Json.Nodes;

namespace Infrastructure
{
    /// <summary>Public stop search and stop page. Calls DBScript/stop_search.sql and stop_detail.sql.</summary>
    public class StopRepository : BaseRepository
    {
        public StopRepository(DBContext dbContext) : base(dbContext) { }

        public async Task<JsonNode> Search(string query, int limit)
        {
            DynamicParameters parameter = new();
            parameter.Add("_q", query, DbType.String);
            parameter.Add("_limit", limit, DbType.Int32);
            return await QueryJsonArray("SELECT stop_search(@_q, @_limit)", parameter);
        }

        public async Task<JsonNode?> Detail(int id)
        {
            DynamicParameters parameter = new();
            parameter.Add("_id", id, DbType.Int32);
            return await QueryJsonObject("SELECT stop_detail(@_id)", parameter);
        }
    
        #region Admin

        /// <summary>Admin list. Calls DBScript/stop_selectall.sql.</summary>
        public async Task<JsonNode> SelectAll(bool? isActive)
        {
            DynamicParameters parameter = new();
            parameter.Add("_is_active", isActive, DbType.Boolean);
            return await QueryJsonArray("SELECT stop_selectall(@_is_active)", parameter);
        }

        public async Task<Stop?> SelectOne(int id) => await dbContext.Stops.FirstOrDefaultAsync(x => x.Id == id);

        public async Task<List<short>> SelectModeIds(int stopId) =>
            await dbContext.StopModes.Where(x => x.Stop_id == stopId).Select(x => x.Transport_mode_id).ToListAsync();

        /// <summary>Adds the stop and its modes in one transaction.</summary>
        public async Task<int> Insert(Stop stop, IEnumerable<short> modeIds)
        {
            await using var transaction = await BeginTransaction();
            await dbContext.Stops.AddAsync(stop);
            int result = await dbContext.SaveChangesAsync();
            await ReplaceModes(stop.Id, modeIds);
            if (transaction != null) await transaction.CommitAsync();
            return result;
        }

        /// <summary>Updates the stop and replaces its modes in one transaction.</summary>
        public async Task<int> Update(Stop stop, IEnumerable<short> modeIds)
        {
            await using var transaction = await BeginTransaction();
            dbContext.Stops.Update(stop);
            int result = await dbContext.SaveChangesAsync();
            await ReplaceModes(stop.Id, modeIds);
            if (transaction != null) await transaction.CommitAsync();
            return result;
        }

        public async Task<int> Update(Stop stop)
        {
            dbContext.Stops.Update(stop);
            return await dbContext.SaveChangesAsync();
        }

        private async Task ReplaceModes(int stopId, IEnumerable<short> modeIds)
        {
            dbContext.StopModes.RemoveRange(dbContext.StopModes.Where(x => x.Stop_id == stopId));
            foreach (short modeId in modeIds.Distinct())
                await dbContext.StopModes.AddAsync(new StopMode { Stop_id = stopId, Transport_mode_id = modeId });
            await dbContext.SaveChangesAsync();
        }

        public async Task<int> Delete(Stop stop)
        {
            dbContext.Stops.Remove(stop);
            return await dbContext.SaveChangesAsync();
        }

        /// <summary>Active stops for dropdowns (name, plus stop code when there is one).</summary>
        public async Task<List<SelectListResponse>> SelectName() =>
            await dbContext.Stops
                .Where(x => x.Is_active)
                .OrderBy(x => x.Name)
                .Select(x => new SelectListResponse { id = x.Id, name = x.Stop_code == null ? x.Name : x.Name + " (" + x.Stop_code + ")" })
                .ToListAsync();

        #endregion Admin
    }
}
