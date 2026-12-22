/**
 * lov.js (list of values) - dropdowns, confirm dialogs, delete and status helpers (from Mulyankan).
 */
const lov = (() => {

    // Select2 on normal pages; inside modals it must be attached to the modal.
    $(function () {
        if (!$.fn.select2) return;
        $("select.select2").each(function () {
            if ($(this).closest(".modal").length) return;
            $(this).select2({ width: "100%" });
        });
    });

    $(document).on("shown.bs.modal", ".modal", function () {
        if (!$.fn.select2) return;
        const $modal = $(this);
        $modal.find("select.select2").each(function () {
            const $select = $(this);
            if ($select.hasClass("select2-hidden-accessible")) $select.select2("destroy");
            $select.select2({ dropdownParent: $modal, width: "100%" });
        });
    });

    /** Fills a <select> from an API endpoint that returns [{ id, name }]. */
    function populateDropdown(apiEndpoint, selectId, defaultText, selectedValue = null, callback = null) {
        callBaseGetAPI(apiEndpoint, function (data) {
            const $select = $(selectId).empty();

            if (defaultText && !$select.prop("multiple"))
                $select.append($("<option>", { value: "", text: defaultText, disabled: true, selected: true }));

            $.each(data || [], (_, item) => $select.append($("<option>", { value: item.id, text: item.name })));

            if (selectedValue !== null && selectedValue !== undefined)
                $select.val(selectedValue).trigger("change");

            if (typeof callback === "function") callback();
        }, commonError);
    }

    /** Like populateDropdown, but the first option ("None") can be chosen, for optional fields. */
    function populateOptional(apiEndpoint, selectId, emptyText, selectedValue = null, callback = null) {
        callBaseGetAPI(apiEndpoint, function (data) {
            const $select = $(selectId).empty().append($("<option>", { value: "", text: emptyText }));
            $.each(data || [], (_, item) => $select.append($("<option>", { value: item.id, text: item.name })));
            $select.val(selectedValue === null || selectedValue === undefined ? "" : String(selectedValue)).trigger("change");
            if (typeof callback === "function") callback(data);
        }, commonError);
    }

    /** GET as a Promise (resolves with the data, rejects after showing the error). */
    function getAsync(url) {
        return new Promise((resolve, reject) =>
            callBaseGetAPI(url, resolve, error => { commonError(error); reject(error); }));
    }

    /** "" -> null, otherwise a number. For optional dropdowns and number boxes. */
    function numberOrNull(value) {
        return value === "" || value === null || value === undefined ? null : Number(value);
    }

    function confirmDelete(entityName, deleteCallback) {
        swal({
            title: "Are you sure?",
            text: `This ${entityName.toLowerCase()} will be deleted.`,
            type: "warning",
            showCancelButton: true,
            confirmButtonClass: "btn-danger",
            confirmButtonText: "Yes, delete",
            closeOnConfirm: true
        }, function (confirm) {
            if (confirm) deleteCallback();
        });
    }

    /** DELETE {apiEndpoint}/{id} after confirmation. */
    function genericDelete(id, apiEndpoint, entityName, successCallback) {
        confirmDelete(entityName, function () {
            callBaseDeleteAPI(`${apiEndpoint}/${encodeURIComponent(id)}`, function () {
                successToastr(MessageProvider.format(MessageProvider.DELETE_SUCCESS, entityName));
                if (successCallback) successCallback();
            }, commonError);
        });
    }

    /** PUT {apiEndpoint}/update-status/{id} after confirmation; puts the switch back if cancelled. */
    function confirmStatusToggle(id, apiEndpoint, checkBox, successCallback) {
        const isChecked = checkBox.checked;

        swal({
            title: "Are you sure?",
            text: `Do you want to make this record ${isChecked ? "active" : "inactive"}?`,
            type: "warning",
            showCancelButton: true,
            confirmButtonClass: "btn-danger",
            confirmButtonText: "Yes",
            cancelButtonText: "Cancel",
            closeOnConfirm: true
        }, function (confirm) {
            if (!confirm) {
                checkBox.checked = !isChecked;
                return;
            }

            callBasePutAPI(`${apiEndpoint}/update-status/${encodeURIComponent(id)}`, null, function () {
                successToastr(MessageProvider.format(MessageProvider.UPDATE_SUCCESS, "Status"));
                if (successCallback) successCallback();
            }, function (error) {
                checkBox.checked = !isChecked;
                commonError(error);
            });
        });
    }

    function formatDateTime(value) {
        return value ? moment(value).format(GLOBAL_DATE_FORMAT) : "";
    }

    return { populateDropdown, populateOptional, getAsync, numberOrNull, confirmDelete, genericDelete, confirmStatusToggle, formatDateTime };
})();
