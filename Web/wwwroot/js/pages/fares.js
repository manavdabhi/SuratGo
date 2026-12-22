/**
 * fares.js - fare between two stops and the fare chart (/fares).
 */
(() => {
    const resultBox = document.getElementById("fareResult");
    const errorBox = document.getElementById("fareError");
    let fromPicker, toPicker;

    function showError(message) {
        errorBox.textContent = message;
        errorBox.hidden = false;
    }

    async function onSubmit(event) {
        event.preventDefault();
        errorBox.hidden = true;

        let from, to;
        try {
            from = await fromPicker.resolve();
            if (!from) return showError("Please choose the From stop from the list.");
            to = await toPicker.resolve();
            if (!to) return showError("Please choose the To stop from the list.");
        }
        catch (error) { return showError(error.message); }
        if (String(from.id) === String(to.id)) return showError("From and To cannot be the same stop.");

        SgUi.show(resultBox, SgUi.loading("Checking fare..."));
        try {
            const data = await SgApi.get("journey/search", { fromStopId: from.id, toStopId: to.id });
            const list = (data && data.results) || [];
            if (!list.length) {
                SgUi.show(resultBox, SgUi.empty("No direct bus between these stops, so there is no single fare. Use the chart below with the distance you will travel."));
                return;
            }
            SgUi.show(resultBox, h("section", { class: "fare-result" },
                h("h2", null, `${from.name} \u2192 ${to.name}`),
                h("ul", null, list.map(r => h("li", null,
                    SgUi.modeBadge(r.mode, r.route_number),
                    h("span", { class: "grow" }, `${SgFmt.km(r.distance_km)} \u00B7 ${r.stops_count} stops \u00B7 ${SgFmt.minutes(r.minutes)}`),
                    h("strong", { class: "fare" }, SgFmt.money(r.fare)))))));
        }
        catch (error) {
            SgUi.show(resultBox, SgUi.error(error.message));
        }
    }

    async function loadChart() {
        const box = document.getElementById("fareTables");
        SgUi.show(box, SgUi.loading("Loading fare chart..."));
        try {
            const rules = await SgApi.get("fare/rules");
            if (!rules.length) { SgUi.show(box, SgUi.empty("Fares have not been added yet.")); return; }

            const groups = new Map();
            rules.forEach(r => {
                const key = r.route_number ? `${r.mode} - Route ${r.route_number}` : r.mode;
                if (!groups.has(key)) groups.set(key, []);
                groups.get(key).push(r);
            });

            SgUi.show(box, [...groups.entries()].map(([title, list]) => h("div", { class: "fare-table" },
                h("h3", null, title),
                h("table", null,
                    h("thead", null, h("tr", null, h("th", { scope: "col" }, "Distance"), h("th", { scope: "col" }, "Fare"))),
                    h("tbody", null, list.map(r => h("tr", null,
                        h("td", null, `${Number(r.from_km)} \u2013 ${Number(r.to_km)} km`),
                        h("td", null, SgFmt.money(r.fare)))))),
                list[0].source_note ? h("p", { class: "fare-note" }, list[0].source_note) : null)));
        }
        catch (error) {
            SgUi.show(box, SgUi.error(error.message));
        }
    }

    document.addEventListener("DOMContentLoaded", () => {
        fromPicker = StopPicker.attach(document.getElementById("fareFrom"));
        toPicker = StopPicker.attach(document.getElementById("fareTo"));
        document.getElementById("fareForm").addEventListener("submit", onSubmit);
        loadChart();
    });
})();
