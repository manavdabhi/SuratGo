"""
Reads Surat Sitilink's "Route Details" PDF and writes a SQL script that loads its
routes, stops and stop order (UP = direction 1, DOWN = direction 2) into SuratGo.

    python -m pip install pdfplumber
    python sitilink_route_details.py "Route Details.pdf" ../05_sitilink_routes.sql

What the PDF has  : route number and name, stops in order for UP and DOWN, travel time from the first stop.
What it does NOT have (left empty in the database): stop locations, distances (km), timetable, fares, Gujarati names.

Rules used:
  - Stop names are matched exactly after tidying (upper case, single spaces). The side markers " U" / " D"
    (up side / down side of the road) are dropped, so both sides become one stop.
  - Mode: route numbers below 100 are BRTS, everything else (100+, BAPS-x, SDB-x) is City Bus.
  - A travel time lower than the one before it is left empty (the PDF has a few of these).
  - Names that differ only in dots, dashes or spaces are one stop, with the most used spelling.
    Names with different words (KATARGAM / KATARGAM BRT, typos) are NOT merged: fix those in the admin panel.
  - The same stop twice in a row (after dropping U/D) is kept once.
"""
import json
import re
import sys

import pdfplumber

TITLE_NUMBER = re.compile(r"\(([^()]*)\)\s*$")


def tidy(name):
    name = re.sub(r"\s+", " ", (name or "").replace("\n", " ")).strip().upper()
    name = re.sub(r"\s+[UD]$", "", name)          # side of the road
    return name


def seconds(value):
    value = (value or "").strip()
    m = re.fullmatch(r"(\d{1,2}):(\d{2}):(\d{2})", value)
    return int(m.group(1)) * 3600 + int(m.group(2)) * 60 + int(m.group(3)) if m else None


def title_of(page):
    """Text above the table: the route title (can wrap onto two lines)."""
    tables = page.find_tables()
    top = tables[0].bbox[1] if tables else page.height
    text = page.crop((0, 0, page.width, top)).extract_text() or ""
    return " ".join(line.strip() for line in text.splitlines() if line.strip())


def read_pdf(path):
    routes = []
    with pdfplumber.open(path) as pdf:
        for page_no, page in enumerate(pdf.pages, start=1):
            tables = page.extract_tables()
            if not tables:
                continue
            title = title_of(page)
            rows = [r for r in tables[0] if r and r[0] and r[0].strip().isdigit()]
            if title and TITLE_NUMBER.search(title):
                number = TITLE_NUMBER.search(title).group(1).strip()
                name = TITLE_NUMBER.sub("", title).strip(" -")
                routes.append({"number": number, "name": name, "page": page_no, "up": [], "down": []})
            elif not routes:
                continue                                 # nothing to continue
            route = routes[-1]                           # a page without a title continues the route before it
            for r in rows:
                r = (r + [None] * 8)[:8]
                if r[1] and r[1].strip():
                    route["up"].append((int(r[0]), tidy(r[1]), seconds(r[2])))
                if r[4] and str(r[4]).strip().isdigit() and r[5] and r[5].strip():
                    route["down"].append((int(r[4]), tidy(r[5]), seconds(r[6])))
    return routes


def clean_direction(stops, problems, label):
    stops = sorted(stops, key=lambda s: s[0])
    out, best = [], -1
    for _, name, sec in stops:
        if out and out[-1][0] == name:
            problems.append(f"{label}: '{name}' twice in a row, kept once")
            continue
        minutes = None
        if sec is not None:
            if sec < best:
                problems.append(f"{label}: time at '{name}' goes backwards, left empty")
            else:
                best = sec
                minutes = round(sec / 60)
        out.append((name, minutes))
    return out


def mode_of(number):
    m = re.match(r"^(\d+)", number)
    return "BRTS" if m and int(m.group(1)) < 100 else "City Bus"


