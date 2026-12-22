/**
 * transit-view.js - the zoomable transit map, shared by the website (pages/map.js) and Admin > Transit Map.
 *   TransitMap  : reads and writes the map's names and lines in the SVG
 *   TransitView : zoom, drag, pinch and keys. Changes the SVG viewBox, so the map is sharp at every zoom.
 */
const TransitMap = (() => {
    const NS = "http://www.w3.org/2000/svg";
    const LINES = ["cbs", "hmc", "brts"];
    const round = n => Math.round(n * 10) / 10;

    async function loadSvg(src) {
        const res = await fetch(src);
        if (!res.ok) throw new Error("HTTP " + res.status);
        const svg = document.importNode(new DOMParser().parseFromString(await res.text(), "image/svg+xml").documentElement, true);
        svg.classList.add("tmap-svg");
        svg.setAttribute("data-no-i18n", "");
        return svg;
    }

    /** "M1 2L3 4M5 6L7 8" -> [[[1,2],[3,4]], [[5,6],[7,8]]] */
    const toLines = d => (d || "").split("M").filter(Boolean).map(l => l.split("L").map(p => p.trim().split(/[\s,]+/).map(Number))).filter(l => l.length > 1);
    const toPath = lines => lines.map(l => "M" + l.map(p => `${round(p[0])} ${round(p[1])}`).join("L")).join("");

    /** The names and lines now in the SVG, in the form the API saves. */
    function read(svg) {
        return {
            labels: [...svg.querySelectorAll(".lb")].map(n => ({ name: n.dataset.name, name_gu: null, name_hi: null, search: null, x: Number(n.dataset.x), y: Number(n.dataset.y) })),
            lines: Object.fromEntries(LINES.map(k => [k, toLines(svg.querySelector("#" + k).getAttribute("d"))]))
        };
    }

    /** Long names are split over 2 or 3 short rows, like on the printed map. */
    function rows(text) {
        const words = text.split(" ");
        if (words.length < 2 || text.length <= 9) return [text];
        const max = Math.max(9, Math.ceil(text.length / 2) + 3), out = [""];
        words.forEach(w => { const last = out.length - 1; if (out[last] && (out[last] + " " + w).length > max && out.length < 3) out.push(w); else out[last] = (out[last] + " " + w).trim(); });
        return out;
    }

    function labelNode(label, text) {
        const node = document.createElementNS(NS, "text");
        node.setAttribute("class", "lb");
        const list = rows(text || label.name), top = label.y - (list.length - 1) * 2.6;
        list.forEach((r, i) => {
            const t = document.createElementNS(NS, "tspan");
            t.setAttribute("x", label.x);
            t.setAttribute("y", round(top + i * 5.2));
            t.textContent = r;
            node.append(t);
        });
        return node;
    }

    /** Puts names on the map. textOf(label) picks the language. Returns what TransitView needs to place them. */
    function drawLabels(svg, labels, textOf) {
        const group = svg.querySelector("#labels");
        group.replaceChildren();
        return labels.map(label => {
            const node = labelNode(label, textOf ? textOf(label) : label.name);
            group.append(node);
            const b = node.getBBox();
            return { node, label, x: label.x, y: label.y, w: b.width, h: b.height };
        });
    }

    const drawLines = (svg, lines) => LINES.forEach(k => svg.querySelector("#" + k).setAttribute("d", toPath(lines[k])));

    return { NS, LINES, round, loadSvg, read, toPath, drawLabels, drawLines };
})();

class TransitView {
    /**
     * box: the element that holds the map; svg: from TransitMap.loadSvg.
     * options: area {x,y,w,h} the map may show, maxScale, onTap(point, event), onMove(), onScale(),
     *          grab(point) -> { move(point), end() } to drag something on the map instead of the map itself
     */
    constructor(box, svg, options) {
        Object.assign(this, { box, svg, labels: [], scale: 1, drawnScale: 0, queued: false, glide: 0, showAllLabels: false }, options);
        this.maxScale = options.maxScale || 24;
        this.cx = this.area.x + this.area.w / 2;
        this.cy = this.area.y + this.area.h / 2;
        this.pointers = new Map();
        this.lastTap = { t: 0, x: 0, y: 0 };
        this.listen();
    }

