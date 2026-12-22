/**
 * utility.js - shared helpers for every page (same idea as Mulyankan's utility.js).
 *  - API calls with the login token, and automatic token refresh
 *  - DataTables defaults and column filters
 *  - toastr messages, error handling, MessageProvider
 */
const ApiUrl = ConfigApiUrl + "api/";
const GLOBAL_DATE_FORMAT = "DD-MM-YYYY hh:mm A";

let isRefreshing = false;
let refreshPromise = null;

//#region jQuery Validation extra rules

$.validator.addMethod("notBlank", function (value) { return $.trim(value).length > 0; }, "This field cannot be blank.");
$.validator.addMethod("regex", function (value, element, regexp) {
    return this.optional(element) || new RegExp(regexp).test(value);
}, "Please check your input.");

//#endregion

//#region Toastr

toastr.options = {
    newestOnTop: false,
    positionClass: "toast-bottom-center",
    closeButton: true,
    progressBar: true
};

function successToastr(message) { toastr.success(escapeHtml(message)); }
function errorToastr(message) { toastr.error(escapeHtml(message)); }

//#endregion

/** Escape text before putting it inside HTML (prevents script injection from data). */
function escapeHtml(value) {
    if (value === null || value === undefined) return "";
    return String(value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function isEmpty(str) {
    return (str === undefined || str === null || str.length === 0);
}

//#region DataTables

/** Initialize a DataTable with SuratGo defaults. */
function setDataTable(selector, options = {}) {
    const defaultOptions = {
        searching: true,
        paging: true,
        lengthChange: true,
        language: { lengthMenu: "Page Size: _MENU_" },
        columnDefs: [
            { orderable: false, targets: 0 },
            { className: "dt-left", targets: "_all" }
        ],
        lengthMenu: [[20, 50, 100, 500, -1], [20, 50, 100, 500, "All"]]
    };

    return $(selector).DataTable($.extend(true, {}, defaultOptions, options));
}

/** Adds a search box (or a dropdown) under each column header. */
function applyColumnFilters(api, options = {}) {
    const { noFilterColumns = [], selectFilterColumns = [] } = options;

    api.columns().every(function (index) {
        const column = this;
        if (noFilterColumns.includes(index)) return;

        const th = $(column.header());
        if (th.find("input, select").length) return;

        if (selectFilterColumns.includes(index)) {
            const select = $("<select>", { class: "form-select form-select-sm mt-1" }).append('<option value="">All</option>');

            column.data().unique().sort().each(function (d) {
                const text = $("<div>").html(d).text().trim();
                if (text) select.append($("<option>", { value: text, text: text }));
            });

            th.append(select);
            select.on("click", e => e.stopPropagation());
            select.on("change", function () {
                const val = $.fn.dataTable.util.escapeRegex(this.value);
                column.search(val ? `^${val}$` : "", true, false).draw();
            });
        }
        else {
            const input = $("<input>", { type: "text", placeholder: "Search", class: "form-control form-control-sm mt-1" });
            th.append(input);
            input.on("click", e => e.stopPropagation());
            input.on("keyup change clear", function () {
                if (column.search() !== this.value) column.search(this.value).draw();
            });
        }
    });
}

//#endregion

//#region Page loader

function showPageLoader() {
    if (!$("#pageloader").length) {
        $("body").append(`
            <div id="pageloader">
                <div class="preloader"><span></span><span></span><span></span><span></span><span></span><span></span></div>
            </div>`);
    }
}

function hidePageLoader() {
    $("#pageloader").fadeOut("fast", function () { $(this).remove(); });
}

//#endregion

//#region API calls

/** Turns the response text into an object / string / null. */
function parseResponseText(text) {
    if (!text) return null;
    try {
        const parsed = JSON.parse(text);
        if (typeof parsed === "string") {
            try { return JSON.parse(parsed); } catch { return parsed; }
        }
        return parsed;
    } catch {
        return text;
    }
}

function baseAPIRequest({ method, url, data = null, successCallback = null, errorCallback = null, event = null, retry = false }) {
    let btn = null;
    let btnHtml = null;
    showPageLoader();

    // Show a spinner on the button that submitted the form.
    if (event && event.submitter) {
        btn = event.submitter;
        btnHtml = btn.innerHTML;
        btn.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span> Loading';
        btn.setAttribute("disabled", "true");
    }

    const options = { method: method, headers: { "Accept": "application/json" } };

    const token = AuthModule.getToken();
    if (token) options.headers["Authorization"] = "Bearer " + token;

    if (data !== null) {
        if (data instanceof FormData) {
            options.body = data;
        } else {
            options.headers["Content-Type"] = "application/json";
            options.body = JSON.stringify(data);
        }
    }

    return fetch(url, options)
        .then(async response => {

            // Access token expired: refresh once, then retry the same request.
            if (response.status === 401 && AuthModule.getRefreshToken() && !retry && !url.includes("authenticate/")) {
                if (!isRefreshing) {
                    isRefreshing = true;
                    refreshPromise = refreshTokens(AuthModule.getRefreshToken()).finally(() => { isRefreshing = false; });
                }

                if (!(await refreshPromise)) {
                    AuthModule.clear();
                    location.href = "/account/login";
                    return;
                }
                return baseAPIRequest({ method, url, data, successCallback, errorCallback, event, retry: true });
            }

            // Still unauthorized (not logged in, or the login itself failed).
            if (response.status === 401 && !url.includes("authenticate/")) {
                AuthModule.clear();
                location.href = "/account/login";
                return;
            }

            const parsed = parseResponseText(await response.text());

            if (!response.ok) throw parsed;

            if (typeof successCallback === "function") successCallback(parsed);
            return parsed;
        })
        .catch(error => {
            if (typeof errorCallback === "function") errorCallback(error);
        })
        .finally(() => {
            hidePageLoader();
            if (btn) {
                btn.innerHTML = btnHtml;
                btn.removeAttribute("disabled");
            }
        });
}

/** Gets a new access token with the refresh token. Returns true on success. */
async function refreshTokens(refreshToken) {
    try {
        const response = await fetch(ApiUrl + "authenticate/refresh-token", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ refreshToken })
        });
        if (!response.ok) return false;

        const data = await response.json();
        AuthModule.saveLogin(data);
        return true;
    }
    catch {
        return false;
    }
}

