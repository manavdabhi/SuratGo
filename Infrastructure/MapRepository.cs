using Core.Domain;
using Dapper;
using Infrastructure.Base;
using Microsoft.EntityFrameworkCore;
using System.Data;
using System.Text.Json.Nodes;

namespace Infrastructure
{
    /// <summary>Stop positions, saved versions of the transit map, and names in other languages.</summary>
    public class MapRepository : BaseRepository
    {
        public MapRepository(DBContext dbContext) : base(dbContext) { }

        /// <summary>Calls DBScript/map_data.sql.</summary>
        public async Task<JsonNode?> Data() =>
            await QueryJsonObject("SELECT map_data()", new DynamicParameters());

        /// <summary>Calls DBScript/language_names.sql.</summary>
        public async Task<JsonNode?> LanguageNames(string lang)
        {
            DynamicParameters parameter = new();
            parameter.Add("_lang", lang, DbType.String);
            return await QueryJsonObject("SELECT language_names(@_lang)", parameter);
        }

        #region Transit map versions

        /// <summary>The version on the website, or null when the map was never edited.</summary>
        public async Task<TransitMap?> Current() => await dbContext.TransitMaps.AsNoTracking().OrderByDescending(x => x.Id).FirstOrDefaultAsync();

        public async Task<TransitMap?> SelectOne(int id) => await dbContext.TransitMaps.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id);

        /// <summary>The last versions, newest first, without the map data.</summary>
        public async Task<object> History(int limit) =>
            await dbContext.TransitMaps.AsNoTracking().OrderByDescending(x => x.Id).Take(limit)
                .Select(x => new { x.Id, x.Note, x.Modified_by, x.Modified_date }).ToListAsync();

        public async Task<int> Insert(TransitMap map)
        {
            await dbContext.TransitMaps.AddAsync(map);
            return await dbContext.SaveChangesAsync();
        }

        #endregion Transit map versions
    }
}
