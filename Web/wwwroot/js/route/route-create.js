/**
 * Route add/edit popup (Admin). Stops and timetable have their own pages.
 */
const RouteCreateModule = (() => {

    const ROUTE_API = "route";
    const $form = $("#routeForm");
    const $modal = $("#routeModal");

    let routeId = null;
    let isEditMode = false;
    let validator = null;
    let lookupsLoaded = false;

    function routeCreateInit() {
        formValidation();
        $modal.on("hidden.bs.modal", resetForm);
        $form.on("submit", event => routeSave(event, false));
        $("#btnSaveAddStops").on("click", event => routeSave(event, true));
    }

    function loadLookups(callback) {
        if (lookupsLoaded) { callback(); return; }
        let pending = 3;
        const done = () => { if (--pending === 0) { lookupsLoaded = true; callback(); } };

        lov.populateDropdown("transport-mode/name", "#routeMode", "Choose mode", null, done);
        lov.populateDropdown("operator/name", "#routeOperator", "Choose operator", null, () => {
            // Pick the operator automatically when there is only one
            const $options = $("#routeOperator option[value!='']");
            if ($options.length === 1) $("#routeOperator").val($options.val());
            done();
        });
        lov.populateOptional("data-source/name", "#routeDataSource", "Not set", null, done);
    }

    function openRouteModal(id = null) {
        isEditMode = !!id;
        $("#routeModalLabel").text(isEditMode ? "Edit Route" : "Add Route");
        $("#btnSaveAddStops").html(isEditMode
            ? '<i class="fi fi-rr-marker me-2"></i>Save &amp; Edit Stops'
            : '<i class="fi fi-rr-marker me-2"></i>Save &amp; Add Stops');

        loadLookups(() => {
            if (!isEditMode) resetForm();
            $modal.modal("show");
        });
    }

    function resetForm() {
        const operator = $("#routeOperator option[value!='']").length === 1 ? $("#routeOperator option[value!='']").val() : "";
        $form[0].reset();
        $("#routeMode").val("");
        $("#routeOperator").val(operator);
        $("#routeDataSource").val("").trigger("change");
        $("#routeVerifiedText").text("");
        routeId = null;
        isEditMode = false;
        if (validator) {
            validator.resetForm();
            $form.find(".is-invalid").removeClass("is-invalid");
        }
    }

    function formValidation() {
        validator = $form.validate({
            errorElement: "span",
            rules: {
                routeNumber: { required: true, notBlank: true, maxlength: 20 },
                routeMode: { required: true },
                routeOperator: { required: true },
                routeName: { maxlength: 150 },
                routeNameGu: { maxlength: 150 }
            },
            messages: {
                routeNumber: { required: "Please enter Route number" },
                routeMode: { required: "Please choose Transport Mode" },
                routeOperator: { required: "Please choose Operator" }
            },
            errorPlacement: (error, element) => error.addClass("text-danger").insertAfter(element)
        });
    }

    function getFormData() {
        return {
            id: routeId,
            route_number: $("#routeNumber").val().trim(),
            name: $("#routeName").val().trim() || null,
            name_gu: $("#routeNameGu").val().trim() || null,
            name_hi: $("#routeNameHi").val().trim() || null,
            transport_mode_id: Number($("#routeMode").val()),
            operator_id: Number($("#routeOperator").val()),
            is_circular: $("#routeCircular").is(":checked"),
            data_source_id: lov.numberOrNull($("#routeDataSource").val()),
            is_active: $("#routeStatus").is(":checked"),
            mark_verified: $("#routeVerified").is(":checked")
        };
    }

    /** goToStops: after saving, open the stops editor for this route. */
    function routeSave(event, goToStops) {
        event.preventDefault();
        if (!validator.form()) return;

        const data = getFormData();
        const onSaved = (result, message) => {
            successToastr(MessageProvider.format(message, "Route"));
            if (goToStops) {
                window.location.href = `/admin/routestop?routeId=${Number(result.id)}`;
                return;
            }
            $modal.modal("hide");
            RouteModule.routeGet();
        };

        if (isEditMode) callBasePutAPI(ROUTE_API, data, result => onSaved(result, MessageProvider.UPDATE_SUCCESS), commonError);
        else callBasePostAPI(ROUTE_API, data, result => onSaved(result, MessageProvider.INSERT_SUCCESS), commonError);
    }

    function routeEdit(id) {
        loadLookups(() => {
            callBaseGetAPI(`${ROUTE_API}/edit/${encodeURIComponent(id)}`, function (data) {
                if (!data) { errorToastr("Route not found."); return; }

                resetForm();
                $("#routeNumber").val(data.route_number);
                $("#routeName").val(data.name || "");
                $("#routeNameGu").val(data.name_gu || "");
                $("#routeNameHi").val(data.name_hi || "");
                $("#routeMode").val(data.transport_mode_id);
                $("#routeOperator").val(data.operator_id);
                $("#routeDataSource").val(data.data_source_id ?? "").trigger("change");
                $("#routeCircular").prop("checked", data.is_circular);
                $("#routeStatus").prop("checked", data.is_active);
                $("#routeVerifiedText").text(data.last_verified_at ? "Last checked: " + lov.formatDateTime(data.last_verified_at) : "Never checked");
                routeId = data.id;

                openRouteModal(data.id);
            }, commonError);
        });
    }

    return { routeCreateInit, openRouteModal, routeEdit };
})();

$(document).ready(RouteCreateModule.routeCreateInit);
