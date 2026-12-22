using Api.Provider;
using AutoMapper;
using Core.Domain;
using Core.Request;
using Core.Response;
using Infrastructure;
using Infrastructure.Base;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Api.Controllers
{
    /// <summary>Route timetable: "between these times, a bus every N minutes".</summary>
    [Tags("Route Timetable")]
    [Authorize(Roles = "Admin")]
    [Route("api/route-frequency")]
    [ApiController]
    public class RouteFrequencyController : BaseController
    {
        private const string TIMETABLE_ROW = "Timetable row";

        public RouteFrequencyController(IConfiguration configuration, IMapper mapper, DBContext dbContext)
            : base(configuration, mapper, dbContext) { }

        /// <summary>
        /// Timetable rows of a route (all routes when routeId is empty).
        /// </summary>
        [HttpGet("get")]
        public async Task<IActionResult> Get(int? routeId)
        {
            try
            {
                using RouteFrequencyRepository repoFrequency = new(dbContext);
                return Ok(await repoFrequency.SelectAll(routeId));
            }
            catch (Exception ex)
            {
                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }

        /// <summary>
        /// One timetable row, for the edit form.
        /// </summary>
        [HttpGet("{id:int}")]
        [ProducesResponseType(typeof(RouteFrequencyResponse), StatusCodes.Status200OK)]
        public async Task<IActionResult> GetOne(int id)
        {
            try
            {
                using RouteFrequencyRepository repoFrequency = new(dbContext);
                RouteFrequency? row = await repoFrequency.SelectOne(id);
                return row == null
                    ? Problem(string.Format(MessageProvider.NOT_FOUND, TIMETABLE_ROW), statusCode: StatusCodes.Status404NotFound)
                    : Ok(mapper.Map<RouteFrequencyResponse>(row));
            }
            catch (Exception ex)
            {
                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }

        /// <summary>
        /// Add a timetable row (optionally the same row for both directions).
        /// </summary>
        [HttpPost]
        public async Task<IActionResult> Post(RouteFrequencyRequest request)
        {
            try
            {
                string? invalid = await Validate(request);
                if (invalid != null) return Problem(invalid, statusCode: StatusCodes.Status400BadRequest);

                List<RouteFrequency> rows = new() { NewRow(request, request.Direction) };
                if (request.Both_directions) rows.Add(NewRow(request, (short)(request.Direction == 1 ? 2 : 1)));

                using RouteFrequencyRepository repoFrequency = new(dbContext);
                foreach (RouteFrequency row in rows)
                    if (await repoFrequency.Overlaps(row))
                        return Problem($"Direction {row.Direction} already has a row for this day that overlaps {request.Window_start} - {request.Window_end}.", statusCode: StatusCodes.Status400BadRequest);

                int result = await repoFrequency.Insert(rows);
                return result > 0
                    ? Ok(new { added = rows.Count })
                    : Problem(string.Format(MessageProvider.INSERT_FAILED, TIMETABLE_ROW), statusCode: StatusCodes.Status500InternalServerError);
            }
            catch (Exception ex)
            {
                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }

        /// <summary>
        /// Update a timetable row.
        /// </summary>
        [HttpPut]
        public async Task<IActionResult> Put(RouteFrequencyRequest request)
        {
            try
            {
                if (!request.Id.HasValue)
                    return Problem(string.Format(MessageProvider.NOT_FOUND, TIMETABLE_ROW), statusCode: StatusCodes.Status404NotFound);

                string? invalid = await Validate(request);
                if (invalid != null) return Problem(invalid, statusCode: StatusCodes.Status400BadRequest);

                using RouteFrequencyRepository repoFrequency = new(dbContext);
                RouteFrequency? row = await repoFrequency.SelectOne(request.Id.Value);
                if (row == null)
                    return Problem(string.Format(MessageProvider.NOT_FOUND, TIMETABLE_ROW), statusCode: StatusCodes.Status404NotFound);

                mapper.Map(request, row);
                row.Modified_by = TokenName;
                row.Modified_date = CurrentTime;

                if (await repoFrequency.Overlaps(row))
                    return Problem($"This day and direction already has a row that overlaps {request.Window_start} - {request.Window_end}.", statusCode: StatusCodes.Status400BadRequest);

                await repoFrequency.Update(row);
                return Ok(new { id = row.Id });
            }
            catch (Exception ex)
            {
                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }

        /// <summary>
        /// Delete a timetable row.
        /// </summary>
        [HttpDelete("{id:int}")]
        public async Task<IActionResult> Delete(int id)
        {
            try
            {
                using RouteFrequencyRepository repoFrequency = new(dbContext);
                RouteFrequency? row = await repoFrequency.SelectOne(id);
                if (row == null)
                    return Problem(string.Format(MessageProvider.NOT_FOUND, TIMETABLE_ROW), statusCode: StatusCodes.Status404NotFound);

                await repoFrequency.Delete(row);
                return Ok(string.Format(MessageProvider.DELETE_SUCCESS, TIMETABLE_ROW));
            }
            catch (Exception ex)
            {
                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }

        private RouteFrequency NewRow(RouteFrequencyRequest request, short direction)
        {
            RouteFrequency row = mapper.Map<RouteFrequency>(request);
            row.Direction = direction;
            row.Modified_by = TokenName;
            row.Modified_date = CurrentTime;
            return row;
        }

        private async Task<string?> Validate(RouteFrequencyRequest request)
        {
            if (string.CompareOrdinal(request.Window_end, request.Window_start) <= 0)
                return "To time must be later than From time.";

            using LookupRepository repoLookup = new(dbContext);
            if (!await repoLookup.RouteExists(request.Route_id)) return "The selected route does not exist.";
            if (!await repoLookup.DayTypeExists(request.Day_type_id)) return "The selected day does not exist.";
            return null;
        }
    }
}
