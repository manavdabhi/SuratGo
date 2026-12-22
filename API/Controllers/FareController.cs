using Api.Provider;
using AutoMapper;
using Core.Domain;
using Core.Request;
using Core.Response;
using Core;
using Infrastructure;
using Infrastructure.Base;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Api.Controllers
{
    [Tags("Fare")]
    [Authorize(Roles = "Admin")]
    [Route("api/fare")]
    [ApiController]
    public class FareController : BaseController
    {
        public FareController(IConfiguration configuration, IMapper mapper, DBContext dbContext)
            : base(configuration, mapper, dbContext) { }

        /// <summary>
        /// Fare slabs (by distance) in force today, for each transport mode.
        /// </summary>
        [AllowAnonymous]
        [HttpGet("rules")]
        public async Task<IActionResult> Rules()
        {
            try
            {
                using FareRuleRepository repoFareRule = new(dbContext);
                return Ok(await repoFareRule.List(Utility.IndiaNow()));
            }
            catch (Exception ex)
            {
                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }
    
        #region Admin

        private const string FARE = "Fare slab";

        /// <summary>
        /// Admin: all fare slabs (past, current and future).
        /// </summary>
        [HttpGet("get")]
        public async Task<IActionResult> Get()
        {
            try
            {
                using FareRuleRepository repoFare = new(dbContext);
                return Ok(await repoFare.SelectAll());
            }
            catch (Exception ex)
            {
                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }

        /// <summary>
        /// Admin: one fare slab, for the edit form.
        /// </summary>
        [HttpGet("{id:int}")]
        [ProducesResponseType(typeof(FareRuleResponse), StatusCodes.Status200OK)]
        public async Task<IActionResult> GetOne(int id)
        {
            try
            {
                using FareRuleRepository repoFare = new(dbContext);
                FareRule? rule = await repoFare.SelectOne(id);
                return rule == null
                    ? Problem(string.Format(MessageProvider.NOT_FOUND, FARE), statusCode: StatusCodes.Status404NotFound)
                    : Ok(mapper.Map<FareRuleResponse>(rule));
            }
            catch (Exception ex)
            {
                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }

        /// <summary>
        /// Admin: add a fare slab.
        /// </summary>
        [HttpPost]
        public async Task<IActionResult> Post(FareRuleRequest request)
        {
            try
            {
                string? invalid = await Validate(request);
                if (invalid != null) return Problem(invalid, statusCode: StatusCodes.Status400BadRequest);

                FareRule rule = mapper.Map<FareRule>(request);
                rule.Modified_by = TokenName;
                rule.Modified_date = CurrentTime;

                using FareRuleRepository repoFare = new(dbContext);
                if (await repoFare.Overlaps(rule))
                    return Problem("Another fare slab already covers part of this km range on these dates.", statusCode: StatusCodes.Status400BadRequest);

                int result = await repoFare.Insert(rule);
                return result > 0
                    ? Ok(new { id = rule.Id })
                    : Problem(string.Format(MessageProvider.INSERT_FAILED, FARE), statusCode: StatusCodes.Status500InternalServerError);
            }
            catch (Exception ex)
            {
                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }

        /// <summary>
        /// Admin: update a fare slab. To change fares from a date, end the old slab and add a new one instead.
        /// </summary>
        [HttpPut]
        public async Task<IActionResult> Put(FareRuleRequest request)
        {
            try
            {
                if (!request.Id.HasValue)
                    return Problem(string.Format(MessageProvider.NOT_FOUND, FARE), statusCode: StatusCodes.Status404NotFound);

                string? invalid = await Validate(request);
                if (invalid != null) return Problem(invalid, statusCode: StatusCodes.Status400BadRequest);

                using FareRuleRepository repoFare = new(dbContext);
                FareRule? rule = await repoFare.SelectOne(request.Id.Value);
                if (rule == null)
                    return Problem(string.Format(MessageProvider.NOT_FOUND, FARE), statusCode: StatusCodes.Status404NotFound);

                mapper.Map(request, rule);
                rule.Modified_by = TokenName;
                rule.Modified_date = CurrentTime;

                if (await repoFare.Overlaps(rule))
                    return Problem("Another fare slab already covers part of this km range on these dates.", statusCode: StatusCodes.Status400BadRequest);

                await repoFare.Update(rule);
                return Ok(new { id = rule.Id });
            }
            catch (Exception ex)
            {
                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }

        /// <summary>
        /// Admin: delete a fare slab.
        /// </summary>
        [HttpDelete("{id:int}")]
        public async Task<IActionResult> Delete(int id)
        {
            try
            {
                using FareRuleRepository repoFare = new(dbContext);
                FareRule? rule = await repoFare.SelectOne(id);
                if (rule == null)
                    return Problem(string.Format(MessageProvider.NOT_FOUND, FARE), statusCode: StatusCodes.Status404NotFound);

                await repoFare.Delete(rule);
                return Ok(string.Format(MessageProvider.DELETE_SUCCESS, FARE));
            }
            catch (Exception ex)
            {
                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }

        private async Task<string?> Validate(FareRuleRequest request)
        {
            if (request.To_km <= request.From_km) return "To km must be more than From km.";
            if (request.Effective_to.HasValue && request.Effective_to < request.Effective_from)
                return "Effective to date cannot be before the Effective from date.";

            using LookupRepository repoLookup = new(dbContext);
            if (!await repoLookup.TransportModeExists(request.Transport_mode_id)) return "The selected transport mode does not exist.";
            if (request.Route_id.HasValue && !await repoLookup.RouteExists(request.Route_id.Value)) return "The selected route does not exist.";
            if (request.Data_source_id.HasValue && !await repoLookup.DataSourceExists(request.Data_source_id.Value)) return "The selected data source does not exist.";
            return null;
        }

        #endregion Admin
    }
}
