using Api.Provider;
using AutoMapper;
using Core.Domain;
using Core.Enumeration;
using Core.Request;
using Core.Response;
using Infrastructure;
using Infrastructure.Base;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;

namespace Api.Controllers
{
    [Tags("Authenticate")]
    [Route("api/authenticate")]
    [ApiController]
    public class AuthenticateController : BaseController
    {
        private readonly UserRepository repoUser;
        private readonly TokenRepository repoToken;

        public AuthenticateController(IConfiguration configuration, IMapper mapper, DBContext dbContext,
            UserRepository repoUser, TokenRepository repoToken) : base(configuration, mapper, dbContext)
        {
            this.repoUser = repoUser;
            this.repoToken = repoToken;
        }

        /// <summary>
        /// Log in with email and password. Returns an access token (JWT) and a refresh token.
        /// </summary>
        /// <returns>200 - Tokens and user details, 401 - Wrong email/password or inactive account</returns>
        [HttpPost("login")]
        [ProducesResponseType(typeof(LoginResponse), StatusCodes.Status200OK)]
        public async Task<IActionResult> Login(LoginRequest request)
        {
            try
            {
                AspNetUsers? user = await repoUser.SelectByEmail(request.Email);

                if (user == null || !await repoUser.CheckPassword(user, request.Password))
                    return Problem(MessageProvider.INVALID_CREDENTIALS, statusCode: StatusCodes.Status401Unauthorized);

                if (!user.Is_active)
                    return Problem(MessageProvider.USER_INACTIVE, statusCode: StatusCodes.Status401Unauthorized);

                user.Last_login_date = CurrentTime;
                await repoUser.Update(user);

                return Ok(await repoToken.GenerateTokensAsync(user, RemoteIpAddress));
            }
            catch (Exception ex)
            {
                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }

        /// <summary>
        /// Register a new commuter account. New accounts always get the "User" role.
        /// </summary>
        /// <returns>200 - Success message, 400 - Email already registered or weak password</returns>
        [HttpPost("register")]
        public async Task<IActionResult> Register(RegisterRequest request)
        {
            try
            {
                if (await repoUser.EmailExists(request.Email))
                    return Problem(MessageProvider.EMAIL_ALREADY_REGISTERED, statusCode: StatusCodes.Status400BadRequest);

                AspNetUsers user = new()
                {
                    Name = request.Name.Trim(),
                    UserName = request.Email.Trim(),
                    Email = request.Email.Trim(),
                    PhoneNumber = request.Phone,
                    Is_active = true,
                    Created_date = CurrentTime
                };

                IdentityResult result = await repoUser.InsertUser(user, request.Password, RoleType.User.ToString());

                return result.Succeeded
                    ? Ok(MessageProvider.REGISTER_SUCCESS)
                    : Problem(string.Join(" ", result.Errors.Select(e => e.Description)), statusCode: StatusCodes.Status400BadRequest);
            }
            catch (Exception ex)
            {
                return Problem(ex.Message, statusCode: StatusCodes.Status500InternalServerError);
            }
        }

        /// <summary>
        /// Exchange a refresh token for a new access token and a new refresh token.
        /// </summary>
        [HttpPost("refresh-token")]
        [ProducesResponseType(typeof(LoginResponse), StatusCodes.Status200OK)]
        public async Task<IActionResult> RefreshToken(RefreshRequest request)
        {
            LoginResponse? response = await repoToken.RefreshTokenAsync(request.RefreshToken, RemoteIpAddress);

            return response == null
                ? Problem(MessageProvider.REFRESH_TOKEN_INVALID, statusCode: StatusCodes.Status401Unauthorized)
                : Ok(response);
        }

        /// <summary>
        /// Log out: the refresh token can no longer be used.
        /// </summary>
        [Authorize]
        [HttpPost("revoke-token")]
        public async Task<IActionResult> RevokeToken(RefreshRequest request)
        {
            bool revoked = await repoToken.RevokeTokenAsync(request.RefreshToken, RemoteIpAddress);

            return revoked
                ? Ok(MessageProvider.TOKEN_REVOKED)
                : Problem(MessageProvider.REFRESH_TOKEN_INVALID, statusCode: StatusCodes.Status404NotFound);
        }
    }
}
