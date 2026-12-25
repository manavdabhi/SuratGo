# SuratGo development and data guide

This guide preserves the detailed setup, module mappings and data-source notes from the original project documentation. Paths and commands are relative to the **repository root** unless stated otherwise. Counts, historical source checks and measured results below describe the original project snapshot; they are not current service or performance guarantees.

[← Back to the project README](../README.md)


A web application that helps people in Surat find City Bus and BRTS routes, stops, timings and fares,
and look up city services. Modelled on M-Indicator; structured like the Mulyankan project.

**Stack:** Visual Studio 2022 · .NET 8 · ASP.NET Core (Web API + MVC) · PostgreSQL + pgAdmin 4

## Solution layout

| Project | Role | References |
|---|---|---|
| `Core` | Entity classes (`Domain`), API input/output (`Request`, `Response`), `Enumeration`, AutoMapper profile | nothing |
| `Infrastructure` | Database access: `Base/DBContext.cs`, one `*Repository.cs` per table, `DBScript/*.sql` | Core |
| `API` | REST endpoints (`/api/...`), login with JWT, Swagger | Core, Infrastructure |
| `Web` | The website. Public pages + `Areas/Admin`. Pages call the API from JavaScript | nothing |

How one module works (example: Transport Mode):

```
Web  Areas/Admin/Views/TransportMode/Index.cshtml + _Create.cshtml (list + add/edit popup)
     wwwroot/js/transport-mode/transport-mode.js         -> GET  api/transport-mode/get
     wwwroot/js/transport-mode/transport-mode-create.js  -> POST/PUT api/transport-mode
API  Controllers/TransportModeController.cs  ([Authorize(Roles = "Admin")])
Infrastructure  TransportModeRepository.cs
     reads  -> SELECT transport_mode_selectall(...)   (DBScript/transport_mode_selectall.sql, via Dapper)
     writes -> EF Core (DBContext.TransportModes)
Core Domain/TransportMode.cs, Request/TransportModeRequest.cs, Response/TransportModeResponse.cs
```

## Quick start (new computer, one click)

1. On GitHub: **Code → Download ZIP**, then right-click the ZIP → **Extract All**. (Or `git clone` it.)
2. Double-click **`setup.bat`**. If Windows shows a blue warning, choose **More info → Run anyway**.

It installs what is missing (.NET 8 SDK, PostgreSQL 17 with pgAdmin 4), creates the `SuratGo` database with all routes,
stops and fares, asks for your admin login, and opens the site. Needs Windows 10 or 11 and internet. It can be run again safely:
it skips what is done and never deletes or overwrites an existing database.

**Every day after that:** double-click **`run.bat`**. To stop, close the "SuratGo API" and "SuratGo Web" windows on the taskbar.

The steps below do the same by hand.

## First-time setup

### 1. Create the database (pgAdmin 4)

1. Create a database named `SuratGo`.
2. Open the Query Tool on it and run, in order:
   1. `Infrastructure/DBScript/00_create_tables.sql`
   2. `Infrastructure/DBScript/01_seed.sql`
   3. every other `Infrastructure/DBScript/*.sql` that does not start with a number (the PostgreSQL functions) - run `fn_minutes_to_hhmm.sql` first and `journey_leg.sql` before `journey_search.sql`
   4. `05_sitilink_routes.sql` - the official Sitilink routes and stops (see "Official data" below)
   5. `06_fare_rules_2023.sql` - fare bands from the SMC revision of 1 Sep 2023 (see "Fares" below)
   6. `07_stop_location_source.sql`, then `08_osm_stop_locations.sql` - stop positions from OpenStreetMap (see "Transit map" below)
   7. `09_languages.sql` - Gujarati and Hindi names of stops and routes (see "Languages and theme" below)
   8. `10_transit_map.sql` - saved versions of the transit map

   Database made before 22-12-2026: run `09_languages.sql`, `10_transit_map.sql`, `language_names.sql`, `stop_search.sql`, `route_list.sql`.

   Existing database (made before 21-12-2026): run `03_remove_sample_data.sql`, `04_stop_location_optional.sql`, `05_sitilink_routes.sql`, `fare_rule_list.sql`, `06_fare_rules_2023.sql`, `07_stop_location_source.sql`, `08_osm_stop_locations.sql`, then the functions `journey_leg.sql`, `journey_search.sql`, `map_data.sql`.
   `02_sample_data.sql` (made-up routes, timings and fares) is only for testing an empty database; do not load it next to real data.

