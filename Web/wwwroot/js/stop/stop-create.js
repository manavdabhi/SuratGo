/**
 * Stop add/edit popup (Admin).
 */
const StopCreateModule = (() => {

    const STOP_API = "stop";
    const $form = $("#stopForm");
    const $modal = $("#stopModal");

    let stopId = null;
    let isEditMode = false;
    let validator = null;
    let lookupsLoaded = false;

    function stopCreateInit() {
        formValidation();
        $modal.on("hidden.bs.modal", resetForm);
        $form.on("submit", event => stopSave(event, false));
        $("#btnSaveAddNewStop").on("click", event => stopSave(event, true));
        $("#stopLatitude, #stopLongitude").on("input", updateMapLink);
    }

    /** Areas, data sources and mode checkboxes, loaded once. */
    function loadLookups(callback) {
        if (lookupsLoaded) { callback(); return; }

        let pending = 3;
        const done = () => { if (--pending === 0) { lookupsLoaded = true; callback(); } };

        lov.populateOptional("area/name", "#stopArea", "No area", null, done);
        lov.populateOptional("data-source/name", "#stopDataSource", "Not set", null, done);
        callBaseGetAPI("transport-mode/name", function (modes) {
            const $box = $("#stopModes").empty();
            (modes || []).forEach(mode => {
                const id = `stopMode${Number(mode.id)}`;
                $box.append(
                    $("<div>", { class: "form-check" }).append(
                        $("<input>", { class: "form-check-input stop-mode", type: "checkbox", id, value: mode.id }),
                        $("<label>", { class: "form-check-label", for: id, text: mode.name })));
            });
            done();
        }, commonError);
    }

    function openStopModal(id = null) {
        isEditMode = !!id;
        $("#stopModalLabel").text(isEditMode ? "Edit Stop" : "Add Stop");
        $("#btnSaveAddNewStop").toggleClass("d-none", isEditMode);

        loadLookups(() => {
            if (!isEditMode) resetForm();
            $modal.modal("show");
        });
    }

    function resetForm() {
        $form[0].reset();
        $("#stopArea, #stopDataSource").val("").trigger("change");
        $(".stop-mode").prop("checked", false);
        $("#stopVerifiedText").text("");
        stopId = null;
        isEditMode = false;
        updateMapLink();
        if (validator) {
            validator.resetForm();
            $form.find(".is-invalid").removeClass("is-invalid");
        }
    }

    function updateMapLink() {
        const lat = parseFloat($("#stopLatitude").val());
        const lng = parseFloat($("#stopLongitude").val());
        const $link = $("#stopMapLink");
        if (isFinite(lat) && isFinite(lng)) {
            $link.attr("href", `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=18/${lat}/${lng}`)
                .removeClass("disabled").removeAttr("aria-disabled");
        } else {
            $link.attr("href", "#").addClass("disabled").attr("aria-disabled", "true");
        }
    }

    function formValidation() {
        validator = $form.validate({
            errorElement: "span",
            rules: {
                stopName: { required: true, notBlank: true, maxlength: 150 },
                stopNameGu: { maxlength: 150 },
                stopCode: { maxlength: 20 },
                // Optional, but both or neither
                stopLatitude: { required: () => $("#stopLongitude").val() !== "", number: true, range: [20.8, 21.5] },
                stopLongitude: { required: () => $("#stopLatitude").val() !== "", number: true, range: [72.5, 73.2] },
                stopOsmId: { digits: true }
            },
            messages: {
                stopName: { required: "Please enter Stop name" },
                stopLatitude: { required: "Please enter Latitude too (or clear Longitude)", range: "Latitude must be inside Surat (20.8 to 21.5)" },
                stopLongitude: { required: "Please enter Longitude too (or clear Latitude)", range: "Longitude must be inside Surat (72.5 to 73.2)" }
            },
            errorPlacement: (error, element) => error.addClass("text-danger").insertAfter(element)
        });
    }

    function getFormData() {
        return {
            id: stopId,
            name: $("#stopName").val().trim(),
            name_gu: $("#stopNameGu").val().trim() || null,
            name_hi: $("#stopNameHi").val().trim() || null,
            stop_code: $("#stopCode").val().trim() || null,
            area_id: lov.numberOrNull($("#stopArea").val()),
            latitude: lov.numberOrNull($("#stopLatitude").val()),
            longitude: lov.numberOrNull($("#stopLongitude").val()),
            osm_id: lov.numberOrNull($("#stopOsmId").val()),
            data_source_id: lov.numberOrNull($("#stopDataSource").val()),
            is_active: $("#stopStatus").is(":checked"),
            transport_mode_ids: $(".stop-mode:checked").map((_, el) => Number(el.value)).get(),
            mark_verified: $("#stopVerified").is(":checked")
        };
    }

    function stopSave(event, addNew) {
        event.preventDefault();
        if (!validator.form()) return;

        const data = getFormData();
        if (isEditMode) {
            callBasePutAPI(STOP_API, data, () => saveSuccess(MessageProvider.UPDATE_SUCCESS, false), commonError);
        } else {
            callBasePostAPI(STOP_API, data, () => saveSuccess(MessageProvider.INSERT_SUCCESS, addNew), commonError);
        }
    }

    function saveSuccess(message, addNew) {
        successToastr(MessageProvider.format(message, "Stop"));
        if (addNew) resetForm(); else $modal.modal("hide");
        StopModule.stopGet();
    }

    function stopEdit(id) {
        loadLookups(() => {
            callBaseGetAPI(`${STOP_API}/edit/${encodeURIComponent(id)}`, function (data) {
                if (!data) { errorToastr("Stop not found."); return; }

                resetForm();
                $("#stopName").val(data.name);
                $("#stopNameGu").val(data.name_gu || "");
                $("#stopNameHi").val(data.name_hi || "");
                $("#stopCode").val(data.stop_code || "");
                $("#stopArea").val(data.area_id ?? "").trigger("change");
                $("#stopLatitude").val(data.latitude ?? "");
                $("#stopLongitude").val(data.longitude ?? "");
                $("#stopOsmId").val(data.osm_id ?? "");
                $("#stopDataSource").val(data.data_source_id ?? "").trigger("change");
                $("#stopStatus").prop("checked", data.is_active);
                (data.transport_mode_ids || []).forEach(modeId => $(`#stopMode${Number(modeId)}`).prop("checked", true));
                $("#stopVerifiedText").text(data.last_verified_at ? "Last checked: " + lov.formatDateTime(data.last_verified_at) : "Never checked");
                updateMapLink();
                stopId = data.id;

                openStopModal(data.id);
            }, commonError);
        });
    }

    return { stopCreateInit, openStopModal, stopEdit };
})();

$(document).ready(StopCreateModule.stopCreateInit);
