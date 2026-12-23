const RegisterModule = (() => {

    const AUTH_API = "authenticate";
    const $registerForm = $("#registerForm");
    let registerValidator = null;

    function registerInit() {
        if (AuthModule.isLoggedIn()) {
            window.location.href = "/";
            return;
        }

        registerFormValidation();
        $registerForm.on("submit", registerSubmit);
    }

    function registerFormValidation() {
        registerValidator = $registerForm.validate({
            errorElement: "span",
            rules: {
                name: { required: true, notBlank: true, maxlength: 100 },
                email: { required: true, email: true, maxlength: 150 },
                phone: { regex: "^[0-9+ ]{10,15}$" },
                password: { required: true, minlength: 6, regex: "^(?=.*[a-z])(?=.*[0-9]).+$" },
                confirmPassword: { required: true, equalTo: "#password" }
            },
            messages: {
                name: { required: "Please enter your name" },
                email: { required: "Please enter Email", email: "Please enter a valid Email" },
                phone: { regex: "Please enter a valid phone number" },
                password: {
                    required: "Please enter Password",
                    minlength: "Password must be at least 6 characters",
                    regex: "Password needs a lowercase letter and a digit"
                },
                confirmPassword: { required: "Please confirm Password", equalTo: "Passwords do not match" }
            },
            errorPlacement: function (error, element) {
                error.addClass("text-danger small").insertAfter(element.closest(".password-field").length ? element.closest(".password-field") : element);
            }
        });
    }

    function registerSubmit(event) {
        event.preventDefault();
        if (!registerValidator.form()) return;

        const phone = $("#phone").val().trim();
        const data = {
            name: $("#name").val().trim(),
            email: $("#email").val().trim(),
            phone: phone || null,
            password: $("#password").val()
        };

        callBasePostAPI(`${AUTH_API}/register`, data, function (message) {
            sessionStorage.setItem("successMessage", message || "Registration successful. You can log in now.");
            window.location.href = "/account/login";
        }, commonError, event.originalEvent);
    }

    return { registerInit };
})();

$(document).ready(RegisterModule.registerInit);