There are no EF migrations: the SQL scripts are the source of truth for the tables.
When you change a table, change `00_create_tables.sql` and the matching `Core/Domain` class together.

### 2. Settings (User Secrets, never `appsettings.json`)

In Visual Studio: right-click **API** → **Manage User Secrets**, and add:

```json
{
  "ConnectionStrings": {
    "DBConnectionString": "Host=localhost;Port=5432;Database=SuratGo;Username=postgres;Password=YOUR_PASSWORD"
  },
  "JWT": {
    "Secret": "at least 32 random characters"
  },
  "SeedAdmin": {
    "Name": "SuratGo Admin",
    "Email": "your-admin-email",
    "Password": "a password with a lowercase letter and a digit"
  }
}
```

On first start the API creates that Admin user if no Admin exists yet.
After that you can remove the `SeedAdmin` section.

### 3. Trust the development HTTPS certificate (once per computer)

```powershell
dotnet dev-certs https --trust
```

### 4. Run

In Visual Studio: right-click the solution → **Configure Startup Projects** → **Multiple startup projects** →
set **API** and **Web** to *Start*. Then press F5.

| App | URL |
|---|---|
| Web | https://localhost:7201 |
| Admin panel | https://localhost:7201/admin |
| API + Swagger | https://localhost:7101/swagger |

## Conventions

- Tables and columns: `snake_case`, singular. Unique keys `uk_<table>_<column>`, foreign keys `fk_<table>_<column>`;
  controllers check these names to return friendly messages.
- C# properties mirror columns: `Is_active`, `Name_gu`, `Modified_by` (same style as Mulyankan).
- Each admin module = API controller + repository + `<table>_selectall.sql` + `Index.cshtml` + `_Create.cshtml` + two JS files.
- Gujarati names go in `*_gu` columns and Hindi names in `*_hi` columns. Both are optional.
- Bus timings are from the published timetable, not live GPS; the site says so.

## Public website

Plain HTML, CSS and JavaScript (no Bootstrap / jQuery on public pages). Theme: red `#d7202b` + navy `#0b2563`.

| Page | URL | Script | API |
|---|---|---|---|
| Home | `/` | `js/home.js`, `js/journey-form.js` | `stop/search`, `notice/active` |
| Journey results | `/journey?from=&to=&date=` | `js/pages/journey.js` | `journey/search` |
| Routes | `/routes` | `js/pages/routes.js` | `route/list`, `transport-mode/name` |
| Route | `/routes/{id}` | `js/pages/route-detail.js` | `route/{id}` |
| Stop | `/stops/{id}` | `js/pages/stop-detail.js` | `stop/{id}` |
| Schedules | `/schedules?route=&direction=&stop=` | `js/pages/schedules.js` | `route/list`, `route/{id}`, `day-type/name` |
| Fare Info | `/fares` | `js/pages/fares.js` | `fare/rules`, `journey/search` |
| Help | `/help` | `js/pages/help.js` | `POST feedback` (max 5 per minute per IP) |
| Latest Updates | `/notices` | `js/pages/notices.js` | `notice/active` |

Shared: `js/sg-core.js` (API calls, safe DOM builder `h()`, formatting), `js/stop-picker.js` (stop autocomplete), `css/public.css`.
Journey search (`journey_search.sql`) shows direct buses first, with only the stops ridden through (`journey_leg.sql`).
With no direct bus it shows the best 5 trips with one change, or else the best 3 with two changes. A change is at the same stop,
or a walk between a stop and the BRT station of the same name (`KATARGAM` / `KATARGAM BRT`). In a test of 200 random stop pairs,
97% found a route (avg ~160 ms). Next-bus times are worked out from `route_frequency` (timetable, not GPS); each later bus is
timed from when the one before it arrives.

## Admin panel (`/admin`, Admin role only)

