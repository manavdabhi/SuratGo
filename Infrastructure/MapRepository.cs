using Dapper;
using Infrastructure.Base;
using System.Text.Json.Nodes;

namespace Infrastructure
{
    /// <summary>Transit map data. Calls DBScript/map_data.sql.</summary>
    public class MapRepository : BaseRepository
    {
        public MapRepository(DBContext dbContext) : base(dbContext) { }

        public async Task<JsonNode?> Data() =>
            await QueryJsonObject("SELECT map_data()", new DynamicParameters());
    }
}
