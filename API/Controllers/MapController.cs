using AutoMapper;
using Core.Domain;
using Core.Request;
using Infrastructure;
using Infrastructure.Base;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace Api.Controllers
{
    [Tags("Public - Map")]
    [Authorize(Roles = "Admin")]
    [Route("api/map")]
    [ApiController]
    public class MapController : BaseController
    {
        public MapController(IConfiguration configuration, IMapper mapper, DBContext dbContext)
            : base(configuration, mapper, dbContext) { }

        /// <summary>
        /// Everything the transit map needs: all stops (position empty when not placed yet), and every route's stops in order.
        /// </summary>
        [AllowAnonymous]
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
    
        #region Transit map

        /// <summary>
        /// The transit map on the website. data is empty while the original map is used.
        /// </summary>
        [AllowAnonymous]
        [HttpGet("transit")]
        public async Task<IActionResult> Transit()
        {
            try
            {
                using MapRepository repoMap = new(dbContext);
                return Ok(View(await repoMap.Current()));
            }
            catch (Exception ex)
            {
                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }

        /// <summary>
        /// Admin: the last 30 saved versions, newest first.
        /// </summary>
        [HttpGet("transit/history")]
        public async Task<IActionResult> TransitHistory()
        {
            try
            {
                using MapRepository repoMap = new(dbContext);
                return Ok(await repoMap.History(30));
            }
            catch (Exception ex)
            {
                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }

        /// <summary>
        /// Admin: one saved version, to look at before using it again.
        /// </summary>
        [HttpGet("transit/{id:int}")]
        public async Task<IActionResult> TransitVersion(int id)
        {
            try
            {
                using MapRepository repoMap = new(dbContext);
                TransitMap? map = await repoMap.SelectOne(id);
                return map == null ? Problem("This version of the map does not exist.", statusCode: StatusCodes.Status404NotFound) : Ok(View(map));
            }
            catch (Exception ex)
            {
                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }

        /// <summary>
        /// Admin: save the map as a new version. The website shows it at once.
        /// </summary>
        [HttpPut("transit")]
        [RequestSizeLimit(2_000_000)]
        public async Task<IActionResult> SaveTransit(TransitMapRequest request)
        {
            try
            {
                string? invalid = request.Data.Check();
                if (invalid != null) return Problem(invalid, statusCode: StatusCodes.Status400BadRequest);
                return await AddVersion(request.Base_id, JsonSerializer.Serialize(request.Data),
                    $"{request.Data.Labels.Count} places, {request.Data.Lines.Values.Sum(x => x.Count)} lines");
            }
            catch (Exception ex)
            {
                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }

        private async Task<IActionResult> AddVersion(int baseId, string data, string note)
        {
            using MapRepository repoMap = new(dbContext);
            if ((await repoMap.Current())?.Id is int current && current != baseId)
                return Problem("Someone else saved the map while you were editing. Reload the page to get the newest map.", statusCode: StatusCodes.Status409Conflict);

            TransitMap map = new() { Data = data, Note = note, Modified_by = TokenName, Modified_date = CurrentTime };
            await repoMap.Insert(map);
            return Ok(new { id = map.Id, modified_by = map.Modified_by, modified_date = map.Modified_date });
        }

        private static object View(TransitMap? map) => new
        {
            id = map?.Id ?? 0,
            data = map?.Data == null ? null : JsonNode.Parse(map.Data),
            modified_by = map?.Modified_by,
            modified_date = map?.Modified_date
        };

        #endregion Transit map
    }
}
