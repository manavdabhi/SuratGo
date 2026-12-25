<div align="center">

<img src="Web/wwwroot/assets/images/brand/suratgo-logo-red-light.png" width="240" alt="SuratGo">

# Your city. Your route. SuratGo.
### Explore Surat's City Bus and BRTS network in English, ગુજરાતી and हिन्दी.

[![License: Apache 2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](LICENSE)
![.NET](https://img.shields.io/badge/.NET-8-512BD4?style=flat-square&logo=dotnet&logoColor=white)
![ASP.NET Core](https://img.shields.io/badge/ASP.NET_Core-MVC%20%2B%20Web%20API-512BD4?style=flat-square)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Database-4169E1?style=flat-square&logo=postgresql&logoColor=white)
![Languages](https://img.shields.io/badge/Languages-EN%20%7C%20GU%20%7C%20HI-D7202B?style=flat-square)

**[Get started](#quick-start-on-windows)** · **[Architecture](#architecture)** · **[Data coverage](#data-coverage-and-limitations)** · **[Developer guide](docs/DEVELOPMENT.md)** · **[Issues](https://github.com/manavdabhi/SuratGo/issues)**

</div>

![SuratGo homepage with journey search, route tools and language controls](docs/images/home.png)

---

SuratGo is a transit information web application for Surat: search journeys, browse routes and stops, explore a transit map and manage the underlying data through an admin panel.

It combines a multilingual public website with an ASP.NET Core API and PostgreSQL database. The project includes data imported from a Sitilink route-details document, while keeping missing schedules, distances and unverified fare information visible as limitations.

> **Plan with context:** SuratGo is an independent project. It does not provide live GPS tracking, and the included data should not be treated as a current official timetable or fare quote.

## A transit guide with two sides

| For passengers | For administrators |
| --- | --- |
| Search journeys between stops, including transfers | Maintain stops, routes and directional stop sequences |
| Browse City Bus and BRTS routes and stop details | Manage frequencies, fare rules and notices |
| Read schedules when timetable data is available | Preview CSV/Excel imports before saving |
| Explore a zoomable SVG transit map | Edit map labels and lines, with saved versions |
| Switch English, Gujarati and Hindi | Manage stop coordinates on a Leaflet map |
| Choose light or dark mode | Use role-protected administration tools |

### Journey planning

The PostgreSQL search functions look for **direct journeys first**, then journeys with **one change**, then **two changes**. Transfers can use the same stop or supported walking connections between similarly named City Bus and BRTS stops.

Where route-frequency records exist, departure estimates come from the timetable. The supplied route import does not include a complete timetable, so journey results can exist without next-bus estimates. Missing distance data also limits fare calculations.

### Map and language

The public map supports zoom, pan and layer controls, with place labels linked to stop selection. Admin map edits change the drawing; they do not change the route sequences used by journey search.

The public interface supports **English, Gujarati and Hindi**. Language and theme preferences are stored in cookies. Stop and route translations come from the database; included Gujarati/Hindi names are project-generated transliterations that can be corrected in the admin panel. The admin interface is in English.

## Quick start on Windows

Requires **Windows 10/11** and internet access for initial setup.

```powershell
git clone https://github.com/manavdabhi/SuratGo.git
cd SuratGo
.\setup.bat
```

Or download the repository ZIP, extract it and double-click **setup.bat**.

Setup checks for the .NET 8 SDK and PostgreSQL 17 with pgAdmin, installs missing prerequisites, creates and populates the database, asks for an admin login and opens the website. Installation may require administrator approval. Configuration is saved with .NET User Secrets.

The setup script is designed to skip completed work and preserve an existing database. If you already have a database, review the [upgrade notes](docs/DEVELOPMENT.md#first-time-setup) before applying schema or data updates.

**After setup:** run **run.bat**. To stop, close the **SuratGo API** and **SuratGo Web** terminal windows.

| Destination | Local URL |
| --- | --- |
| Public website | https://localhost:7201 |
| Admin panel | https://localhost:7201/admin |
| API documentation | https://localhost:7101/swagger |

## First-time setup

Prefer manual control or already have the prerequisites? Use the **.NET 8 SDK**, **PostgreSQL** and optionally Visual Studio 2022/pgAdmin.

### 1. Create and populate the database

Create a PostgreSQL database called `SuratGo`. Run the scripts under `Infrastructure/DBScript/` using pgAdmin's Query Tool:

1. `00_create_tables.sql`, then `01_seed.sql`.
2. The unnumbered SQL functions: run `fn_minutes_to_hhmm.sql` first and `journey_leg.sql` before `journey_search.sql`, then the remaining functions.
3. `05_sitilink_routes.sql` and `06_fare_rules_2023.sql`.
4. `07_stop_location_source.sql`, then `08_osm_stop_locations.sql`.
5. `09_languages.sql`, then `10_transit_map.sql`.

Do not mix `02_sample_data.sql` with the imported transit data. There are **no EF migrations**; the SQL scripts define the schema. Existing-database upgrade instructions are retained in the [developer guide](docs/DEVELOPMENT.md#first-time-setup).

### 2. Configure the API

In Visual Studio, right-click **API → Manage User Secrets**. Add the following, replacing every placeholder:

```json
{
  "ConnectionStrings": {
    "DBConnectionString": "Host=localhost;Port=5432;Database=SuratGo;Username=postgres;Password=YOUR_DATABASE_PASSWORD"
  },
  "JWT": {
    "Secret": "REPLACE_WITH_A_RANDOM_SECRET_AT_LEAST_32_CHARACTERS"
  },
  "SeedAdmin": {
    "Name": "SuratGo Admin",
    "Email": "YOUR_ADMIN_EMAIL",
    "Password": "YOUR_ADMIN_PASSWORD"
  }
}
```

The configured admin password must meet Identity's rules: at least six characters, including a lowercase letter and a digit. Use a strong unique password. The API creates the first admin only when no admin exists; remove `SeedAdmin` after successful creation.

Keep credentials out of tracked `appsettings.json` files. Development User Secrets are for local development; configure deployment secrets through your hosting environment.

### 3. Trust the local development certificate and build

```powershell
dotnet dev-certs https --trust
dotnet restore SuratGo.sln
dotnet build SuratGo.sln
```

### 4. Start both applications

Run these in separate terminals from the repository root:

```powershell
dotnet run --project API --launch-profile https
```

```powershell
dotnet run --project Web --launch-profile https
```

Or configure **API** and **Web** as multiple startup projects in Visual Studio and press **F5**. Open https://localhost:7201.

## Architecture

```mermaid
flowchart LR
    P[Passenger pages] --> W[Web · ASP.NET Core MVC]
    A[Admin pages] --> W
    W -->|JavaScript / REST| API[API · ASP.NET Core]
    API --> R[Infrastructure · repositories]
    R -->|EF Core writes / Dapper reads| DB[(PostgreSQL)]
    C[Core · domain and contracts] -.-> API
    C -.-> R
```

| Project | Responsibility |
| --- | --- |
| [Core](Core) | Domain entities, requests/responses, enums and AutoMapper mappings |
| [Infrastructure](Infrastructure) | EF Core context, Dapper queries, repositories and SQL scripts |
| [API](API) | REST controllers, Identity/JWT authentication, role checks, Swagger and imports |
| [Web](Web) | MVC pages, multilingual public interface and admin area |

Public pages use plain JavaScript and CSS. Admin modules use the repository's Bootstrap/jQuery/DataTables components. ASP.NET Identity and JWT protect privileged API operations; public transit lookup endpoints remain anonymous.

## Pages and API entry points

| Workflow | Page | Related API |
| --- | --- | --- |
| Find a journey | `/`, `/journey` | `/api/stop/search`, `/api/journey/search` |
| Explore routes | `/routes`, `/routes/{id}` | `/api/route/list`, `/api/route/{id}` |
| Inspect a stop | `/stops/{id}` | `/api/stop/{id}` |
| Check schedules | `/schedules` | Route details and day-type lookups |
| Read fare information | `/fares` | `/api/fare/rules` |
| Explore the network | `/map` | Transit-map data |
| Read notices / send feedback | `/notices`, `/help` | `/api/notice/active`, `POST /api/feedback` |
| Manage transit data | `/admin` | Admin-role endpoints |

Swagger at https://localhost:7101/swagger is the reference for request schemas and available operations. The [developer guide](docs/DEVELOPMENT.md) includes module-level page, script and API mappings.

### Import workflow

CSV, XLSX and XLS imports support up to **5,000 rows** and **5 MB**. Preview validates rows before saving. Existing records can be skipped or updated; route-stop lists are handled as a complete route/direction group.

For a new route, work in this order:

**Stops → Routes → Route Stops → Timetable → Fare rules**

Use Excel or UTF-8 CSV to preserve Gujarati/Hindi text. Detailed matching, replacement and validation rules are in the [import guide](docs/DEVELOPMENT.md#import-file-csv--excel).

## Data coverage and limitations

The following describes the **included project data**, not verified current transit operations.

| Included | What to keep in mind |
| --- | --- |
| **94 routes and 978 stops** from the route-details import documented in the project | Source-document coverage; not a guarantee that every route still operates |
| Directional stop order and available elapsed travel times | Complete departure timetables are not included |
| Fare rules labelled for **2023** | Distance bands are unconfirmed; the over-10-km band is absent |
| A small set of matched OpenStreetMap stop coordinates | Most stop positions and route distances remain missing |
| Gujarati/Hindi names | Generated transliterations, not an official language dataset |
| An SVG transit-network map | Redrawn from a source image; map geometry and route-search data are separate |

The included fare script contains ₹5, ₹10, ₹15 and ₹20 bands through 10 km. These are historical project inputs with unverified distance bands; confirm current fares with the operator.

No live GPS feed, ticket booking or comprehensive real-time arrival data is included. Without distance or timetable records, the app cannot reliably calculate every fare or departure.

See [data provenance and import tools](docs/DEVELOPMENT.md#official-data-surat-sitilink-route-details-pdf) for the route importer, source notes and known gaps. Importing a replacement route dataset can replace records from the previous import; back up a working database before changing it.

## Repository guide

```text
SuratGo/
├── API/                         # REST endpoints and setup providers
├── Core/                        # Domain model and contracts
├── Infrastructure/
│   ├── Base/                    # Database context and repository base
│   ├── DBScript/                # Schema, seed data and SQL functions
│   │   └── import/              # Transit-data preparation tools
│   └── *Repository.cs
├── Web/
│   ├── Areas/Admin/             # Administration UI
│   ├── Views/                   # Public MVC pages
│   └── wwwroot/                # JavaScript, CSS, logos and map
├── docs/DEVELOPMENT.md          # Detailed setup and maintenance notes
├── setup.bat / setup.ps1        # Windows first-time setup
├── run.bat                      # Daily launcher
└── SuratGo.sln
```

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| API reports a missing connection string | Configure `ConnectionStrings:DBConnectionString` for the API project. |
| API rejects the JWT secret | Set `JWT:Secret` to a random value of at least 32 characters. |
| Database/function errors | Confirm PostgreSQL is running and the SQL setup order is complete. |
| Admin login fails | Check first-admin seeding logs, credentials and password rules. |
| Public pages cannot load API data | Start both projects; check ports and the API's allowed origins. |
| No departure time or fare | Check whether timetable and distance data exist for that route. |
| Browser shows a local HTTPS warning | Trust the .NET development certificate, then restart both apps. |

## Development and maintenance

For naming conventions, schema changes, imports, map editing and translation maintenance, read **[docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)**. Report reproducible problems through [Issues](https://github.com/manavdabhi/SuratGo/issues), including the page, steps and relevant error with credentials removed.



This repository is [Manav Dabhi's](https://github.com/manavdabhi) fork of [zainshaikh4105-sketch/SuratGo](https://github.com/zainshaikh4105-sketch/SuratGo). Credit belongs to the original authors and [project contributors](https://github.com/manavdabhi/SuratGo/graphs/contributors).

## Contributors

| Contributor | Contribution |
| --- | --- |
| [Manav Dabhi](https://github.com/manavdabhi) | Research and development (R&D), and product design |
| [zainshaikh4105-sketch](https://github.com/zainshaikh4105-sketch) | UI creation and API development |

## License

Except where otherwise noted, original project material is licensed under the **[Apache License 2.0](LICENSE)**. See [NOTICE](NOTICE) for contributor attribution. Third-party libraries, datasets, sample media, externally sourced models and map/transit data retain their respective licenses and terms; Apache 2.0 does not relicense those materials.
