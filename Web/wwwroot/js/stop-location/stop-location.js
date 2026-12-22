/**
 * Admin > Stop Locations: place stops on the transit map by clicking.
 * Data: GET map/data. Save: PUT stop/{id}/location { latitude, longitude } (both null = remove).
 */
const StopLocationModule = (() => {

    const SURAT_CENTER = [21.1830, 72.8300];
    const el = id => document.getElementById(id);

    let data = null;
    let stopsById = new Map();
    let route = null;
    let dir = "up";
    let current = null;        // stop being edited
    let pending = null;        // [lat, lng] not saved yet

    const map = L.map("slMap", { minZoom: 10, maxZoom: 19 }).setView(SURAT_CENTER, 12);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    }).addTo(map);
    const contextLayer = L.layerGroup().addTo(map);   // all placed stops, small grey
    const helperLayer = L.layerGroup().addTo(map);    // neighbours of the current stop
    let pin = null;

    const hasPos = s => s && s.lat !== null && s.lat !== undefined;

    async function init() {
        try {
            data = await lov.getAsync("map/data");
        } catch { return; }
        data.stops.forEach(s => stopsById.set(s.id, s));

        const select = el("slRoute");
        data.routes.forEach(r => select.append(new Option(`${r.mode === "BRTS" ? "BRTS" : "Bus"} ${r.number} \u2013 ${r.name || ""}`, r.id)));
        select.addEventListener("change", () => {
            route = select.value ? data.routes.find(r => r.id === Number(select.value)) : null;
            dir = "up";
            el("slDir").classList.toggle("d-none", !route);
            setDirButtons();
            renderList();
        });
        el("slDir").addEventListener("click", e => {
            const b = e.target.closest("button[data-dir]");
            if (!b) return;
            dir = b.dataset.dir;
            setDirButtons();
            renderList();
        });
        el("slSearch").addEventListener("input", renderList);
        el("slOnlyMissing").addEventListener("change", renderList);
        el("slSave").addEventListener("click", () => save(false));
        el("slSaveNext").addEventListener("click", () => save(true));
        el("slRemove").addEventListener("click", removePosition);
        el("slPlaceSearch").addEventListener("submit", placeSearch);
        map.on("click", e => { if (current) setPending([e.latlng.lat, e.latlng.lng]); });

        drawContext();
        renderList();
        updateProgress();
    }

    function setDirButtons() {
        [...el("slDir").querySelectorAll("button")].forEach(b => b.classList.toggle("active", b.dataset.dir === dir));
    }

    function updateProgress() {
        const placed = data.stops.filter(hasPos).length;
        el("slProgress").textContent = `${placed} of ${data.stops.length} stops on the map`;
    }

    function drawContext() {
        contextLayer.clearLayers();
        data.stops.filter(hasPos).forEach(s =>
            L.circleMarker([s.lat, s.lng], { radius: 4, color: "#fff", weight: 1, fillColor: "#7b8aa8", fillOpacity: .9 })
                .bindTooltip(s.name).on("click", () => select(s)).addTo(contextLayer));
    }

    /** Stops to show in the list: the route's stops in order, or all stops A-Z. */
    function listStops() {
        const ids = route ? route[dir] : data.stops.map(s => s.id);
        const q = el("slSearch").value.trim().toUpperCase();
        const onlyMissing = el("slOnlyMissing").checked;
        return ids.map((id, i) => ({ s: stopsById.get(id), no: route ? i + 1 : null }))
            .filter(x => x.s && (!q || x.s.name.includes(q)) && (!onlyMissing || !hasPos(x.s) || (current && x.s.id === current.id)));
    }

    function renderList() {
        const box = el("slList");
        const items = listStops();
        box.replaceChildren(...items.slice(0, 600).map(({ s, no }) => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "list-group-item list-group-item-action d-flex align-items-center gap-2" + (current && current.id === s.id ? " active" : "");
            btn.dataset.id = s.id;
            if (no) btn.append(Object.assign(document.createElement("span"), { className: "text-secondary small", textContent: no + "." }));
            btn.append(Object.assign(document.createElement("span"), { className: "flex-grow-1", textContent: s.name }));
            const badge = document.createElement("span");
            badge.className = "badge " + (hasPos(s) ? "bg-success-subtle text-success" : "bg-secondary-subtle text-secondary");
            badge.textContent = hasPos(s) ? (s.loc === "Admin" ? "placed" : "OSM") : "not placed";
            btn.append(badge);
            btn.addEventListener("click", () => select(s));
            return btn;
        }));
        if (!items.length) box.replaceChildren(Object.assign(document.createElement("p"), { className: "text-secondary p-2 mb-0", textContent: "No stops match." }));
    }

    /** Placed stops just before and after this stop on the chosen route (or on any route through it). */
    function neighbours(s) {
        const lists = route ? [route[dir]] : data.routes.filter(r => r.up.includes(s.id)).map(r => r.up);
        const found = new Map();
        lists.forEach(ids => {
            const i = ids.indexOf(s.id);
            if (i < 0) return;
            for (let j = i - 1, n = 0; j >= 0 && n < 2; j--) { const x = stopsById.get(ids[j]); if (hasPos(x)) { found.set(x.id, { s: x, gap: i - j }); n++; } }
            for (let j = i + 1, n = 0; j < ids.length && n < 2; j++) { const x = stopsById.get(ids[j]); if (hasPos(x)) { found.set(x.id, { s: x, gap: j - i }); n++; } }
        });
        return [...found.values()];
    }

    function select(s) {
        current = s;
        pending = null;
        el("slStopName").textContent = s.name;
        helperLayer.clearLayers();
        if (pin) { map.removeLayer(pin); pin = null; }

        const near = neighbours(s);
        near.forEach(n => L.circleMarker([n.s.lat, n.s.lng], { radius: 8, color: "#fff", weight: 2, fillColor: "#1747a6", fillOpacity: 1 })
            .bindTooltip(`${n.s.name} (${n.gap} ${n.gap === 1 ? "stop" : "stops"} away)`, { permanent: true, direction: "right", className: "sl-tip" })
            .addTo(helperLayer));

        if (hasPos(s)) {
            showPin([s.lat, s.lng]);
            map.flyTo([s.lat, s.lng], 17);
        } else if (near.length) {
            const b = L.latLngBounds(near.map(n => [n.s.lat, n.s.lng]));
            map.flyToBounds(b.pad(0.4), { maxZoom: 17 });
        }
        el("slStopInfo").textContent = hasPos(s)
            ? `On the map (${s.loc === "Admin" ? "placed by admin" : "from " + s.loc}). Drag the pin or click the map to move it.`
            : near.length ? "Blue dots are its placed neighbours on the route. Click the map where this stop is."
                          : "No neighbour on this route is placed yet. Use \"Jump to a place\" or zoom in, then click the map.";
        updateButtons();
        showCoords();
        renderList();
    }

    function showPin(latlng) {
        if (pin) pin.setLatLng(latlng);
        else {
            pin = L.marker(latlng, { draggable: true, autoPan: true, title: "Stop position" }).addTo(map);
            pin.on("dragend", () => { const p = pin.getLatLng(); setPending([p.lat, p.lng]); });
        }
    }

    function setPending(latlng) {
        pending = [Number(latlng[0].toFixed(6)), Number(latlng[1].toFixed(6))];
        showPin(pending);
        updateButtons();
        showCoords();
    }

    function showCoords() {
        const p = pending || (current && hasPos(current) ? [current.lat, current.lng] : null);
        el("slLat").textContent = p ? p[0].toFixed(6) : "-";
        el("slLng").textContent = p ? p[1].toFixed(6) : "-";
    }

    function updateButtons() {
        el("slSave").disabled = !pending;
        el("slSaveNext").disabled = !pending;
        el("slRemove").disabled = !(current && hasPos(current));
    }

    function save(next) {
        if (!current || !pending) return;
        const s = current;
        callBasePutAPI(`stop/${s.id}/location`, { latitude: pending[0], longitude: pending[1] }, result => {
            s.lat = result.latitude; s.lng = result.longitude; s.loc = result.location_source;
            successToastr(`${s.name} placed on the map.`);
            pending = null;
            drawContext();
            updateProgress();
            if (next) goNext(s); else select(s);
        }, commonError);
    }

    /** Next stop in the list that is not placed yet. */
    function goNext(s) {
        const items = listStops().map(x => x.s);
        const start = items.findIndex(x => x.id === s.id);
        const after = [...items.slice(start + 1), ...items.slice(0, Math.max(start, 0))].find(x => !hasPos(x));
        if (after) select(after);
        else { current = null; renderList(); el("slStopName").textContent = "All stops in this list are placed"; helperLayer.clearLayers(); updateButtons(); }
    }

    function removePosition() {
        if (!current || !hasPos(current)) return;
        const s = current;
        swal({ title: "Remove position?", text: `${s.name} will no longer show on the map.`, type: "warning", showCancelButton: true, confirmButtonClass: "btn-danger", confirmButtonText: "Remove", closeOnConfirm: true },
            ok => {
                if (!ok) return;
                callBasePutAPI(`stop/${s.id}/location`, { latitude: null, longitude: null }, () => {
                    s.lat = null; s.lng = null; s.loc = null;
                    successToastr("Position removed.");
                    drawContext();
                    updateProgress();
                    select(s);
                }, commonError);
            });
    }

    /** Jump the map to a named place (OpenStreetMap Nominatim, one request per search). */
    async function placeSearch(e) {
        e.preventDefault();
        const q = el("slPlaceQuery").value.trim();
        const box = el("slPlaceResults");
        if (q.length < 3) return;
        box.replaceChildren(Object.assign(document.createElement("div"), { className: "list-group-item text-secondary", textContent: "Searching..." }));
        try {
            const url = "https://nominatim.openstreetmap.org/search?" + new URLSearchParams({
                q: q + ", Surat", format: "jsonv2", limit: "5", viewbox: "72.60,21.35,73.05,20.95", bounded: "1", countrycodes: "in"
            });
            const res = await fetch(url, { headers: { "Accept": "application/json" } });
            const list = await res.json();
            box.replaceChildren(...(list.length ? list : [null]).map(p => {
                const b = document.createElement("button");
                b.type = "button";
                b.className = "list-group-item list-group-item-action small";
                if (!p) { b.textContent = "No place found. Try another name, or move the map by hand."; b.disabled = true; return b; }
                b.textContent = p.display_name;
                b.addEventListener("click", () => { map.flyTo([Number(p.lat), Number(p.lon)], 17); box.replaceChildren(); });
                return b;
            }));
        } catch {
            box.replaceChildren(Object.assign(document.createElement("div"), { className: "list-group-item text-danger", textContent: "Place search is not available right now." }));
        }
    }

    return { init };
})();

$(document).ready(function () {
    if (!AuthModule.isAdmin()) return;
    StopLocationModule.init();
});
