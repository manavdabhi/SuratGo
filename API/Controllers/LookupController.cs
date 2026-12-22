using AutoMapper;
using Core.Response;
using Infrastructure;
using Infrastructure.Base;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Api.Controllers
{
    /// <summary>Admin dropdown lists that have no admin page of their own yet, and the dashboard numbers.</summary>
    [Tags("Lookup")]
    [Authorize(Roles = "Admin")]
    [ApiController]
    public class LookupController : BaseController
    {
        public LookupController(IConfiguration configuration, IMapper mapper, DBContext dbContext)
            : base(configuration, mapper, dbContext) { }

        /// <summary>
        /// Id and name of active operators.
        /// </summary>
        [HttpGet("api/operator/name")]
        [ProducesResponseType(typeof(List<SelectListResponse>), StatusCodes.Status200OK)]
        public async Task<IActionResult> OperatorName() => await Run(repo => repo.Operators());

        /// <summary>
        /// Id and name of active areas.
        /// </summary>
        [HttpGet("api/area/name")]
        [ProducesResponseType(typeof(List<SelectListResponse>), StatusCodes.Status200OK)]
        public async Task<IActionResult> AreaName() => await Run(repo => repo.Areas());

        /// <summary>
        /// Id and name of active data sources.
        /// </summary>
        [HttpGet("api/data-source/name")]
        [ProducesResponseType(typeof(List<SelectListResponse>), StatusCodes.Status200OK)]
        public async Task<IActionResult> DataSourceName() => await Run(repo => repo.DataSources());

        /// <summary>
        /// Numbers for the admin dashboard (stops, routes, routes missing stops or timetable, live notices, new feedback).
        /// </summary>
        [HttpGet("api/dashboard/counts")]
        public async Task<IActionResult> DashboardCounts() => await Run(repo => repo.DashboardCounts());

        private async Task<IActionResult> Run<T>(Func<LookupRepository, Task<T>> query)
        {
            try
            {
                using LookupRepository repoLookup = new(dbContext);
                return Ok(await query(repoLookup));
            }
            catch (Exception ex)
            {
                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }
    }
}
