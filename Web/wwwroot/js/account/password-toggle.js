/**
 * Adds a show / hide button to every password box on the page (Login, Register).
 */
$(document).ready(() => {
    document.querySelectorAll('input[type="password"]').forEach(input => {
        const field = document.createElement("div");
        field.className = "password-field";
        input.replaceWith(field);

        const button = document.createElement("button");
        button.type = "button";
        button.className = "password-eye";
        button.setAttribute("aria-controls", input.id);
        button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path class="slash" d="M4 3.5l16 17"/></svg>`;
        field.append(input, button);

        const show = visible => {
            input.type = visible ? "text" : "password";
            input.setAttribute("autocapitalize", "off");
            input.setAttribute("spellcheck", "false");
            button.setAttribute("aria-pressed", String(visible));
            button.title = visible ? "Hide password" : "Show password";
            button.setAttribute("aria-label", button.title);
        };
        show(false);

        button.addEventListener("mousedown", event => event.preventDefault());   // keeps the cursor in the box
        button.addEventListener("click", () => show(input.type === "password"));
        // Hide it again when the form is sent, so browsers offer to save it as a password
        input.form?.addEventListener("submit", () => show(false));
    });
});
