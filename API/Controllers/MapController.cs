using AutoMapper;
using Infrastructure;
using Infrastructure.Base;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Api.Controllers
{
    [Tags("Public - Map")]
    [AllowAnonymous]
    [Route("api/map")]
    [ApiController]
    public class MapController : BaseController
    {
        public MapController(IConfiguration configuration, IMapper mapper, DBContext dbContext)
            : base(configuration, mapper, dbContext) { }

        /// <summary>
        /// Everything the transit map needs: all stops (position empty when not placed yet), and every route's stops in order.
        /// </summary>
        [HttpGet("data")]
        [ResponseCache(Duration = 300, Location = ResponseCacheLocation.Any)]
        public async Task<IActionResult> Data()
        {
            try
            {
                using MapRepository repoMap = new(dbContext);
                return Ok(await repoMap.Data());
            }
            catch (Exception ex)
            {
                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }
    }
}
