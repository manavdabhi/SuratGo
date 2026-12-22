"""
Places SuratGo stops on the map from OpenStreetMap (ODbL) named places, ONLY where the match is safe.

    python osm_stop_locations.py places.json ../08_osm_stop_locations.sql

places.json = Overpass API export of named places in the Surat area (see README "Stop locations").

A stop gets a position only when ALL of these hold:
  - its name equals an OSM place name, ignoring only BRT/BRTS, GAAM/GAM and dots/dashes;
  - that place is a bus stop or a point of interest (garden, hospital, temple, airport, building...).
    Railway / metro stations count only for stops that are themselves a railway station;
    or a village for a "... GAAM / GAM" stop. Roads and large areas are never used;
  - every OSM place with that name is within 1 km of the others (no two different places).
The rest stay empty and are placed by hand in Admin > Stops (map picker). Nothing is guessed.
"""
import json
import math
import re
import sys

STRIP = r"\b(BRTS?|BUS STOP|GAAM|GAM|GAMU|U|D)\b"   # only words that never change the place
POI_KEYS = ("amenity", "leisure", "tourism", "historic", "aeroway", "public_transport", "shop", "building", "office", "man_made")


def norm(s):
    s = re.sub(STRIP, " ", s.upper())
    s = re.sub(r"[^A-Z0-9 ]", " ", s)
    return " ".join(s.split())


def km(a, b):
    dlat = math.radians(b[0] - a[0])
    dlon = math.radians(b[1] - a[1])
    x = math.sin(dlat / 2) ** 2 + math.cos(math.radians(a[0])) * math.cos(math.radians(b[0])) * math.sin(dlon / 2) ** 2
    return 6371 * 2 * math.asin(math.sqrt(x))


def usable(tags, stop_name):
    if tags.get("highway") in ("bus_stop", "platform"):
        return True
    if tags.get("railway") in ("station", "halt") or tags.get("public_transport") == "station":
        # Railway and metro stations share area names with bus stops but are not the stop
        return "RAILWAY" in stop_name.upper() or "STATION" in stop_name.upper()
    if tags.get("junction") and "highway" not in tags:
        return True
    if any(k in tags for k in POI_KEYS) and tags.get("highway") is None and tags.get("landuse") is None:
        return True
    if tags.get("place") in ("village", "hamlet", "neighbourhood") and re.search(r"\bGA+MU?\b", stop_name.upper()):
        return True
    return False


def main():
    places = json.load(open(sys.argv[1], encoding="utf-8"))["elements"]
    report = json.load(open(sys.argv[3] if len(sys.argv) > 3 else "sitilink_import_report.json", encoding="utf-8"))
    stop_names = report["stop_names"]

    by_name = {}
    for p in places:
        tags = p.get("tags", {})
        point = p.get("center", p)
        if "lat" not in point:
            continue
        for key in {tags.get(k) for k in ("name", "name:en", "alt_name", "old_name") if tags.get(k)}:
            by_name.setdefault(norm(key), []).append((tags, (point["lat"], point["lon"]), p["type"], p["id"]))

    placed, skipped = [], []
    for stop in stop_names:
        key = norm(stop)
        cands = [c for c in by_name.get(key, []) if usable(c[0], stop)] if key else []
        if not cands:
            continue
        spread = max(km(a[1], b[1]) for a in cands for b in cands)
        if spread > 1.0:
            skipped.append(f"{stop}: {len(cands)} different places with this name ({spread:.1f} km apart)")
            continue
        lat = sum(c[1][0] for c in cands) / len(cands)
        lon = sum(c[1][1] for c in cands) / len(cands)
        best = cands[0]
        placed.append((stop, round(lat, 6), round(lon, 6), best[0].get("name"), f"{best[2]}/{best[3]}"))

    def q(t):
        return "'" + str(t).replace("'", "''") + "'"

    lines = [
        "-- =====================================================================",
        "-- SuratGo  -  08_osm_stop_locations.sql",
        "-- Stop positions from OpenStreetMap (c) OpenStreetMap contributors, ODbL.",
        "-- Made by DBScript/import/osm_stop_locations.py: only safe name matches",
        f"-- ({len(placed)} stops). Positions set by the admin are never overwritten.",
        "-- =====================================================================",
        "",
        "BEGIN;",
        "",
        "INSERT INTO data_source (name, url, description)",
        "VALUES ('OpenStreetMap', 'https://www.openstreetmap.org', 'Stops and city services (Overpass API)')",
        "ON CONFLICT (name) DO NOTHING;",
        "",
        "CREATE TEMP TABLE imp_loc (name varchar(150), lat double precision, lng double precision, osm_name text, osm_ref text) ON COMMIT DROP;",
        "INSERT INTO imp_loc VALUES",
        ",\n".join(f"    ({q(s)}, {la}, {lo}, {q(n)}, {q(r)})" for s, la, lo, n, r in placed) + ";",
        "",
        "UPDATE stop s SET latitude = i.lat, longitude = i.lng, location_source = 'OpenStreetMap',",
        "       modified_by = 'OSM location import', modified_date = now()",
        "  FROM imp_loc i",
        " WHERE upper(s.name) = i.name",
        "   AND (s.location_source IS NULL OR s.location_source = 'OpenStreetMap');",
        "",
        "COMMIT;",
        "",
    ]
    open(sys.argv[2], "w", encoding="utf-8", newline="\n").write("\n".join(lines))
    print(f"{len(placed)} stops placed, {len(skipped)} skipped")
    for s in skipped:
        print("  skipped:", s)
    for p in placed:
        print(f"  {p[0]:38} -> {p[3]} ({p[1]}, {p[2]}) {p[4]}")


if __name__ == "__main__":
    main()