def q(text):
    return "NULL" if text is None else "'" + str(text).replace("'", "''") + "'"


def write_sql(routes, path, problems):
    stop_names = sorted({n for r in routes for d in ("up", "down") for n, _ in r[d]})
    lines = [
        "-- =====================================================================",
        "-- SuratGo  -  05_sitilink_routes.sql",
        "-- Routes, stops and stop order from Surat Sitilink's official 'Route Details' PDF.",
        "-- Made by DBScript/import/sitilink_route_details.py - do not edit by hand, run it again.",
        f"-- {len(routes)} routes, {len(stop_names)} stops.",
        "-- Not in the PDF (left empty): stop locations, km, timetable, fares, Gujarati names.",
        "-- Safe to run again: it first removes the routes and stops it loaded last time.",
        "-- =====================================================================",
        "",
        "BEGIN;",
        "",
        "UPDATE data_source SET last_imported_at = now(),",
        "       description = 'Routes and stop order from the official Route Details PDF'",
        " WHERE name = 'Surat Sitilink website';",
        "",
        "-- Remove the previous import of this file (route_stop / route_frequency go with the route)",
        "DELETE FROM route WHERE data_source_id = (SELECT id FROM data_source WHERE name = 'Surat Sitilink website');",
        "DELETE FROM stop  WHERE data_source_id = (SELECT id FROM data_source WHERE name = 'Surat Sitilink website')",
        "   AND id NOT IN (SELECT stop_id FROM route_stop);",
        "",
        "CREATE TEMP TABLE imp_stop (name varchar(150) PRIMARY KEY) ON COMMIT DROP;",
        "INSERT INTO imp_stop (name) VALUES",
        ",\n".join(f"    ({q(n)})" for n in stop_names) + ";",
        "",
        "-- New stops only (a stop with the same name, typed in by the admin, is reused)",
        "INSERT INTO stop (name, data_source_id, modified_by, modified_date)",
        "SELECT i.name, (SELECT id FROM data_source WHERE name = 'Surat Sitilink website'), 'Sitilink import', now()",
        "  FROM imp_stop i",
        " WHERE NOT EXISTS (SELECT 1 FROM stop s WHERE upper(s.name) = i.name);",
        "",
        "CREATE TEMP TABLE imp_route (route_number varchar(20), name varchar(150), mode varchar(50)) ON COMMIT DROP;",
        "INSERT INTO imp_route VALUES",
        ",\n".join(f"    ({q(r['number'])}, {q(r['name'][:150])}, {q(mode_of(r['number']))})" for r in routes) + ";",
        "",
        "INSERT INTO route (route_number, name, transport_mode_id, operator_id, data_source_id, modified_by, modified_date)",
        "SELECT i.route_number, i.name, tm.id, (SELECT id FROM operator WHERE name = 'Surat Sitilink Ltd'),",
        "       (SELECT id FROM data_source WHERE name = 'Surat Sitilink website'), 'Sitilink import', now()",
        "  FROM imp_route i JOIN transport_mode tm ON tm.name = i.mode;",
        "",
        "CREATE TEMP TABLE imp_route_stop (route_number varchar(20), direction smallint, seq int, stop_name varchar(150), minutes int) ON COMMIT DROP;",
    ]
    values = []
    for r in routes:
        for direction, key in ((1, "up"), (2, "down")):
            for seq, (name, minutes) in enumerate(r[key], start=1):
                values.append(f"    ({q(r['number'])}, {direction}, {seq}, {q(name)}, {'NULL' if minutes is None else minutes})")
    lines += [
        "INSERT INTO imp_route_stop VALUES",
        ",\n".join(values) + ";",
        "",
        "INSERT INTO route_stop (route_id, stop_id, direction, stop_sequence, minutes_from_start)",
        "SELECT r.id, s.id, i.direction, i.seq, i.minutes",
        "  FROM imp_route_stop i",
        "  JOIN route r ON r.route_number = i.route_number",
        "             AND r.data_source_id = (SELECT id FROM data_source WHERE name = 'Surat Sitilink website')",
        "  JOIN LATERAL (SELECT id FROM stop WHERE upper(name) = i.stop_name ORDER BY id LIMIT 1) s ON true;",
        "",
        "-- Start and end stop from the UP direction",
        "UPDATE route r SET",
        "       origin_stop_id      = (SELECT stop_id FROM route_stop WHERE route_id = r.id AND direction = 1 ORDER BY stop_sequence LIMIT 1),",
        "       destination_stop_id = (SELECT stop_id FROM route_stop WHERE route_id = r.id AND direction = 1 ORDER BY stop_sequence DESC LIMIT 1)",
        " WHERE r.data_source_id = (SELECT id FROM data_source WHERE name = 'Surat Sitilink website');",
        "UPDATE route SET is_circular = (origin_stop_id = destination_stop_id)",
        " WHERE data_source_id = (SELECT id FROM data_source WHERE name = 'Surat Sitilink website');",
        "",
        "-- Which modes stop at each stop",
        "INSERT INTO stop_mode (stop_id, transport_mode_id)",
        "SELECT DISTINCT rs.stop_id, r.transport_mode_id",
        "  FROM route_stop rs JOIN route r ON r.id = rs.route_id",
        " WHERE r.data_source_id = (SELECT id FROM data_source WHERE name = 'Surat Sitilink website')",
        "ON CONFLICT DO NOTHING;",
        "",
        "COMMIT;",
        "",
    ]
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        f.write("\n".join(lines))
    return stop_names


