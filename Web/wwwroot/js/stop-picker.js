/**
 * stop-picker.js - autocomplete for stop boxes (plain JavaScript).
 * Usage: const picker = StopPicker.attach(inputElement);
 *        picker.getStop() -> { id, name } or null;  picker.setStop({ id, name })
 *        await picker.resolve() -> picks the best match for typed text if nothing was chosen.
 */
const StopPicker = (() => {

    let counter = 0;

    function attach(input) {
        let selected = null;
        let results = [];
        let active = -1;
        let timer = null;
        let lastQuery = "";

        const listId = "stopList" + (++counter);
        const wrap = input.parentElement;
        wrap.classList.add("picker");
        const list = h("ul", { class: "picker-list", id: listId, role: "listbox", hidden: true });
        wrap.appendChild(list);

        input.setAttribute("role", "combobox");
        input.setAttribute("aria-autocomplete", "list");
        input.setAttribute("aria-controls", listId);
        input.setAttribute("aria-expanded", "false");
        input.setAttribute("autocomplete", "off");

        function close() {
            list.hidden = true;
            active = -1;
            input.setAttribute("aria-expanded", "false");
            input.removeAttribute("aria-activedescendant");
        }

        function choose(stop) {
            selected = { id: stop.id, name: stop.name };
            input.value = stop.name;
            input.dataset.stopId = stop.id;
            close();
            input.dispatchEvent(new CustomEvent("stopselected", { detail: selected, bubbles: true }));
        }

        function highlight(index) {
            [...list.children].forEach((li, i) => li.setAttribute("aria-selected", String(i === index)));
            active = index;
            if (index >= 0) input.setAttribute("aria-activedescendant", list.children[index].id);
        }

        function render() {
            list.replaceChildren();
            if (!results.length) {
                list.appendChild(h("li", { class: "picker-empty" }, "No stop found"));
            }
            results.forEach((stop, i) => {
                const li = h("li", { id: `${listId}-${i}`, role: "option", "aria-selected": "false" },
                    h("span", { class: "picker-name" }, stop.name),
                    stop.name_gu ? h("span", { class: "picker-gu", lang: "gu" }, stop.name_gu) : null,
                    h("span", { class: "picker-modes" }, (stop.modes || []).join(" \u00B7 ")));
                li.addEventListener("mousedown", event => { event.preventDefault(); choose(stop); });
                list.appendChild(li);
            });
            list.hidden = false;
            input.setAttribute("aria-expanded", "true");
        }

        async function search(query) {
            lastQuery = query;
            try {
                const data = await SgApi.get("stop/search", { q: query, limit: 8 });
                if (query !== lastQuery) return;      // a newer search has started
                results = data || [];
                active = -1;
                render();
            }
            catch {
                close();
            }
        }

        input.addEventListener("input", () => {
            selected = null;
            delete input.dataset.stopId;
            clearTimeout(timer);
            const query = input.value.trim();
            if (query.length < 2) { close(); return; }
            timer = setTimeout(() => search(query), 200);
        });

        input.addEventListener("keydown", event => {
            if (list.hidden || !results.length) return;
            if (event.key === "ArrowDown") { event.preventDefault(); highlight((active + 1) % results.length); }
            else if (event.key === "ArrowUp") { event.preventDefault(); highlight((active - 1 + results.length) % results.length); }
            else if (event.key === "Enter" && active >= 0) { event.preventDefault(); choose(results[active]); }
            else if (event.key === "Escape") close();
        });

        input.addEventListener("blur", () => setTimeout(close, 120));

        return {
            getStop: () => selected,
            setStop(stop) {
                if (stop && stop.id) choose(stop); else { selected = null; input.value = ""; }
            },
            /** If the user typed but did not pick, use the exact match (or the only match). */
            async resolve() {
                if (selected) return selected;
                const query = input.value.trim();
                if (query.length < 2) return null;
                const data = await SgApi.get("stop/search", { q: query, limit: 8 });
                const exact = (data || []).find(s => s.name.toLowerCase() === query.toLowerCase() || s.name_gu === query);
                const pick = exact || ((data || []).length === 1 ? data[0] : null);
                if (pick) choose(pick);
                return pick ? selected : null;
            }
        };
    }

    return { attach };
})();
