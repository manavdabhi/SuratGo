/**
 * routes.js - list of routes with mode tabs and search (/routes).
 */
(() => {
    const listBox = document.getElementById("routeList");
    const countBox = document.getElementById("routeCount");
    const searchInput = document.getElementById("routeSearch");
    const tabs = document.getElementById("modeTabs");
    let modeId = "";
    let timer = null;
    let requestNo = 0;

    function routeCard(r) {
        return h("a", { class: "route-card", href: `/routes/${r.id}` },
            h("div", { class: "route-card-head" },
                SgUi.modeBadge(r.mode, r.route_number),
                h("div", null,
                    h("h3", null, r.name || `Route ${r.route_number}`),
                    r.name_gu ? h("p", { class: "muted", lang: "gu" }, r.name_gu) : null)),
            h("p", { class: "route-ends" }, h("span", null, r.origin || "-"), h("span", { class: "arrow", "aria-hidden": "true" }, "\u2192"), h("span", null, r.destination || "-")),
            h("ul", { class: "route-meta" },
                h("li", null, `${r.stop_count} stops`),
                r.total_distance_km !== null ? h("li", null, SgFmt.km(r.total_distance_km)) : null,
                h("li", null, r.first_bus ? `${SgFmt.time(r.first_bus)} \u2013 ${SgFmt.time(r.last_bus)}` : "Timings not added yet")));
    }

    async function load() {
        const myRequest = ++requestNo;
        SgUi.show(listBox, SgUi.loading("Loading routes..."));
        countBox.textContent = "";
        try {
            const routes = await SgApi.get("route/list", { modeId, q: searchInput.value.trim() });
            if (myRequest !== requestNo) return;
            countBox.textContent = `${routes.length} ${routes.length === 1 ? "route" : "routes"}`;
            SgUi.show(listBox, routes.length ? routes.map(routeCard) : SgUi.empty("No route matches your search."));
        }
        catch (error) {
            if (myRequest === requestNo) SgUi.show(listBox, SgUi.error(error.message));
        }
    }

    function selectTab(button) {
        [...tabs.children].forEach(tab => {
            tab.classList.toggle("is-active", tab === button);
            tab.setAttribute("aria-selected", String(tab === button));
        });
        modeId = button.dataset.mode;
        load();
    }

    async function loadModes() {
        try {
            const modes = await SgApi.get("transport-mode/name");
            modes.forEach(mode => tabs.appendChild(
                h("button", { type: "button", role: "tab", class: "tab", "aria-selected": "false", dataset: { mode: mode.id } }, mode.name)));
        }
        catch { /* tabs are optional; the list still works */ }
    }

    document.addEventListener("DOMContentLoaded", () => {
        tabs.addEventListener("click", event => {
            const button = event.target.closest(".tab");
            if (button) selectTab(button);
        });
        searchInput.addEventListener("input", () => {
            clearTimeout(timer);
            timer = setTimeout(load, 250);
        });
        loadModes();
        load();
    });
})();
