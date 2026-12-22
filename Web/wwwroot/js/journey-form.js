/**
 * journey-form.js - the From / To / date search box (home page and journey results page).
 * Needs sg-core.js and stop-picker.js. Expects #searchForm, #fromStop, #toStop, #travelDate, #btnSwap, #searchError.
 */
const JourneyForm = (() => {

    const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

    function init() {
        const form = document.getElementById("searchForm");
        if (!form) return null;

        const fromInput = document.getElementById("fromStop");
        const toInput = document.getElementById("toStop");
        const dateSelect = document.getElementById("travelDate");
        const errorBox = document.getElementById("searchError");
        const swapBtn = document.getElementById("btnSwap");

        const fromPicker = StopPicker.attach(fromInput);
        const toPicker = StopPicker.attach(toInput);

        // Today + next 6 days
        const today = new Date();
        for (let i = 0; i < 7; i++) {
            const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
            const label = i === 0 ? "Today" : i === 1 ? "Tomorrow" : `${DAYS[d.getDay()]}, ${d.getDate()} ${SgFmt.MONTHS[d.getMonth()]}`;
            dateSelect.add(new Option(label, SgFmt.isoDate(d)));
        }

        // Prefill from the address bar (?from=2&fromName=..&to=7&toName=..&date=..)
        const params = new URLSearchParams(window.location.search);
        if (params.get("from") && params.get("fromName")) fromPicker.setStop({ id: params.get("from"), name: params.get("fromName") });
        if (params.get("to") && params.get("toName")) toPicker.setStop({ id: params.get("to"), name: params.get("toName") });
        if (params.get("date") && [...dateSelect.options].some(o => o.value === params.get("date"))) dateSelect.value = params.get("date");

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
                from: from.id, fromName: from.name, to: to.id, toName: to.name, date: dateSelect.value
            });
            window.location.href = "/journey?" + query.toString();
        });

        return { fromPicker, toPicker, dateSelect, form };
    }

    return { init };
})();
