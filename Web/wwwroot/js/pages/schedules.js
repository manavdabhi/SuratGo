/**
 * schedules.js - every departure from a stop for a route, direction and day (/schedules).
 * Departures are worked out from the route's frequency windows:
 *   window start, + headway, + headway ... up to window end, plus the minutes from the first stop.
 */
(() => {
    const params = new URLSearchParams(window.location.search);
    const routeSelect = document.getElementById("scheduleRoute");
    const directionSelect = document.getElementById("scheduleDirection");
    const stopSelect = document.getElementById("scheduleStop");
    const daySelect = document.getElementById("scheduleDay");
    const timesBox = document.getElementById("scheduleTimes");
    let route = null;
    let todayDayTypeId = null;

    const toMinutes = hhmm => { const [hh, mm] = hhmm.split(":").map(Number); return hh * 60 + mm; };
    const toHHMM = m => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

    /** Weekday / Saturday / Sunday and Holiday for today */
    function todayDayName() {
        const day = new Date().getDay();
        return day === 0 ? "Sunday and Holiday" : day === 6 ? "Saturday" : "Weekday";
    }

    function departures() {
        const direction = Number(directionSelect.value);
        const dayTypeId = Number(daySelect.value);
        const stop = route.stops.find(s => s.direction === direction && String(s.stop_id) === stopSelect.value);
        const offset = stop && stop.minutes !== null ? stop.minutes : 0;

        const times = new Set();
        route.frequencies
            .filter(f => f.direction === direction && f.day_type_id === dayTypeId)
            .forEach(f => {
                for (let t = toMinutes(f.window_start); t <= toMinutes(f.window_end); t += f.headway_minutes) {
                    if (t + offset < 1440) times.add(t + offset);
                }
            });
        return [...times].sort((a, b) => a - b);
    }

    function render() {
        if (!route) return;
        const list = departures();
        const isToday = Number(daySelect.value) === todayDayTypeId;
        const now = new Date();
        const nowMin = now.getHours() * 60 + now.getMinutes();
        const nextMin = isToday ? list.find(m => m >= nowMin) : undefined;

        const stopName = stopSelect.options[stopSelect.selectedIndex]?.text || "";
        document.getElementById("scheduleTitle").textContent = `Route ${route.route_number} from ${stopName}`;
        document.getElementById("scheduleNote").textContent = list.length
            ? `${list.length} buses \u00B7 first ${SgFmt.time(toHHMM(list[0]))} \u00B7 last ${SgFmt.time(toHHMM(list[list.length - 1]))}`
            : "";

        if (!list.length) {
            SgUi.show(timesBox, SgUi.empty(route.frequencies.length ? "No buses on this day." : "The timetable for this route has not been added yet."));
            return;
        }

        // Group by hour
        const byHour = new Map();
        list.forEach(m => {
            const hour = Math.floor(m / 60);
            if (!byHour.has(hour)) byHour.set(hour, []);
            byHour.get(hour).push(m);
        });

        SgUi.show(timesBox, h("div", { class: "hour-grid" }, [...byHour.entries()].map(([hour, mins]) => h("div", { class: "hour-row" },
            h("span", { class: "hour" }, SgFmt.time(toHHMM(hour * 60)).replace(":00", "")),
            h("div", { class: "chips" }, mins.map(m => h("span", {
                class: "chip" + (m === nextMin ? " chip--strong" : "") + (isToday && m < nowMin ? " chip--past" : ""),
                title: m === nextMin ? "Next bus" : null
            }, toHHMM(m))))))));

        const params = new URLSearchParams({ route: route.id, direction: directionSelect.value, stop: stopSelect.value });
        history.replaceState(null, "", "/schedules?" + params.toString());
    }

    function fillStops(preferredStopId) {
        const direction = Number(directionSelect.value);
        stopSelect.replaceChildren(...route.stops.filter(s => s.direction === direction)
            .map(s => new Option(s.name, s.stop_id)));
        stopSelect.disabled = false;
        if (preferredStopId && [...stopSelect.options].some(o => o.value === String(preferredStopId))) stopSelect.value = String(preferredStopId);
    }

    async function loadRoute(routeId, preferredDirection, preferredStopId) {
        route = null;
        directionSelect.disabled = stopSelect.disabled = true;
        if (!routeId) { SgUi.show(timesBox, SgUi.empty("Choose a route to see its departure times.")); return; }

        SgUi.show(timesBox, SgUi.loading("Loading timetable..."));
        try {
            route = await SgApi.get(`route/${routeId}`);
            const dirs = [1, 2].filter(d => route.stops.some(s => s.direction === d));
            directionSelect.replaceChildren(...dirs.map(d => {
                const stops = route.stops.filter(s => s.direction === d);
                return new Option(`Towards ${stops[stops.length - 1].name}`, d);
            }));
            directionSelect.disabled = false;
            if (dirs.includes(Number(preferredDirection))) directionSelect.value = String(preferredDirection);
            fillStops(preferredStopId);
            render();
        }
        catch (error) {
            SgUi.show(timesBox, SgUi.error(error.message));
        }
    }

    async function init() {
        try {
            const [routes, days] = await Promise.all([SgApi.get("route/list"), SgApi.get("day-type/name")]);

            daySelect.replaceChildren(...days.map(d => new Option(d.name, d.id)));
            const today = days.find(d => d.name === todayDayName());
            todayDayTypeId = today ? today.id : null;
            if (today) daySelect.value = String(today.id);

            const groups = new Map();
            routes.forEach(r => { if (!groups.has(r.mode)) groups.set(r.mode, []); groups.get(r.mode).push(r); });
            routeSelect.replaceChildren(new Option("Choose a route", ""),
                ...[...groups.entries()].map(([mode, list]) => {
                    const group = h("optgroup", { label: mode });
                    list.forEach(r => group.appendChild(new Option(`${r.route_number} \u00B7 ${r.name || ""}`, r.id)));
                    return group;
                }));

            const wanted = params.get("route");
            if (wanted && routes.some(r => String(r.id) === wanted)) {
                routeSelect.value = wanted;
                await loadRoute(wanted, params.get("direction"), params.get("stop"));
            } else {
                SgUi.show(timesBox, SgUi.empty("Choose a route to see its departure times."));
            }
        }
        catch (error) {
            routeSelect.replaceChildren(new Option("Could not load routes", ""));
            SgUi.show(timesBox, SgUi.error(error.message));
        }
    }

    document.addEventListener("DOMContentLoaded", () => {
        routeSelect.addEventListener("change", () => loadRoute(routeSelect.value));
        directionSelect.addEventListener("change", () => { fillStops(); render(); });
        stopSelect.addEventListener("change", render);
        daySelect.addEventListener("change", render);
        init();
    });
})();
