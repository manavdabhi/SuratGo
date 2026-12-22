/**
 * route-detail.js - one route: stops in order, route facts, frequency (/routes/{id}).
 */
(() => {
    const page = document.getElementById("routePage");
    const routeId = page.dataset.routeId;
    const stopList = document.getElementById("stopList");
    const directionTabs = document.getElementById("directionTabs");
    let route = null;
    let direction = Number(new URLSearchParams(window.location.search).get("dir")) === 2 ? 2 : 1;

    const stopsOf = dir => route.stops.filter(s => s.direction === dir);
    const lastStopName = dir => { const list = stopsOf(dir); return list.length ? list[list.length - 1].name : ""; };

    function renderTabs() {
        const dirs = [1, 2].filter(d => stopsOf(d).length);
        if (!dirs.includes(direction)) direction = dirs[0] || 1;
        SgUi.show(directionTabs, dirs.map(d => h("button", {
            type: "button", role: "tab", class: "tab" + (d === direction ? " is-active" : ""),
            "aria-selected": String(d === direction), onclick: () => { direction = d; renderAll(); }
        }, `To ${lastStopName(d)}`)));
    }

    function renderStops() {
        const stops = stopsOf(direction);
        if (!stops.length) { SgUi.show(stopList, SgUi.empty("No stops added for this route yet.")); return; }
        SgUi.show(stopList, stops.map((s, i) => h("li", { class: "timeline-item" + (i === 0 || i === stops.length - 1 ? " is-end" : "") },
            h("span", { class: "timeline-dot", "aria-hidden": "true" }),
            h("div", { class: "timeline-body" },
                h("a", { href: `/stops/${s.stop_id}` }, s.name),
                s.name_gu ? h("span", { class: "muted", lang: "gu" }, s.name_gu) : null),
            h("span", { class: "timeline-meta" },
                s.minutes !== null ? `${s.minutes} min` : "",
                s.distance_km !== null ? h("small", null, SgFmt.km(s.distance_km)) : null))));
    }

    function renderFacts() {
        const freq = route.frequencies.filter(f => f.direction === direction);
        const first = freq.length ? freq.map(f => f.window_start).sort()[0] : null;
        const last = freq.length ? freq.map(f => f.window_end).sort().slice(-1)[0] : null;
        const fact = (label, value) => [h("dt", null, label), h("dd", null, value || "-")];

        SgUi.show(document.getElementById("routeFacts"),
            fact("Mode", route.mode),
            fact("Operator", route.operator_phone ? `${route.operator} (${route.operator_phone})` : route.operator),
            fact("Length", SgFmt.km(route.total_distance_km)),
            fact("Stops", String(stopsOf(direction).length)),
            fact("Service hours", first ? `${SgFmt.time(first)} \u2013 ${SgFmt.time(last)}` : "-"),
            fact("Data source", route.data_source),
            fact("Last checked", route.last_verified_at ? SgFmt.date(route.last_verified_at) : "-"));
    }

    function renderFrequency() {
        const box = document.getElementById("frequencyTable");
        const freq = route.frequencies.filter(f => f.direction === direction);
        document.getElementById("scheduleLink").href = `/schedules?route=${route.id}&direction=${direction}`;
        if (!freq.length) { SgUi.show(box, SgUi.empty("No timetable added yet.")); return; }

        const days = [...new Map(freq.map(f => [f.day_type_id, f.day_type])).entries()];
        SgUi.show(box, days.map(([dayId, dayName]) => h("div", { class: "freq-day" },
            h("h3", null, dayName),
            h("ul", null, freq.filter(f => f.day_type_id === dayId).map(f =>
                h("li", null, h("span", null, `${SgFmt.time(f.window_start)} \u2013 ${SgFmt.time(f.window_end)}`), h("strong", null, `every ${f.headway_minutes} min`)))))));
    }

    function renderAll() {
        renderTabs();
        renderStops();
        renderFacts();
        renderFrequency();
    }

    async function load() {
        SgUi.show(stopList, SgUi.loading("Loading route..."));
        try {
            route = await SgApi.get(`route/${routeId}`);
            document.title = `Route ${route.route_number} - SuratGo`;
            SgUi.show(document.getElementById("routeTitle"), SgUi.modeBadge(route.mode, route.route_number), " ", route.name || `Route ${route.route_number}`);
            document.getElementById("routeSubtitle").textContent = `${route.mode} \u00B7 ${route.origin} \u2194 ${route.destination}`;
            renderAll();
        }
        catch (error) {
            SgUi.show(stopList, SgUi.error(error.message));
        }
    }

    document.addEventListener("DOMContentLoaded", load);
})();
