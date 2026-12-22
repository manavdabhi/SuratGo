/**
 * notices.js - all current notices (/notices).
 */
(() => {
    const box = document.getElementById("noticeList");

    function noticeCard(n) {
        const period = n.ends_at ? `${SgFmt.date(n.starts_at)} to ${SgFmt.date(n.ends_at)}` : `From ${SgFmt.date(n.starts_at)}`;
        return h("article", { class: "notice-card" },
            h("div", { class: "notice-top" },
                h("span", { class: "tag tag--" + (n.notice_type || "General").toLowerCase() }, n.notice_type),
                h("span", { class: "muted" }, period)),
            h("h2", { "data-no-i18n": "" }, n.title),
            h("p", { "data-no-i18n": "" }, n.message),
            n.route_id ? h("a", { class: "link-blue", href: `/routes/${n.route_id}` }, `Route ${n.route_number} \u2192`) : null,
            n.stop_name ? h("p", { class: "muted" }, "Stop: ", n.stop_name) : null);
    }

    async function load() {
        SgUi.show(box, SgUi.loading("Loading updates..."));
        try {
            const notices = await SgApi.get("notice/active", { limit: 50 });
            SgUi.show(box, notices.length ? notices.map(noticeCard) : SgUi.empty("No updates right now. All buses are running as per the timetable."));
        }
        catch (error) {
            SgUi.show(box, SgUi.error(error.message));
        }
    }

    document.addEventListener("DOMContentLoaded", load);
})();
