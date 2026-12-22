/**
 * Notices list page (Admin).
 */
const NoticeModule = (() => {

    const NOTICE_API = "notice";
    const $table = $("#tblNotice");
    let dataTable = null;

    const STATUS_BADGE = {
        Live: "bg-success-subtle text-success",
        Scheduled: "bg-info-subtle text-info",
        Ended: "bg-secondary-subtle text-secondary",
        Off: "bg-secondary-subtle text-secondary"
    };
    const TYPE_BADGE = {
        Diversion: "bg-danger-subtle text-danger",
        Delay: "bg-warning-subtle text-warning",
        Cancellation: "bg-dark text-white",
        General: "bg-primary-subtle text-primary"
    };

    function init() {
        noticeGet();
    }

    function noticeGet() {
        callBaseGetAPI(`${NOTICE_API}/get`, noticeFill, commonError);
    }

    function noticeFill(data) {
        if (!Array.isArray(data)) { errorToastr("Notice data not found."); return; }

        if (dataTable) {
            dataTable.clear().rows.add(data).draw();
            return;
        }

        dataTable = setDataTable($table, {
            data: data,
            autoWidth: false,
            ordering: false,
            columnDefs: [
                { targets: 0, width: "80px", className: "dt-center" },
                { targets: 7, width: "60px", className: "dt-center" }
            ],
            columns: [
                {
                    data: "id",
                    render: id => `
                        <div class="d-flex align-items-center gap-2 justify-content-center">
                            <a href="javascript:void(0);" class="link-info" title="Edit" onclick="NoticeCreateModule.noticeEdit(${Number(id)})"><i class="fi fi-rr-pencil"></i></a>
                            <a href="javascript:void(0);" class="link-danger" title="Delete" onclick="NoticeModule.noticeDelete(${Number(id)})"><i class="fi fi-rr-trash"></i></a>
                        </div>`
                },
                { data: "title", render: (value, type, row) => `<strong>${escapeHtml(value)}</strong><div class="text-secondary small text-truncate" style="max-width:360px">${escapeHtml(row.message)}</div>` },
                { data: "notice_type", render: value => `<span class="badge ${TYPE_BADGE[value] || "bg-light"}">${escapeHtml(value)}</span>` },
                {
                    data: null,
                    render: row => [row.route_number ? "Route " + escapeHtml(row.route_number) : "", row.stop_name ? escapeHtml(row.stop_name) : ""].filter(Boolean).join("<br>")
                },
                { data: "starts_at", render: value => lov.formatDateTime(value) },
                { data: "ends_at", render: value => value ? lov.formatDateTime(value) : `<span class="text-secondary">No end</span>` },
                { data: "status", render: value => `<span class="badge ${STATUS_BADGE[value] || "bg-light"}">${escapeHtml(value)}</span>` },
                {
                    data: "is_active",
                    render: (isActive, type, row) => `
                        <div class="form-check form-switch d-inline-block">
                            <input class="form-check-input" type="checkbox" ${isActive ? "checked" : ""} aria-label="On"
                                   onchange="NoticeModule.noticeStatusUpdate(${Number(row.id)}, this)">
                        </div>`
                }
            ],
            initComplete: function () {
                applyColumnFilters(this.api(), { noFilterColumns: [0, 1, 3, 4, 5, 7] });
            }
        });
    }

    function noticeDelete(id) {
        lov.genericDelete(id, NOTICE_API, "Notice", noticeGet);
    }

    function noticeStatusUpdate(id, checkBox) {
        lov.confirmStatusToggle(id, NOTICE_API, checkBox, noticeGet);
    }

    return { init, noticeGet, noticeDelete, noticeStatusUpdate };
})();

$(document).ready(function () {
    if (!AuthModule.isAdmin()) return;
    NoticeModule.init();
});
