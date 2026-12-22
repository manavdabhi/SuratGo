/**
 * Route stops editor (Admin): the ordered list of stops for each direction of a route.
 * Both directions are loaded; "Save Stops" saves the direction on screen (PUT route/{id}/stops).
 */
const RouteStopModule = (() => {

    const $route = $("#rsRoute");
    const $tbody = $("#tblRouteStop tbody");

    let routeId = null;
    let direction = 1;
    let rows = { 1: [], 2: [] };        // [{ stop_id, km, minutes }]
    let dirty = { 1: false, 2: false };
    let stopOptionsTemplate = null;     // <select> with every stop, cloned for each row

    async function init() {
        $("input[name='rsDirection']").on("change", function () {
            readTable();
            direction = Number(this.value);
            render();
        });
        $("#rsAddRow").on("click", addRow);
        $("#rsSave").on("click", save);
        $("#rsCopyReverse").on("click", copyReverse);
        $tbody.on("input change", "input, select", () => setDirty(true));
        $route.on("change", onRouteChange);
        window.addEventListener("beforeunload", event => {
            if (dirty[1] || dirty[2]) { event.preventDefault(); event.returnValue = ""; }
        });

        try {
            const stops = await lov.getAsync("stop/name");
            stopOptionsTemplate = document.createElement("select");
            stopOptionsTemplate.appendChild(new Option("Choose stop", ""));
            stops.forEach(stop => stopOptionsTemplate.appendChild(new Option(stop.name, stop.id)));
        }
        catch { return; }

        const wanted = new URLSearchParams(window.location.search).get("routeId");
        lov.populateDropdown("route/name", "#rsRoute", "Choose route", wanted || null);
    }

    let lastRouteValue = "";
    function onRouteChange() {
        const value = $route.val();
        if (!value || value === lastRouteValue) return;

        if ((dirty[1] || dirty[2]) && !confirm("You have stops that are not saved. Switch route and lose them?")) {
            $route.val(lastRouteValue).trigger("change.select2");
            return;
        }
        lastRouteValue = value;
        load(Number(value));
    }

    function load(id) {
        callBaseGetAPI(`route/${encodeURIComponent(id)}/stops`, function (data) {
            routeId = id;
            rows = { 1: [], 2: [] };
            (data || []).forEach(r => rows[r.direction].push({
                stop_id: r.stop_id,
                km: r.distance_from_start_km,
                minutes: r.minutes_from_start
            }));
            dirty = { 1: false, 2: false };
            $("#rsEditor").removeClass("d-none");
            $("#rsEmpty").addClass("d-none");
            $("#rsTimetableLink").attr("href", `/admin/routefrequency?routeId=${id}`);
            history.replaceState(null, "", `/admin/routestop?routeId=${id}`);
            render();
        }, commonError);
    }

    /** Copy what is on screen back into rows[direction]. */
    function readTable() {
        if (!routeId) return;
        // Only real stop rows (not the "No stops yet" message row)
        rows[direction] = $tbody.find("tr.rs-row").map((_, tr) => {
            const $tr = $(tr);
            const km = $tr.find(".rs-km").val();
            const minutes = $tr.find(".rs-min").val();
            return {
                stop_id: lov.numberOrNull($tr.find(".rs-stop").val()),
                km: km === "" ? null : Number(km),
                minutes: minutes === "" ? null : Number(minutes)
            };
        }).get();
    }

    function setDirty(value) {
        dirty[direction] = value;
        $("#rsUnsaved").toggleClass("d-none", !value);
    }

    function render() {
        $tbody.find("select.rs-stop").each(function () {
            if ($(this).hasClass("select2-hidden-accessible")) $(this).select2("destroy");
        });
        $tbody.empty();

        const list = rows[direction];
        list.forEach((row, index) => {
            const select = stopOptionsTemplate.cloneNode(true);
            select.className = "form-select rs-stop";
            select.setAttribute("aria-label", `Stop ${index + 1}`);
            select.value = row.stop_id ? String(row.stop_id) : "";

            const $tr = $("<tr>", { class: "rs-row" }).append(
                $("<td>", { class: "fw-semibold", text: index + 1 }),
                $("<td>").append(select),
                $("<td>").append($("<input>", { type: "number", class: "form-control rs-km", min: 0, step: "0.01", value: row.km ?? "", "aria-label": `Km at stop ${index + 1}` })),
                $("<td>").append($("<input>", { type: "number", class: "form-control rs-min", min: 0, step: 1, value: row.minutes ?? "", "aria-label": `Minutes at stop ${index + 1}` })),
                $("<td>", { class: "text-center text-nowrap" }).append(
                    iconButton("fi-rr-arrow-up", "Move up", () => move(index, -1), index === 0),
                    iconButton("fi-rr-arrow-down", "Move down", () => move(index, 1), index === list.length - 1),
                    iconButton("fi-rr-trash", "Remove", () => removeRow(index), false, "link-danger")));
            $tbody.append($tr);
            $(select).select2({ width: "100%" });
        });

        if (!list.length) {
            $tbody.append($("<tr>").append($("<td>", { colspan: 5, class: "text-center text-secondary py-4", text: "No stops in this direction yet. Use Add Stop, or copy the other direction." })));
        }

        $("#rsUnsaved").toggleClass("d-none", !dirty[direction]);
        const other = direction === 1 ? 2 : 1;
        $("#rsCopyReverse").prop("disabled", !rows[other].length);
        updateSummary();
    }

    function iconButton(icon, title, onClick, disabled, extraClass = "link-primary") {
        return $("<button>", { type: "button", class: `btn btn-link p-1 ${extraClass}`, title, "aria-label": title, disabled })
            .append($("<i>", { class: `fi ${icon}` }))
            .on("click", onClick);
    }

    function updateSummary() {
        const list = rows[direction];
        const last = list[list.length - 1];
        $("#rsSummary").text(list.length
            ? `${list.length} stops` + (last && last.km !== null ? ` · ${last.km} km` : "") + (last && last.minutes !== null ? ` · ${last.minutes} min` : "")
            : "");
    }

    function addRow() {
        readTable();
        const list = rows[direction];
        const last = list[list.length - 1];
        list.push({ stop_id: null, km: last ? null : 0, minutes: last ? null : 0 });
        setDirty(true);
        render();
        $tbody.find("select.rs-stop").last().select2("open");
    }

    function move(index, step) {
        readTable();
        const list = rows[direction];
        const target = index + step;
        if (target < 0 || target >= list.length) return;
        [list[index], list[target]] = [list[target], list[index]];
        setDirty(true);
        render();
    }

    function removeRow(index) {
        readTable();
        rows[direction].splice(index, 1);
        setDirty(true);
        render();
    }

    /** The other direction's stops in reverse, with km and minutes counted from the new first stop. */
    function copyReverse() {
        readTable();
        const other = rows[direction === 1 ? 2 : 1];
        if (!other.length) return;
        if (rows[direction].length && !confirm("Replace the stops on screen with the other direction reversed?")) return;

        const lastKm = other[other.length - 1].km;
        const lastMin = other[other.length - 1].minutes;
        rows[direction] = other.slice().reverse().map(r => ({
            stop_id: r.stop_id,
            km: lastKm !== null && r.km !== null ? Math.round((lastKm - r.km) * 100) / 100 : null,
            minutes: lastMin !== null && r.minutes !== null ? lastMin - r.minutes : null
        }));
        setDirty(true);
        render();
    }

    function save() {
        readTable();
        const list = rows[direction];

        const missing = list.findIndex(r => !r.stop_id);
        if (missing >= 0) { errorToastr(`Please choose a stop in row ${missing + 1}, or remove that row.`); return; }
        if (list.length === 1) { errorToastr("A route needs at least 2 stops."); return; }

        const body = {
            direction,
            stops: list.map(r => ({ stop_id: r.stop_id, distance_from_start_km: r.km, minutes_from_start: r.minutes }))
        };

        callBasePutAPI(`route/${routeId}/stops`, body, function () {
            successToastr(`Stops saved for direction ${direction}.`);
            dirty[direction] = false;
            const keep = { 1: dirty[1], 2: dirty[2] };
            const unsaved = { 1: rows[1], 2: rows[2] };
            // Reload to show exactly what was saved, but keep unsaved work in the other direction
            callBaseGetAPI(`route/${routeId}/stops`, function (data) {
                const saved = { 1: [], 2: [] };
                (data || []).forEach(r => saved[r.direction].push({ stop_id: r.stop_id, km: r.distance_from_start_km, minutes: r.minutes_from_start }));
                rows = { 1: keep[1] ? unsaved[1] : saved[1], 2: keep[2] ? unsaved[2] : saved[2] };
                dirty = keep;
                render();
            }, commonError);
        }, commonError);
    }

    return { init };
})();

$(document).ready(function () {
    if (!AuthModule.isAdmin()) return;
    RouteStopModule.init();
});
