using Microsoft.AspNetCore.Mvc;

namespace Web.Areas.Admin.Controllers
{
    [Area("Admin")]
    public class RouteController : Controller
    {
        public IActionResult Index()
        {
            return View();
        }
    }
}
