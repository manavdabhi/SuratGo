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
    [Tags("Transport Mode")]
    [Authorize(Roles = "Admin")]
    [Route("api/transport-mode")]
    [ApiController]
    public class TransportModeController : BaseController
    {
        private const string TRANSPORT_MODE = "Transport Mode";

        public TransportModeController(IConfiguration configuration, IMapper mapper, DBContext dbContext)
            : base(configuration, mapper, dbContext) { }

        /// <summary>
        /// Get list of transport modes (admin table).
        /// </summary>
        /// <param name="id">Optional: only this transport mode</param>
        /// <param name="isActive">Optional: only active (true) or inactive (false)</param>
        [HttpGet("get")]
        public async Task<IActionResult> Get(short? id, bool? isActive)
        {
            try
            {
                using TransportModeRepository repoTransportMode = new(dbContext);
                return Ok(await repoTransportMode.SelectAll(id, isActive));
            }
            catch (Exception ex)
            {
                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }

        /// <summary>
        /// Get id and name of active transport modes (for dropdowns). Public.
        /// </summary>
        [AllowAnonymous]
        [HttpGet("name")]
        [ProducesResponseType(typeof(List<SelectListResponse>), StatusCodes.Status200OK)]
        public async Task<IActionResult> GetName()
        {
            try
            {
                using TransportModeRepository repoTransportMode = new(dbContext);
                return Ok(await repoTransportMode.SelectName());
            }
            catch (Exception ex)
            {
                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }

        /// <summary>
        /// Get details of a transport mode by id.
        /// </summary>
        [HttpGet("{id}")]
        [ProducesResponseType(typeof(TransportModeResponse), StatusCodes.Status200OK)]
        public async Task<IActionResult> GetOne(short id)
        {
            try
            {
                using TransportModeRepository repoTransportMode = new(dbContext);
                TransportMode? transportMode = await repoTransportMode.SelectOne(id);

                return transportMode == null
                    ? Problem(string.Format(MessageProvider.NOT_FOUND, TRANSPORT_MODE), statusCode: StatusCodes.Status404NotFound)
                    : Ok(mapper.Map<TransportModeResponse>(transportMode));
            }
            catch (Exception ex)
            {
                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }

        /// <summary>
        /// Create a new transport mode.
        /// </summary>
        /// <returns>200 - Created transport mode, 400 - Name already exists</returns>
        [HttpPost]
        public async Task<IActionResult> Post(TransportModeRequest request)
        {
            try
            {
                TransportMode transportMode = mapper.Map<TransportMode>(request);
                transportMode.Modified_by = TokenName;
                transportMode.Modified_date = CurrentTime;

                using TransportModeRepository repoTransportMode = new(dbContext);
                int result = await repoTransportMode.Insert(transportMode);

                return result > 0
                    ? Ok(mapper.Map<TransportModeResponse>(transportMode))
                    : Problem(string.Format(MessageProvider.INSERT_FAILED, TRANSPORT_MODE), statusCode: StatusCodes.Status500InternalServerError);
            }
            catch (Exception ex)
            {
                if (FailedConstraint(ex) == "uk_transport_mode_name")
                    return Problem(string.Format(MessageProvider.ALREADY_EXISTS, "Transport Mode name"), statusCode: StatusCodes.Status400BadRequest);

                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }

        /// <summary>
        /// Update a transport mode.
        /// </summary>
        [HttpPut]
        public async Task<IActionResult> Put(TransportModeRequest request)
        {
            try
            {
                if (!request.Id.HasValue || request.Id < 1)
                    return Problem(string.Format(MessageProvider.NOT_FOUND, TRANSPORT_MODE), statusCode: StatusCodes.Status404NotFound);

                using TransportModeRepository repoTransportMode = new(dbContext);
                TransportMode? transportMode = await repoTransportMode.SelectOne(request.Id.Value);

                if (transportMode == null)
                    return Problem(string.Format(MessageProvider.NOT_FOUND, TRANSPORT_MODE), statusCode: StatusCodes.Status404NotFound);

                mapper.Map(request, transportMode);
                transportMode.Modified_by = TokenName;
                transportMode.Modified_date = CurrentTime;

                int result = await repoTransportMode.Update(transportMode);

                return result > 0
                    ? Ok(mapper.Map<TransportModeResponse>(transportMode))
                    : Problem(string.Format(MessageProvider.UPDATE_FAILED, TRANSPORT_MODE), statusCode: StatusCodes.Status500InternalServerError);
            }
            catch (Exception ex)
            {
                if (FailedConstraint(ex) == "uk_transport_mode_name")
                    return Problem(string.Format(MessageProvider.ALREADY_EXISTS, "Transport Mode name"), statusCode: StatusCodes.Status400BadRequest);

                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }

        /// <summary>
        /// Delete a transport mode. Fails if routes, stops or fares still use it.
        /// </summary>
        [HttpDelete("{id}")]
        public async Task<IActionResult> Delete(short id)
        {
            try
            {
                using TransportModeRepository repoTransportMode = new(dbContext);
                TransportMode? transportMode = await repoTransportMode.SelectOne(id);

                if (transportMode == null)
                    return Problem(string.Format(MessageProvider.NOT_FOUND, TRANSPORT_MODE), statusCode: StatusCodes.Status404NotFound);

                await repoTransportMode.Delete(transportMode);
                return Ok(string.Format(MessageProvider.DELETE_SUCCESS, TRANSPORT_MODE));
            }
            catch (Exception ex)
            {
                if (IsForeignKeyViolation(ex))
                    return Problem(MessageProvider.CHILD_FOUND, statusCode: StatusCodes.Status400BadRequest);

                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }

        /// <summary>
        /// Switch a transport mode between active and inactive.
        /// </summary>
        [HttpPut("update-status/{id}")]
        public async Task<IActionResult> UpdateStatus(short id)
        {
            try
            {
                using TransportModeRepository repoTransportMode = new(dbContext);
                TransportMode? transportMode = await repoTransportMode.SelectOne(id);

                if (transportMode == null)
                    return Problem(string.Format(MessageProvider.NOT_FOUND, TRANSPORT_MODE), statusCode: StatusCodes.Status404NotFound);

                transportMode.Is_active = !transportMode.Is_active;
                transportMode.Modified_by = TokenName;
                transportMode.Modified_date = CurrentTime;

                int result = await repoTransportMode.Update(transportMode);

                return result > 0
                    ? Ok(mapper.Map<TransportModeResponse>(transportMode))
                    : Problem(string.Format(MessageProvider.UPDATE_FAILED, TRANSPORT_MODE), statusCode: StatusCodes.Status500InternalServerError);
            }
            catch (Exception ex)
            {
                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }
    }
}
