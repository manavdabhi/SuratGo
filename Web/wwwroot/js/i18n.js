/**
 * i18n.js - language of the public website: English, Gujarati or Hindi.
 *
 * The chosen language is in the cookie "sg_lang", so the server can load i18n-texts.js and set <html lang>.
 * Pages and scripts are written in English. This file watches the page and replaces every text it knows:
 *   1. SG_TEXTS         screen texts          (js/i18n-texts.js)
 *   2. stop and route names from the database (GET api/language/names)
 *   3. SG_PATTERNS      texts with a number, date or name inside, e.g. "12 stops"
 * Texts it does not know (for example notices typed by the admin) stay as they are.
 * Elements with data-i18n="key" get a whole sentence with links from SG_HTML.
 * Mark anything that must never change with data-no-i18n. The logo is a picture, so it never changes.
 */
const I18n = (() => {

    const LANGS = { gu: "ગુજરાતી", hi: "हिन्दी", en: "English" };
    const lang = LANGS[document.documentElement.lang] ? document.documentElement.lang : "en";
    const column = lang === "hi" ? 1 : 0;
    const NAMES_KEY = "sg_names_" + lang;
    const NAMES_AGE = 12 * 60 * 60 * 1000;
    const apiBase = () => (typeof ConfigApiUrl === "string" ? ConfigApiUrl : "/") + "api/";

    let names = {};
    const done = new WeakMap();            // text node -> { from: English, to: shown text }

    // ---------- Lookup ----------
    function lookup(text) {
        if (names[text]) return names[text];
        const row = SG_TEXTS[text];
        return row ? row[column] : null;
    }

    /** Translates one text. Unknown texts come back unchanged. */
    function tr(text) {
        if (lang === "en" || !text || !/[A-Za-z]/.test(text)) return text;
        const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(text);
        const core = m[2].replace(/\s+/g, " ");
        const out = trCore(core);
        return out === core ? text : m[1] + out + m[3];
    }

    function trCore(core) {
        const direct = lookup(core);
        if (direct) return direct;
        if (core.startsWith("\u00B7 ")) return "\u00B7 " + trCore(core.slice(2));
        for (const sep of [" - SuratGo", " \u00B7 ", " \u2192 ", " \u2194 "]) {
            if (sep === " - SuratGo") {
                if (core.endsWith(sep)) return trCore(core.slice(0, -sep.length)) + sep;
            } else if (core.includes(sep)) {
                return core.split(sep).map(trCore).join(sep);
            }
        }
        if (/^[\u2190-\u21FF] |\s[\u2190-\u21FF]$/.test(core)) {
            return core.replace(/^([\u2190-\u21FF] )?(.*?)(\s[\u2190-\u21FF])?$/, (_, a, t, b) => (a || "") + trCore(t) + (b || ""));
        }
        for (const [pattern, gu, hi] of SG_PATTERNS) {
            const m = pattern.exec(core);
            if (m) return (column ? hi : gu).replace(/\$(\d)/g, (_, i) => /[A-Za-z]/.test(m[i] || "") ? m[i].split(", ").map(trCore).join(", ") : m[i] || "");
        }
        return core;
    }

    /** A stop, route or place name in the chosen language. */
    const name = english => names[english] || english;

    // ---------- Watching the page ----------
    const SKIP = "script, style, textarea, code, [data-no-i18n], [data-i18n]";
    const ATTRS = ["placeholder", "aria-label", "title"];

    function text(node) {
        const parent = node.parentElement;
        if (!parent || parent.closest(SKIP)) return;
        const seen = done.get(node);
        const from = seen && seen.to === node.data ? seen.from : node.data;
        const to = tr(from);
        done.set(node, { from, to });
        if (to !== node.data) node.data = to;
    }

    function attributes(el) {
        ATTRS.forEach(a => {
            const v = el.getAttribute(a);
            if (!v || el.closest("[data-no-i18n]")) return;
            const to = tr(v);
            if (to !== v) el.setAttribute(a, to);
        });
    }

    function html(el) {
        const row = SG_HTML[el.dataset.i18n];
        if (row) el.innerHTML = row[column];       // fixed texts from i18n-texts.js only
    }

    function walk(root) {
        if (root.nodeType === Node.TEXT_NODE) { text(root); return; }
        if (root.nodeType !== Node.ELEMENT_NODE || root.closest("svg, [data-no-i18n]")) return;
        attributes(root);
        root.querySelectorAll("[placeholder], [aria-label], [title]").forEach(attributes);
        const it = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        const list = [];
        while (it.nextNode()) list.push(it.currentNode);
        list.forEach(text);
    }

    function watch() {
        new MutationObserver(changes => changes.forEach(c => {
            if (c.type === "childList") c.addedNodes.forEach(walk);
            else if (c.type === "characterData") { const s = done.get(c.target); if (!s || s.to !== c.target.data) text(c.target); }
            else attributes(c.target);
        })).observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
        walk(document.documentElement);
        document.addEventListener("DOMContentLoaded", () => document.querySelectorAll("[data-i18n]").forEach(html));
    }

    // ---------- Names of stops and routes ----------
    function storedNames(code) {
        try { return JSON.parse(localStorage.getItem("sg_names_" + code)); } catch { return null; }
    }

    async function fetchNames(code) {
        const res = await fetch(`${apiBase()}language/names?lang=${code}`);
        if (!res.ok) throw new Error("HTTP " + res.status);
        const data = await res.json();
        try { localStorage.setItem("sg_names_" + code, JSON.stringify({ at: Date.now(), names: data })); } catch { /* storage full or blocked */ }
        return data;
    }

    // ---------- Choosing ----------
    function setCookie(key, value) {
        document.cookie = `${key}=${value}; path=/; max-age=31536000; samesite=lax`;
    }
    const chosen = () => /(?:^|; )sg_lang=(gu|hi|en)/.test(document.cookie);

    async function choose(code) {
        setCookie("sg_lang", code);
        // Have the names ready before the page opens again, but never wait long for them
        if (code !== "en" && !storedNames(code)) await Promise.race([fetchNames(code).catch(() => { }), new Promise(r => setTimeout(r, 2500))]);
        window.location.reload();
    }

    if (lang !== "en") {
        const saved = storedNames(lang);
        if (saved && saved.names) names = saved.names;
        watch();
        if (!saved || Date.now() - saved.at > NAMES_AGE) {
            fetchNames(lang).then(fresh => {
                names = fresh;
                walk(document.documentElement);
                document.dispatchEvent(new CustomEvent("namesready"));
            }).catch(() => { /* names stay in English */ });
        }
    }

    return { lang, LANGS, tr, name, choose, chosen, setCookie };
})();
