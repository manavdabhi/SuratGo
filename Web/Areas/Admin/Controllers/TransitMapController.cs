using Microsoft.AspNetCore.Mvc;

namespace Web.Areas.Admin.Controllers
{
    /// <summary>Edit the transit map of the website (Admin > Transit Map).</summary>
    [Area("Admin")]
    public class TransitMapController : Controller
    {
        public IActionResult Index()
        {
            return View();
        }
    }
}
