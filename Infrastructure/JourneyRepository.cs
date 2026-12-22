using Dapper;
using Infrastructure.Base;
using System.Data;
using System.Text.Json.Nodes;

namespace Infrastructure
{
    /// <summary>Direct A to B search. Calls DBScript/journey_search.sql.</summary>
    public class JourneyRepository : BaseRepository
    {
        public JourneyRepository(DBContext dbContext) : base(dbContext) { }

        /// <param name="afterMinutes">Minutes after midnight to find the next bus from; null = from the first bus.</param>
        public async Task<JsonNode?> Search(int fromStopId, int toStopId, DateTime date, int? afterMinutes)
        {
            DynamicParameters parameter = new();
            parameter.Add("_from_stop_id", fromStopId, DbType.Int32);
            parameter.Add("_to_stop_id", toStopId, DbType.Int32);
            parameter.Add("_date", date.Date, DbType.Date);
            parameter.Add("_after_min", afterMinutes, DbType.Int32);
            return await QueryJsonObject("SELECT journey_search(@_from_stop_id, @_to_stop_id, @_date, @_after_min)", parameter);
        }
    }
}
