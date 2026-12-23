using Microsoft.EntityFrameworkCore;
using Core.Response;
using Core.Request;
using Core.Domain;
using Dapper;
using Infrastructure.Base;
using System.Data;
using System.Text.Json.Nodes;

namespace Infrastructure
{
    /// <summary>Public route list and route page. Calls DBScript/route_list.sql and route_detail.sql.</summary>
    public class RouteRepository : BaseRepository
    {
        public RouteRepository(DBContext dbContext) : base(dbContext) { }

        public async Task<JsonNode> List(short? transportModeId, string? query)
        {
            DynamicParameters parameter = new();
            parameter.Add("_transport_mode_id", transportModeId, DbType.Int16);
            parameter.Add("_q", query, DbType.String);
            return await QueryJsonArray("SELECT route_list(@_transport_mode_id, @_q)", parameter);
        }

        public async Task<JsonNode?> Detail(int id)
        {
            DynamicParameters parameter = new();
            parameter.Add("_id", id, DbType.Int32);
            return await QueryJsonObject("SELECT route_detail(@_id)", parameter);
        }
    
        #region Admin

        /// <summary>Admin list. Calls DBScript/route_selectall.sql.</summary>
        public async Task<JsonNode> SelectAll(bool? isActive)
        {
            DynamicParameters parameter = new();
            parameter.Add("_is_active", isActive, DbType.Boolean);
            return await QueryJsonArray("SELECT route_selectall(@_is_active)", parameter);
        }

        public async Task<Route?> SelectOne(int id) => await dbContext.Routes.FirstOrDefaultAsync(x => x.Id == id);

        public async Task<int> Insert(Route route)
        {
            await dbContext.Routes.AddAsync(route);
            return await dbContext.SaveChangesAsync();
        }

        public async Task<int> Update(Route route)
        {
            dbContext.Routes.Update(route);
            return await dbContext.SaveChangesAsync();
        }

        public async Task<int> Delete(Route route)
        {
            dbContext.Routes.Remove(route);
            return await dbContext.SaveChangesAsync();
        }

        public async Task<List<SelectListResponse>> SelectName() =>
            await dbContext.Routes
                .Where(x => x.Is_active)
                .Join(dbContext.TransportModes, r => r.Transport_mode_id, m => m.Id, (r, m) => new { r, m })
                .OrderBy(x => x.m.Name).ThenBy(x => x.r.Route_number.Length).ThenBy(x => x.r.Route_number)
                .Select(x => new SelectListResponse { id = x.r.Id, name = x.m.Name + " " + x.r.Route_number + (x.r.Name == null ? "" : " - " + x.r.Name) })
                .ToListAsync();

        /// <summary>Stops of a route in order (both directions), for the route stops editor.</summary>
        public async Task<List<RouteStopResponse>> SelectStops(int routeId) =>
            await dbContext.RouteStops
                .Where(x => x.Route_id == routeId)
                .Join(dbContext.Stops, rs => rs.Stop_id, s => s.Id, (rs, s) => new RouteStopResponse
                {
                    Direction = rs.Direction,
                    Stop_sequence = rs.Stop_sequence,
                    Stop_id = rs.Stop_id,
                    Stop_name = s.Name,
                    Distance_from_start_km = rs.Distance_from_start_km,
                    Minutes_from_start = rs.Minutes_from_start
                })
                .OrderBy(x => x.Direction).ThenBy(x => x.Stop_sequence)
                .ToListAsync();

        public async Task<int> CountExistingStops(IEnumerable<int> stopIds)
        {
            List<int> ids = stopIds.Distinct().ToList();
            return await dbContext.Stops.CountAsync(x => ids.Contains(x.Id));
        }

        /// <summary>
        /// Replaces the stops of one direction, then sets the route's start stop, end stop and length
        /// from the outbound direction (or the return direction when there is no outbound list).
        /// Also keeps stop_mode in step: every stop on the route gets the route's mode.
        /// </summary>
        public async Task ReplaceStops(Route route, RouteStopsRequest request, string modifiedBy)
        {
            await using var transaction = await BeginTransaction();

            dbContext.RouteStops.RemoveRange(dbContext.RouteStops.Where(x => x.Route_id == route.Id && x.Direction == request.Direction));
            await dbContext.SaveChangesAsync();

            int sequence = 1;
            foreach (RouteStopItem item in request.Stops)
            {
                await dbContext.RouteStops.AddAsync(new RouteStop
                {
                    Route_id = route.Id,
                    Stop_id = item.Stop_id,
                    Direction = request.Direction,
                    Stop_sequence = sequence++,
                    Distance_from_start_km = item.Distance_from_start_km,
                    Minutes_from_start = item.Minutes_from_start
                });
            }
            await dbContext.SaveChangesAsync();

            short mainDirection = await dbContext.RouteStops.AnyAsync(x => x.Route_id == route.Id && x.Direction == 1) ? (short)1 : (short)2;
            List<RouteStop> main = await dbContext.RouteStops
                .Where(x => x.Route_id == route.Id && x.Direction == mainDirection)
                .OrderBy(x => x.Stop_sequence)
                .ToListAsync();

            route.Origin_stop_id = main.FirstOrDefault()?.Stop_id;
            route.Destination_stop_id = main.LastOrDefault()?.Stop_id;
            route.Total_distance_km = main.LastOrDefault()?.Distance_from_start_km;
            route.Modified_by = modifiedBy;
            route.Modified_date = DateTime.Now;
            dbContext.Routes.Update(route);

            List<int> stopIds = request.Stops.Select(x => x.Stop_id).Distinct().ToList();
            List<int> alreadyLinked = await dbContext.StopModes
                .Where(x => x.Transport_mode_id == route.Transport_mode_id && stopIds.Contains(x.Stop_id))
                .Select(x => x.Stop_id).ToListAsync();
            foreach (int stopId in stopIds.Except(alreadyLinked))
                await dbContext.StopModes.AddAsync(new StopMode { Stop_id = stopId, Transport_mode_id = route.Transport_mode_id });

            await dbContext.SaveChangesAsync();
            if (transaction != null) await transaction.CommitAsync();
        }

        #endregion Admin
    }
}
