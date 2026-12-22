/**
 * date-picker.js - travel date with a small calendar (plain JavaScript).
 * const picker = DatePicker.attach(element);  picker.value() -> "2026-12-25";  picker.set("2026-12-25")
 * The API plans journeys up to 90 days ahead, so later dates cannot be chosen.
 */
const DatePicker = (() => {
    const MAX_DAYS = 90;
    const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

    const midnight = (d, add = 0) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + add);
    const same = (a, b) => SgFmt.isoDate(a) === SgFmt.isoDate(b);

    function attach(root) {
        const q = s => root.querySelector(s);
        const button = q(".date-btn"), panel = q(".date-panel"), input = q("input[type=hidden]");
        const first = midnight(new Date()), last = midnight(first, MAX_DAYS);
        let chosen = first, month = new Date(first.getFullYear(), first.getMonth(), 1), focused = first;

        const allowed = d => d >= first && d <= last;

        function show() {
            input.value = SgFmt.isoDate(chosen);
            q(".date-tile small").textContent = SgFmt.MONTHS[chosen.getMonth()];
            q(".date-tile b").textContent = chosen.getDate();
            q(".date-text strong").textContent = same(chosen, first) ? "Today" : same(chosen, midnight(first, 1)) ? "Tomorrow"
                : `${DAYS[chosen.getDay()]}, ${chosen.getDate()} ${SgFmt.MONTHS[chosen.getMonth()]}`;
        }

        function pick(d) {
            chosen = focused = d;
            show();
            close(true);
        }

        function render() {
            const start = midnight(month, -((month.getDay() + 6) % 7));        // weeks start on Monday
            const weeks = Math.ceil(((month.getDay() + 6) % 7 + new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()) / 7);
            const quick = [0, 1].map(n => midnight(first, n));
            const move = n => { month = new Date(month.getFullYear(), month.getMonth() + n, 1); render(); };
            const nav = (n, label, path, off) => {
                const b = h("button", { type: "button", class: "date-nav", "aria-label": label, disabled: off, onclick: () => move(n) });
                b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}" /></svg>`;
                return b;
            };

            panel.replaceChildren(
                h("div", { class: "date-quick" }, quick.map((d, i) => h("button", { type: "button", class: "date-chip" + (same(d, chosen) ? " is-on" : ""), onclick: () => pick(d) }, i ? "Tomorrow" : "Today"))),
                h("div", { class: "date-head" },
                    nav(-1, "Previous month", "m15 6-6 6 6 6", month <= first),
                    h("strong", { "aria-live": "polite" }, `${MONTHS[month.getMonth()]} ${month.getFullYear()}`),
                    nav(1, "Next month", "m9 6 6 6-6 6", new Date(month.getFullYear(), month.getMonth() + 1, 1) > last)),
                h("div", { class: "date-grid date-week", "aria-hidden": "true" }, [1, 2, 3, 4, 5, 6, 0].map(i => h("span", { class: i === 0 ? "is-sunday" : "" }, DAYS[i]))),
                h("div", { class: "date-grid", role: "group" }, Array.from({ length: weeks * 7 }, (_, i) => {
                    const d = midnight(start, i);
                    if (d.getMonth() !== month.getMonth()) return h("span");
                    return h("button", {
                        type: "button", "data-date": SgFmt.isoDate(d), disabled: !allowed(d), tabindex: same(d, focused) ? "0" : "-1",
                        class: "date-day" + (same(d, chosen) ? " is-chosen" : "") + (same(d, first) ? " is-today" : "") + (d.getDay() === 0 ? " is-sunday" : ""),
                        "aria-label": `${DAYS[d.getDay()]}, ${d.getDate()} ${SgFmt.MONTHS[d.getMonth()]}`, "aria-current": same(d, chosen) ? "date" : null, onclick: () => pick(d)
                    }, d.getDate());
                })));
        }

        const focusDay = () => { const b = panel.querySelector(`[data-date="${SgFmt.isoDate(focused)}"]`); if (b) b.focus(); };

        function open() {
            focused = chosen;
            month = new Date(chosen.getFullYear(), chosen.getMonth(), 1);
            render();
            panel.hidden = false;
            button.setAttribute("aria-expanded", "true");
            // Open upwards when there is no room below
            const r = button.getBoundingClientRect();
            panel.classList.toggle("is-above", r.bottom + panel.offsetHeight + 16 > window.innerHeight && r.top > panel.offsetHeight + 16);
            focusDay();
        }

        function close(focusButton) {
            if (panel.hidden) return;
            panel.hidden = true;
            button.setAttribute("aria-expanded", "false");
            if (focusButton) button.focus();
        }

        button.addEventListener("click", () => panel.hidden ? open() : close(true));
        document.addEventListener("pointerdown", e => { if (!root.contains(e.target)) close(false); });
        root.addEventListener("keydown", e => {
            if (panel.hidden) return;
            if (e.key === "Escape") { e.preventDefault(); close(true); return; }
            const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
            if (!step || !e.target.classList.contains("date-day")) return;
            e.preventDefault();
            const next = midnight(focused, step);
            if (!allowed(next)) return;
            focused = next;
            month = new Date(next.getFullYear(), next.getMonth(), 1);
            render();
            focusDay();
        });

        show();
        return {
            value: () => input.value,
            set(iso) {
                const d = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(iso + "T00:00:00") : null;
                if (d && !isNaN(d) && allowed(d)) { chosen = d; show(); }
            }
        };
    }

    return { attach };
})();
