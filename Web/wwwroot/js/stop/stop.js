/**
 * Stops list page (Admin).
 */
const StopModule = (() => {

    const STOP_API = "stop";
    const $table = $("#tblStop");
    let dataTable = null;

    function stopInit() {
        $("#stopStatusFilter").off("change").on("change", stopGet);
        stopGet();
    }

    function stopGet() {
        const isActive = $("#stopStatusFilter").val();
        callBaseGetAPI(`${STOP_API}/get${isActive ? "?isActive=" + isActive : ""}`, stopFill, commonError);
    }

    function stopFill(data) {
        if (!Array.isArray(data)) { errorToastr("Stop data not found."); return; }

        if (dataTable) {
            dataTable.clear().rows.add(data).draw();
            return;
        }

        dataTable = setDataTable($table, {
            data: data,
            autoWidth: false,
            order: [[2, "asc"]],
            columnDefs: [
                { targets: 0, width: "80px", orderable: false, className: "dt-center" },
                { targets: 1, width: "60px", orderable: false },
                { targets: 8, width: "80px", orderable: false, className: "dt-center" }
            ],
            columns: [
                {
                    data: "id",
                    render: id => `
                        <div class="d-flex align-items-center gap-2 justify-content-center">
                            <a href="javascript:void(0);" class="link-info" title="Edit" onclick="StopCreateModule.stopEdit(${Number(id)})"><i class="fi fi-rr-pencil"></i></a>
                            <a href="javascript:void(0);" class="link-danger" title="Delete" onclick="StopModule.stopDelete(${Number(id)})"><i class="fi fi-rr-trash"></i></a>
                        </div>`
                },
                { data: null, render: (_, __, ___, meta) => meta.row + meta.settings._iDisplayStart + 1 },
                { data: "name", render: value => escapeHtml(value) },
                { data: "name_gu", render: value => escapeHtml(value) },
                { data: "stop_code", render: value => escapeHtml(value) },
                { data: "modes", render: value => escapeHtml(value) },
                { data: "route_count", render: value => Number(value) || 0 },
                { data: "data_source", render: value => escapeHtml(value) },
                {
                    data: "is_active",
                    render: (isActive, type, row) => `
                        <div class="form-check form-switch d-inline-block">
                            <input class="form-check-input" type="checkbox" ${isActive ? "checked" : ""} aria-label="Active"
                                   onchange="StopModule.stopStatusUpdate(${Number(row.id)}, this)">
                        </div>`
                }
            ],
            initComplete: function () {
                applyColumnFilters(this.api(), { noFilterColumns: [0, 1, 6, 8] });
            }
        });
    }

    function stopDelete(id) {
        lov.genericDelete(id, STOP_API, "Stop", stopGet);
    }

    function stopStatusUpdate(id, checkBox) {
        lov.confirmStatusToggle(id, STOP_API, checkBox, stopGet);
    }

    return { stopInit, stopGet, stopDelete, stopStatusUpdate };
})();

$(document).ready(function () {
    if (!AuthModule.isAdmin()) return;
    StopModule.stopInit();
});
