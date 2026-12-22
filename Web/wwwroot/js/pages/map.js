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
    const MAX_SCALE = 24;                                  // screen pixels per map unit
    const phone = () => window.matchMedia("(max-width: 900px)").matches;

    // Map label -> what to search in the stop list, where the spelling differs ("" = no stop there in the list)
    const SEARCH = {
        "Utran Rly. Station": "utran railway", "Udhana Darwaja": "udhna darwa", "Kumbharia": "kumbhariya", "Airport": "surat airport",
        "C.K. Pithawala College": "pithawala", "St. Thomas Junction": "thomas", "Kosad Workshop Depot": "kosad depot", "Pal": "pal ",
        "Dumas Resort": "dumas", "Godadara": "godadara", "Simada": "simada", "Sachin GIDC": "sachin g", "Pandesara GIDC": "pandesara",
        "Daksheshwar": "dakshesw", "Dabholi Junction": "dabholi char", "Gajera School Circle": "gajera", "Sarthana Junction": "sarthana naka",
        "Athwa Gate": "athwagate", "Ved": "moti ved", "Railway Station": "railway station ter", "Mora": ""
    };

    // ---------- View: scale = screen px per map unit; cx, cy = map point at the centre ----------
    let svg = null, labels = [];
    let scale = 1, cx = FULL.x + FULL.w / 2, cy = FULL.y + FULL.h / 2;
    let queued = false, glide = 0;

    const size = () => ({ w: box.clientWidth || 1, h: box.clientHeight || 1 });
    const fitScale = () => { const s = size(); return Math.min(s.w / FULL.w, s.h / FULL.h); };

    function clamp() {
        const s = size();
        scale = Math.min(MAX_SCALE, Math.max(fitScale() * .95, scale));
        const lim = (c, start, len, view) => view >= len ? start + len / 2 : Math.min(start + len - view / 2, Math.max(start + view / 2, c));
        cx = lim(cx, FULL.x, FULL.w, s.w / scale);
        cy = lim(cy, FULL.y, FULL.h, s.h / scale);
    }

    function draw() {
        queued = false;
        if (!svg) return;
        clamp();
        const s = size();
        svg.setAttribute("viewBox", `${cx - s.w / scale / 2} ${cy - s.h / scale / 2} ${s.w / scale} ${s.h / scale}`);
        if (drawnScale !== scale) { drawnScale = scale; restyle(); }
        el("zoomIn").disabled = scale >= MAX_SCALE - .01;
        el("zoomOut").disabled = scale <= fitScale() * .96;
    }
    let drawnScale = 0;
    const redraw = () => { if (!queued) { queued = true; requestAnimationFrame(draw); } };

    /** Lines and names grow more slowly than the map, so zooming in opens up space between them. */
    function restyle() {
        svg.style.setProperty("--k", Math.min(1.5, Math.pow(2.2 / scale, .55)).toFixed(3));
        const px = Math.min(17, Math.max(10, 4.6 * scale * .95));
        const k = px / 4.6 / scale;
        const placed = [];
        labels.forEach(l => {
            const w = l.w * k + 1.5 / scale, h = l.h * k + 1 / scale;
            const r = [l.x - w / 2, l.y - h / 2, l.x + w / 2, l.y + h / 2];
            const hit = placed.some(q => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]);
            l.node.style.display = hit ? "none" : "";
            if (hit) return;
            placed.push(r);
            l.node.setAttribute("transform", `translate(${l.x} ${l.y}) scale(${k}) translate(${-l.x} ${-l.y})`);
        });
    }

    /** Zoom so that the map point under (px, py) stays where it is. */
    function zoomAt(px, py, next) {
        const s = size();
        const mx = cx + (px - s.w / 2) / scale, my = cy + (py - s.h / 2) / scale;
        scale = Math.min(MAX_SCALE, Math.max(fitScale() * .95, next));
        cx = mx - (px - s.w / 2) / scale;
        cy = my - (py - s.h / 2) / scale;
        redraw();
    }

    function smoothZoom(px, py, factor) {
        cancelAnimationFrame(glide);
        const start = scale, target = Math.min(MAX_SCALE, Math.max(fitScale() * .95, scale * factor)), t0 = performance.now();
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { zoomAt(px, py, target); return; }
        const step = now => {
            const t = Math.min(1, (now - t0) / 220), e = 1 - Math.pow(1 - t, 3);
            zoomAt(px, py, start * Math.pow(target / start, e));
            if (t < 1) glide = requestAnimationFrame(step);
        };
        glide = requestAnimationFrame(step);
    }

    function show(area) {
        const s = size();
        scale = Math.min(s.w / area.w, s.h / area.h);
        cx = area.x + area.w / 2;
        cy = area.y + area.h / 2;
        redraw();
    }

    // ---------- Mouse, touch, keys ----------
    const pointers = new Map();
    let moved = 0, pinch = null, lastTap = { t: 0, x: 0, y: 0 };
    const at = e => { const r = box.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const pinchOf = () => {
        const [a, b] = [...pointers.values()];
        return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    };

    box.addEventListener("pointerdown", e => {
        if (e.target.closest(".tmap-ctl, .tmap-pop") || (e.pointerType === "mouse" && e.button !== 0)) return;
        cancelAnimationFrame(glide);
        if (!pointers.size) moved = 0;
        pointers.set(e.pointerId, at(e));
        box.setPointerCapture(e.pointerId);
        pinch = pointers.size === 2 ? pinchOf() : null;
    });
    box.addEventListener("pointermove", e => {
        const old = pointers.get(e.pointerId);
        if (!old) return;
        const p = at(e);
        pointers.set(e.pointerId, p);
        if (pointers.size === 1) {
            moved += Math.hypot(p.x - old.x, p.y - old.y);
            if (moved < 6) return;
            box.classList.add("is-dragging");
            closePopup();
            cx -= (p.x - old.x) / scale;
            cy -= (p.y - old.y) / scale;
            redraw();
        } else if (pointers.size === 2 && pinch) {
            moved = 99;
            closePopup();
            const n = pinchOf();
            cx -= (n.x - pinch.x) / scale;
            cy -= (n.y - pinch.y) / scale;
            zoomAt(n.x, n.y, scale * n.d / pinch.d);
            pinch = n;
        }
    });
    function release(e) {
        const p = pointers.get(e.pointerId);
        if (!p) return;
        pointers.delete(e.pointerId);
        pinch = null;
        if (pointers.size) return;
        box.classList.remove("is-dragging");
        if (e.type !== "pointerup" || moved >= 6) return;
        const now = performance.now();
        if (now - lastTap.t < 320 && Math.hypot(p.x - lastTap.x, p.y - lastTap.y) < 30) {
            lastTap.t = 0;
            closePopup();
            smoothZoom(p.x, p.y, 2);
            return;
        }
        lastTap = { t: now, x: p.x, y: p.y };
        tap(p);
    }
    box.addEventListener("pointerup", release);
    box.addEventListener("pointercancel", release);

    box.addEventListener("wheel", e => {
        if (e.target.closest(".tmap-pop")) return;
        e.preventDefault();
        cancelAnimationFrame(glide);
        closePopup();
        const p = at(e);
        const delta = Math.max(-120, Math.min(120, e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY));
        zoomAt(p.x, p.y, scale * Math.exp(-delta * (e.ctrlKey ? .01 : .0022)));
    }, { passive: false });

    box.addEventListener("keydown", e => {
        if (e.key === "Escape") { closePopup(); return; }
        if (e.target !== box) return;
        const s = size(), step = 80 / scale;
        const act = {
            ArrowLeft: () => { cx -= step; }, ArrowRight: () => { cx += step; }, ArrowUp: () => { cy -= step; }, ArrowDown: () => { cy += step; },
            "+": () => smoothZoom(s.w / 2, s.h / 2, 1.6), "=": () => smoothZoom(s.w / 2, s.h / 2, 1.6), "-": () => smoothZoom(s.w / 2, s.h / 2, 1 / 1.6), "0": () => show(FULL)
        }[e.key];
        if (!act) return;
        e.preventDefault();
        closePopup();
        act();
        redraw();
    });

    const mid = () => { const s = size(); return [s.w / 2, s.h / 2]; };
    el("zoomIn").addEventListener("click", () => { closePopup(); smoothZoom(...mid(), 1.8); });
    el("zoomOut").addEventListener("click", () => { closePopup(); smoothZoom(...mid(), 1 / 1.8); });
    el("zoomFit").addEventListener("click", () => { closePopup(); show(FULL); });
    new ResizeObserver(() => { drawnScale = 0; redraw(); }).observe(box);

    // ---------- Place names ----------
    let popup = null, popupNo = 0;
    function closePopup() { if (popup) { popup.remove(); popup = null; } popupNo++; }

    function tap(p) {
        closePopup();
        const s = size(), px = Math.min(17, Math.max(10, 4.6 * scale * .95)), k = px / 4.6 / scale;
        const mx = cx + (p.x - s.w / 2) / scale, my = cy + (p.y - s.h / 2) / scale, pad = 8 / scale;
        const hit = labels.filter(l => l.node.style.display !== "none" && Math.abs(mx - l.x) <= l.w * k / 2 + pad && Math.abs(my - l.y) <= l.h * k / 2 + pad)
            .sort((a, b) => Math.hypot(a.x - mx, a.y - my) - Math.hypot(b.x - mx, b.y - my))[0];
        if (hit) openPlace(hit);
    }

    async function findStops(name) {
        const query = name in SEARCH ? SEARCH[name] : name;
        return query ? await SgApi.get("stop/search", { q: query, limit: 8 }) || [] : [];
    }

    async function openPlace(l) {
        const no = popupNo;
        const body = h("div", { class: "tmap-pop-body" }, SgUi.loading("Finding stops..."));
        popup = h("div", { class: "tmap-pop", role: "dialog", "aria-label": `Stops at ${l.name}` },
            h("div", { class: "tmap-pop-head" }, h("strong", null, l.name),
                h("button", { type: "button", class: "tmap-pop-x", "aria-label": "Close", onclick: closePopup }, "\u00D7")), body);
        box.append(popup);
        place(l);
        try {
            const stops = await findStops(l.name);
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
        const s = size(), x = (l.x - cx) * scale + s.w / 2, y = (l.y - cy) * scale + s.h / 2;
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
        const layer = svg && svg.querySelector("#" + e.target.dataset.layer);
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
        try {
            const res = await fetch(box.dataset.src);
            if (!res.ok) throw new Error("HTTP " + res.status);
            const doc = new DOMParser().parseFromString(await res.text(), "image/svg+xml");
            svg = document.importNode(doc.documentElement, true);
            svg.classList.add("tmap-svg");
            box.prepend(svg);
            el("mapLoading").remove();
        } catch {
            el("mapLoading").textContent = "The map could not be loaded. Refresh the page to try again.";
            return;
        }
        if (document.fonts && document.fonts.ready) await document.fonts.ready;
        // Bigger places first, so they keep their name when there is no room for all
        const FIRST = ["Railway Station", "Chowk", "Airport", "Kamrej", "Sachin GIDC", "Udhana Darwaja", "Adajan Patiya", "Sarthana", "ONGC", "Kadodara", "Olpad", "Sayan", "Mora", "Jahangirpura", "Katargam Darwaja", "Parvat Patiya", "Pal", "Althan", "Kharwar Nagar", "Dindoli", "Mota Varachha"];
        const rank = n => { const i = FIRST.indexOf(n); return i < 0 ? 99 : i; };
        labels = [...svg.querySelectorAll(".lb")].map(node => {
            const b = node.getBBox();
            return { node, name: node.dataset.name, x: Number(node.dataset.x), y: Number(node.dataset.y), w: b.width, h: b.height };
        }).sort((a, b) => rank(a.name) - rank(b.name));
        show(phone() ? CITY : FULL);

        ["from", "to"].forEach(k => {
            const id = Number(params.get(k)), name = params.get(k + "Name");
            if (id && name) (k === "from" ? fromPicker : toPicker).setStop({ id, name });
        });
    }
    start();
})();