| Page | URL | Script | API |
|---|---|---|---|
| Dashboard | `/admin/dashboard` | `js/dashboard/dashboard.js` | `dashboard/counts` |
| Transport Mode | `/admin/transportmode` | `js/transport-mode/*` | `transport-mode` |
| Stops | `/admin/stop` | `js/stop/*` | `stop` (+ `area/name`, `data-source/name`) |
| Routes | `/admin/route` | `js/route/*` | `route` (+ `operator/name`) |
| Route Stops | `/admin/routestop?routeId=` | `js/route-stop/route-stop.js` | `GET/PUT route/{id}/stops` |
| Timetable | `/admin/routefrequency?routeId=` | `js/route-frequency/*` | `route-frequency` |
| Fares | `/admin/farerule` | `js/fare-rule/*` | `fare` |
| Transit Map | `/admin/transitmap` | `js/transit-map/transit-map.js` | `map/transit`, `map/transit/history` |
| Notices | `/admin/notice` | `js/notice/*` | `notice` |

### Import File (CSV / Excel)

Transport Mode, Stops, Routes, Route Stops, Timetable, Fares and Notices have an **Import File** button for `.csv`, `.xlsx` and `.xls`
(first row = headings, up to 5000 rows and 5 MB). The popup lists the headings and gives a blank file.

- The file is checked first and shown row by row; nothing is saved until **Import** is pressed. Rows with a problem are left out.
- Records that already exist are skipped, unless "Also change records that already exist" is ticked. Then filled cells replace the old values and empty cells change nothing.
- In Route Stops, all rows of one route and direction are one list: it is saved whole or not at all, and replaces the old list when that box is ticked.
- Dates are day first (25-12-2026). Files with Gujarati or Hindi must be saved as Excel or "CSV UTF-8"; plain CSV loses the letters.
- To add new routes with files: Stops, then Routes, then Route Stops, then Timetable.

Code: `js/import.js` + `Views/Shared/_Import.cshtml`, `ImportController`, and `API/Provider/ImportService.cs` (columns and rules; files are read by `ImportFile.cs` with the ExcelDataReader package).
A check runs the real import in a transaction and undoes it, so the preview is what saving does.

Order for a new route: stops → route → route stops (both directions, km and minutes from the first stop) → timetable → check fare slabs.
Saving a route's stops also sets its start stop, end stop and length, and ticks the route's mode on each stop.
Public endpoints (`stop/search`, `route/list`, `fare/rules`, `notice/active`, ...) stay `[AllowAnonymous]`; everything else in those controllers needs the Admin role.
After changing a JS file, raise `ViewData["jsVersion"]` in both `_ViewStart.cshtml` files so browsers load the new copy.

## Official data (Surat Sitilink "Route Details" PDF)

`05_sitilink_routes.sql` is made from Sitilink's official *Route Details* PDF by
`Infrastructure/DBScript/import/sitilink_route_details.py`. To load a newer PDF:

```
python -m pip install pdfplumber
cd Infrastructure/DBScript/import
python sitilink_route_details.py "Route Details.pdf" ../05_sitilink_routes.sql
```

Then run `05_sitilink_routes.sql`. It replaces the routes and stops of its last run, keeps stops typed in by the admin, and writes `sitilink_import_report.json` with every merge and fix it made.

| In the PDF (loaded) | Not in the PDF (empty until added in the admin panel) |
|---|---|
| 94 routes (UP = direction 1, DOWN = direction 2), 978 stops, stop order | Stop locations (latitude / longitude are now optional) |
| Travel time from the first stop (`minutes_from_start`) | Distances in km, so journey fares show "-" |
| | Timetable (`route_frequency`), so no next-bus times |
| | Fare slabs, Gujarati and Hindi names, platform numbers |

Rules the importer follows:
- Route numbers under 100 are loaded as BRTS; 100+, `BAPS-x` and `SDB-x` as City Bus. Change a route's mode in Admin > Routes if this is wrong.
- Names that differ only in dots, dashes or spaces are one stop (`ADAJAN G.S.R.T.C.` = `ADAJAN GSRTC`). The road-side markers ` U` / ` D` are dropped.
- Names with different words are kept apart (`KATARGAM` / `KATARGAM BRT`, `UDHNA DARWAJA` / `UDHNA DARWAZA`). See `import/stop_names_to_review.txt`.
- A travel time lower than the one before it (3 stops) is left empty, and the same stop twice in a row (6 cases) is kept once.

