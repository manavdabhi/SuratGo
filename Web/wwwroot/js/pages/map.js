/**
 * map.js - Sitilink transit map (/map?from=..&to=..).
 * The map is an SVG (lines and text, no pixels). Zooming changes the SVG viewBox, so the browser
 * redraws it at full sharpness every time. Tap a place name to use one of its stops as From or To.
 */
(() => {
    const el = id => document.getElementById(id);
    const box = el("map");
    const params = new URLSearchParams(window.location.search);
    const FULL = { x: 6, y: 6, w: 724, h: 643 };
    const CITY = { x: 285, y: 225, w: 270, h: 245 };       // first view on small screens
    const phone = () => window.matchMedia("(max-width: 900px)").matches;

    // Map label -> what to search in the stop list, where the spelling differs ("" = no stop there in the list)
    const SEARCH = {
        "Utran Rly. Station": "utran railway", "Udhana Darwaja": "udhna darwa", "Kumbharia": "kumbhariya", "Airport": "surat airport",
        "C.K. Pithawala College": "pithawala", "St. Thomas Junction": "thomas", "Kosad Workshop Depot": "kosad depot", "Pal": "pal ",
        "Dumas Resort": "dumas", "Godadara": "godadara", "Simada": "simada", "Sachin GIDC": "sachin g", "Pandesara GIDC": "pandesara",
        "Daksheshwar": "dakshesw", "Dabholi Junction": "dabholi char", "Gajera School Circle": "gajera", "Sarthana Junction": "sarthana naka",
        "Athwa Gate": "athwagate", "Ved": "moti ved", "Railway Station": "railway station ter", "Mora": ""
    };

    let view = null;

    el("zoomIn").addEventListener("click", () => { closePopup(); view && view.smoothZoom(1.8); });
    el("zoomOut").addEventListener("click", () => { closePopup(); view && view.smoothZoom(1 / 1.8); });
    el("zoomFit").addEventListener("click", () => { closePopup(); view && view.show(FULL); });
    box.addEventListener("keydown", e => { if (e.key === "Escape") closePopup(); });

    // ---------- Place names ----------
    let popup = null, popupNo = 0;
    function closePopup() { if (popup) { popup.remove(); popup = null; } popupNo++; }

    function tap(p) {
        closePopup();
        const hit = view.labelAt(view.toMap(p));
        if (hit) openPlace(hit);
    }

    /** The name in the chosen language: from the map editor, then PLACE_NAMES, then the stop names. */
    const placeName = l => (I18n.lang === "gu" && l.name_gu) || (I18n.lang === "hi" && l.name_hi)
        || (I18n.lang !== "en" && PLACE_NAMES[l.name] && PLACE_NAMES[l.name][I18n.lang === "hi" ? 1 : 0]) || l.name;

    async function findStops(label) {
        const query = label.search !== null && label.search !== undefined ? label.search : label.name in SEARCH ? SEARCH[label.name] : label.name;
        return query ? await SgApi.get("stop/search", { q: query, limit: 8 }) || [] : [];
    }

    async function openPlace(l) {
        const no = popupNo;
        const body = h("div", { class: "tmap-pop-body" }, SgUi.loading("Finding stops..."));
        popup = h("div", { class: "tmap-pop", role: "dialog", "aria-label": `Stops at ${l.label.name}` },
            h("div", { class: "tmap-pop-head" }, h("strong", { "data-no-i18n": "" }, placeName(l.label)),
                h("button", { type: "button", class: "tmap-pop-x", "aria-label": "Close", onclick: closePopup }, "\u00D7")), body);
        box.append(popup);
        place(l);
        try {
            const stops = await findStops(l.label);
            if (no !== popupNo) return;
            body.replaceChildren(...(stops.length ? stops.map(stopRow) : [h("p", { class: "muted small" }, "No stop with this name. Type a stop name in the panel.")]));
        } catch (error) {
            if (no !== popupNo) return;
            body.replaceChildren(SgUi.error(error.message));
        }
        place(l);
    }

    /** Puts the popup above or below the name, always inside the map. */
    function place(l) {
        const s = view.size(), { x, y } = view.toScreen(l);
        const w = popup.offsetWidth, ht = popup.offsetHeight, free = s.h - (phone() ? 92 : 0);
        popup.style.left = Math.max(8, Math.min(s.w - w - 8, x - w / 2)) + "px";
        popup.style.top = Math.max(8, y - ht - 18 > 8 ? y - ht - 18 : Math.min(free - ht - 8, y + 18)) + "px";
    }

    function stopRow(stop) {
        const pick = picker => () => { picker.setStop({ id: stop.id, name: stop.name }); closePopup(); };
        return h("div", { class: "tmap-stop" },
            h("a", { href: `/stops/${stop.id}` }, stop.name),
            h("button", { type: "button", class: "mini-btn", title: "From here", "aria-label": `From ${stop.name}`, onclick: pick(fromPicker) }, "A"),
            h("button", { type: "button", class: "mini-btn mini-btn--to", title: "To here", "aria-label": `To ${stop.name}`, onclick: pick(toPicker) }, "B"));
    }

    // ---------- From / To ----------
    let from = null, to = null, searchNo = 0, timer = null;
    const fromPicker = StopPicker.attach(el("mapFrom"));
    const toPicker = StopPicker.attach(el("mapTo"));
    el("mapFrom").addEventListener("stopselected", e => { from = { id: e.detail.id, name: e.detail.name }; changed(); });
    el("mapTo").addEventListener("stopselected", e => { to = { id: e.detail.id, name: e.detail.name }; changed(); });
    el("mapTrip").addEventListener("submit", e => e.preventDefault());
    el("mapSwap").addEventListener("click", () => {
        [from, to] = [to, from];
        fromPicker.setStop(from);
        toPicker.setStop(to);
        changed();
    });
    el("mapClear").addEventListener("click", () => {
        from = to = null;
        fromPicker.setStop(null);
        toPicker.setStop(null);
        changed();
    });

    const tripQuery = () => {
        const q = new URLSearchParams();
        if (from) { q.set("from", from.id); q.set("fromName", from.name); }
        if (to) { q.set("to", to.id); q.set("toName", to.name); }
        return q.toString();
    };

    function changed() {
        clearTimeout(timer);
        timer = setTimeout(() => {
            const q = tripQuery();
            history.replaceState(null, "", q ? `/map?${q}` : "/map");
            el("mapFullDetails").hidden = !(from && to);
            if (from && to) searchTrip(); else { searchNo++; el("mapResults").replaceChildren(); }
        }, 30);
    }

    async function searchTrip() {
        const no = ++searchNo, out = el("mapResults");
        el("mapFullDetails").href = `/journey?${tripQuery()}`;
        openSheet(true);
        if (String(from.id) === String(to.id)) { out.replaceChildren(SgUi.empty("From and To are the same stop.")); return; }
        out.replaceChildren(SgUi.loading("Finding buses..."));
        try {
            const res = await SgApi.get("journey/search", { fromStopId: from.id, toStopId: to.id, date: SgFmt.isoDate(new Date()) });
            if (no !== searchNo) return;
            const direct = (res.results || []).map(r => ({ legs: [r], changes: [], minutes: r.minutes, total_stops: r.stops_count }));
            const trips = direct.length ? direct : (res.transfers || []);
            if (!trips.length) { out.replaceChildren(SgUi.empty("No bus found between these stops, even with two changes.")); return; }
            out.replaceChildren(
                h("p", { class: "muted small" }, direct.length ? `${direct.length} direct ${direct.length === 1 ? "bus" : "buses"}` : "No direct bus. Ways with a change:"),
                ...trips.map(t => h("a", { class: "trip-option", href: `/journey?${tripQuery()}` },
                    h("span", { class: "trip-option-badges" }, t.legs.map((leg, i) => [i ? h("span", { class: "leg-arrow" }, "\u2192") : null, SgUi.modeBadge(leg.mode, leg.route_number)])),
                    h("span", { class: "trip-option-text" },
                        h("strong", null, t.changes.length ? `Change at ${t.changes.map(c => c.change_at).join(", ")}` : `Towards ${t.legs[0].towards}`),
                        h("span", { class: "muted" }, `${t.total_stops} stops \u00B7 ${SgFmt.minutes(t.minutes)}`)))));
        } catch (error) {
            if (no === searchNo) out.replaceChildren(SgUi.error(error.message));
        }
    }

    // ---------- Legend switches, phone sheet ----------
    el("mapLayers").addEventListener("change", e => {
        const layer = view && view.svg.querySelector("#" + e.target.dataset.layer);
        if (layer) layer.style.display = e.target.checked ? "" : "none";
    });

    function openSheet(open) {
        if (!phone()) return;
        el("mapPage").classList.toggle("sheet-collapsed", !open);
        el("sheetHandle").setAttribute("aria-expanded", String(open));
    }
    el("sheetHandle").addEventListener("click", () => openSheet(el("mapPage").classList.contains("sheet-collapsed")));

    // ---------- Start ----------
    async function start() {
        openSheet(false);
        let svg;
        try {
            // The original map, then the admin's edits on top (if there are any and the API answers)
            const [loaded, edited] = await Promise.all([TransitMap.loadSvg(box.dataset.src), SgApi.get("map/transit").catch(() => null)]);
            svg = loaded;
            box.prepend(svg);
            el("mapLoading").remove();
            if (document.fonts && document.fonts.ready) await document.fonts.ready;
            const map = edited && edited.data ? edited.data : TransitMap.read(svg);
            if (edited && edited.data) TransitMap.drawLines(svg, map.lines);

            // Bigger places first, so they keep their name when there is no room for all
            const FIRST = ["Railway Station", "Chowk", "Airport", "Kamrej", "Sachin GIDC", "Udhana Darwaja", "Adajan Patiya", "Sarthana", "ONGC", "Kadodara", "Olpad", "Sayan", "Mora", "Jahangirpura", "Katargam Darwaja", "Parvat Patiya", "Pal", "Althan", "Kharwar Nagar", "Dindoli", "Mota Varachha"];
            const rank = l => { const i = FIRST.indexOf(l.name); return i < 0 ? 99 : i; };
            map.labels.sort((a, b) => rank(a) - rank(b));

            view = new TransitView(box, svg, {
                area: FULL, onTap: tap, onMove: closePopup,
                onScale: () => {
                    el("zoomIn").disabled = view.scale >= view.maxScale - .01;
                    el("zoomOut").disabled = view.scale <= view.fitScale() * .96;
                }
            });
            view.setLabels(TransitMap.drawLabels(svg, map.labels, placeName));
            view.show(phone() ? CITY : FULL);
        } catch (error) {
            console.error(error);
            const note = el("mapLoading") || box.appendChild(h("p", { class: "tmap-loading" }));
            note.textContent = "The map could not be loaded. Refresh the page to try again.";
            return;
        }

        ["from", "to"].forEach(k => {
            const id = Number(params.get(k)), name = params.get(k + "Name");
            if (id && name) (k === "from" ? fromPicker : toPicker).setStop({ id, name });
        });
    }
    start();
})();
