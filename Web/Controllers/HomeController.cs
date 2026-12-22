using Microsoft.AspNetCore.Mvc;
using System.Diagnostics;
using Web.Models;

namespace Web.Controllers
{
    /// <summary>
    /// Public website pages. Each page is plain HTML; its data comes from the API through
    /// JavaScript in wwwroot/js/pages (the same way the Admin pages work).
    /// </summary>
    public class HomeController : Controller
    {
        public IActionResult Index() => View();

        /// <summary>A to B results. Query: from, fromName, to, toName, date</summary>
        [HttpGet("journey")]
        public IActionResult Journey() => View();

        [HttpGet("routes")]
        public IActionResult Routes() => View();

        [HttpGet("routes/{id:int}")]
        public IActionResult RouteDetail(int id)
        {
            ViewData["RouteId"] = id;
            return View();
        }

        [HttpGet("stops/{id:int}")]
        public IActionResult StopDetail(int id)
        {
            ViewData["StopId"] = id;
            return View();
        }

        /// <summary>Departure times. Query: route (optional)</summary>
        [HttpGet("schedules")]
        public IActionResult Schedules() => View();

        /// <summary>Transit map. Query: from, to, route (all optional)</summary>
        [HttpGet("map")]
        public IActionResult Map() => View();

        [HttpGet("fares")]
        public IActionResult Fares() => View();

        [HttpGet("help")]
        public IActionResult Help() => View();

        [HttpGet("notices")]
        public IActionResult Notices() => View();

        [ResponseCache(Duration = 0, Location = ResponseCacheLocation.None, NoStore = true)]
        public IActionResult Error()
        {
            return View(new ErrorViewModel { RequestId = Activity.Current?.Id ?? HttpContext.TraceIdentifier });
        }
    }
}
