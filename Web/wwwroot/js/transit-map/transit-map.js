/**
 * Admin > Transit Map: edit the place names and the BRTS, City Bus and HMC lines of the website's map.
 * Rivers, roads, railways and boundaries stay as they are.
 * API: GET map/transit, PUT map/transit { base_id, data }, GET map/transit/history, GET map/transit/{id}
 */
const TransitMapModule = (() => {
    const WHOLE = { x: 6, y: 6, w: 724, h: 643 };
    const SURAT = { x: 124, y: 108, w: 490, h: 541 };          // the SMC boundary: the editor stays inside it unless asked
    const HELP = {
        select: ["Select & move", ["Click a place name or a line to change it.", "Drag a selected name to move it.", "Drag the map to look around. Scroll or pinch to zoom."]],
        place: ["Add place", ["Click the map where the new name should be."]],
        line: ["Draw line", ["Choose BRTS, City Bus or HMC above.", "Click the map to start, then click for every bend.", "Points snap to lines that are already there."]]
    };
    const el = id => document.getElementById(id);
    const box = el("tmMap");
    const copy = x => JSON.parse(JSON.stringify(x));
    const near = (a, b) => Math.abs(a[0] - b[0]) < .06 && Math.abs(a[1] - b[1]) < .06;

    let view, svg, handles, original, map, baseId = 0;
    let mode = "select", lineType = "brts";
    let picked = null;                    // { kind: "label", item } or { kind: "line", type, item }
    let draft = null;                     // points of the line being drawn
    let undo = [], redo = [], savedState = "";

    // ---------- Start ----------
    async function init() {
        try {
            const [loaded, current] = await Promise.all([TransitMap.loadSvg(box.dataset.src), lov.getAsync("map/transit")]);
            svg = loaded;
            box.prepend(svg);
            el("tmLoading").remove();
            handles = document.createElementNS(TransitMap.NS, "g");
            handles.setAttribute("id", "tmHandles");
            svg.querySelector("#labels").after(handles);
            original = withLanguages(TransitMap.read(svg));
            view = new TransitView(box, svg, { area: SURAT, maxScale: 24, showAllLabels: true, onTap, onDoubleTap, grab, onScale: drawHandles });
            showArea(SURAT);
            load(current);
            view.show(SURAT);
        } catch (error) {
            console.error(error);
            const note = el("tmLoading") || box.appendChild(Object.assign(document.createElement("p"), { className: "tmap-loading" }));
            note.textContent = "The map could not be loaded. Refresh the page to try again.";
            return;
        }
        buttons();
        setMode("select");
    }

    /** The original map has English names only; fill in the Gujarati and Hindi ones the website shows for them. */
    function withLanguages(data) {
        data.labels.forEach(l => { const t = PLACE_NAMES[l.name]; if (t) [l.name_gu, l.name_hi] = t; });
        return data;
    }

    function load(version) {
        baseId = version.id;
        map = copy(version.data || original);
        undo = [];
        redo = [];
        savedState = JSON.stringify(map);
        pick(null);
        refresh();
        el("tmInfo").textContent = version.id
            ? `On the website now: ${version.data ? "edited map" : "original map"}, saved by ${version.modified_by || "-"} on ${lov.formatDateTime(version.modified_date)}.`
            : "On the website now: the original Sitilink map.";
    }

    /** Shows only Surat, or the whole map with the towns around it. */
    function showArea(area) {
        el("tmWhole").checked = area === WHOLE;
        view.area = area;
        [svg.querySelector("#fr rect"), svg.querySelector(":scope > rect")].forEach(r => {
            [["x", area.x], ["y", area.y], ["width", area.w], ["height", area.h]].forEach(([k, v]) => r.setAttribute(k, v));
        });
    }
    const inArea = m => m.x >= view.area.x && m.x <= view.area.x + view.area.w && m.y >= view.area.y && m.y <= view.area.y + view.area.h;

    // ---------- Changes, undo, redo ----------
    /** Call before changing the map. */
    function remember() {
        undo.push(JSON.stringify(map));
        if (undo.length > 100) undo.shift();
        redo = [];
    }

    function travel(from, to) {
        if (!from.length) return;
        to.push(JSON.stringify(map));
        map = JSON.parse(from.pop());
        draft = null;
        pick(null);
        refresh();
    }

    const isDirty = () => JSON.stringify(map) !== savedState;

    function refresh() {
        TransitMap.drawLines(svg, map.lines);
        view.setLabels(TransitMap.drawLabels(svg, map.labels));
        el("tmPlaces").replaceChildren(...map.labels.map(l => new Option(l.name)));
        drawHandles();
        status();
    }

    function status() {
        el("tmUndo").disabled = !undo.length;
        el("tmRedo").disabled = !redo.length;
        el("tmSave").disabled = !isDirty();
        el("tmDirty").classList.toggle("d-none", !isDirty());
    }

    // ---------- Selecting ----------
    function pick(next) {
        picked = next;
        const panel = draft ? "draft" : picked ? picked.kind : "none";
        el("tmSide").querySelectorAll("[data-panel]").forEach(p => { p.hidden = p.dataset.panel !== (panel === "draft" ? "draw" : panel); });
        if (picked && picked.kind === "label") {
            el("tmName").value = picked.item.name;
            el("tmNameGu").value = picked.item.name_gu || "";
            el("tmNameHi").value = picked.item.name_hi || "";
            el("tmSearch").value = picked.item.search || "";
        }
        if (picked && picked.kind === "line") el("tmType").value = picked.type;
        if (draft) el("tmDrawCount").textContent = `${draft.length} ${draft.length === 1 ? "point" : "points"}`;
        if (view) drawHandles();
    }

    /** Closest line to a map point, within a finger's reach. */
    function lineAt(m) {
        let best = null, reach = 11 / view.scale;
        TransitMap.LINES.forEach(type => map.lines[type].forEach(line => {
            for (let i = 1; i < line.length; i++) {
                const [ax, ay] = line[i - 1], [bx, by] = line[i], dx = bx - ax, dy = by - ay;
                const t = Math.max(0, Math.min(1, ((m.x - ax) * dx + (m.y - ay) * dy) / (dx * dx + dy * dy || 1)));
                const d = Math.hypot(m.x - ax - t * dx, m.y - ay - t * dy);
                if (d < reach) { reach = d; best = { kind: "line", type, item: line }; }
            }
        }));
        return best;
    }

    /** Snaps to a point of an existing line when it is close. */
    function snap(m) {
        let best = [clampX(m.x), clampY(m.y)], reach = 10 / view.scale;
        TransitMap.LINES.forEach(type => map.lines[type].forEach(line => line.forEach(p => {
            const d = Math.hypot(p[0] - m.x, p[1] - m.y);
            if (d < reach) { reach = d; best = [p[0], p[1]]; }
        })));
        return best;
    }
    const clampX = x => TransitMap.round(Math.max(WHOLE.x, Math.min(WHOLE.x + WHOLE.w, x)));
    const clampY = y => TransitMap.round(Math.max(WHOLE.y, Math.min(WHOLE.y + WHOLE.h, y)));

    function onTap(p) {
        const m = view.toMap(p);
        if (!inArea(m)) { pick(null); return; }
        if (mode === "place") {
            remember();
            const item = { name: "New place", name_gu: null, name_hi: null, search: null, x: clampX(m.x), y: clampY(m.y) };
            map.labels.push(item);
            refresh();
            setMode("select");
            pick({ kind: "label", item });
            el("tmName").select();
            return;
        }
        if (mode === "line") {
            const point = snap(m);
            if (draft && near(draft[draft.length - 1], point)) return;
            draft = [...(draft || []), point];
            pick(null);
            return;
        }
        const label = view.labelAt(m, 4);
        pick(label ? { kind: "label", item: label.label } : lineAt(m));
    }

    function onDoubleTap(p) {
        if (mode === "line") { finishDraft(); return true; }
        if (picked && picked.kind === "line") {
            const i = pointAt(view.toMap(p));
            if (i >= 0) { removePoint(i); return true; }
        }
        return mode !== "select";
    }

    // ---------- Dragging names and points ----------
    const pointAt = m => picked.item.findIndex(q => Math.hypot(q[0] - m.x, q[1] - m.y) < 13 / view.scale);

    function grab(p) {
        if (mode !== "select" || !picked) return null;
        const m = view.toMap(p);
        let started = false;
        const begin = () => { if (!started) { started = true; remember(); } };

        if (picked.kind === "label") {
            const hit = view.labelAt(m, 6), item = picked.item;
            if (!hit || hit.label !== item) return null;
            const dx = item.x - m.x, dy = item.y - m.y;
            return {
                move(q) {
                    begin();
                    const n = view.toMap(q);
                    item.x = clampX(n.x + dx);
                    item.y = clampY(n.y + dy);
                    refresh();
                },
                end() { }
            };
        }

        const line = picked.item;
        let i = pointAt(m), between = -1;
        if (i < 0) between = line.findIndex((q, k) => k && Math.hypot((q[0] + line[k - 1][0]) / 2 - m.x, (q[1] + line[k - 1][1]) / 2 - m.y) < 11 / view.scale);
        if (i < 0 && between < 0) return null;
        let joined = null;
        return {
            move(q) {
                begin();
                if (between >= 0) { line.splice(between, 0, [m.x, m.y]); i = between; between = -1; }
                // Everything that meets at this point moves with it
                if (!joined) {
                    const at = [...line[i]];
                    joined = [line[i]];
                    TransitMap.LINES.forEach(t => map.lines[t].forEach(l => l.forEach(r => { if (r !== line[i] && near(r, at)) joined.push(r); })));
                }
                const n = view.toMap(q);
                joined.forEach(r => { r[0] = clampX(n.x); r[1] = clampY(n.y); });
                TransitMap.drawLines(svg, map.lines);
                drawHandles();
                status();
            },
            end() { }
        };
    }

    // ---------- Selection marks ----------
    function shape(tag, attrs) {
        const node = document.createElementNS(TransitMap.NS, tag);
        Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, v));
        handles.append(node);
    }

    function drawHandles() {
        if (!handles) return;
        handles.replaceChildren();
        const px = n => n / view.scale;
        const points = draft || (picked && picked.kind === "line" ? picked.item : null);
        if (points) {
            const color = { brts: "#7d0a0e", cbs: "#1560d4", hmc: "#3fae12" }[draft ? lineType : picked.type];
            const d = TransitMap.toPath([points]);
            if (points.length > 1) {
                shape("path", { d, fill: "none", stroke: "#ffb300", "stroke-width": px(9), "stroke-linejoin": "round", "stroke-linecap": "round", opacity: .55 });
                shape("path", { d, fill: "none", stroke: color, "stroke-width": px(4), "stroke-linejoin": "round", "stroke-linecap": "round" });
            }
            if (!draft) points.forEach((p, i) => { if (i) shape("circle", { cx: (p[0] + points[i - 1][0]) / 2, cy: (p[1] + points[i - 1][1]) / 2, r: px(4), fill: "#fff", stroke: color, "stroke-width": px(1.5), opacity: .9 }); });
            points.forEach(p => shape("circle", { cx: p[0], cy: p[1], r: px(7), fill: "#fff", stroke: color, "stroke-width": px(3) }));
        }
        if (picked && picked.kind === "label") {
            const l = view.labels.find(x => x.label === picked.item);
            if (!l) return;
            const k = view.labelScale(), w = l.w * k + px(12), h = l.h * k + px(8);
            shape("rect", { x: l.x - w / 2, y: l.y - h / 2, width: w, height: h, rx: px(5), fill: "none", stroke: "#ffb300", "stroke-width": px(2.5) });
        }
    }

    // ---------- Edits ----------
    function removePicked() {
        if (!picked) return;
        remember();
        const list = picked.kind === "label" ? map.labels : map.lines[picked.type];
        list.splice(list.indexOf(picked.item), 1);
        pick(null);
        refresh();
    }

    function removePoint(i) {
        if (picked.item.length <= 2) { removePicked(); return; }
        remember();
        picked.item.splice(i, 1);
        refresh();
    }

    function finishDraft() {
        const points = draft;
        draft = null;
        if (points && points.length > 1) {
            remember();
            map.lines[lineType].push(points);
            setMode("select");
            refresh();
            pick({ kind: "line", type: lineType, item: points });
        } else pick(null);
    }

    function editLabel() {
        if (!picked || picked.kind !== "label") return;
        const value = id => el(id).value.trim() || null, item = picked.item;
        const next = { name: el("tmName").value.trim(), name_gu: value("tmNameGu"), name_hi: value("tmNameHi"), search: value("tmSearch") };
        el("tmName").classList.toggle("is-invalid", !next.name);
        if (!next.name || Object.keys(next).every(k => (item[k] || null) === next[k])) return;
        remember();
        Object.assign(item, next);
        refresh();
    }

    function setMode(next) {
        mode = next;
        draft = null;
        el("tmModes").querySelectorAll("button").forEach(b => { b.classList.toggle("active", b.dataset.mode === next); b.setAttribute("aria-pressed", String(b.dataset.mode === next)); });
        el("tmLineType").classList.toggle("d-none", next !== "line");
        el("tmHelpTitle").textContent = HELP[next][0];
        el("tmHelp").replaceChildren(...HELP[next][1].map(t => Object.assign(document.createElement("li"), { textContent: t })));
        box.classList.toggle("tm-cross", next !== "select");
        pick(null);
    }

    // ---------- Saving and versions ----------
    function save() {
        const blank = map.labels.find(l => !l.name || l.name === "New place");
        if (blank) { setMode("select"); pick({ kind: "label", item: blank }); errorToastr("Please give the new place a name."); el("tmName").select(); return; }
        el("tmSave").disabled = true;
        callBasePutAPI("map/transit", { base_id: baseId, data: map }, saved, error => { status(); commonError(error); });
    }

    function saved(version) {
        baseId = version.id;
        savedState = JSON.stringify(map);
        status();
        el("tmInfo").textContent = `On the website now: edited map, saved by ${version.modified_by} on ${lov.formatDateTime(version.modified_date)}.`;
        successToastr("Map saved. The website shows it now.");
    }

    async function showHistory() {
        const list = await lov.getAsync("map/transit/history");
        const row = (title, note, open, live) => {
            const b = document.createElement("button");
            b.type = "button";
            b.className = "list-group-item list-group-item-action d-flex justify-content-between align-items-center gap-2";
            const text = document.createElement("span");
            text.append(Object.assign(document.createElement("strong"), { textContent: title, className: "d-block" }), Object.assign(document.createElement("small"), { textContent: note, className: "text-secondary" }));
            b.append(text);
            if (live) b.append(Object.assign(document.createElement("span"), { textContent: "On the website", className: "badge bg-success-subtle text-success" }));
            b.addEventListener("click", () => { bootstrap.Modal.getInstance(el("tmHistoryModal")).hide(); open(); });
            return b;
        };
        el("tmVersions").replaceChildren(
            ...list.map((v, i) => row(lov.formatDateTime(v.modified_date), `${v.modified_by || "-"} \u00B7 ${v.note || ""}`, async () => use((await lov.getAsync("map/transit/" + v.id)).data), !i)),
            row("Original Sitilink map", "The map before any changes", () => use(null), !list.length));
        bootstrap.Modal.getOrCreateInstance(el("tmHistoryModal")).show();
    }

    /** Opens another version in the editor, as a change that can be undone. */
    function use(data) {
        remember();
        map = copy(data || original);
        setMode("select");
        refresh();
        if (isDirty()) successToastr("Version opened. Save it to show it on the website.");
    }

    // ---------- Buttons and keys ----------
    function buttons() {
        el("tmModes").addEventListener("click", e => { const b = e.target.closest("button"); if (b) setMode(b.dataset.mode); });
        el("tmLineType").addEventListener("click", e => {
            const b = e.target.closest("button");
            if (!b) return;
            lineType = b.dataset.line;
            el("tmLineType").querySelectorAll("button").forEach(x => { x.classList.toggle("active", x === b); x.setAttribute("aria-pressed", String(x === b)); });
            drawHandles();
        });
        el("tmUndo").addEventListener("click", () => travel(undo, redo));
        el("tmRedo").addEventListener("click", () => travel(redo, undo));
        el("tmSave").addEventListener("click", save);
        el("tmHistory").addEventListener("click", () => showHistory().catch(() => { }));
        el("tmZoomIn").addEventListener("click", () => view.smoothZoom(1.8));
        el("tmZoomOut").addEventListener("click", () => view.smoothZoom(1 / 1.8));
        el("tmZoomFit").addEventListener("click", () => view.show(view.area));
        el("tmWhole").addEventListener("change", e => { showArea(e.target.checked ? WHOLE : SURAT); pick(null); view.show(view.area); });

        ["tmName", "tmNameGu", "tmNameHi", "tmSearch"].forEach(id => el(id).addEventListener("change", editLabel));
        el("tmLabelForm").addEventListener("submit", e => { e.preventDefault(); editLabel(); if (el("tmName").value.trim()) pick(null); });
        el("tmType").addEventListener("change", e => {
            remember();
            map.lines[picked.type].splice(map.lines[picked.type].indexOf(picked.item), 1);
            picked.type = e.target.value;
            map.lines[picked.type].push(picked.item);
            refresh();
        });
        el("tmLineDone").addEventListener("click", () => pick(null));
        el("tmDrawDone").addEventListener("click", finishDraft);
        el("tmDrawCancel").addEventListener("click", () => { draft = null; pick(null); });
        el("tmSide").querySelectorAll("[data-delete]").forEach(b => b.addEventListener("click", removePicked));

        el("tmFind").addEventListener("change", e => {
            const wanted = e.target.value.trim().toLowerCase();
            const item = wanted && (map.labels.find(l => l.name.toLowerCase() === wanted) || map.labels.find(l => l.name.toLowerCase().includes(wanted)));
            if (!item) { if (wanted) errorToastr("No place with this name on the map."); return; }
            if (!inArea(item)) showArea(WHOLE);
            e.target.value = "";
            setMode("select");
            view.show({ x: item.x - 45, y: item.y - 40, w: 90, h: 80 });
            pick({ kind: "label", item });
        });

        document.addEventListener("keydown", e => {
            const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
            if ((e.ctrlKey || e.metaKey) && !typing && /^[zy]$/i.test(e.key)) {
                e.preventDefault();
                if (e.key.toLowerCase() === "y" || e.shiftKey) travel(redo, undo); else travel(undo, redo);
            } else if (e.key === "Escape") { draft = null; pick(null); }
            else if (typing) return;
            else if (e.key === "Enter" && draft) { e.preventDefault(); finishDraft(); }
            else if (e.key === "Delete" && picked) removePicked();
        });
        window.addEventListener("beforeunload", e => { if (isDirty()) { e.preventDefault(); e.returnValue = ""; } });
    }

    return { init };
})();

$(document).ready(() => { if (AuthModule.isAdmin()) TransitMapModule.init(); });
