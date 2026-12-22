/**
 * journey-form.js - the From / To / date search box (home page and journey results page).
 * Needs sg-core.js, stop-picker.js and date-picker.js. Expects #searchForm, #fromStop, #toStop, #travelDate, #btnSwap, #searchError.
 */
const JourneyForm = (() => {

    function init() {
        const form = document.getElementById("searchForm");
        if (!form) return null;

        const fromInput = document.getElementById("fromStop");
        const toInput = document.getElementById("toStop");
        const datePicker = DatePicker.attach(document.getElementById("datePicker"));
        const errorBox = document.getElementById("searchError");
        const swapBtn = document.getElementById("btnSwap");

        const fromPicker = StopPicker.attach(fromInput);
        const toPicker = StopPicker.attach(toInput);

        // Prefill from the address bar (?from=2&fromName=..&to=7&toName=..&date=..)
        const params = new URLSearchParams(window.location.search);
        if (params.get("from") && params.get("fromName")) fromPicker.setStop({ id: params.get("from"), name: params.get("fromName") });
        if (params.get("to") && params.get("toName")) toPicker.setStop({ id: params.get("to"), name: params.get("toName") });
        if (params.get("date")) datePicker.set(params.get("date"));

        function showError(message, input) {
            errorBox.textContent = message;
            errorBox.hidden = false;
            if (input) { input.classList.add("is-invalid"); input.focus(); }
        }

        function clearError() {
            errorBox.hidden = true;
            fromInput.classList.remove("is-invalid");
            toInput.classList.remove("is-invalid");
        }

        [fromInput, toInput].forEach(input => input.addEventListener("input", clearError));

        /** Put a chosen stop (or just the typed text) into a box */
        function setPicker(picker, input, stop, text) {
            if (stop) {
                picker.setStop(stop);
            } else {
                picker.setStop(null);
                input.value = text;
            }
        }

        swapBtn.addEventListener("click", () => {
            const a = fromPicker.getStop(), b = toPicker.getStop();
            const aText = fromInput.value, bText = toInput.value;
            setPicker(fromPicker, fromInput, b, bText);
            setPicker(toPicker, toInput, a, aText);
            swapBtn.classList.toggle("is-spinning");
            clearError();
        });

        form.addEventListener("submit", async event => {
            event.preventDefault();
            clearError();

            if (!fromInput.value.trim()) return showError("Please enter where you are starting from.", fromInput);
            if (!toInput.value.trim()) return showError("Please enter where you want to go.", toInput);

            let from, to;
            try {
                from = await fromPicker.resolve();
                if (!from) return showError("Please choose your starting stop from the list.", fromInput);
                to = await toPicker.resolve();
                if (!to) return showError("Please choose your destination stop from the list.", toInput);
            }
            catch (error) {
                return showError(error.message);
            }

            if (String(from.id) === String(to.id)) return showError("From and To cannot be the same stop.", toInput);

            const query = new URLSearchParams({
                from: from.id, fromName: from.name, to: to.id, toName: to.name, date: datePicker.value()
            });
            window.location.href = "/journey?" + query.toString();
        });

        return { fromPicker, toPicker, datePicker, form };
    }

    return { init };
})();
