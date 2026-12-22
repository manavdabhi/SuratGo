/**
 * Fare slabs list page (Admin).
 */
const FareRuleModule = (() => {

    const FARE_API = "fare";
    const $table = $("#tblFareRule");
    let dataTable = null;

    function init() {
        fareGet();
    }

    function fareGet() {
        callBaseGetAPI(`${FARE_API}/get`, fareFill, commonError);
    }

    const formatDate = value => value ? moment(value).format("DD-MM-YYYY") : "";

    function fareFill(data) {
        if (!Array.isArray(data)) { errorToastr("Fare data not found."); return; }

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
                            <a href="javascript:void(0);" class="link-info" title="Edit" onclick="FareRuleCreateModule.fareEdit(${Number(id)})"><i class="fi fi-rr-pencil"></i></a>
                            <a href="javascript:void(0);" class="link-danger" title="Delete" onclick="FareRuleModule.fareDelete(${Number(id)})"><i class="fi fi-rr-trash"></i></a>
                        </div>`
                },
                { data: "mode", render: value => escapeHtml(value) },
                { data: "route_number", render: value => value ? escapeHtml(value) : `<span class="text-secondary">All routes</span>` },
                { data: "from_km", render: value => escapeHtml(value) },
                { data: "to_km", render: value => escapeHtml(value) },
                { data: "fare_amount", render: value => `&#8377;${escapeHtml(value)}` },
                { data: "effective_from", render: formatDate },
                { data: "effective_to", render: value => value ? formatDate(value) : `<span class="text-secondary">No end</span>` },
                {
                    data: "is_current",
                    render: value => value
                        ? `<span class="badge bg-success-subtle text-success">Yes</span>`
                        : `<span class="badge bg-secondary-subtle text-secondary">No</span>`
                }
            ],
            initComplete: function () {
                applyColumnFilters(this.api(), { noFilterColumns: [0, 3, 4, 5, 6, 7] });
            }
        });
    }

    function fareDelete(id) {
        lov.genericDelete(id, FARE_API, "Fare slab", fareGet);
    }

    return { init, fareGet, fareDelete };
})();

$(document).ready(function () {
    if (!AuthModule.isAdmin()) return;
    FareRuleModule.init();
});
