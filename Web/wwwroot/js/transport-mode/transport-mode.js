/**
 * Transport Mode list page (Admin). Same pattern as Mulyankan's state.js.
 */
const TransportModeModule = (() => {

    const TRANSPORT_MODE_API = "transport-mode";
    const $transportModeTable = $("#tblTransportMode");
    let dataTable = null;

    function transportModeInit() {
        transportModeGet();
    }

    function transportModeGet() {
        callBaseGetAPI(`${TRANSPORT_MODE_API}/get`, transportModeFill, commonError);
    }

    function transportModeFill(data) {
        if (!Array.isArray(data)) {
            errorToastr("Transport mode data not found.");
            return;
        }

        if (dataTable) {
            dataTable.clear().rows.add(data).draw();
            return;
        }

        dataTable = setDataTable($transportModeTable, {
            data: data,
            autoWidth: false,
            order: [[2, "asc"]],
            columnDefs: [
                { targets: 0, width: "80px", orderable: false, className: "dt-center" },
                { targets: 1, width: "60px", orderable: false },
                { targets: 4, width: "80px", orderable: false, className: "dt-center" }
            ],
            columns: [
                // ACTION
                {
                    data: "id",
                    render: id => `
                        <div class="d-flex align-items-center gap-2 justify-content-center">
                            <a href="javascript:void(0);" class="link-info" title="Edit"
                               onclick="TransportModeCreateModule.transportModeEdit(${Number(id)})">
                                <i class="fi fi-rr-pencil"></i>
                            </a>
                            <a href="javascript:void(0);" class="link-danger" title="Delete"
                               onclick="TransportModeModule.transportModeDelete(${Number(id)})">
                                <i class="fi fi-rr-trash"></i>
                            </a>
                        </div>`
                },
                // SR NO
                {
                    data: null,
                    render: (_, __, ___, meta) => meta.row + meta.settings._iDisplayStart + 1
                },
                // NAME
                { data: "name", render: value => escapeHtml(value) },
                // GUJARATI NAME
                { data: "name_gu", render: value => escapeHtml(value) },
                // STATUS
                {
                    data: "is_active",
                    render: (isActive, type, row) => `
                        <div class="form-check form-switch d-inline-block">
                            <input class="form-check-input" type="checkbox" ${isActive ? "checked" : ""}
                                   aria-label="Active"
                                   onchange="TransportModeModule.transportModeStatusUpdate(${Number(row.id)}, this)">
                        </div>`
                }
            ],
            initComplete: function () {
                applyColumnFilters(this.api(), { noFilterColumns: [0, 1, 4] });
            }
        });
    }

    function transportModeDelete(id) {
        lov.genericDelete(id, TRANSPORT_MODE_API, "Transport Mode", transportModeGet);
    }

    function transportModeStatusUpdate(id, checkBox) {
        lov.confirmStatusToggle(id, TRANSPORT_MODE_API, checkBox, transportModeGet);
    }

    return {
        transportModeInit,
        transportModeDelete,
        transportModeStatusUpdate
    };
})();

$(document).ready(function () {
    if (!AuthModule.isAdmin()) return;
    TransportModeModule.transportModeInit();
});
