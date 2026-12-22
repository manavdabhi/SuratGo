/**
 * auth.js - the login stored in the browser (localStorage), same keys as Mulyankan.
 */
const AuthModule = (() => {

    const TOKEN_KEY = "token";
    const REFRESH_TOKEN_KEY = "refreshToken";
    const USER_KEY = "user";

    function getToken() { return localStorage.getItem(TOKEN_KEY) || ""; }
    function getRefreshToken() { return localStorage.getItem(REFRESH_TOKEN_KEY) || ""; }

    function getUser() {
        try { return JSON.parse(localStorage.getItem(USER_KEY)) || null; }
        catch { return null; }
    }

    /** Stores the response of /authenticate/login or /authenticate/refresh-token. */
    function saveLogin(data) {
        localStorage.setItem(TOKEN_KEY, data.token);
        localStorage.setItem(REFRESH_TOKEN_KEY, data.refreshToken);
        localStorage.setItem(USER_KEY, JSON.stringify({
            id: data.id,
            name: data.name,
            email: data.email,
            phone: data.phone
        }));
    }

    /** Roles inside the JWT (the "role" claim). */
    function getRolesFromToken() {
        const token = getToken();
        if (!token) return [];

        try {
            const base64 = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
            const payload = JSON.parse(decodeURIComponent(escape(atob(base64))));
            const roles = payload["role"] || payload["http://schemas.microsoft.com/ws/2008/06/identity/claims/role"] || [];
            return Array.isArray(roles) ? roles : [roles];
        }
        catch {
            return [];
        }
    }

    function isLoggedIn() { return !!getToken(); }
    function isAdmin() { return getRolesFromToken().includes("Admin"); }

    function clear() {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(REFRESH_TOKEN_KEY);
        localStorage.removeItem(USER_KEY);
    }

    /** Revokes the refresh token on the server, clears the browser and goes home. */
    function logout() {
        const refreshToken = getRefreshToken();
        const token = getToken();
        clear();

        if (!refreshToken || !token) {
            window.location.href = "/";
            return;
        }

        fetch(ApiUrl + "authenticate/revoke-token", {
            method: "POST",
            headers: { "Content-Type": "application/json", "Authorization": "Bearer " + token },
            body: JSON.stringify({ refreshToken })
        }).finally(() => { window.location.href = "/"; });
    }

    return { getToken, getRefreshToken, getUser, saveLogin, getRolesFromToken, isLoggedIn, isAdmin, clear, logout };
})();
