const LoginModule = (() => {

    const AUTH_API = "authenticate";
    const $loginForm = $("#loginForm");
    let loginValidator = null;

    function loginInit() {
        if (AuthModule.isLoggedIn()) {
            redirectAfterLogin();
            return;
        }

        loginFormValidation();
        $loginForm.on("submit", loginSubmit);

        const successMessage = sessionStorage.getItem("successMessage");
        if (successMessage) {
            successToastr(successMessage);
            sessionStorage.removeItem("successMessage");
        }

        $("#email").trigger("focus");
    }

    function loginFormValidation() {
        loginValidator = $loginForm.validate({
            errorElement: "span",
            rules: {
                email: { required: true, email: true },
                password: { required: true }
            },
            messages: {
                email: { required: "Please enter Email", email: "Please enter a valid Email" },
                password: { required: "Please enter Password" }
            },
            errorPlacement: function (error, element) {
                error.addClass("text-danger small").insertAfter(element.closest(".password-field").length ? element.closest(".password-field") : element);
            }
        });
    }

    function loginSubmit(event) {
        event.preventDefault();
        if (!loginValidator.form()) return;

        const data = {
            email: $("#email").val().trim(),
            password: $("#password").val()
        };

        callBasePostAPI(`${AUTH_API}/login`, data, loginSuccess, commonError, event.originalEvent);
    }

    function loginSuccess(response) {
        if (!response || !response.token) {
            errorToastr("Invalid response from server.");
            return;
        }

        AuthModule.saveLogin(response);
        redirectAfterLogin();
    }

    /** Back to the page that asked for login (same site only), else Admin panel / home. */
    function redirectAfterLogin() {
        const returnUrl = new URLSearchParams(window.location.search).get("returnUrl");
        const isLocal = returnUrl && returnUrl.startsWith("/") && !/^\/[\/\\]/.test(returnUrl);

        if (isLocal) window.location.href = returnUrl;
        else window.location.href = AuthModule.isAdmin() ? "/admin/dashboard" : "/";
    }

    return { loginInit };
})();

$(document).ready(LoginModule.loginInit);
