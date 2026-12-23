using Api.Provider;
using Core.Domain;
using Core.Request;
using Core.Response;
using AutoMapper;
using Infrastructure;
using Infrastructure.Base;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System.Text.Json.Nodes;
using Route = Core.Domain.Route;

namespace Api.Controllers
{
    [Tags("Route")]
    [Authorize(Roles = "Admin")]
    [Route("api/route")]
    [ApiController]
    public class RouteController : BaseController
    {
        public RouteController(IConfiguration configuration, IMapper mapper, DBContext dbContext)
            : base(configuration, mapper, dbContext) { }

        /// <summary>
        /// List of active routes.
        /// </summary>
        /// <param name="modeId">Optional: only this transport mode (City Bus / BRTS)</param>
        /// <param name="q">Optional: route number, route name, or a stop on the route</param>
        [AllowAnonymous]
        [HttpGet("list")]
        public async Task<IActionResult> List(short? modeId, string? q)
        {
            try
            {
                using RouteRepository repoRoute = new(dbContext);
                return Ok(await repoRoute.List(modeId, string.IsNullOrWhiteSpace(q) ? null : q.Trim()));
            }
            catch (Exception ex)
            {
                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }

        /// <summary>
        /// A route with its stops (both directions) and timetable.
        /// </summary>
        [AllowAnonymous]
        [HttpGet("{id:int}")]
        public async Task<IActionResult> GetOne(int id)
        {
            try
            {
                using RouteRepository repoRoute = new(dbContext);
                JsonNode? route = await repoRoute.Detail(id);

                return route == null
                    ? Problem(string.Format(MessageProvider.NOT_FOUND, "Route"), statusCode: StatusCodes.Status404NotFound)
                    : Ok(route);
            }
            catch (Exception ex)
            {
                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }
    
        #region Admin

        private const string ROUTE = "Route";

        /// <summary>
        /// Admin: list of routes with stop and timetable counts.
        /// </summary>
        [HttpGet("get")]
        public async Task<IActionResult> Get(bool? isActive)
        {
            try
            {
                using RouteRepository repoRoute = new(dbContext);
                return Ok(await repoRoute.SelectAll(isActive));
            }
            catch (Exception ex)
            {
                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }

        /// <summary>
        /// Admin: id and name of active routes (for dropdowns).
        /// </summary>
        [HttpGet("name")]
        [ProducesResponseType(typeof(List<SelectListResponse>), StatusCodes.Status200OK)]
        public async Task<IActionResult> GetName()
        {
            try
            {
                using RouteRepository repoRoute = new(dbContext);
                return Ok(await repoRoute.SelectName());
            }
            catch (Exception ex)
            {
                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }

        /// <summary>
        /// Admin: one route, for the edit form.
        /// </summary>
        [HttpGet("edit/{id:int}")]
        [ProducesResponseType(typeof(RouteResponse), StatusCodes.Status200OK)]
        public async Task<IActionResult> GetForEdit(int id)
        {
            try
            {
                using RouteRepository repoRoute = new(dbContext);
                Route? route = await repoRoute.SelectOne(id);
                return route == null
                    ? Problem(string.Format(MessageProvider.NOT_FOUND, ROUTE), statusCode: StatusCodes.Status404NotFound)
                    : Ok(mapper.Map<RouteResponse>(route));
            }
            catch (Exception ex)
            {
                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }

        /// <summary>
        /// Admin: add a route. Add its stops next with PUT api/route/{id}/stops.
        /// </summary>
        [HttpPost]
        public async Task<IActionResult> Post(RouteRequest request)
        {
            try
            {
                string? invalid = await CheckReferences(request);
                if (invalid != null) return Problem(invalid, statusCode: StatusCodes.Status400BadRequest);

                Route route = mapper.Map<Route>(request);
                Clean(route);
                if (request.Mark_verified) route.Last_verified_at = CurrentTime;
                route.Modified_by = TokenName;
                route.Modified_date = CurrentTime;

                using RouteRepository repoRoute = new(dbContext);
                int result = await repoRoute.Insert(route);
                return result > 0
                    ? Ok(new { id = route.Id })
                    : Problem(string.Format(MessageProvider.INSERT_FAILED, ROUTE), statusCode: StatusCodes.Status500InternalServerError);
            }
            catch (Exception ex)
            {
                return ConstraintProblem(ex);
            }
        }

        /// <summary>
        /// Admin: update a route's details.
        /// </summary>
        [HttpPut]
        public async Task<IActionResult> Put(RouteRequest request)
        {
            try
            {
                if (!request.Id.HasValue)
                    return Problem(string.Format(MessageProvider.NOT_FOUND, ROUTE), statusCode: StatusCodes.Status404NotFound);

                string? invalid = await CheckReferences(request);
                if (invalid != null) return Problem(invalid, statusCode: StatusCodes.Status400BadRequest);

                using RouteRepository repoRoute = new(dbContext);
                Route? route = await repoRoute.SelectOne(request.Id.Value);
                if (route == null)
                    return Problem(string.Format(MessageProvider.NOT_FOUND, ROUTE), statusCode: StatusCodes.Status404NotFound);

                mapper.Map(request, route);
                Clean(route);
                if (request.Mark_verified) route.Last_verified_at = CurrentTime;
                route.Modified_by = TokenName;
                route.Modified_date = CurrentTime;

                await repoRoute.Update(route);
                return Ok(new { id = route.Id });
            }
            catch (Exception ex)
            {
                return ConstraintProblem(ex);
            }
        }

        /// <summary>
        /// Admin: delete a route with its stops list, timetable and route-only fares.
        /// </summary>
        [HttpDelete("{id:int}")]
        public async Task<IActionResult> Delete(int id)
        {
            try
            {
                using RouteRepository repoRoute = new(dbContext);
                Route? route = await repoRoute.SelectOne(id);
                if (route == null)
                    return Problem(string.Format(MessageProvider.NOT_FOUND, ROUTE), statusCode: StatusCodes.Status404NotFound);

                await repoRoute.Delete(route);
                return Ok(string.Format(MessageProvider.DELETE_SUCCESS, ROUTE));
            }
            catch (Exception ex)
            {
                if (IsForeignKeyViolation(ex))
                    return Problem(MessageProvider.CHILD_FOUND, statusCode: StatusCodes.Status400BadRequest);
                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }

        /// <summary>
        /// Admin: switch a route between active and inactive. Inactive routes are hidden from the public site.
        /// </summary>
        [HttpPut("update-status/{id:int}")]
        public async Task<IActionResult> UpdateStatus(int id)
        {
            try
            {
                using RouteRepository repoRoute = new(dbContext);
                Route? route = await repoRoute.SelectOne(id);
                if (route == null)
                    return Problem(string.Format(MessageProvider.NOT_FOUND, ROUTE), statusCode: StatusCodes.Status404NotFound);

                route.Is_active = !route.Is_active;
                route.Modified_by = TokenName;
                route.Modified_date = CurrentTime;
                await repoRoute.Update(route);
                return Ok(new { id = route.Id, is_active = route.Is_active });
            }
            catch (Exception ex)
            {
                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }

        /// <summary>
        /// Admin: the route's stops in order (both directions), for the stops editor.
        /// </summary>
        [HttpGet("{id:int}/stops")]
        [ProducesResponseType(typeof(List<RouteStopResponse>), StatusCodes.Status200OK)]
        public async Task<IActionResult> GetStops(int id)
        {
            try
            {
                using RouteRepository repoRoute = new(dbContext);
                if (await repoRoute.SelectOne(id) == null)
                    return Problem(string.Format(MessageProvider.NOT_FOUND, ROUTE), statusCode: StatusCodes.Status404NotFound);
                return Ok(await repoRoute.SelectStops(id));
            }
            catch (Exception ex)
            {
                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }

        /// <summary>
        /// Admin: save the full ordered stop list for one direction (replaces the old list).
        /// Distances and minutes are counted from the first stop and must never go down.
        /// </summary>
        [HttpPut("{id:int}/stops")]
        public async Task<IActionResult> PutStops(int id, RouteStopsRequest request)
        {
            try
            {
                using RouteRepository repoRoute = new(dbContext);
                Route? route = await repoRoute.SelectOne(id);
                if (route == null)
                    return Problem(string.Format(MessageProvider.NOT_FOUND, ROUTE), statusCode: StatusCodes.Status404NotFound);

                string? invalid = ValidateStops(request.Stops);
                if (invalid != null) return Problem(invalid, statusCode: StatusCodes.Status400BadRequest);

                int distinct = request.Stops.Select(x => x.Stop_id).Distinct().Count();
                if (await repoRoute.CountExistingStops(request.Stops.Select(x => x.Stop_id)) != distinct)
                    return Problem("One of the selected stops does not exist.", statusCode: StatusCodes.Status400BadRequest);

                await repoRoute.ReplaceStops(route, request, TokenName);
                return Ok(new { id = route.Id, direction = request.Direction, stops = request.Stops.Count });
            }
            catch (Exception ex)
            {
                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }

        /// <summary>Rules for a stop list. Returns an error message, or null when it is fine.</summary>
        internal static string? ValidateStops(List<RouteStopItem> stops)
        {
            if (stops.Count == 1) return "A route needs at least 2 stops (or none, to clear the list).";

            for (int i = 1; i < stops.Count; i++)
            {
                if (stops[i].Stop_id == stops[i - 1].Stop_id)
                    return $"Stop {i + 1} is the same as the stop before it.";
                if (stops[i].Distance_from_start_km.HasValue && stops[i - 1].Distance_from_start_km.HasValue
                    && stops[i].Distance_from_start_km < stops[i - 1].Distance_from_start_km)
                    return $"Km at stop {i + 1} is less than at stop {i}. Km is counted from the first stop.";
                if (stops[i].Minutes_from_start.HasValue && stops[i - 1].Minutes_from_start.HasValue
                    && stops[i].Minutes_from_start < stops[i - 1].Minutes_from_start)
                    return $"Minutes at stop {i + 1} are less than at stop {i}. Minutes are counted from the first stop.";
            }
            return null;
        }

        internal static void Clean(Route route)
        {
            route.Route_number = route.Route_number.Trim().ToUpperInvariant();
            route.Name = string.IsNullOrWhiteSpace(route.Name) ? null : route.Name.Trim();
            route.Name_gu = string.IsNullOrWhiteSpace(route.Name_gu) ? null : route.Name_gu.Trim();
            route.Name_hi = string.IsNullOrWhiteSpace(route.Name_hi) ? null : route.Name_hi.Trim();
        }

        private async Task<string?> CheckReferences(RouteRequest request)
        {
            using LookupRepository repoLookup = new(dbContext);
            if (!await repoLookup.TransportModeExists(request.Transport_mode_id)) return "The selected transport mode does not exist.";
            if (!await repoLookup.OperatorExists(request.Operator_id)) return "The selected operator does not exist.";
            if (request.Data_source_id.HasValue && !await repoLookup.DataSourceExists(request.Data_source_id.Value)) return "The selected data source does not exist.";
            return null;
        }

        private IActionResult ConstraintProblem(Exception ex)
        {
            if (FailedConstraint(ex) == "uk_route_route_number")
                return Problem(string.Format(MessageProvider.ALREADY_EXISTS, "This route number for this transport mode"), statusCode: StatusCodes.Status400BadRequest);
            return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
        }

        #endregion Admin
    }
}
