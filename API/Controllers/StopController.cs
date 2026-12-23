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

namespace Api.Controllers
{
    [Tags("Stop")]
    [Authorize(Roles = "Admin")]
    [Route("api/stop")]
    [ApiController]
    public class StopController : BaseController
    {
        public StopController(IConfiguration configuration, IMapper mapper, DBContext dbContext)
            : base(configuration, mapper, dbContext) { }

        /// <summary>
        /// Search stops by English or Gujarati name, or stop code (for the From / To boxes).
        /// </summary>
        /// <param name="q">At least 2 characters</param>
        /// <param name="limit">Max results, 1 to 50 (default 10)</param>
        [AllowAnonymous]
        [HttpGet("search")]
        public async Task<IActionResult> Search(string? q, int limit = 10)
        {
            try
            {
                if (string.IsNullOrWhiteSpace(q) || q.Trim().Length < 2)
                    return Ok(new JsonArray());

                using StopRepository repoStop = new(dbContext);
                return Ok(await repoStop.Search(q.Trim(), limit));
            }
            catch (Exception ex)
            {
                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }

        /// <summary>
        /// A stop and every route that stops there.
        /// </summary>
        [AllowAnonymous]
        [HttpGet("{id:int}")]
        public async Task<IActionResult> GetOne(int id)
        {
            try
            {
                using StopRepository repoStop = new(dbContext);
                JsonNode? stop = await repoStop.Detail(id);

                return stop == null
                    ? Problem(string.Format(MessageProvider.NOT_FOUND, "Stop"), statusCode: StatusCodes.Status404NotFound)
                    : Ok(stop);
            }
            catch (Exception ex)
            {
                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }
    
        #region Admin

        private const string STOP = "Stop";

        /// <summary>
        /// Admin: list of stops.
        /// </summary>
        [HttpGet("get")]
        public async Task<IActionResult> Get(bool? isActive)
        {
            try
            {
                using StopRepository repoStop = new(dbContext);
                return Ok(await repoStop.SelectAll(isActive));
            }
            catch (Exception ex)
            {
                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }

        /// <summary>
        /// Admin: id and name of active stops (for dropdowns).
        /// </summary>
        [HttpGet("name")]
        [ProducesResponseType(typeof(List<SelectListResponse>), StatusCodes.Status200OK)]
        public async Task<IActionResult> GetName()
        {
            try
            {
                using StopRepository repoStop = new(dbContext);
                return Ok(await repoStop.SelectName());
            }
            catch (Exception ex)
            {
                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }

        /// <summary>
        /// Admin: one stop with its modes, for the edit form.
        /// </summary>
        [HttpGet("edit/{id:int}")]
        [ProducesResponseType(typeof(StopResponse), StatusCodes.Status200OK)]
        public async Task<IActionResult> GetForEdit(int id)
        {
            try
            {
                using StopRepository repoStop = new(dbContext);
                Stop? stop = await repoStop.SelectOne(id);
                if (stop == null)
                    return Problem(string.Format(MessageProvider.NOT_FOUND, STOP), statusCode: StatusCodes.Status404NotFound);

                StopResponse response = mapper.Map<StopResponse>(stop);
                response.Transport_mode_ids = await repoStop.SelectModeIds(id);
                return Ok(response);
            }
            catch (Exception ex)
            {
                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }

        /// <summary>
        /// Admin: add a stop.
        /// </summary>
        [HttpPost]
        public async Task<IActionResult> Post(StopRequest request)
        {
            try
            {
                string? invalid = await CheckReferences(request);
                if (invalid != null) return Problem(invalid, statusCode: StatusCodes.Status400BadRequest);

                Stop stop = mapper.Map<Stop>(request);
                Clean(stop);
                if (request.Mark_verified) stop.Last_verified_at = CurrentTime;
                stop.Location_source = stop.Latitude.HasValue ? "Admin" : null;
                stop.Modified_by = TokenName;
                stop.Modified_date = CurrentTime;

                using StopRepository repoStop = new(dbContext);
                int result = await repoStop.Insert(stop, request.Transport_mode_ids);

                return result > 0
                    ? Ok(new { id = stop.Id })
                    : Problem(string.Format(MessageProvider.INSERT_FAILED, STOP), statusCode: StatusCodes.Status500InternalServerError);
            }
            catch (Exception ex)
            {
                return ConstraintProblem(ex);
            }
        }

        /// <summary>
        /// Admin: update a stop and its modes.
        /// </summary>
        [HttpPut]
        public async Task<IActionResult> Put(StopRequest request)
        {
            try
            {
                if (!request.Id.HasValue)
                    return Problem(string.Format(MessageProvider.NOT_FOUND, STOP), statusCode: StatusCodes.Status404NotFound);

                string? invalid = await CheckReferences(request);
                if (invalid != null) return Problem(invalid, statusCode: StatusCodes.Status400BadRequest);

                using StopRepository repoStop = new(dbContext);
                Stop? stop = await repoStop.SelectOne(request.Id.Value);
                if (stop == null)
                    return Problem(string.Format(MessageProvider.NOT_FOUND, STOP), statusCode: StatusCodes.Status404NotFound);

                double? oldLat = stop.Latitude, oldLng = stop.Longitude;
                mapper.Map(request, stop);
                Clean(stop);
                if (request.Mark_verified) stop.Last_verified_at = CurrentTime;
                if (!stop.Latitude.HasValue) stop.Location_source = null;
                else if (stop.Latitude != oldLat || stop.Longitude != oldLng) stop.Location_source = "Admin";
                stop.Modified_by = TokenName;
                stop.Modified_date = CurrentTime;

                await repoStop.Update(stop, request.Transport_mode_ids);
                return Ok(new { id = stop.Id });
            }
            catch (Exception ex)
            {
                return ConstraintProblem(ex);
            }
        }

        /// <summary>
        /// Admin: delete a stop. Fails while a route still uses it (deactivate it instead).
        /// </summary>
        [HttpDelete("{id:int}")]
        public async Task<IActionResult> Delete(int id)
        {
            try
            {
                using StopRepository repoStop = new(dbContext);
                Stop? stop = await repoStop.SelectOne(id);
                if (stop == null)
                    return Problem(string.Format(MessageProvider.NOT_FOUND, STOP), statusCode: StatusCodes.Status404NotFound);

                await repoStop.Delete(stop);
                return Ok(string.Format(MessageProvider.DELETE_SUCCESS, STOP));
            }
            catch (Exception ex)
            {
                if (IsForeignKeyViolation(ex))
                    return Problem("This stop is used by a route. Remove it from the route first, or deactivate it instead.", statusCode: StatusCodes.Status400BadRequest);
                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }

        /// <summary>
        /// Admin: switch a stop between active and inactive.
        /// </summary>
        [HttpPut("update-status/{id:int}")]
        public async Task<IActionResult> UpdateStatus(int id)
        {
            try
            {
                using StopRepository repoStop = new(dbContext);
                Stop? stop = await repoStop.SelectOne(id);
                if (stop == null)
                    return Problem(string.Format(MessageProvider.NOT_FOUND, STOP), statusCode: StatusCodes.Status404NotFound);

                stop.Is_active = !stop.Is_active;
                stop.Modified_by = TokenName;
                stop.Modified_date = CurrentTime;
                await repoStop.Update(stop);
                return Ok(new { id = stop.Id, is_active = stop.Is_active });
            }
            catch (Exception ex)
            {
                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }

        /// <summary>
        /// Admin: set (or clear, with nulls) a stop's map position. Used by Admin > Stop Locations.
        /// </summary>
        [HttpPut("{id:int}/location")]
        public async Task<IActionResult> PutLocation(int id, StopLocationRequest request)
        {
            try
            {
                if (request.Latitude.HasValue != request.Longitude.HasValue)
                    return Problem("Enter both latitude and longitude, or leave both empty.", statusCode: StatusCodes.Status400BadRequest);

                using StopRepository repoStop = new(dbContext);
                Stop? stop = await repoStop.SelectOne(id);
                if (stop == null)
                    return Problem(string.Format(MessageProvider.NOT_FOUND, STOP), statusCode: StatusCodes.Status404NotFound);

                stop.Latitude = request.Latitude.HasValue ? Math.Round(request.Latitude.Value, 6) : null;
                stop.Longitude = request.Longitude.HasValue ? Math.Round(request.Longitude.Value, 6) : null;
                stop.Location_source = stop.Latitude.HasValue ? "Admin" : null;
                stop.Modified_by = TokenName;
                stop.Modified_date = CurrentTime;
                await repoStop.Update(stop);
                return Ok(new { id = stop.Id, latitude = stop.Latitude, longitude = stop.Longitude, location_source = stop.Location_source });
            }
            catch (Exception ex)
            {
                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }

        internal static void Clean(Stop stop)
        {
            stop.Name = stop.Name.Trim();
            stop.Name_gu = string.IsNullOrWhiteSpace(stop.Name_gu) ? null : stop.Name_gu.Trim();
            stop.Name_hi = string.IsNullOrWhiteSpace(stop.Name_hi) ? null : stop.Name_hi.Trim();
            stop.Stop_code = string.IsNullOrWhiteSpace(stop.Stop_code) ? null : stop.Stop_code.Trim().ToUpperInvariant();
        }

        private async Task<string?> CheckReferences(StopRequest request)
        {
            if (request.Latitude.HasValue != request.Longitude.HasValue)
                return "Enter both latitude and longitude, or leave both empty.";

            using LookupRepository repoLookup = new(dbContext);
            if (request.Area_id.HasValue && !await repoLookup.AreaExists(request.Area_id.Value)) return "The selected area does not exist.";
            if (request.Data_source_id.HasValue && !await repoLookup.DataSourceExists(request.Data_source_id.Value)) return "The selected data source does not exist.";
            foreach (short modeId in request.Transport_mode_ids.Distinct())
                if (!await repoLookup.TransportModeExists(modeId)) return "A selected transport mode does not exist.";
            return null;
        }

        private IActionResult ConstraintProblem(Exception ex)
        {
            if (FailedConstraint(ex) == "uk_stop_osm_id")
                return Problem(string.Format(MessageProvider.ALREADY_EXISTS, "A stop with this OSM id"), statusCode: StatusCodes.Status400BadRequest);
            return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
        }

        #endregion Admin
    }
}
