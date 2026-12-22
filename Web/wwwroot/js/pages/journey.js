/**
 * journey.js - A to B results page (/journey?from=..&to=..&date=..).
 * Direct buses show only the stops between your two stops.
 * With no direct bus, trips with one or two changes are shown, bus by bus.
 */
(() => {
    const params = new URLSearchParams(window.location.search);
    const results = document.getElementById("journeyResults");

    /** Next departure chips for one bus. */
    function nextBuses(leg, isToday) {
        if (leg.next_buses && leg.next_buses.length) {
            return h("div", { class: "chips" }, leg.next_buses.map((t, i) =>
                h("span", { class: "chip" + (i === 0 ? " chip--strong" : "") }, SgFmt.time(t))));
        }
        return h("p", { class: "muted" }, leg.first_bus ? (isToday ? "No more buses today." : "No buses on this day.") : "Timetable not added yet.");
    }

    /** Only the stops ridden through, from boarding stop to getting-off stop. */
    function rideStops(leg, open) {
        const stops = leg.stops || [];
        return h("details", { class: "ride-stops", open: open || null },
            h("summary", null,
                h("span", null, `${leg.from_stop} \u2192 ${leg.to_stop}`),
                h("span", { class: "muted" }, ` \u00B7 ${leg.stops_count} ${leg.stops_count === 1 ? "stop" : "stops"}`)),
            h("ol", { class: "timeline timeline--ride" }, stops.map((s, i) =>
                h("li", { class: "timeline-item" + (i === 0 || i === stops.length - 1 ? " is-end" : "") },
                    h("span", { class: "timeline-dot", "aria-hidden": "true" }),
                    h("div", { class: "timeline-body" },
                        h("a", { href: `/stops/${s.stop_id}` }, s.name),
                        s.name_gu ? h("span", { class: "muted", lang: "gu" }, s.name_gu) : null,
                        i === 0 ? h("small", { class: "ride-tag" }, "Get on") : i === stops.length - 1 ? h("small", { class: "ride-tag" }, "Get off") : null),
                    h("span", { class: "timeline-meta" }, s.minutes !== null && s.minutes !== undefined ? `${s.minutes} min` : "")))));
    }

    function stats(items) {
        return h("dl", { class: "result-stats" }, items.map(([label, value, cls]) =>
            h("div", null, h("dt", null, label), h("dd", cls ? { class: cls } : null, value))));
    }

    /** A direct bus. */
    function directCard(r, isToday, fromId, first) {
        return h("article", { class: "result-card" },
            h("div", { class: "result-main" },
                SgUi.modeBadge(r.mode, r.route_number),
                h("div", null,
                    h("h3", null, r.name || `Route ${r.route_number}`),
                    h("p", { class: "muted" }, "Towards ", h("strong", null, r.towards)))),
            h("div", { class: "result-next" }, h("span", { class: "label" }, isToday ? "Next buses" : "First buses"), nextBuses(r, isToday)),
            stats([
                ["Travel time", SgFmt.minutes(r.minutes)],
                ["Stops", String(r.stops_count)],
                ["Distance", SgFmt.km(r.distance_km)],
                ["Fare", SgFmt.money(r.fare), "fare"]]),
            h("div", { class: "result-wide" }, rideStops(r, first)),
            h("div", { class: "result-foot" },
                h("span", { class: "muted" }, r.first_bus ? `First bus ${SgFmt.time(r.first_bus)} \u00B7 Last bus ${SgFmt.time(r.last_bus)}` : "Travel times are from Sitilink's route list"),
                h("a", { class: "link-blue", href: `/schedules?route=${r.route_id}&direction=${r.direction}&stop=${fromId}` }, "All departure times \u2192")));
    }

    /** A trip with one or two changes of bus. */
    function transferCard(t, isToday, first) {
        const changes = t.changes.length;
        const parts = [];
        t.legs.forEach((leg, i) => {
            if (i > 0) {
                const c = t.changes[i - 1];
                parts.push(h("div", { class: "change-note" },
                    h("span", { class: "change-icon", "aria-hidden": "true" }, "\u21C4"),
                    h("span", null,
                        "Get off at ", h("strong", null, c.change_at),
                        c.walk_to ? [", walk to ", h("strong", null, c.walk_to)] : null,
                        " and change to bus ", h("strong", null, leg.route_number), ".")));
            }
            parts.push(h("section", { class: "leg" },
                h("div", { class: "leg-head" },
                    SgUi.modeBadge(leg.mode, leg.route_number),
                    h("div", null,
                        h("h4", null, `${i + 1}. ${leg.name || "Route " + leg.route_number}`),
                        h("p", { class: "muted" }, "Towards ", h("strong", null, leg.towards),
                            ` \u00B7 ${leg.stops_count} stops \u00B7 ${SgFmt.minutes(leg.minutes)}`))),
                h("div", { class: "leg-next" }, h("span", { class: "label" }, i === 0 ? (isToday ? "Next buses" : "First buses") : "Then catch"), nextBuses(leg, isToday)),
                rideStops(leg, first)));
        });

        return h("article", { class: "result-card result-card--transfer" },
            h("div", { class: "result-main" },
                h("div", { class: "leg-badges" }, t.legs.map((leg, i) => [
                    i > 0 ? h("span", { class: "leg-arrow", "aria-hidden": "true" }, "\u2192") : null,
                    SgUi.modeBadge(leg.mode, leg.route_number)])),
                h("div", null,
                    h("h3", null, changes === 1 ? `1 change at ${t.changes[0].change_at}` : `${changes} changes`),
                    h("p", { class: "muted" }, changes === 1 ? "Two buses" : t.changes.map(c => c.change_at).join(" \u2192 ")))),
            stats([
                ["Riding time", SgFmt.minutes(t.minutes)],
                ["Stops", String(t.total_stops)],
                ["Changes", String(changes)],
                ["Fare", SgFmt.money(t.fare), "fare"]]),
            h("div", { class: "result-wide" }, parts),
            h("div", { class: "result-foot" },
                h("span", { class: "muted" }, "Riding time does not include waiting for the next bus.")));
    }

    async function load() {
        const from = params.get("from"), to = params.get("to");
        if (!from || !to) {
            SgUi.show(results, SgUi.empty("Choose your From and To stops above to see buses."));
            return;
        }

        const date = params.get("date") || SgFmt.isoDate(new Date());
        const isToday = date === SgFmt.isoDate(new Date());

        document.getElementById("journeyHead").hidden = false;
        document.getElementById("journeyTitle").textContent = `${params.get("fromName") || "From"} \u2192 ${params.get("toName") || "To"}`;
        document.title = params.get("fromName") && params.get("toName") ? `${params.get("fromName")} to ${params.get("toName")} - SuratGo` : "Journey - SuratGo";
        SgUi.show(results, SgUi.loading("Finding buses..."));

        try {
            const data = await SgApi.get("journey/search", { fromStopId: from, toStopId: to, date });
            const direct = (data && data.results) || [];
            const transfers = (data && data.transfers) || [];
            const day = `${isToday ? "Today" : SgFmt.date(date)} (${data.day_type} timetable)`;

            if (direct.length) {
                document.getElementById("journeyMeta").textContent = `${day} \u00B7 ${direct.length} direct ${direct.length === 1 ? "bus" : "buses"}`;
                SgUi.show(results, direct.map((r, i) => directCard(r, isToday, from, i === 0)));
                return;
            }
            if (transfers.length) {
                document.getElementById("journeyMeta").textContent =
                    `${day} \u00B7 No direct bus \u00B7 ${transfers.length} ${transfers.length === 1 ? "way" : "ways"} with a change of bus`;
                SgUi.show(results, transfers.map((t, i) => transferCard(t, isToday, i === 0)));
                return;
            }
            document.getElementById("journeyMeta").textContent = day;
            SgUi.show(results, h("div", { class: "state state--empty" },
                h("strong", null, "No bus found between these stops, even with two changes."),
                h("p", null, "Try a bigger stop nearby, or browse the ", h("a", { href: "/routes" }, "route list"), ".")));
        }
        catch (error) {
            SgUi.show(results, SgUi.error(error.message));
        }
    }

    document.addEventListener("DOMContentLoaded", () => {
        JourneyForm.init();
        load();
    });
})();
