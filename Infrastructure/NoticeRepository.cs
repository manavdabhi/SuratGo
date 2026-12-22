using Microsoft.EntityFrameworkCore;
using Core.Domain;
using Dapper;
using Infrastructure.Base;
using System.Data;
using System.Text.Json.Nodes;

namespace Infrastructure
{
    /// <summary>Notices shown on the public site. Calls DBScript/notice_active.sql.</summary>
    public class NoticeRepository : BaseRepository
    {
        public NoticeRepository(DBContext dbContext) : base(dbContext) { }

        public async Task<JsonNode> Active(int limit)
        {
            DynamicParameters parameter = new();
            parameter.Add("_limit", limit, DbType.Int32);
            return await QueryJsonArray("SELECT notice_active(@_limit)", parameter);
        }
    
        #region Admin

        /// <summary>Admin list. Calls DBScript/notice_selectall.sql.</summary>
        public async Task<JsonNode> SelectAll() =>
            await QueryJsonArray("SELECT notice_selectall()", new DynamicParameters());

        public async Task<Notice?> SelectOne(int id) => await dbContext.Notices.FirstOrDefaultAsync(x => x.Id == id);

        public async Task<int> Insert(Notice notice)
        {
            await dbContext.Notices.AddAsync(notice);
            return await dbContext.SaveChangesAsync();
        }

        public async Task<int> Update(Notice notice)
        {
            dbContext.Notices.Update(notice);
            return await dbContext.SaveChangesAsync();
        }

        public async Task<int> Delete(Notice notice)
        {
            dbContext.Notices.Remove(notice);
            return await dbContext.SaveChangesAsync();
        }

        #endregion Admin
    }
}
