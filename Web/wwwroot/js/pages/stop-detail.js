/**
 * stop-detail.js - one stop and the buses that stop there (/stops/{id}).
 */
(() => {
    const stopId = document.getElementById("stopPage").dataset.stopId;
    const box = document.getElementById("stopRoutes");

    async function load() {
        SgUi.show(box, SgUi.loading("Loading stop..."));
        try {
            const stop = await SgApi.get(`stop/${stopId}`);
            document.title = `${stop.name} - SuratGo`;
            document.getElementById("stopTitle").textContent = stop.name;
            document.getElementById("stopSubtitle").textContent = [stop.name_gu, stop.area, stop.stop_code ? `Stop code ${stop.stop_code}` : null].filter(Boolean).join(" \u00B7 ");

            // A route through the last stop of a direction has no "onward" buses there; still list it.
            if (!stop.routes.length) { SgUi.show(box, SgUi.empty("No bus routes use this stop yet.")); return; }

            SgUi.show(box, h("ul", { class: "stop-routes" }, stop.routes.map(r => h("li", null,
                SgUi.modeBadge(r.mode, r.route_number),
                h("div", { class: "grow" },
                    h("a", { href: `/routes/${r.route_id}?dir=${r.direction}` }, r.name || `Route ${r.route_number}`),
                    h("span", { class: "muted" }, "Towards ", r.towards)),
                h("a", { class: "link-blue", href: `/schedules?route=${r.route_id}&direction=${r.direction}&stop=${stop.id}` }, "Times \u2192")))));
        }
        catch (error) {
            SgUi.show(box, SgUi.error(error.message));
        }
    }

    document.addEventListener("DOMContentLoaded", load);
})();
