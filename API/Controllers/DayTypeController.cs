using AutoMapper;
using Core.Response;
using Infrastructure;
using Infrastructure.Base;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Api.Controllers
{
    [Tags("Public - Day Type")]
    [AllowAnonymous]
    [Route("api/day-type")]
    [ApiController]
    public class DayTypeController : BaseController
    {
        public DayTypeController(IConfiguration configuration, IMapper mapper, DBContext dbContext)
            : base(configuration, mapper, dbContext) { }

        /// <summary>
        /// Id and name of active day types (Weekday, Saturday, Sunday and Holiday).
        /// </summary>
        [HttpGet("name")]
        [ProducesResponseType(typeof(List<SelectListResponse>), StatusCodes.Status200OK)]
        public async Task<IActionResult> GetName()
        {
            try
            {
                using DayTypeRepository repoDayType = new(dbContext);
                return Ok(await repoDayType.SelectName());
            }
            catch (Exception ex)
            {
                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }
    }
}