def merge_key(name):
    """Names that differ only in dots, dashes or spaces are the same stop ('ADAJAN G.S.R.T.C.' = 'ADAJAN GSRTC')."""
    return re.sub(r"[^A-Z0-9]", "", name)


def merge_spellings(routes, problems):
    """Use one spelling (the most used one) for names that differ only in punctuation or spaces."""
    counts = {}
    for r in routes:
        for d in ("up", "down"):
            for _, name, _ in r[d]:
                counts[name] = counts.get(name, 0) + 1
    best = {}
    for name, n in sorted(counts.items(), key=lambda x: (-x[1], x[0])):
        best.setdefault(merge_key(name), name)
    for r in routes:
        for d in ("up", "down"):
            r[d] = [(seq, best[merge_key(name)], sec) for seq, name, sec in r[d]]
    for name in sorted(counts):
        if best[merge_key(name)] != name:
            problems.append(f"stop '{name}' merged into '{best[merge_key(name)]}'")


def main():
    pdf_path, sql_path = sys.argv[1], sys.argv[2]
    routes = read_pdf(pdf_path)
    problems = []
    merge_spellings(routes, problems)
    for r in routes:
        r["up"] = clean_direction(r["up"], problems, f"{r['number']} UP")
        r["down"] = clean_direction(r["down"], problems, f"{r['number']} DOWN")
        if len(r["up"]) < 2 or len(r["down"]) < 2:
            problems.append(f"{r['number']}: only {len(r['up'])} UP / {len(r['down'])} DOWN stops")
    numbers = [r["number"] for r in routes]
    for n in sorted({n for n in numbers if numbers.count(n) > 1}):
        problems.append(f"route number {n} appears more than once")
    stops = write_sql(routes, sql_path, problems)
    report = {"routes": len(routes), "stops": len(stops),
              "route_stops": sum(len(r["up"]) + len(r["down"]) for r in routes),
              "problems": problems,
              "summary": [f"p{r['page']} {r['number']} [{mode_of(r['number'])}] {r['name']} ({len(r['up'])}/{len(r['down'])})" for r in routes],
              "stop_names": stops}
    json.dump(report, open(sql_path + ".report.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"{len(routes)} routes, {len(stops)} stops, {report['route_stops']} route stops, {len(problems)} notes")


if __name__ == "__main__":
    main()
