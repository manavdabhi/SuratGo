/**
 * route-guard.js - loaded only by the Admin layout.
 * Sends visitors to the login page and non-admins to the home page.
 * (The real protection is in the API: every admin endpoint has [Authorize(Roles = "Admin")].)
 */
const RouteGuard = (() => {

    function checkAdminAccess() {
        if (!AuthModule.isLoggedIn()) {
            const returnUrl = encodeURIComponent(window.location.pathname + window.location.search);
            window.location.href = "/account/login?returnUrl=" + returnUrl;
            return false;
        }

        if (!AuthModule.isAdmin()) {
            sessionStorage.setItem("unauthorized_msg", "You are not authorized to access the admin panel.");
            window.location.href = "/";
            return false;
        }

        return true;
    }

    return { checkAdminAccess };
})();
