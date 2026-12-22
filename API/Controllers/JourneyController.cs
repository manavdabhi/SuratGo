using AutoMapper;
using Core;
using Infrastructure;
using Infrastructure.Base;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System.Globalization;

namespace Api.Controllers
{
    [Tags("Public - Journey")]
    [AllowAnonymous]
    [Route("api/journey")]
    [ApiController]
    public class JourneyController : BaseController
    {
        public JourneyController(IConfiguration configuration, IMapper mapper, DBContext dbContext)
            : base(configuration, mapper, dbContext) { }

        /// <summary>
        /// Direct buses (no change) from one stop to another, with fare and next departures.
        /// </summary>
        /// <param name="fromStopId">Starting stop</param>
        /// <param name="toStopId">Destination stop</param>
        /// <param name="date">Optional travel date, yyyy-MM-dd (default: today in Surat)</param>
        /// <param name="time">Optional time, HH:mm. Default: now for today, first bus for other days</param>
        [HttpGet("search")]
        public async Task<IActionResult> Search(int fromStopId, int toStopId, string? date, string? time)
        {
            try
            {
                if (fromStopId < 1 || toStopId < 1)
                    return Problem("Please choose both From and To stops.", statusCode: StatusCodes.Status400BadRequest);
                if (fromStopId == toStopId)
                    return Problem("From and To cannot be the same stop.", statusCode: StatusCodes.Status400BadRequest);

                DateTime now = Utility.IndiaNow();
                DateTime travelDate = now.Date;

                if (!string.IsNullOrWhiteSpace(date))
                {
                    if (!DateTime.TryParseExact(date, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out travelDate))
                        return Problem("Date must be in yyyy-MM-dd format.", statusCode: StatusCodes.Status400BadRequest);
                    if (travelDate < now.Date.AddDays(-1) || travelDate > now.Date.AddDays(90))
                        return Problem("Please choose a date within the next 90 days.", statusCode: StatusCodes.Status400BadRequest);
                }

                int? afterMinutes = null;
                if (!string.IsNullOrWhiteSpace(time))
                {
                    if (!TimeOnly.TryParseExact(time, "HH:mm", CultureInfo.InvariantCulture, DateTimeStyles.None, out TimeOnly at))
                        return Problem("Time must be in HH:mm format.", statusCode: StatusCodes.Status400BadRequest);
                    afterMinutes = at.Hour * 60 + at.Minute;
                }
                else if (travelDate == now.Date)
                {
                    afterMinutes = now.Hour * 60 + now.Minute;
                }

                using JourneyRepository repoJourney = new(dbContext);
                var result = await repoJourney.Search(fromStopId, toStopId, travelDate, afterMinutes);
                return Ok(result);
            }
            catch (Exception ex)
            {
                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }
    }
}
