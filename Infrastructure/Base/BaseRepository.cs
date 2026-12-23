using Dapper;
using Microsoft.EntityFrameworkCore.Storage;
using Npgsql;
using System.Text.Json.Nodes;

namespace Infrastructure.Base
{
    /// <summary>
    /// Every repository gets the EF context (for insert/update/delete) and the raw
    /// Npgsql connection (for Dapper calls to the PostgreSQL functions in DBScript).
    /// </summary>
    public class BaseRepository : IDisposable
    {
        protected readonly DBContext dbContext;
        protected readonly NpgsqlConnection connection;

        public BaseRepository(DBContext dbContext)
        {
            this.dbContext = dbContext;
            connection = dbContext.Connection;
        }

        /// <summary>Starts a transaction, or returns null when the caller (an import) already has one open.</summary>
        protected async Task<IDbContextTransaction?> BeginTransaction() =>
            dbContext.Database.CurrentTransaction == null ? await dbContext.Database.BeginTransactionAsync() : null;

        public void Dispose() { GC.SuppressFinalize(this); }

        /// <summary>PostgreSQL functions return JSON text (or NULL when no rows). Always give back a JSON array.</summary>
        protected static JsonNode ToJsonArray(string? result) =>
            string.IsNullOrWhiteSpace(result) ? new JsonArray() : JsonNode.Parse(result) ?? new JsonArray();

        /// <summary>Runs a "SELECT some_function(...)" that returns a jsonb array. Never null.</summary>
        protected async Task<JsonNode> QueryJsonArray(string sql, DynamicParameters parameters) =>
            ToJsonArray(await connection.QueryFirstOrDefaultAsync<string>(sql, parameters));

        /// <summary>Runs a "SELECT some_function(...)" that returns one jsonb object, or null when nothing was found.</summary>
        protected async Task<JsonNode?> QueryJsonObject(string sql, DynamicParameters parameters)
        {
            string? result = await connection.QueryFirstOrDefaultAsync<string>(sql, parameters);
            return string.IsNullOrWhiteSpace(result) ? null : JsonNode.Parse(result);
        }
    }
}
