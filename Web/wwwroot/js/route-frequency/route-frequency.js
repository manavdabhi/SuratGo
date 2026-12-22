/**
 * Timetable list page (Admin): route_frequency rows, filtered by route.
 */
const RouteFrequencyModule = (() => {

    const RF_API = "route-frequency";
    const $table = $("#tblRouteFrequency");
    let dataTable = null;

    function init() {
        const wanted = new URLSearchParams(window.location.search).get("routeId");
        lov.populateOptional("route/name", "#rfRouteFilter", "All routes", wanted, () => {
            $("#rfRouteFilter").on("change", function () {
                const id = $(this).val();
                history.replaceState(null, "", id ? `/admin/routefrequency?routeId=${id}` : "/admin/routefrequency");
                rfGet();
            });
            rfGet();
        });
    }

    /** The route chosen in the filter (used as the default in the Add popup). */
    function selectedRouteId() {
        return lov.numberOrNull($("#rfRouteFilter").val());
    }

    function rfGet() {
        const routeId = selectedRouteId();
        callBaseGetAPI(`${RF_API}/get${routeId ? "?routeId=" + routeId : ""}`, rfFill, commonError);
    }

    function rfFill(data) {
        if (!Array.isArray(data)) { errorToastr("Timetable data not found."); return; }

        if (dataTable) {
            dataTable.clear().rows.add(data).draw();
            return;
        }

        dataTable = setDataTable($table, {
            data: data,
            autoWidth: false,
            ordering: false,
            columnDefs: [{ targets: 0, width: "80px", className: "dt-center" }],
            columns: [
                {
                    data: "id",
                    render: id => `
                        <div class="d-flex align-items-center gap-2 justify-content-center">
                            <a href="javascript:void(0);" class="link-info" title="Edit" onclick="RouteFrequencyCreateModule.rfEdit(${Number(id)})"><i class="fi fi-rr-pencil"></i></a>
                            <a href="javascript:void(0);" class="link-danger" title="Delete" onclick="RouteFrequencyModule.rfDelete(${Number(id)})"><i class="fi fi-rr-trash"></i></a>
                        </div>`
                },
                { data: "route_number", render: value => `<strong>${escapeHtml(value)}</strong>` },
                { data: "day_type", render: value => escapeHtml(value) },
                { data: null, render: row => `${Number(row.direction)}` + (row.towards ? ` <span class="text-secondary">to ${escapeHtml(row.towards)}</span>` : "") },
                { data: "window_start", render: value => escapeHtml(value) },
                { data: "window_end", render: value => escapeHtml(value) },
                { data: "headway_minutes", render: value => `${Number(value)} min` },
                { data: "buses", render: value => Number(value) }
            ],
            initComplete: function () {
                applyColumnFilters(this.api(), { noFilterColumns: [0, 3, 4, 5, 6, 7] });
            }
        });
    }

    function rfDelete(id) {
        lov.genericDelete(id, RF_API, "Timetable row", rfGet);
    }

    return { init, rfGet, rfDelete, selectedRouteId };
})();

$(document).ready(function () {
    if (!AuthModule.isAdmin()) return;
    RouteFrequencyModule.init();
});
