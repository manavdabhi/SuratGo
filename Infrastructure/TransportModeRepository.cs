using Core.Domain;
using Core.Response;
using Dapper;
using Infrastructure.Base;
using Microsoft.EntityFrameworkCore;
using System.Text.Json.Nodes;

namespace Infrastructure
{
    public class TransportModeRepository : BaseRepository
    {
        public TransportModeRepository(DBContext dbContext) : base(dbContext) { }

        public async Task<int> Insert(TransportMode transportMode)
        {
            await dbContext.TransportModes.AddAsync(transportMode);
            return await dbContext.SaveChangesAsync();
        }

        public async Task<int> Update(TransportMode transportMode)
        {
            dbContext.TransportModes.Update(transportMode);
            return await dbContext.SaveChangesAsync();
        }

        public async Task<int> Delete(TransportMode transportMode)
        {
            dbContext.TransportModes.Remove(transportMode);
            return await dbContext.SaveChangesAsync();
        }

        /// <summary>List for the admin table. Calls DBScript/transport_mode_selectall.sql.</summary>
        public async Task<JsonNode> SelectAll(short? id, bool? isActive)
        {
            DynamicParameters parameter = new();
            parameter.Add("_id", id);
            parameter.Add("_is_active", isActive);
            string? response = await connection.QueryFirstOrDefaultAsync<string>(
                "SELECT transport_mode_selectall(@_id, @_is_active)", parameter);
            return ToJsonArray(response);
        }

        public async Task<TransportMode?> SelectOne(short id) =>
            await dbContext.TransportModes.FirstOrDefaultAsync(x => x.Id == id);

        /// <summary>Active modes for dropdowns.</summary>
        public async Task<List<SelectListResponse>> SelectName() =>
            await dbContext.TransportModes
                .Where(mode => mode.Is_active)
                .OrderBy(mode => mode.Name)
                .Select(mode => new SelectListResponse { id = mode.Id, name = mode.Name })
                .ToListAsync();
    }
}
