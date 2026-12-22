/**
 * Routes list page (Admin).
 */
const RouteModule = (() => {

    const ROUTE_API = "route";
    const $table = $("#tblRoute");
    let dataTable = null;

    function routeInit() {
        routeGet();
    }

    function routeGet() {
        callBaseGetAPI(`${ROUTE_API}/get`, routeFill, commonError);
    }

    /** Red badge when a direction has no stops or there is no timetable yet. */
    function countBadge(value) {
        const n = Number(value) || 0;
        return n ? String(n) : `<span class="badge bg-danger-subtle text-danger">0</span>`;
    }

    function routeFill(data) {
        if (!Array.isArray(data)) { errorToastr("Route data not found."); return; }

        if (dataTable) {
            dataTable.clear().rows.add(data).draw();
            return;
        }

        dataTable = setDataTable($table, {
            data: data,
            autoWidth: false,
            order: [[2, "asc"], [3, "asc"]],
            columnDefs: [
                { targets: 0, width: "130px", orderable: false, className: "dt-center" },
                { targets: 1, width: "60px", orderable: false },
                { targets: 9, width: "80px", orderable: false, className: "dt-center" }
            ],
            columns: [
                {
                    data: "id",
                    render: id => `
                        <div class="d-flex align-items-center gap-2 justify-content-center">
                            <a href="javascript:void(0);" class="link-info" title="Edit details" onclick="RouteCreateModule.routeEdit(${Number(id)})"><i class="fi fi-rr-pencil"></i></a>
                            <a href="/admin/routestop?routeId=${Number(id)}" class="link-primary" title="Edit stops"><i class="fi fi-rr-marker"></i></a>
                            <a href="/admin/routefrequency?routeId=${Number(id)}" class="link-primary" title="Edit timetable"><i class="fi fi-rr-clock"></i></a>
                            <a href="javascript:void(0);" class="link-danger" title="Delete" onclick="RouteModule.routeDelete(${Number(id)})"><i class="fi fi-rr-trash"></i></a>
                        </div>`
                },
                { data: null, render: (_, __, ___, meta) => meta.row + meta.settings._iDisplayStart + 1 },
                { data: "mode", render: value => escapeHtml(value) },
                { data: "route_number", render: value => `<strong>${escapeHtml(value)}</strong>` },
                { data: "name", render: value => escapeHtml(value) },
                {
                    data: null,
                    render: row => row.origin ? `${escapeHtml(row.origin)} &rarr; ${escapeHtml(row.destination)}` : `<span class="text-secondary">No stops yet</span>`
                },
                { data: "total_distance_km", render: value => value === null ? "" : escapeHtml(value) },
                { data: null, render: row => `${countBadge(row.outbound_stops)} / ${countBadge(row.return_stops)}` },
                { data: "timetable_rows", render: countBadge },
                {
                    data: "is_active",
                    render: (isActive, type, row) => `
                        <div class="form-check form-switch d-inline-block">
                            <input class="form-check-input" type="checkbox" ${isActive ? "checked" : ""} aria-label="Active"
                                   onchange="RouteModule.routeStatusUpdate(${Number(row.id)}, this)">
                        </div>`
                }
            ],
            initComplete: function () {
                applyColumnFilters(this.api(), { noFilterColumns: [0, 1, 5, 6, 7, 8, 9] });
            }
        });
    }

    function routeDelete(id) {
        swal({
            title: "Delete this route?",
            text: "Its stop list, timetable and route-only fares will be deleted too. To hide it instead, switch it off.",
            type: "warning",
            showCancelButton: true,
            confirmButtonClass: "btn-danger",
            confirmButtonText: "Yes, delete",
            closeOnConfirm: true
        }, function (confirm) {
            if (!confirm) return;
            callBaseDeleteAPI(`${ROUTE_API}/${encodeURIComponent(id)}`, function () {
                successToastr(MessageProvider.format(MessageProvider.DELETE_SUCCESS, "Route"));
                routeGet();
            }, commonError);
        });
    }

    function routeStatusUpdate(id, checkBox) {
        lov.confirmStatusToggle(id, ROUTE_API, checkBox, routeGet);
    }

    return { routeInit, routeGet, routeDelete, routeStatusUpdate };
})();

$(document).ready(function () {
    if (!AuthModule.isAdmin()) return;
    RouteModule.routeInit();
});
