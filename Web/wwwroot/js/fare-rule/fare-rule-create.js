/**
 * Fare slab add/edit popup (Admin).
 */
const FareRuleCreateModule = (() => {

    const FARE_API = "fare";
    const $form = $("#fareForm");
    const $modal = $("#fareModal");

    let fareId = null;
    let isEditMode = false;
    let validator = null;
    let lookupsLoaded = false;

    function init() {
        formValidation();
        $modal.on("hidden.bs.modal", resetForm);
        $form.on("submit", event => fareSave(event, false));
        $("#btnSaveAddNewFare").on("click", event => fareSave(event, true));
    }

    function loadLookups(callback) {
        if (lookupsLoaded) { callback(); return; }
        let pending = 3;
        const done = () => { if (--pending === 0) { lookupsLoaded = true; callback(); } };
        lov.populateDropdown("transport-mode/name", "#fareMode", "Choose mode", null, done);
        lov.populateOptional("route/name", "#fareRoute", "All routes of this mode", null, done);
        lov.populateOptional("data-source/name", "#fareDataSource", "Not set", null, done);
    }

    function openModal(id = null) {
        isEditMode = !!id;
        $("#fareModalLabel").text(isEditMode ? "Edit Fare Slab" : "Add Fare Slab");
        $("#btnSaveAddNewFare").toggleClass("d-none", isEditMode);
        loadLookups(() => {
            if (!isEditMode) {
                resetForm();
                $("#fareFrom").val(moment().format("YYYY-MM-DD"));
            }
            $modal.modal("show");
        });
    }

    function resetForm() {
        $form[0].reset();
        $("#fareMode").val("");
        $("#fareRoute, #fareDataSource").val("").trigger("change");
        fareId = null;
        isEditMode = false;
        if (validator) {
            validator.resetForm();
            $form.find(".is-invalid").removeClass("is-invalid");
        }
    }

    function formValidation() {
        $.validator.addMethod("moreThanFromKm", value => value === "" || Number(value) > Number($("#fareFromKm").val() || 0),
            "Up to km must be more than From km");
        $.validator.addMethod("notBeforeFrom", value => !value || !$("#fareFrom").val() || value >= $("#fareFrom").val(),
            "Effective to cannot be before Effective from");

        validator = $form.validate({
            errorElement: "span",
            rules: {
                fareMode: { required: true },
                fareFromKm: { required: true, number: true, min: 0 },
                fareToKm: { required: true, number: true, moreThanFromKm: true },
                fareAmount: { required: true, number: true, min: 0 },
                fareFrom: { required: true },
                fareTo: { notBeforeFrom: true }
            },
            messages: {
                fareMode: "Please choose Transport Mode",
                fareFromKm: { required: "Please enter From km" },
                fareToKm: { required: "Please enter Up to km" },
                fareAmount: { required: "Please enter Fare" },
                fareFrom: "Please enter Effective from date"
            },
            errorPlacement: (error, element) => error.addClass("text-danger").insertAfter(element)
        });
    }

    function getFormData() {
        return {
            id: fareId,
            transport_mode_id: Number($("#fareMode").val()),
            route_id: lov.numberOrNull($("#fareRoute").val()),
            from_km: Number($("#fareFromKm").val()),
            to_km: Number($("#fareToKm").val()),
            fare_amount: Number($("#fareAmount").val()),
            effective_from: $("#fareFrom").val(),
            effective_to: $("#fareTo").val() || null,
            data_source_id: lov.numberOrNull($("#fareDataSource").val())
        };
    }

    function fareSave(event, addNext) {
        event.preventDefault();
        if (!validator.form()) return;

        const data = getFormData();
        const onSaved = message => {
            successToastr(MessageProvider.format(message, "Fare slab"));
            if (addNext) {
                // Next slab starts where this one ended
                $("#fareFromKm").val($("#fareToKm").val());
                $("#fareToKm, #fareAmount").val("");
                $("#fareToKm").trigger("focus");
            } else {
                $modal.modal("hide");
            }
            FareRuleModule.fareGet();
        };

        if (isEditMode) callBasePutAPI(FARE_API, data, () => onSaved(MessageProvider.UPDATE_SUCCESS), commonError);
        else callBasePostAPI(FARE_API, data, () => onSaved(MessageProvider.INSERT_SUCCESS), commonError);
    }

    function fareEdit(id) {
        loadLookups(() => {
            callBaseGetAPI(`${FARE_API}/${encodeURIComponent(id)}`, function (data) {
                if (!data) { errorToastr("Fare slab not found."); return; }
                resetForm();
                $("#fareMode").val(data.transport_mode_id);
                $("#fareRoute").val(data.route_id ?? "").trigger("change");
                $("#fareFromKm").val(data.from_km);
                $("#fareToKm").val(data.to_km);
                $("#fareAmount").val(data.fare_amount);
                $("#fareFrom").val(data.effective_from || "");
                $("#fareTo").val(data.effective_to || "");
                $("#fareDataSource").val(data.data_source_id ?? "").trigger("change");
                fareId = data.id;
                openModal(data.id);
            }, commonError);
        });
    }

    return { init, openModal, fareEdit };
})();

$(document).ready(FareRuleCreateModule.init);
