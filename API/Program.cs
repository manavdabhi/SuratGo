using Api.Provider;
using Core.Domain;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi.Models;
using Swashbuckle.AspNetCore.SwaggerUI;
using System.Text;
using System.Threading.RateLimiting;

// PostgreSQL date/time: allow DateTime.Now with timestamptz columns (same as Mulyankan).
// Must run before anything touches Npgsql.
AppContext.SetSwitch("Npgsql.EnableLegacyTimestampBehavior", true);

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddControllers();
builder.Services.AddEndpointsApiExplorer();

#region Database + ASP.NET Identity

string connectionString = builder.Configuration.GetConnectionString("DBConnectionString")
    ?? throw new InvalidOperationException("ConnectionStrings:DBConnectionString is not set. Add it to User Secrets (see README.md).");

builder.Services.AddDbContext<Infrastructure.Base.DBContext>(options => options.UseNpgsql(connectionString));

builder.Services
    .AddIdentityCore<AspNetUsers>(options =>
    {
        options.User.RequireUniqueEmail = true;
        options.Password.RequiredLength = 6;
        options.Password.RequireDigit = true;
        options.Password.RequireLowercase = true;
        options.Password.RequireUppercase = false;
        options.Password.RequireNonAlphanumeric = false;
    })
    .AddRoles<IdentityRole>()
    .AddEntityFrameworkStores<Infrastructure.Base.DBContext>()
    .AddDefaultTokenProviders();

#endregion Database + ASP.NET Identity

#region JWT

builder.Services.Configure<Core.JwtSettings>(builder.Configuration.GetSection("JWT"));
Core.JwtSettings jwt = builder.Configuration.GetSection("JWT").Get<Core.JwtSettings>() ?? new();

if (Encoding.UTF8.GetByteCount(jwt.Secret) < 32)
    throw new InvalidOperationException("JWT:Secret must be at least 32 characters. Add it to User Secrets (see README.md).");

builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidateAudience = true,
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            ValidIssuer = jwt.Issuer,
            ValidAudience = jwt.Audience,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwt.Secret)),
            ClockSkew = TimeSpan.FromSeconds(30)
        };

        options.Events = new JwtBearerEvents
        {
            OnForbidden = async context =>
            {
                context.Response.StatusCode = StatusCodes.Status403Forbidden;
                await context.Response.WriteAsJsonAsync(new ProblemDetails
                {
                    Status = StatusCodes.Status403Forbidden,
                    Title = "Forbidden",
                    Detail = MessageProvider.USER_UNAUTHORIZED
                });
            }
        };
    });

builder.Services.AddAuthorization();

#endregion JWT

#region Swagger

builder.Services.AddSwaggerGen(swagger =>
{
    swagger.SwaggerDoc("v1", new OpenApiInfo { Title = "SuratGo API - " + builder.Environment.EnvironmentName, Version = "v1" });

    swagger.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
    {
        Name = "Authorization",
        Type = SecuritySchemeType.Http,
        Scheme = "Bearer",
        BearerFormat = "JWT",
        In = ParameterLocation.Header,
        Description = "Paste the token from /api/authenticate/login"
    });

    swagger.AddSecurityRequirement(new OpenApiSecurityRequirement
    {
        {
            new OpenApiSecurityScheme { Reference = new OpenApiReference { Type = ReferenceType.SecurityScheme, Id = "Bearer" } },
            Array.Empty<string>()
        }
    });

    // <summary> comments on controllers show up in Swagger.
    string xmlFile = Path.Combine(AppContext.BaseDirectory, "API.xml");
    if (File.Exists(xmlFile))
        swagger.IncludeXmlComments(xmlFile);
});

#endregion Swagger

#region AutoMapper

builder.Services.AddAutoMapper(config =>
{
    // AutoMapper 15+ reads a license key; without one it only logs a warning.
    config.LicenseKey = builder.Configuration["AutoMapper:LicenseKey"];
    config.AddProfile<Core.AutoMapperProfile>();
});

#endregion AutoMapper

#region CORS

// The Web project runs on a different port, so the API must allow it.
string[] allowedOrigins = builder.Configuration.GetSection("AllowedOrigins").Get<string[]>() ?? Array.Empty<string>();
builder.Services.AddCors(options => options.AddDefaultPolicy(policy =>
    policy.WithOrigins(allowedOrigins).AllowAnyHeader().AllowAnyMethod()));

#endregion CORS

#region Rate limiting

// Public forms that write to the database (feedback): max 5 requests per minute per IP address.
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddPolicy("feedback", httpContext => RateLimitPartition.GetFixedWindowLimiter(
        httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 5, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 }));
});

#endregion Rate limiting

builder.Services.AddScoped<Infrastructure.UserRepository>();
builder.Services.AddScoped<Infrastructure.TokenRepository>();

var app = builder.Build();

app.UseSwagger();
app.UseSwaggerUI(options =>
{
    options.DocumentTitle = "SuratGo API - " + app.Environment.EnvironmentName;
    options.DocExpansion(DocExpansion.None);
    options.DefaultModelRendering(ModelRendering.Model);
    options.EnablePersistAuthorization();
});

app.UseHttpsRedirection();
app.UseCors();
app.UseRateLimiter();

app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();

await AdminSeeder.SeedAsync(app.Services, app.Configuration, app.Logger);

app.Run();