function callBaseGetAPI(url, successCallback, errorCallback, event = null) {
    return baseAPIRequest({ method: "GET", url: ApiUrl + url, successCallback, errorCallback, event });
}

function callBasePostAPI(url, data, successCallback, errorCallback, event = null) {
    return baseAPIRequest({ method: "POST", url: ApiUrl + url, data, successCallback, errorCallback, event });
}

function callBasePutAPI(url, data, successCallback, errorCallback, event = null) {
    return baseAPIRequest({ method: "PUT", url: ApiUrl + url, data, successCallback, errorCallback, event });
}

function callBaseDeleteAPI(url, successCallback, errorCallback, event = null) {
    return baseAPIRequest({ method: "DELETE", url: ApiUrl + url, successCallback, errorCallback, event });
}

//#endregion

/** Shows the API's error message (ProblemDetails.detail, validation errors, or plain text). */
function commonError(error) {
    let errorMsg = "An unexpected error occurred.";

    if (error && typeof error === "object") {
        if (error.errors) {
            // ASP.NET model validation: { errors: { Name: ["Please enter ..."] } }
            errorMsg = Object.values(error.errors).flat().join(" ");
        }
        else if (error.detail) errorMsg = error.detail;
        else if (error.title) errorMsg = error.title;
        else if (error.message) errorMsg = error.message === "Failed to fetch"
            ? "Cannot reach the SuratGo API. Is it running?"
            : error.message;
    }
    else if (typeof error === "string" && error) {
        errorMsg = error;
    }

    errorToastr(errorMsg);
    return errorMsg;
}

/** Client-side copies of the API messages. */
class MessageProvider {
    static INSERT_SUCCESS = "'{0}' added successfully.";
    static UPDATE_SUCCESS = "'{0}' updated successfully.";
    static DELETE_SUCCESS = "'{0}' deleted successfully.";
    static NOT_FOUND = "'{0}' does not exist.";
    static SOMETHING_WRONG = "Something went wrong, please try again.";

    static format(message, ...args) {
        return message.replace(/{(\d+)}/g, (match, index) => args[index] ?? "");
    }
}
