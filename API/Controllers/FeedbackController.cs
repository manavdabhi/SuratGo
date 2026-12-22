using AutoMapper;
using Core.Domain;
using Core.Enumeration;
using Core.Request;
using Infrastructure;
using Infrastructure.Base;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace Api.Controllers
{
    [Tags("Public - Feedback")]
    [Route("api/feedback")]
    [ApiController]
    public class FeedbackController : BaseController
    {
        public FeedbackController(IConfiguration configuration, IMapper mapper, DBContext dbContext)
            : base(configuration, mapper, dbContext) { }

        /// <summary>
        /// Send feedback (wrong timing, wrong stop, suggestion...). Visitors can send it too;
        /// when a login token is sent, the feedback is linked to that user. Max 5 per minute per IP.
        /// </summary>
        [AllowAnonymous]
        [EnableRateLimiting("feedback")]
        [HttpPost]
        public async Task<IActionResult> Post(FeedbackRequest request)
        {
            try
            {
                using FeedbackRepository repoFeedback = new(dbContext);

                if (request.Route_id.HasValue && !await repoFeedback.RouteExists(request.Route_id.Value))
                    return Problem("The selected route does not exist.", statusCode: StatusCodes.Status400BadRequest);
                if (request.Stop_id.HasValue && !await repoFeedback.StopExists(request.Stop_id.Value))
                    return Problem("The selected stop does not exist.", statusCode: StatusCodes.Status400BadRequest);

                Feedback feedback = new()
                {
                    User_id = TokenId,
                    Feedback_type = Enum.Parse<FeedbackType>(request.Feedback_type).ToString(),
                    Route_id = request.Route_id,
                    Stop_id = request.Stop_id,
                    Message = request.Message.Trim(),
                    Status = FeedbackStatus.New.ToString()
                };

                int result = await repoFeedback.Insert(feedback);

                return result > 0
                    ? Ok(new { message = "Thank you! Your feedback has been sent." })
                    : Problem("Failed to send feedback.", statusCode: StatusCodes.Status500InternalServerError);
            }
            catch (Exception ex)
            {
                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }
    }
}
