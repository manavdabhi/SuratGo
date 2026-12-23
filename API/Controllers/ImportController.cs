using Api.Provider;
using AutoMapper;
using Infrastructure.Base;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Api.Controllers
{
    /// <summary>
    /// Add many records at once from a CSV or Excel file.
    /// Types: transport-mode, stop, route, route-stop, timetable, fare, notice.
    /// </summary>
    [Tags("Import")]
    [Authorize(Roles = "Admin")]
    [Route("api/import")]
    [ApiController]
    public class ImportController : BaseController
    {
        public ImportController(IConfiguration configuration, IMapper mapper, DBContext dbContext)
            : base(configuration, mapper, dbContext) { }

        /// <summary>
        /// The columns a file of this type can have.
        /// </summary>
        [HttpGet("{type}/columns")]
        public IActionResult Columns(string type)
        {
            ImportColumn[]? columns = ImportService.ColumnsOf(type);
            return columns == null
                ? Problem(string.Format(MessageProvider.NOT_FOUND, type), statusCode: StatusCodes.Status404NotFound)
                : Ok(columns.Select(c => new { name = c.Name, required = c.Required, help = c.Help, example = c.Example }));
        }

        /// <summary>
        /// Check a file, or check and save it. Rows with a problem are left out; the others are saved together.
        /// </summary>
        /// <param name="type">What the file holds</param>
        /// <param name="file">.csv, .xlsx or .xls, at most 5 MB and 5000 rows</param>
        /// <param name="update">True = also change records that already exist</param>
        /// <param name="save">False = only check, nothing is saved</param>
        [HttpPost("{type}")]
        [RequestSizeLimit(ImportFile.MAX_BYTES + 64 * 1024)]
        [ProducesResponseType(typeof(ImportResult), StatusCodes.Status200OK)]
        public async Task<IActionResult> Post(string type, IFormFile file, [FromForm] bool update = false, [FromForm] bool save = false)
        {
            try
            {
                if (ImportService.ColumnsOf(type) == null)
                    return Problem(string.Format(MessageProvider.NOT_FOUND, type), statusCode: StatusCodes.Status404NotFound);
                if (file.Length > ImportFile.MAX_BYTES)
                    return Problem("The file is larger than 5 MB.", statusCode: StatusCodes.Status400BadRequest);

                using MemoryStream stream = new();
                await file.CopyToAsync(stream);
                stream.Position = 0;

                ImportService service = new(dbContext, mapper, TokenName, TokenId, CurrentTime);
                return Ok(await service.Run(type, stream, file.FileName, update, save));
            }
            catch (ImportException ex)
            {
                return Problem(ex.Message, statusCode: StatusCodes.Status400BadRequest);
            }
            catch (Exception ex)
            {
                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }
    }
}
