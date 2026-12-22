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
    [Tags("Notice")]
    [Authorize(Roles = "Admin")]
    [Route("api/notice")]
    [ApiController]
    public class NoticeController : BaseController
    {
        public NoticeController(IConfiguration configuration, IMapper mapper, DBContext dbContext)
            : base(configuration, mapper, dbContext) { }

        /// <summary>
        /// Notices showing right now (diversions, delays, holiday timings), newest first.
        /// </summary>
        /// <param name="limit">Max notices, 1 to 100 (default 20)</param>
        [AllowAnonymous]
        [HttpGet("active")]
        public async Task<IActionResult> Active(int limit = 20)
        {
            try
            {
                using NoticeRepository repoNotice = new(dbContext);
                return Ok(await repoNotice.Active(limit));
            }
            catch (Exception ex)
            {
                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }
    
        #region Admin

        private const string NOTICE = "Notice";

        /// <summary>
        /// Admin: all notices with status Live, Scheduled, Ended or Off.
        /// </summary>
        [HttpGet("get")]
        public async Task<IActionResult> Get()
        {
            try
            {
                using NoticeRepository repoNotice = new(dbContext);
                return Ok(await repoNotice.SelectAll());
            }
            catch (Exception ex)
            {
                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }

        /// <summary>
        /// Admin: one notice, for the edit form.
        /// </summary>
        [HttpGet("{id:int}")]
        [ProducesResponseType(typeof(NoticeResponse), StatusCodes.Status200OK)]
        public async Task<IActionResult> GetOne(int id)
        {
            try
            {
                using NoticeRepository repoNotice = new(dbContext);
                Notice? notice = await repoNotice.SelectOne(id);
                return notice == null
                    ? Problem(string.Format(MessageProvider.NOT_FOUND, NOTICE), statusCode: StatusCodes.Status404NotFound)
                    : Ok(mapper.Map<NoticeResponse>(notice));
            }
            catch (Exception ex)
            {
                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }

        /// <summary>
        /// Admin: add a notice.
        /// </summary>
        [HttpPost]
        public async Task<IActionResult> Post(NoticeRequest request)
        {
            try
            {
                string? invalid = await Validate(request);
                if (invalid != null) return Problem(invalid, statusCode: StatusCodes.Status400BadRequest);

                Notice notice = mapper.Map<Notice>(request);
                Clean(notice);
                notice.Created_by_user_id = TokenId;
                notice.Modified_by = TokenName;
                notice.Modified_date = CurrentTime;

                using NoticeRepository repoNotice = new(dbContext);
                int result = await repoNotice.Insert(notice);
                return result > 0
                    ? Ok(new { id = notice.Id })
                    : Problem(string.Format(MessageProvider.INSERT_FAILED, NOTICE), statusCode: StatusCodes.Status500InternalServerError);
            }
            catch (Exception ex)
            {
                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }

        /// <summary>
        /// Admin: update a notice.
        /// </summary>
        [HttpPut]
        public async Task<IActionResult> Put(NoticeRequest request)
        {
            try
            {
                if (!request.Id.HasValue)
                    return Problem(string.Format(MessageProvider.NOT_FOUND, NOTICE), statusCode: StatusCodes.Status404NotFound);

                string? invalid = await Validate(request);
                if (invalid != null) return Problem(invalid, statusCode: StatusCodes.Status400BadRequest);

                using NoticeRepository repoNotice = new(dbContext);
                Notice? notice = await repoNotice.SelectOne(request.Id.Value);
                if (notice == null)
                    return Problem(string.Format(MessageProvider.NOT_FOUND, NOTICE), statusCode: StatusCodes.Status404NotFound);

                mapper.Map(request, notice);
                Clean(notice);
                notice.Modified_by = TokenName;
                notice.Modified_date = CurrentTime;

                await repoNotice.Update(notice);
                return Ok(new { id = notice.Id });
            }
            catch (Exception ex)
            {
                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }

        /// <summary>
        /// Admin: delete a notice.
        /// </summary>
        [HttpDelete("{id:int}")]
        public async Task<IActionResult> Delete(int id)
        {
            try
            {
                using NoticeRepository repoNotice = new(dbContext);
                Notice? notice = await repoNotice.SelectOne(id);
                if (notice == null)
                    return Problem(string.Format(MessageProvider.NOT_FOUND, NOTICE), statusCode: StatusCodes.Status404NotFound);

                await repoNotice.Delete(notice);
                return Ok(string.Format(MessageProvider.DELETE_SUCCESS, NOTICE));
            }
            catch (Exception ex)
            {
                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }

        /// <summary>
        /// Admin: switch a notice on or off.
        /// </summary>
        [HttpPut("update-status/{id:int}")]
        public async Task<IActionResult> UpdateStatus(int id)
        {
            try
            {
                using NoticeRepository repoNotice = new(dbContext);
                Notice? notice = await repoNotice.SelectOne(id);
                if (notice == null)
                    return Problem(string.Format(MessageProvider.NOT_FOUND, NOTICE), statusCode: StatusCodes.Status404NotFound);

                notice.Is_active = !notice.Is_active;
                notice.Modified_by = TokenName;
                notice.Modified_date = CurrentTime;
                await repoNotice.Update(notice);
                return Ok(new { id = notice.Id, is_active = notice.Is_active });
            }
            catch (Exception ex)
            {
                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }

        private static void Clean(Notice notice)
        {
            notice.Title = notice.Title.Trim();
            notice.Message = notice.Message.Trim();
            notice.Notice_type = Enum.Parse<Core.Enumeration.NoticeType>(notice.Notice_type).ToString();
        }

        private async Task<string?> Validate(NoticeRequest request)
        {
            if (request.Ends_at.HasValue && request.Ends_at <= request.Starts_at)
                return "End date and time must be after the start.";

            using LookupRepository repoLookup = new(dbContext);
            if (request.Route_id.HasValue && !await repoLookup.RouteExists(request.Route_id.Value)) return "The selected route does not exist.";
            if (request.Stop_id.HasValue && !await repoLookup.StopExists(request.Stop_id.Value)) return "The selected stop does not exist.";
            return null;
        }

        #endregion Admin
    }
}
