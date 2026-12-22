using Microsoft.AspNetCore.Mvc;

namespace Web.Areas.Admin.Controllers
{
    /// <summary>Place stops on the map by clicking (Admin > Stop Locations).</summary>
    [Area("Admin")]
    public class StopLocationController : Controller
    {
        public IActionResult Index()
        {
            return View();
        }
    }
}
