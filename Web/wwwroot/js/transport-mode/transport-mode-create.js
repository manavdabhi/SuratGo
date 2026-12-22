/**
 * Transport Mode add/edit popup (Admin). Same pattern as Mulyankan's state-create.js.
 */
const TransportModeCreateModule = (() => {

    const TRANSPORT_MODE_API = "transport-mode";
    const $transportModeForm = $("#transportModeForm");
    const $transportModeModal = $("#transportModeModal");

    let transportModeId = null;
    let isEditMode = false;
    let transportModeValidator = null;

    function transportModeCreateInit() {
        transportModeFormValidation();

        $transportModeModal.on("hidden.bs.modal", resetForm);
        $transportModeForm.on("submit", event => transportModeSave(event, false));
        $("#btnSaveAddNewTransportMode").on("click", event => transportModeSave(event, true));
    }

    function openTransportModeModal(id = null) {
        isEditMode = !!id;
        $("#transportModeModalLabel").text(isEditMode ? "Edit Transport Mode" : "Add Transport Mode");
        $("#btnSaveAddNewTransportMode").toggleClass("d-none", isEditMode);

        if (!isEditMode) resetForm();

        $transportModeModal.modal("show");
    }

    function resetForm() {
        $transportModeForm[0].reset();
        transportModeId = null;
        isEditMode = false;

        if (transportModeValidator) {
            transportModeValidator.resetForm();
            $transportModeForm.find(".is-invalid").removeClass("is-invalid");
        }
    }

    function transportModeFormValidation() {
        transportModeValidator = $transportModeForm.validate({
            errorElement: "span",
            rules: {
                transportModeName: { required: true, notBlank: true, minlength: 2, maxlength: 50 },
                transportModeNameGu: { maxlength: 50 }
            },
            messages: {
                transportModeName: {
                    required: "Please enter Transport Mode name",
                    minlength: "Name must be at least 2 characters"
                }
            },
            errorPlacement: function (error, element) {
                error.addClass("text-danger").insertAfter(element);
            }
        });
    }

    function getFormData() {
        const nameGu = $("#transportModeNameGu").val().trim();
        return {
            id: transportModeId,
            name: $("#transportModeName").val().trim(),
            name_gu: nameGu || null,
            is_active: $("#transportModeStatus").is(":checked")
        };
    }

    function transportModeSave(event, addNew) {
        event.preventDefault();
        if (!transportModeValidator.form()) return;

        const data = getFormData();

        if (isEditMode) {
            callBasePutAPI(TRANSPORT_MODE_API, data, () => saveSuccess(MessageProvider.UPDATE_SUCCESS, false), commonError);
        } else {
            callBasePostAPI(TRANSPORT_MODE_API, data, () => saveSuccess(MessageProvider.INSERT_SUCCESS, addNew), commonError);
        }
    }

    function saveSuccess(message, addNew) {
        successToastr(MessageProvider.format(message, "Transport Mode"));

        if (addNew) resetForm();
        else $transportModeModal.modal("hide");

        TransportModeModule.transportModeInit();   // refresh the list
    }

    function transportModeEdit(id) {
        callBaseGetAPI(`${TRANSPORT_MODE_API}/${encodeURIComponent(id)}`, function (data) {
            if (!data) {
                errorToastr("Transport Mode not found.");
                return;
            }

            resetForm();
            $("#transportModeName").val(data.name);
            $("#transportModeNameGu").val(data.name_gu || "");
            $("#transportModeStatus").prop("checked", data.is_active);
            transportModeId = data.id;

            openTransportModeModal(data.id);
        }, commonError);
    }

    return {
        transportModeCreateInit,
        openTransportModeModal,
        transportModeEdit
    };
})();

$(document).ready(TransportModeCreateModule.transportModeCreateInit);
