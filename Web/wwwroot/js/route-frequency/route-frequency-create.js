/**
 * Timetable row add/edit popup (Admin).
 */
const RouteFrequencyCreateModule = (() => {

    const RF_API = "route-frequency";
    const $form = $("#rfForm");
    const $modal = $("#rfModal");

    let rfId = null;
    let isEditMode = false;
    let validator = null;
    let lookupsLoaded = false;

    function init() {
        formValidation();
        $modal.on("hidden.bs.modal", resetForm);
        $form.on("submit", event => rfSave(event, false));
        $("#btnSaveAddNewRf").on("click", event => rfSave(event, true));
        $("#rfStart, #rfEnd, #rfHeadway").on("input", updatePreview);
    }

    function loadLookups(callback) {
        if (lookupsLoaded) { callback(); return; }
        let pending = 2;
        const done = () => { if (--pending === 0) { lookupsLoaded = true; callback(); } };
        lov.populateDropdown("route/name", "#rfRoute", "Choose route", null, done);
        lov.populateDropdown("day-type/name", "#rfDay", "Choose day", null, done);
    }

    function openModal(id = null) {
        isEditMode = !!id;
        $("#rfModalLabel").text(isEditMode ? "Edit Timetable Row" : "Add Timetable Row");
        $("#btnSaveAddNewRf").toggleClass("d-none", isEditMode);
        $("#rfBothWrap").toggleClass("d-none", isEditMode);

        loadLookups(() => {
            if (!isEditMode) {
                resetForm();
                const routeId = RouteFrequencyModule.selectedRouteId();
                if (routeId) $("#rfRoute").val(routeId).trigger("change");
            }
            $modal.modal("show");
        });
    }

    function resetForm() {
        $form[0].reset();
        $("#rfRoute").val("").trigger("change");
        $("#rfDay").val("");
        $("#rfPreview").text("");
        rfId = null;
        isEditMode = false;
        if (validator) {
            validator.resetForm();
            $form.find(".is-invalid").removeClass("is-invalid");
        }
    }

    const toMinutes = hhmm => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };

    function updatePreview() {
        const start = $("#rfStart").val(), end = $("#rfEnd").val(), every = Number($("#rfHeadway").val());
        if (!start || !end || !every || toMinutes(end) <= toMinutes(start)) { $("#rfPreview").text(""); return; }
        const buses = Math.floor((toMinutes(end) - toMinutes(start)) / every) + 1;
        $("#rfPreview").text(`${buses} buses: first at ${start}, then every ${every} min until ${end}.`);
    }

    function formValidation() {
        $.validator.addMethod("afterStart", value => !value || !$("#rfStart").val() || toMinutes(value) > toMinutes($("#rfStart").val()),
            "To time must be later than From time");

        validator = $form.validate({
            errorElement: "span",
            ignore: [],
            rules: {
                rfRoute: { required: true },
                rfDay: { required: true },
                rfDirection: { required: true },
                rfStart: { required: true },
                rfEnd: { required: true, afterStart: true },
                rfHeadway: { required: true, digits: true, range: [1, 240] }
            },
            messages: {
                rfRoute: "Please choose Route",
                rfDay: "Please choose Day",
                rfStart: "Please enter From time",
                rfEnd: { required: "Please enter To time" },
                rfHeadway: { required: "Please enter minutes between buses", range: "Between 1 and 240 minutes" }
            },
            errorPlacement: function (error, element) {
                error.addClass("text-danger");
                if (element.hasClass("select2-hidden-accessible")) error.insertAfter(element.next(".select2"));
                else error.insertAfter(element);
            }
        });
    }

    function getFormData() {
        return {
            id: rfId,
            route_id: Number($("#rfRoute").val()),
            day_type_id: Number($("#rfDay").val()),
            direction: Number($("#rfDirection").val()),
            window_start: $("#rfStart").val(),
            window_end: $("#rfEnd").val(),
            headway_minutes: Number($("#rfHeadway").val()),
            both_directions: !isEditMode && $("#rfBoth").is(":checked")
        };
    }

    function rfSave(event, addNew) {
        event.preventDefault();
        if (!validator.form()) return;

        const data = getFormData();
        const onSaved = message => {
            successToastr(MessageProvider.format(message, "Timetable row"));
            if (addNew) {
                // Keep route, day and direction; next window starts where this one ended
                const end = $("#rfEnd").val();
                $("#rfStart").val(end);
                $("#rfEnd, #rfHeadway").val("");
                updatePreview();
                $("#rfEnd").trigger("focus");
            } else {
                $modal.modal("hide");
            }
            RouteFrequencyModule.rfGet();
        };

        if (isEditMode) callBasePutAPI(RF_API, data, () => onSaved(MessageProvider.UPDATE_SUCCESS), commonError);
        else callBasePostAPI(RF_API, data, () => onSaved(MessageProvider.INSERT_SUCCESS), commonError);
    }

    function rfEdit(id) {
        loadLookups(() => {
            callBaseGetAPI(`${RF_API}/${encodeURIComponent(id)}`, function (data) {
                if (!data) { errorToastr("Timetable row not found."); return; }
                resetForm();
                $("#rfRoute").val(data.route_id).trigger("change");
                $("#rfDay").val(data.day_type_id);
                $("#rfDirection").val(data.direction);
                $("#rfStart").val(data.window_start);
                $("#rfEnd").val(data.window_end);
                $("#rfHeadway").val(data.headway_minutes);
                updatePreview();
                rfId = data.id;
                openModal(data.id);
            }, commonError);
        });
    }

    return { init, openModal, rfEdit };
})();

$(document).ready(RouteFrequencyCreateModule.init);