A backup of the database from before the first import is in `backup/` (restore with pg_restore).

## Fares and what is still missing (checked 21-12-2026)

`06_fare_rules_2023.sql` loads ₹5 (0–2 km), ₹10 (2–4), ₹15 (4–6), ₹20 (6–10) for both City Bus and BRTS.
The ₹5–₹30 range and the 1 Sep 2023 start come from a news report of the SMC decision. The distance bands
come from unofficial sources and are shown on the Fares page as "not confirmed by Sitilink". The band over
10 km (₹25 or ₹30) was not published, so it is not loaded.

Not loaded because no usable source was found:
- **Timetable**: suratsitilink.org had an invalid security certificate and my.sitilink.in did not respond.
  The only other copy is a third-party site whose terms forbid copying its data.
- **Stop locations / km**: OpenStreetMap has only ~11 named bus stops in Surat. Guessing locations from names was not done.
- **Official Gujarati / Hindi names**: no open source. The names in `09_languages.sql` are transliterations made for this project.

## Languages and theme

The first visit asks for a language: Gujarati, Hindi or English. The globe button in the header changes it later, and the
button beside it switches light and dark. Both choices are kept in cookies (`sg_lang`, `sg_theme`). The logo is never translated.

- `js/i18n.js` translates the page as it is drawn; the wording is in `js/i18n-texts.js`. Add new English text there with its Gujarati and Hindi.
- Stop and route names come from the database (`GET api/language/names?lang=gu|hi`) and can be changed in Admin > Stops / Routes.
  Browsers keep the names for up to 12 hours.
- `09_languages.sql` is made by `import/translate_names.py` from the word list `import/name_words_gu.txt`. It only fills empty names,
  so names typed by the admin are kept. Run it again after loading a new Sitilink PDF.
- Notices are shown in the language they were typed in. The admin panel is in English.

## Transit map (`/map`)

The public map is Sitilink's own *Surat PT Network* map (source: SMC & SUDA), redrawn as an SVG:
`Web/wwwroot/assets/images/transit-map/surat-transit-map.svg`. It is lines and text, no pixels, and `js/pages/map.js`
zooms by changing the SVG `viewBox`, so it is sharp at every zoom. Wheel, pinch, double tap, drag, buttons and keys
(arrows, + - 0) work. Legend ticks hide layers. Tapping a place name lists its stops for From / To; `SEARCH` in `map.js`
links map names to stop names where the spelling differs.

The SVG is made from a screenshot of the Sitilink app by `Infrastructure/DBScript/import/transit_map_trace.py`:

```
python -m pip install numpy opencv-python-headless
cd Infrastructure/DBScript/import
python transit_map_trace.py transit_map_source.png ../../../Web/wwwroot/assets/images/transit-map/surat-transit-map.svg
```

Place names were read from a small picture; one name between Parvat Patiya and Kumbharia was unreadable and is left out.
If Sitilink gives the original map file (PDF / GIS), use that instead.

### Editing the map (Admin > Transit Map)

The admin can move, rename, add and delete place names and BRTS / City Bus / HMC lines. The editor shows Surat only
(the switch above the map shows the towns around it). Each save is a new row in `transit_map`; the newest is live, and
**Versions** opens an older one or the original. Rivers, roads, railways and boundaries come from the SVG and are not editable.
Editing a line changes only the picture, not the route data used by the journey search. The map drawing code is shared
by both pages: `js/transit-view.js`.

### Stop positions (admin only, not shown on the public map)

**Admin > Stop Locations** (Leaflet 1.9.4 + OpenStreetMap) and `GET api/map/data` still store stop latitude / longitude,
for later use such as nearby stops. `08_osm_stop_locations.sql` placed 22 stops with exact OpenStreetMap name matches;
`stop.location_source` says where a position came from, and imports never overwrite "Admin".
