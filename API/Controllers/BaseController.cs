using AutoMapper;
using Infrastructure.Base;
using Microsoft.AspNetCore.Mvc;
using Npgsql;
using System.Security.Claims;

namespace Api.Controllers
{
    public class BaseController : ControllerBase
    {
        protected readonly IConfiguration configuration;
        protected readonly IMapper mapper;
        protected readonly DBContext dbContext;

        public BaseController(IConfiguration configuration, IMapper mapper, DBContext dbContext)
        {
            this.configuration = configuration;
            this.mapper = mapper;
            this.dbContext = dbContext;
        }

        /// <summary>aspnet_users.id of the logged-in user, or null for a visitor.</summary>
        protected string? TokenId => User.FindFirstValue("Id");

        protected int? TokenUserId => int.TryParse(User.FindFirstValue("UserId"), out int id) ? id : null;

        protected string TokenName => User.FindFirstValue("Name") ?? string.Empty;

        protected List<string> TokenRole => User.FindAll(ClaimTypes.Role).Select(claim => claim.Value).ToList();

        protected DateTime CurrentTime => DateTime.Now;

        protected string RemoteIpAddress =>
            Request.Headers.TryGetValue("X-Forwarded-For", out var forwarded) && !string.IsNullOrEmpty(forwarded)
                ? forwarded.ToString()
                : HttpContext.Connection.RemoteIpAddress?.MapToIPv4().ToString() ?? string.Empty;

        /// <summary>Name of the PostgreSQL constraint that failed (e.g. uk_transport_mode_name), if any.</summary>
        protected static string? FailedConstraint(Exception ex) =>
            (ex.InnerException as PostgresException ?? ex as PostgresException)?.ConstraintName;

        /// <summary>True when a delete failed because other rows still point at this one.</summary>
        protected static bool IsForeignKeyViolation(Exception ex) =>
            (ex.InnerException as PostgresException ?? ex as PostgresException)?.SqlState == PostgresErrorCodes.ForeignKeyViolation;
    }
}