    size() { return { w: this.box.clientWidth || 1, h: this.box.clientHeight || 1 }; }
    fitScale() { const s = this.size(); return Math.min(s.w / this.area.w, s.h / this.area.h); }
    minScale() { return this.fitScale() * .95; }
    /** Screen point (inside the box) <-> map point */
    toMap(p) { const s = this.size(); return { x: this.cx + (p.x - s.w / 2) / this.scale, y: this.cy + (p.y - s.h / 2) / this.scale }; }
    toScreen(m) { const s = this.size(); return { x: (m.x - this.cx) * this.scale + s.w / 2, y: (m.y - this.cy) * this.scale + s.h / 2 }; }

    clamp() {
        const s = this.size(), a = this.area;
        this.scale = Math.min(this.maxScale, Math.max(this.minScale(), this.scale));
        const lim = (c, start, len, view) => view >= len ? start + len / 2 : Math.min(start + len - view / 2, Math.max(start + view / 2, c));
        this.cx = lim(this.cx, a.x, a.w, s.w / this.scale);
        this.cy = lim(this.cy, a.y, a.h, s.h / this.scale);
    }

    redraw() {
        if (this.queued) return;
        this.queued = true;
        requestAnimationFrame(() => this.draw());
    }

    draw() {
        this.queued = false;
        this.clamp();
        const s = this.size();
        this.svg.setAttribute("viewBox", `${this.cx - s.w / this.scale / 2} ${this.cy - s.h / this.scale / 2} ${s.w / this.scale} ${s.h / this.scale}`);
        if (this.drawnScale !== this.scale) { this.drawnScale = this.scale; this.restyle(); }
        if (this.onScale) this.onScale();
    }

