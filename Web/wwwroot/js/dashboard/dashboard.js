/**
 * Admin dashboard: counts and a "needs attention" list.
 */
$(document).ready(function () {
    if (!AuthModule.isAdmin()) return;

    callBaseGetAPI("dashboard/counts", function (counts) {
        if (!counts) return;
        $("[data-count]").each(function () {
            $(this).text(Number(counts[$(this).data("count")]) || 0);
        });

        const todo = [];
        const add = (n, text, url) => { if (Number(n) > 0) todo.push({ text: `${Number(n)} ${text}`, url }); };
        add(counts.routes_no_stops, "route(s) have no stops in one or both directions", "/admin/route");
        add(counts.routes_no_timetable, "route(s) have no timetable", "/admin/route");
        add(counts.new_feedback, "new feedback message(s)", null);

        const $list = $("#dashTodoList").empty();
        todo.forEach(item => $list.append(
            $("<li>").append(item.url ? $("<a>", { href: item.url, text: item.text }) : $("<span>", { text: item.text }))));
        $("#dashTodo").toggleClass("d-none", !todo.length);
    }, commonError);
});
