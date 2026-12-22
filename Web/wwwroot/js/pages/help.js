/**
 * help.js - feedback form on the Help page (/help).
 */
(() => {
    const form = document.getElementById("feedbackForm");
    const typeSelect = document.getElementById("feedbackType");
    const routeSelect = document.getElementById("feedbackRoute");
    const message = document.getElementById("feedbackMessage");
    const errorBox = document.getElementById("feedbackError");
    const button = document.getElementById("btnFeedback");

    function showError(text, field) {
        errorBox.textContent = text;
        errorBox.hidden = false;
        if (field) field.focus();
    }

    async function onSubmit(event) {
        event.preventDefault();
        errorBox.hidden = true;

        if (!typeSelect.value) return showError("Please choose what your feedback is about.", typeSelect);
        if (message.value.trim().length < 10) return showError("Please write at least 10 characters.", message);

        button.disabled = true;
        button.textContent = "Sending...";
        try {
            const result = await SgApi.post("feedback", {
                feedback_type: typeSelect.value,
                route_id: routeSelect.value ? Number(routeSelect.value) : null,
                message: message.value.trim()
            });
            form.reset();
            document.getElementById("feedbackCount").textContent = "0";
            SuratGo.toast(result.message || "Thank you! Your feedback has been sent.");
        }
        catch (error) {
            showError(error.message);
        }
        finally {
            button.disabled = false;
            button.textContent = "Send Feedback";
        }
    }

    async function loadRoutes() {
        try {
            const routes = await SgApi.get("route/list");
            routes.forEach(r => routeSelect.add(new Option(`${r.mode} ${r.route_number} \u00B7 ${r.name || ""}`, r.id)));
        }
        catch { /* optional field */ }
    }

    document.addEventListener("DOMContentLoaded", () => {
        form.addEventListener("submit", onSubmit);
        message.addEventListener("input", () => {
            document.getElementById("feedbackCount").textContent = String(message.value.length);
        });
        loadRoutes();
    });
})();
