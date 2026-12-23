/**
 * Import File popup on the admin pages (Views/Shared/_Import.cshtml).
 * A file is checked first (nothing saved), shown row by row, and saved only after "Import".
 * API: GET import/{type}/columns, POST import/{type} (file, update, save)
 */
const ImportModule = (() => {
    const TYPES = {
        "transport-mode": { title: "transport modes", one: "transport mode" },
        "stop": { title: "stops", one: "stop" },
        "route": { title: "routes", one: "route", note: "This adds the routes themselves. After it, import their stops on the Route Stops page and their times on the Timetable page." },
        "route-stop": { title: "route stops", one: "row", note: "One file can hold many routes. The routes and stops must exist first. If one row of a route has a problem, that route and direction is left out." },
        "timetable": { title: "timetable", one: "row", note: "Each row means: between these times, a bus every so many minutes." },
        "fare": { title: "fares", one: "fare slab" },
        "notice": { title: "notices", one: "notice" }
    };
    const LABEL = { added: ["New", "success"], updated: ["Change", "primary"], skipped: ["Skip", "secondary"], error: ["Problem", "danger"] };
    const SHOWN = 300;
    const el = id => document.getElementById(id);
    let type = null, columns = [], file = null, fileName = "", saved = false;

    function make(tag, text, className) {
        const node = document.createElement(tag);
        if (text !== undefined && text !== null) node.textContent = text;
        if (className) node.className = className;
        return node;
    }

    const count = (n, word) => `${n} ${n === 1 ? word : word + "s"}`;

    async function open(wanted) {
        try { columns = await lov.getAsync(`import/${wanted}/columns`); } catch { return; }
        type = wanted;
        saved = false;
        el("importTitle").textContent = `Import ${TYPES[type].title}`;
        el("importNote").textContent = TYPES[type].note || "";
        el("importUpdate").checked = false;
        el("importColumns").replaceChildren(...columns.map(c => {
            const row = make("tr");
            row.append(make("th", c.name), make("td", c.required ? "Yes" : "No", c.required ? "fw-semibold" : "text-secondary"), make("td", c.help), make("td", c.example));
            return row;
        }));
        choose();
        bootstrap.Modal.getOrCreateInstance(el("importModal")).show();
    }

    /** First step: pick a file. */
    function choose() {
        file = null;
        el("importFile").value = "";
        el("importChoose").hidden = false;
        el("importResult").hidden = el("importAgain").hidden = el("importSave").hidden = true;
        el("importClose").textContent = "Cancel";
    }

    async function picked(chosen) {
        if (!chosen) return;
        if (!/\.(csv|xlsx|xls)$/i.test(chosen.name)) { errorToastr("Please choose a .csv, .xlsx or .xls file."); return; }
        if (chosen.size > 5 * 1024 * 1024) { errorToastr("The file is larger than 5 MB."); return; }
        try {
            // Keep a copy, so what is saved is exactly what was checked even if the file changes meanwhile
            file = new Blob([await chosen.arrayBuffer()]);
        } catch {
            errorToastr("The file could not be opened. Close it in Excel and try again.");
            return;
        }
        fileName = chosen.name;
        send(false);
    }

    function send(save) {
        const data = new FormData();
        data.append("file", file, fileName);
        data.append("update", el("importUpdate").checked);
        data.append("save", save);
        el("importSave").disabled = true;
        callBasePostAPI(`import/${type}`, data, show, error => {
            el("importSave").disabled = false;
            commonError(error);
            if (el("importResult").hidden) choose();
        });
    }

    /** Second step: what will happen (or did happen) to each row. */
    function show(result) {
        const changes = result.added + result.updated, one = TYPES[type].one;
        el("importChoose").hidden = true;
        el("importResult").hidden = false;
        el("importFileName").textContent = fileName;

        const badge = (id, n, text) => { el(id).hidden = !n; el(id).textContent = `${n} ${text}`; };
        badge("importAdded", result.added, result.saved ? "added" : "new");
        badge("importUpdated", result.updated, result.saved ? "changed" : "to change");
        badge("importSkipped", result.skipped, "skipped");
        badge("importErrors", result.errors, result.errors === 1 ? "problem" : "problems");

        const text = [];
        if (result.saved) text.push(`Saved ${count(changes, one)}.`);
        else if (!changes) text.push("There is nothing to import.");
        else text.push("Nothing is saved yet.");
        if (result.errors && !changes) text.push("Correct the problems below in the file, then choose it again.");
        else if (result.errors) text.push(result.saved
            ? "Rows with a problem were left out. Correct them and import the file again; rows already added will be skipped."
            : "Rows with a problem will be left out.");
        if (result.ignored.length) text.push(`Headings not used: ${result.ignored.join(", ")}.`);

        // Problems first, then file order
        const rows = [...result.rows].sort((a, b) => (b.status === "error") - (a.status === "error") || a.line - b.line);
        if (rows.length > SHOWN) text.push(`Showing ${SHOWN} of ${rows.length} rows.`);
        el("importMessage").textContent = text.join(" ");

        const head = make("tr", null, "bg-light");
        head.append(make("th", "Row"), make("th", "Result"), ...result.columns.map(c => make("th", c)));
        el("importHead").replaceChildren(head);
        el("importRows").replaceChildren(...rows.slice(0, SHOWN).map(r => {
            const [label, color] = LABEL[r.status];
            const row = make("tr"), status = make("td", null, "imp-status");
            status.append(make("span", result.saved && r.status === "added" ? "Added" : result.saved && r.status === "updated" ? "Changed" : label, `badge bg-${color}-subtle text-${color}`));
            if (r.message) status.append(make("div", r.message, r.status === "error" ? "text-danger small" : "text-secondary small"));
            row.append(make("td", r.line), status, ...r.values.map(v => make("td", v, "imp-cell")));
            return row;
        }));

        el("importUpdateBox").hidden = result.saved;
        el("importAgain").hidden = false;
        el("importSave").hidden = result.saved || !changes;
        el("importSave").disabled = false;
        el("importSave").textContent = `Import ${count(changes, one)}`;
        el("importClose").textContent = result.saved ? "Done" : "Cancel";
        if (result.saved) {
            saved = saved || changes > 0;
            successToastr(`Saved ${count(changes, one)}.`);
        }
    }

    /** A blank CSV with the headings. The mark at the start makes Excel read Gujarati and Hindi correctly. */
    function template() {
        const link = make("a");
        link.href = URL.createObjectURL(new Blob(["\uFEFF" + columns.map(c => c.name).join(",") + "\r\n"], { type: "text/csv" }));
        link.download = `suratgo-${type}.csv`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    }

    function init() {
        document.querySelectorAll("[data-import]").forEach(b => b.addEventListener("click", () => open(b.dataset.import)));
        el("importTemplate").addEventListener("click", template);
        el("importFile").addEventListener("change", e => picked(e.target.files[0]));
        el("importUpdate").addEventListener("change", () => send(false));
        el("importAgain").addEventListener("click", choose);
        el("importSave").addEventListener("click", () => send(true));

        const drop = el("importDrop");
        ["dragenter", "dragover"].forEach(name => drop.addEventListener(name, e => { e.preventDefault(); drop.classList.add("is-over"); }));
        ["dragleave", "drop"].forEach(name => drop.addEventListener(name, e => { e.preventDefault(); drop.classList.remove("is-over"); }));
        drop.addEventListener("drop", e => picked(e.dataTransfer.files[0]));

        // Show the new records in the page behind
        el("importModal").addEventListener("hidden.bs.modal", () => { if (saved) location.reload(); });
    }

    return { init };
})();

$(document).ready(() => { if (AuthModule.isAdmin()) ImportModule.init(); });
