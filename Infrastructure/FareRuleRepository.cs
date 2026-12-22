using Microsoft.EntityFrameworkCore;
using Core.Domain;
using Dapper;
using Infrastructure.Base;
using System.Data;
using System.Text.Json.Nodes;

namespace Infrastructure
{
    /// <summary>Fare slabs for the public Fare page. Calls DBScript/fare_rule_list.sql.</summary>
    public class FareRuleRepository : BaseRepository
    {
        public FareRuleRepository(DBContext dbContext) : base(dbContext) { }

        public async Task<JsonNode> List(DateTime date)
        {
            DynamicParameters parameter = new();
            parameter.Add("_date", date.Date, DbType.Date);
            return await QueryJsonArray("SELECT fare_rule_list(@_date)", parameter);
        }
    
        #region Admin

        /// <summary>Admin list. Calls DBScript/fare_rule_selectall.sql.</summary>
        public async Task<JsonNode> SelectAll() =>
            await QueryJsonArray("SELECT fare_rule_selectall()", new DynamicParameters());

        public async Task<FareRule?> SelectOne(int id) => await dbContext.FareRules.FirstOrDefaultAsync(x => x.Id == id);

        public async Task<int> Insert(FareRule fareRule)
        {
            await dbContext.FareRules.AddAsync(fareRule);
            return await dbContext.SaveChangesAsync();
        }

        public async Task<int> Update(FareRule fareRule)
        {
            dbContext.FareRules.Update(fareRule);
            return await dbContext.SaveChangesAsync();
        }

        public async Task<int> Delete(FareRule fareRule)
        {
            dbContext.FareRules.Remove(fareRule);
            return await dbContext.SaveChangesAsync();
        }

        /// <summary>True when another slab of the same mode and route covers part of the same km range on overlapping dates.</summary>
        public async Task<bool> Overlaps(FareRule rule) =>
            await dbContext.FareRules.AnyAsync(x =>
                x.Id != rule.Id
                && x.Transport_mode_id == rule.Transport_mode_id
                && x.Route_id == rule.Route_id
                && x.From_km < rule.To_km && rule.From_km < x.To_km
                && (x.Effective_to == null || x.Effective_to >= rule.Effective_from)
                && (rule.Effective_to == null || rule.Effective_to >= x.Effective_from));

        #endregion Admin
    }
}
