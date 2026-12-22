/**
 * Notice add/edit popup (Admin).
 */
const NoticeCreateModule = (() => {

    const NOTICE_API = "notice";
    const $form = $("#noticeForm");
    const $modal = $("#noticeModal");

    let noticeId = null;
    let isEditMode = false;
    let validator = null;
    let lookupsLoaded = false;

    /** Date -> value for <input type="datetime-local"> */
    const toLocalInput = value => value ? moment(value).format("YYYY-MM-DDTHH:mm") : "";

    function init() {
        formValidation();
        $modal.on("hidden.bs.modal", resetForm);
        $form.on("submit", noticeSave);
    }

    function loadLookups(callback) {
        if (lookupsLoaded) { callback(); return; }
        let pending = 2;
        const done = () => { if (--pending === 0) { lookupsLoaded = true; callback(); } };
        lov.populateOptional("route/name", "#noticeRoute", "Not about one route", null, done);
        lov.populateOptional("stop/name", "#noticeStop", "Not about one stop", null, done);
    }

    function openModal(id = null) {
        isEditMode = !!id;
        $("#noticeModalLabel").text(isEditMode ? "Edit Notice" : "Add Notice");
        loadLookups(() => {
            if (!isEditMode) {
                resetForm();
                $("#noticeStarts").val(toLocalInput(new Date()));
            }
            $modal.modal("show");
        });
    }

    function resetForm() {
        $form[0].reset();
        $("#noticeRoute, #noticeStop").val("").trigger("change");
        noticeId = null;
        isEditMode = false;
        if (validator) {
            validator.resetForm();
            $form.find(".is-invalid").removeClass("is-invalid");
        }
    }

    function formValidation() {
        $.validator.addMethod("afterStarts", value => !value || !$("#noticeStarts").val() || value > $("#noticeStarts").val(),
            "Show until must be after Show from");

        validator = $form.validate({
            errorElement: "span",
            rules: {
                noticeTitle: { required: true, notBlank: true, maxlength: 150 },
                noticeType: { required: true },
                noticeMessage: { required: true, notBlank: true, maxlength: 2000 },
                noticeStarts: { required: true },
                noticeEnds: { afterStarts: true }
            },
            messages: {
                noticeTitle: { required: "Please enter Title" },
                noticeMessage: { required: "Please enter Message" },
                noticeStarts: "Please enter when to start showing it"
            },
            errorPlacement: (error, element) => error.addClass("text-danger").insertAfter(element)
        });
    }

    function getFormData() {
        const ends = $("#noticeEnds").val();
        return {
            id: noticeId,
            title: $("#noticeTitle").val().trim(),
            message: $("#noticeMessage").val().trim(),
            notice_type: $("#noticeType").val(),
            route_id: lov.numberOrNull($("#noticeRoute").val()),
            stop_id: lov.numberOrNull($("#noticeStop").val()),
            starts_at: $("#noticeStarts").val() + ":00",
            ends_at: ends ? ends + ":00" : null,
            is_active: $("#noticeStatus").is(":checked")
        };
    }

    function noticeSave(event) {
        event.preventDefault();
        if (!validator.form()) return;

        const data = getFormData();
        const onSaved = message => {
            successToastr(MessageProvider.format(message, "Notice"));
            $modal.modal("hide");
            NoticeModule.noticeGet();
        };

        if (isEditMode) callBasePutAPI(NOTICE_API, data, () => onSaved(MessageProvider.UPDATE_SUCCESS), commonError);
        else callBasePostAPI(NOTICE_API, data, () => onSaved(MessageProvider.INSERT_SUCCESS), commonError);
    }

    function noticeEdit(id) {
        loadLookups(() => {
            callBaseGetAPI(`${NOTICE_API}/${encodeURIComponent(id)}`, function (data) {
                if (!data) { errorToastr("Notice not found."); return; }
                resetForm();
                $("#noticeTitle").val(data.title);
                $("#noticeType").val(data.notice_type);
                $("#noticeMessage").val(data.message);
                $("#noticeRoute").val(data.route_id ?? "").trigger("change");
                $("#noticeStop").val(data.stop_id ?? "").trigger("change");
                $("#noticeStarts").val(toLocalInput(data.starts_at));
                $("#noticeEnds").val(toLocalInput(data.ends_at));
                $("#noticeStatus").prop("checked", data.is_active);
                noticeId = data.id;
                openModal(data.id);
            }, commonError);
        });
    }

    return { init, openModal, noticeEdit };
})();

$(document).ready(NoticeCreateModule.init);
