using AutoMapper;
using Infrastructure;
using Infrastructure.Base;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Api.Controllers
{
    [Tags("Public - Language")]
    [AllowAnonymous]
    [Route("api/language")]
    [ApiController]
    public class LanguageController : BaseController
    {
        public LanguageController(IConfiguration configuration, IMapper mapper, DBContext dbContext)
            : base(configuration, mapper, dbContext) { }

        /// <summary>
        /// Stop and route names in Gujarati (gu) or Hindi (hi), keyed by the English name.
        /// </summary>
        [HttpGet("names")]
        public async Task<IActionResult> Names(string lang)
        {
            try
            {
                if (lang is not ("gu" or "hi"))
                    return Problem("Language must be gu or hi.", statusCode: StatusCodes.Status400BadRequest);

                using MapRepository repoMap = new(dbContext);
                return Ok(await repoMap.LanguageNames(lang));
            }
            catch (Exception ex)
            {
                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }
    }
}
