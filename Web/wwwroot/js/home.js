/**
 * home.js - SuratGo home page: journey search box and the Latest Updates box.
 */
(() => {
    const MAX_UPDATES = 3;

    async function loadUpdates() {
        const list = document.getElementById("updatesList");
        SgUi.show(list, h("li", { class: "updates-empty" }, "Loading updates..."));

        try {
            const notices = await SgApi.get("notice/active", { limit: MAX_UPDATES });
            if (!notices || !notices.length) {
                SgUi.show(list, h("li", { class: "updates-empty" }, "No updates right now."));
                return;
            }
            SgUi.show(list, notices.map(n => h("li", null,
                h("span", { class: "dot" }),
                h("time", { datetime: n.starts_at }, SgFmt.date(n.starts_at)),
                h("span", { "data-no-i18n": "" }, n.message))));
        }
        catch (error) {
            SgUi.show(list, h("li", { class: "updates-empty" }, error.message));
        }
    }

    document.addEventListener("DOMContentLoaded", () => {
        JourneyForm.init();
        loadUpdates();

        document.getElementById("btnPlanJourney").addEventListener("click", () => {
            const form = document.getElementById("searchForm");
            form.scrollIntoView({ behavior: "smooth", block: "center" });
            document.getElementById("fromStop").focus({ preventScroll: true });
        });
    });
})();