    /** Lines and names grow more slowly than the map, so zooming in opens up space between them. */
    restyle() {
        this.svg.style.setProperty("--k", Math.min(1.5, Math.pow(2.2 / this.scale, .55)).toFixed(3));
        const k = this.labelScale(), placed = [];
        this.labels.forEach(l => {
            const w = l.w * k + 1.5 / this.scale, h = l.h * k + 1 / this.scale;
            const r = [l.x - w / 2, l.y - h / 2, l.x + w / 2, l.y + h / 2];
            const hit = !this.showAllLabels && placed.some(q => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]);
            l.node.style.display = hit ? "none" : "";
            if (hit) return;
            placed.push(r);
            l.node.setAttribute("transform", `translate(${l.x} ${l.y}) scale(${k}) translate(${-l.x} ${-l.y})`);
        });
    }
    labelScale() { return Math.min(17, Math.max(10, 4.6 * this.scale * .95)) / 4.6 / this.scale; }
    setLabels(labels) { this.labels = labels; this.drawnScale = 0; this.redraw(); }

    /** The place name under a map point, or undefined. */
    labelAt(m, pad = 8) {
        const k = this.labelScale(), p = pad / this.scale;
        return this.labels.filter(l => l.node.style.display !== "none" && Math.abs(m.x - l.x) <= l.w * k / 2 + p && Math.abs(m.y - l.y) <= l.h * k / 2 + p)
            .sort((a, b) => Math.hypot(a.x - m.x, a.y - m.y) - Math.hypot(b.x - m.x, b.y - m.y))[0];
    }

    /** Zoom so that the map point under the screen point p stays where it is. */
    zoomAt(p, next) {
        const s = this.size(), m = this.toMap(p);
        this.scale = Math.min(this.maxScale, Math.max(this.minScale(), next));
        this.cx = m.x - (p.x - s.w / 2) / this.scale;
        this.cy = m.y - (p.y - s.h / 2) / this.scale;
        this.redraw();
    }

    smoothZoom(factor, p) {
        cancelAnimationFrame(this.glide);
        const s = this.size(), at = p || { x: s.w / 2, y: s.h / 2 };
        const start = this.scale, target = Math.min(this.maxScale, Math.max(this.minScale(), start * factor)), t0 = performance.now();
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { this.zoomAt(at, target); return; }
        const step = now => {
            const t = Math.min(1, (now - t0) / 220);
            this.zoomAt(at, start * Math.pow(target / start, 1 - Math.pow(1 - t, 3)));
            if (t < 1) this.glide = requestAnimationFrame(step);
        };
        this.glide = requestAnimationFrame(step);
    }

    show(area) {
        const s = this.size();
        this.scale = Math.min(s.w / area.w, s.h / area.h);
        this.cx = area.x + area.w / 2;
        this.cy = area.y + area.h / 2;
        this.redraw();
    }

    moved() { if (this.onMove) this.onMove(); }

    listen() {
        const box = this.box, pointers = this.pointers;
        const at = e => { const r = box.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
        const pinchOf = () => { const [a, b] = [...pointers.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
        let moved = 0, pinch = null, held = null;

        box.addEventListener("pointerdown", e => {
            if (e.target.closest(".tmap-ctl, .tmap-pop") || (e.pointerType === "mouse" && e.button !== 0)) return;
            cancelAnimationFrame(this.glide);
            if (!pointers.size) { moved = 0; held = this.grab ? this.grab(at(e)) : null; }
            else if (held) { held.end(); held = null; moved = 99; }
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
                this.moved();
                if (held) { held.move(p); return; }
                box.classList.add("is-dragging");
                this.cx -= (p.x - old.x) / this.scale;
                this.cy -= (p.y - old.y) / this.scale;
                this.redraw();
            } else if (pointers.size === 2 && pinch) {
                moved = 99;
                this.moved();
                const n = pinchOf();
                this.cx -= (n.x - pinch.x) / this.scale;
                this.cy -= (n.y - pinch.y) / this.scale;
                this.zoomAt(n, this.scale * n.d / pinch.d);
                pinch = n;
            }
        });
        const release = e => {
            const p = pointers.get(e.pointerId);
            if (!p) return;
            pointers.delete(e.pointerId);
            pinch = null;
            if (pointers.size) return;
            box.classList.remove("is-dragging");
            if (held) { held.end(); held = null; }
            if (e.type !== "pointerup" || moved >= 6) return;
            const now = performance.now(), last = this.lastTap;
            const double = now - last.t < 320 && Math.hypot(p.x - last.x, p.y - last.y) < 30;
            this.lastTap = double ? { t: 0, x: 0, y: 0 } : { t: now, x: p.x, y: p.y };
            if (double) { if (this.onDoubleTap && this.onDoubleTap(p)) return; this.moved(); this.smoothZoom(2, p); }
            else if (this.onTap) this.onTap(p, e);
        };
        box.addEventListener("pointerup", release);
        box.addEventListener("pointercancel", release);

        box.addEventListener("wheel", e => {
            if (e.target.closest(".tmap-pop")) return;
            e.preventDefault();
            cancelAnimationFrame(this.glide);
            this.moved();
            const delta = Math.max(-120, Math.min(120, e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY));
            this.zoomAt(at(e), this.scale * Math.exp(-delta * (e.ctrlKey ? .01 : .0022)));
        }, { passive: false });

        box.addEventListener("keydown", e => {
            if (e.target !== box || e.ctrlKey || e.metaKey) return;
            const step = 80 / this.scale;
            const act = {
                ArrowLeft: () => { this.cx -= step; }, ArrowRight: () => { this.cx += step; }, ArrowUp: () => { this.cy -= step; }, ArrowDown: () => { this.cy += step; },
                "+": () => this.smoothZoom(1.6), "=": () => this.smoothZoom(1.6), "-": () => this.smoothZoom(1 / 1.6), "0": () => this.show(this.area)
            }[e.key];
            if (!act) return;
            e.preventDefault();
            this.moved();
            act();
            this.redraw();
        });

        new ResizeObserver(() => { this.drawnScale = 0; this.redraw(); }).observe(box);
    }
}
