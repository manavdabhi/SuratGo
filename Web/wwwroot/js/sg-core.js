/**
 * sg-core.js - shared helpers for the SuratGo public pages (plain JavaScript).
 *   SgApi   : calls the SuratGo API (GET / POST) and turns errors into readable messages
 *   h()     : builds DOM elements safely (text is never parsed as HTML)
 *   SgFmt   : formats times, money, distance
 */
const SgApi = (() => {
    const base = (typeof ConfigApiUrl === "string" ? ConfigApiUrl : "/") + "api/";

    function buildUrl(path, params) {
        const url = new URL(base + path, window.location.origin);
        Object.entries(params || {}).forEach(([key, value]) => {
            if (value !== undefined && value !== null && value !== "") url.searchParams.set(key, value);
        });
        return url.toString();
    }

    async function request(method, path, { params, body } = {}) {
        const headers = { "Accept": "application/json" };
        if (body !== undefined) headers["Content-Type"] = "application/json";
        const token = localStorage.getItem("token");
        if (token) headers["Authorization"] = "Bearer " + token;

        let response;
        try {
            response = await fetch(buildUrl(path, params), {
                method, headers, body: body !== undefined ? JSON.stringify(body) : undefined
            });
        }
        catch {
            throw new Error("Cannot reach the SuratGo API. Please check that it is running.");
        }

        const text = await response.text();
        let data = null;
        try { data = text ? JSON.parse(text) : null; } catch { data = text; }

        if (!response.ok) {
            if (response.status === 429) throw new Error("Too many requests. Please wait a minute and try again.");
            if (data && data.errors) throw new Error(Object.values(data.errors).flat().join(" "));
            throw new Error((data && (data.detail || data.title)) || "Something went wrong, please try again.");
        }
        return data;
    }

    return {
        get: (path, params) => request("GET", path, { params }),
        post: (path, body) => request("POST", path, { body })
    };
})();

/** h("a", { href: "/x", class: "btn" }, "text", childNode) - creates an element. Strings become text. */
function h(tag, props, ...children) {
    const el = document.createElement(tag);
    Object.entries(props || {}).forEach(([key, value]) => {
        if (value === undefined || value === null || value === false) return;
        if (key === "class") el.className = value;
        else if (key === "dataset") Object.assign(el.dataset, value);
        else if (key.startsWith("on") && typeof value === "function") el.addEventListener(key.slice(2), value);
        else el.setAttribute(key, value === true ? "" : value);
    });
    children.flat(Infinity).forEach(child => {
        if (child === undefined || child === null || child === false) return;
        el.append(child instanceof Node ? child : document.createTextNode(String(child)));
    });
    return el;
}

const SgFmt = (() => {
    const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

    /** "13:30" -> "1:30 PM" */
    function time(hhmm) {
        if (!hhmm) return "-";
        const [hh, mm] = hhmm.split(":").map(Number);
        const suffix = hh >= 12 ? "PM" : "AM";
        return `${((hh + 11) % 12) + 1}:${String(mm).padStart(2, "0")} ${suffix}`;
    }

    const money = value => value === null || value === undefined ? "-" : "\u20B9" + Number(value).toLocaleString("en-IN", { maximumFractionDigits: 2 });
    const km = value => value === null || value === undefined ? "-" : Number(value).toLocaleString("en-IN", { maximumFractionDigits: 1 }) + " km";
    const minutes = value => value === null || value === undefined ? "-" : value + " min";

    /** "2026-12-19" or ISO datetime -> "19 Dec 2026" */
    function date(value) {
        if (!value) return "";
        const d = new Date(value.length === 10 ? value + "T00:00:00" : value);
        return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
    }

    /** Local yyyy-mm-dd */
    function isoDate(d) {
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    }

    return { time, money, km, minutes, date, isoDate, MONTHS };
})();

/** Shared bits of UI */
const SgUi = {
    modeBadge(mode, routeNumber) {
        const isBrts = (mode || "").toUpperCase() === "BRTS";
        return h("span", { class: "route-badge " + (isBrts ? "route-badge--brts" : "route-badge--city"), title: mode },
            h("small", null, isBrts ? "BRTS" : "BUS"), routeNumber);
    },
    loading(text = "Loading...") {
        return h("div", { class: "state state--loading", role: "status" }, h("span", { class: "spinner", "aria-hidden": "true" }), text);
    },
    empty(text) {
        return h("div", { class: "state state--empty" }, text);
    },
    error(text) {
        return h("div", { class: "state state--error", role: "alert" }, text);
    },
    /** Replace the contents of a container */
    show(container, ...nodes) {
        container.replaceChildren(...nodes.flat());
    }
};
