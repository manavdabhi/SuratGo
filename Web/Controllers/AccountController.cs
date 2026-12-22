using Microsoft.AspNetCore.Mvc;

namespace Web.Controllers
{
    /// <summary>Login and register pages. The forms call the API from JavaScript (js/account/*.js).</summary>
    public class AccountController : Controller
    {
        public IActionResult Login()
        {
            return View();
        }

        public IActionResult Register()
        {
            return View();
        }
    }
}
