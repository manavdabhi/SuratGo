using Api.Controllers;
using AutoMapper;
using Core.Domain;
using Core.Request;
using Infrastructure;
using Infrastructure.Base;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using System.ComponentModel.DataAnnotations;
using Route = Core.Domain.Route;

namespace Api.Provider
{
    /// <summary>What happened (or would happen) to one row. Status: added, updated, skipped or error.</summary>
    public record ImportRowResult(int Line, string Status, string Message, List<string?> Values);

    public record ImportResult(bool Saved, List<string> Columns, List<string> Ignored, int Added, int Updated, int Skipped, int Errors, List<ImportRowResult> Rows);

    /// <summary>
    /// Adds many records from a CSV or Excel file, with the same rules as the admin forms.
    /// Checking a file does the real work inside a transaction and then undoes it, so the preview is exactly what saving does.
    /// </summary>
    public class ImportService
    {
        private const string ADDED = "added", UPDATED = "updated", SKIPPED = "skipped", ERROR = "error";

        #region Columns

        private static readonly ImportColumn ACTIVE = new("Active", false, "Yes or No. Empty = Yes", "Yes", "Status", "Is Active");
        private static readonly ImportColumn SOURCE = new("Data Source", false, "Name of a data source", "Entered by admin", "Source");
        private static readonly ImportColumn ROUTE_NUMBER = new("Route Number", true, "", "11", "Route", "Route No", "Number", "Bus Number");
        private static readonly ImportColumn MODE = new("Mode", true, "BRTS or City Bus", "BRTS", "Transport Mode", "Type");
        private static readonly ImportColumn ROUTE_MODE = MODE with { Required = false, Help = "Only needed when both modes have this route number" };

        private static readonly Dictionary<string, ImportColumn[]> COLUMNS = new()
        {
            ["transport-mode"] = new[]
            {
                new ImportColumn("Name", true, "", "Metro", "Transport Mode", "Mode"),
                new ImportColumn("Gujarati Name", false, "", "મેટ્રો", "Name Gu"),
                ACTIVE
            },
            ["stop"] = new[]
            {
                new ImportColumn("Name", true, "", "UDHNA DARWAJA", "Stop", "Stop Name"),
                new ImportColumn("Gujarati Name", false, "", "ઉધના દરવાજા", "Name Gu"),
                new ImportColumn("Hindi Name", false, "", "उधना दरवाजा", "Name Hi"),
                new ImportColumn("Code", false, "", "UD01", "Stop Code"),
                new ImportColumn("Modes", false, "Separate two with a comma", "BRTS, City Bus", "Mode", "Transport Mode"),
                new ImportColumn("Latitude", false, "Give both or neither", "21.1885", "Lat"),
                new ImportColumn("Longitude", false, "", "72.8262", "Lng", "Lon", "Long"),
                new ImportColumn("Area", false, "Name of an area", ""),
                SOURCE, ACTIVE
            },
            ["route"] = new[]
            {
                ROUTE_NUMBER, MODE,
                new ImportColumn("Name", false, "", "UDHNA DARWAJA - SACHIN GIDC", "Route Name"),
                new ImportColumn("Gujarati Name", false, "", "ઉધના દરવાજા - સચિન", "Name Gu"),
                new ImportColumn("Hindi Name", false, "", "उधना दरवाजा - सचिन", "Name Hi"),
                new ImportColumn("Circular", false, "Yes if it ends where it starts", "No", "Is Circular"),
                new ImportColumn("Operator", false, "Empty = the only operator", "Surat Sitilink Ltd"),
                SOURCE, ACTIVE
            },
            ["route-stop"] = new[]
            {
                ROUTE_NUMBER, ROUTE_MODE,
                new ImportColumn("Direction", true, "1 = outbound, 2 = return", "1", "Dir"),
                new ImportColumn("Order", false, "Empty = the order of the rows", "1", "Sequence", "Stop Sequence", "Sr No", "Stop No"),
                new ImportColumn("Stop", true, "Name or code of a stop in the Stops page", "UDHNA DARWAJA", "Stop Name", "Stop Code"),
                new ImportColumn("Km", false, "From the first stop", "0", "Km From Start", "Distance", "Distance Km"),
                new ImportColumn("Minutes", false, "From the first stop", "0", "Minutes From Start", "Min", "Time")
            },
            ["timetable"] = new[]
            {
                ROUTE_NUMBER, ROUTE_MODE,
                new ImportColumn("Day", true, "Weekday, Saturday or Sunday and Holiday", "Weekday", "Day Type"),
                new ImportColumn("Direction", true, "1, 2 or Both", "Both", "Dir"),
                new ImportColumn("From", true, "24-hour time", "06:00", "From Time", "Start", "Start Time"),
                new ImportColumn("To", true, "24-hour time", "22:00", "To Time", "End", "End Time"),
                new ImportColumn("Every Minutes", true, "Gap between two buses", "15", "Bus Every", "Every", "Headway", "Frequency", "Minutes")
            },
            ["fare"] = new[]
            {
                MODE,
                new ImportColumn("Route Number", false, "Empty = all routes of the mode", "", "Route", "Route No"),
                new ImportColumn("From Km", true, "", "0"),
                new ImportColumn("To Km", true, "", "2", "Up To Km", "Upto Km"),
                new ImportColumn("Fare", true, "In rupees", "5", "Fare Amount", "Amount", "Price"),
                new ImportColumn("Effective From", true, "Day first", "01-01-2027", "From Date"),
                new ImportColumn("Effective To", false, "Empty = no end date", "", "To Date"),
                SOURCE
            },
            ["notice"] = new[]
            {
                new ImportColumn("Title", true, "", "Route 11 diverted"),
                new ImportColumn("Message", true, "", "Buses go by Ring Road.", "Details", "Description"),
                new ImportColumn("Type", true, "Diversion, Delay, Cancellation or General", "Diversion", "Notice Type"),
                new ImportColumn("Starts", true, "Day first, time optional", "25-12-2026 09:00", "Start", "Starts At", "Start Date"),
                new ImportColumn("Ends", false, "Empty = until you turn it off", "26-12-2026 18:00", "End", "Ends At", "End Date"),
                new ImportColumn("Route Number", false, "", "11", "Route", "Route No"),
                ROUTE_MODE,
                new ImportColumn("Stop", false, "Name or code", "", "Stop Name"),
                ACTIVE
            }
        };

        public static ImportColumn[]? ColumnsOf(string type) => COLUMNS.GetValueOrDefault(type);

        #endregion Columns

        private readonly DBContext dbContext;
        private readonly IMapper mapper;
        private readonly string userName;
        private readonly string? userId;
        private readonly DateTime now;

        // Loaded once per file. New stops are added as they are imported.
        private List<TransportMode> modes = new();
        private List<Operator> operators = new();
        private List<DataSource> sources = new();
        private List<DayType> dayTypes = new();
        private List<Area> areas = new();
        private List<Route> routes = new();
        private List<StopName> stops = new();
        private readonly Dictionary<string, int> seen = new();   // record -> the file row that has it
        private bool updateExisting;

        private record StopName(int Id, string Name, string? Code)
        {
            public string Key { get; } = ImportFile.Key(Name);
        }

        private record Outcome(string Status, string Message = "");

        public ImportService(DBContext dbContext, IMapper mapper, string userName, string? userId, DateTime now)
        {
            this.dbContext = dbContext;
            this.mapper = mapper;
            this.userName = userName;
            this.userId = userId;
            this.now = now;
        }

        /// <summary>Checks a file, and saves it when asked to.</summary>
        /// <param name="type">A key of COLUMNS</param>
        /// <param name="stream">The file</param>
        /// <param name="fileName">Used for its extension</param>
        /// <param name="update">True = change records that already exist; false = leave them as they are</param>
        /// <param name="save">False = only check the file</param>
        public async Task<ImportResult> Run(string type, Stream stream, string fileName, bool update, bool save)
        {
            ImportFile file = ImportFile.Read(stream, fileName, COLUMNS[type]);
            updateExisting = update;
            await LoadLists();

            Dictionary<int, Outcome> outcomes = new();
            await using IDbContextTransaction transaction = await dbContext.Database.BeginTransactionAsync();

            if (type == "route-stop")
                await RouteStops(file.Rows, outcomes, transaction);
            else
            {
                Func<ImportRow, Task<Outcome>> import = type switch
                {
                    "transport-mode" => Mode,
                    "stop" => Stop,
                    "route" => RouteDetails,
                    "timetable" => Timetable,
                    "fare" => Fare,
                    _ => Notice
                };
                foreach (ImportRow row in file.Rows)
                    outcomes[row.Line] = await Try(() => import(row), transaction);
            }

            if (save) await transaction.CommitAsync();
            else await transaction.RollbackAsync();

            int Count(string status) => outcomes.Values.Count(o => o.Status == status);
            return new ImportResult(save, file.Columns.Select(c => c.Name).ToList(), file.Ignored,
                Count(ADDED), Count(UPDATED), Count(SKIPPED), Count(ERROR),
                file.Rows.Select(r => new ImportRowResult(r.Line, outcomes[r.Line].Status, outcomes[r.Line].Message, file.Columns.Select(c => r.Text(c.Name)).ToList())).ToList());
        }

        /// <summary>Runs one record. When it fails, only that record is undone.</summary>
        private async Task<Outcome> Try(Func<Task<Outcome>> work, IDbContextTransaction transaction)
        {
            const string BEFORE = "before_record";
            await transaction.CreateSavepointAsync(BEFORE);
            try
            {
                Outcome outcome = await work();
                await transaction.ReleaseSavepointAsync(BEFORE);
                return outcome;
            }
            catch (Exception ex) when (ex is ImportException or DbUpdateException)
            {
                await transaction.RollbackToSavepointAsync(BEFORE);
                return new Outcome(ERROR, ex is ImportException ? ex.Message : "Could not be saved: " + (ex.InnerException ?? ex).Message);
            }
            finally
            {
                dbContext.ChangeTracker.Clear();
            }
        }

        private async Task LoadLists()
        {
            modes = await dbContext.TransportModes.AsNoTracking().ToListAsync();
            operators = await dbContext.Operators.AsNoTracking().ToListAsync();
            sources = await dbContext.DataSources.AsNoTracking().ToListAsync();
            dayTypes = await dbContext.DayTypes.AsNoTracking().ToListAsync();
            areas = await dbContext.Areas.AsNoTracking().ToListAsync();
            routes = await dbContext.Routes.AsNoTracking().ToListAsync();
            stops = await dbContext.Stops.AsNoTracking().Select(s => new StopName(s.Id, s.Name, s.Stop_code)).ToListAsync();
        }

        #region One record of each type

        private async Task<Outcome> Mode(ImportRow row)
        {
            string name = row.Need("Name");
            OnlyOnce(ImportFile.Key(name), row, "This transport mode");

            int id = modes.FirstOrDefault(m => ImportFile.Key(m.Name) == ImportFile.Key(name))?.Id ?? 0;
            TransportMode? old = id == 0 ? null : await dbContext.TransportModes.FirstAsync(m => m.Id == id);
            if (old != null && !updateExisting) return Exists;

            TransportModeRequest request = new()
            {
                Id = old?.Id,
                Name = old?.Name ?? name,
                Name_gu = row.LocalName("Gujarati Name") ?? old?.Name_gu,
                Is_active = row.YesNo("Active") ?? old?.Is_active ?? true
            };
            Check(request);
            TransportMode mode = mapper.Map(request, old ?? new TransportMode());
            mode.Modified_by = userName;
            mode.Modified_date = now;
            if (old == null) dbContext.TransportModes.Add(mode);
            await dbContext.SaveChangesAsync();
            return Done(old != null);
        }

        private async Task<Outcome> Stop(ImportRow row)
        {
            string name = row.Need("Name");
            string? code = row.Text("Code")?.ToUpperInvariant();
            List<StopName> same = SameName(name);
            if (same.Count > 1 && code != null) same = same.Where(s => s.Code == code).ToList();
            if (same.Count > 1) throw new ImportException($"{same.Count} stops already have this name. Add the code to say which one.");
            OnlyOnce(ImportFile.Key(name) + "|" + (same.Count == 0 ? code : same[0].Id), row, "This stop");

            using StopRepository repoStop = new(dbContext);
            Stop? old = same.Count == 0 ? null : await repoStop.SelectOne(same[0].Id);
            if (old != null && !updateExisting)
                return old.Name == name ? Exists : new Outcome(SKIPPED, $"Already there as {old.Name}.");

            decimal? lat = row.Number("Latitude"), lng = row.Number("Longitude");
            if (lat.HasValue != lng.HasValue) throw new ImportException("Give both latitude and longitude, or neither.");

            StopRequest request = new()
            {
                Id = old?.Id,
                Name = old?.Name ?? name,
                Name_gu = row.LocalName("Gujarati Name") ?? old?.Name_gu,
                Name_hi = row.LocalName("Hindi Name") ?? old?.Name_hi,
                Stop_code = code ?? old?.Stop_code,
                Area_id = Find(areas, a => a.Name, row.Name("Area"), "area")?.Id ?? old?.Area_id,
                Latitude = lat.HasValue ? (double)Math.Round(lat.Value, 6) : old?.Latitude,
                Longitude = lng.HasValue ? (double)Math.Round(lng.Value, 6) : old?.Longitude,
                Osm_id = old?.Osm_id,
                Data_source_id = Source(row) ?? old?.Data_source_id,
                Is_active = row.YesNo("Active") ?? old?.Is_active ?? true,
                Transport_mode_ids = row.Name("Modes") is string list
                    ? list.Split(',', ';', '/', '|', '+', '&').Where(m => m.Trim().Length > 0).Select(m => FindMode(m).Id).Distinct().ToList()
                    : old == null ? new() : await repoStop.SelectModeIds(old.Id)
            };
            Check(request);

            double? oldLat = old?.Latitude, oldLng = old?.Longitude;
            Stop stop = mapper.Map(request, old ?? new Stop());
            StopController.Clean(stop);
            if (stop.Latitude != oldLat || stop.Longitude != oldLng) stop.Location_source = stop.Latitude.HasValue ? "Admin" : null;
            stop.Modified_by = userName;
            stop.Modified_date = now;

            if (old != null) await repoStop.Update(stop, request.Transport_mode_ids);
            else
            {
                await repoStop.Insert(stop, request.Transport_mode_ids);
                stops.Add(new StopName(stop.Id, stop.Name, stop.Stop_code));
                seen.TryAdd(ImportFile.Key(name) + "|" + stop.Id, row.Line);
            }
            return Done(old != null);
        }

        private async Task<Outcome> RouteDetails(ImportRow row)
        {
            string number = row.Need("Route Number").ToUpperInvariant();
            TransportMode mode = FindMode(row.Need("Mode"));
            OnlyOnce(mode.Id + "|" + number, row, "This route");

            using RouteRepository repoRoute = new(dbContext);
            int id = routes.FirstOrDefault(r => r.Route_number == number && r.Transport_mode_id == mode.Id)?.Id ?? 0;
            Route? old = id == 0 ? null : await repoRoute.SelectOne(id);
            if (old != null && !updateExisting) return Exists;

            int? operatorId = Find(operators, o => o.Name, row.Name("Operator"), "operator")?.Id ?? old?.Operator_id;
            if (operatorId == null)
            {
                List<Operator> active = operators.Where(o => o.Is_active).ToList();
                if (active.Count != 1) throw new ImportException("Operator is empty.");
                operatorId = active[0].Id;
            }

            RouteRequest request = new()
            {
                Id = old?.Id,
                Route_number = number,
                Name = row.Name("Name") ?? old?.Name,
                Name_gu = row.LocalName("Gujarati Name") ?? old?.Name_gu,
                Name_hi = row.LocalName("Hindi Name") ?? old?.Name_hi,
                Transport_mode_id = mode.Id,
                Operator_id = operatorId.Value,
                Is_circular = row.YesNo("Circular") ?? old?.Is_circular ?? false,
                Data_source_id = Source(row) ?? old?.Data_source_id,
                Is_active = row.YesNo("Active") ?? old?.Is_active ?? true
            };
            Check(request);
            Route route = mapper.Map(request, old ?? new Route());
            RouteController.Clean(route);
            route.Modified_by = userName;
            route.Modified_date = now;
            if (old == null) await repoRoute.Insert(route); else await repoRoute.Update(route);
            return Done(old != null);
        }

        /// <summary>All rows of one route and direction are one stop list: it is saved whole or not at all.</summary>
        private async Task RouteStops(List<ImportRow> rows, Dictionary<int, Outcome> outcomes, IDbContextTransaction transaction)
        {
            List<(ImportRow Row, Route Route, short Direction, int? Order, RouteStopItem? Item)> read = new();
            foreach (ImportRow row in rows)
            {
                Route? route = null;
                short direction = 0;
                try
                {
                    route = FindRoute(row);
                    direction = Direction(row, allowBoth: false)[0];
                    RouteStopItem item = new()
                    {
                        Stop_id = FindStop(row.Need("Stop")).Id,
                        Distance_from_start_km = row.Number("Km"),
                        Minutes_from_start = row.Whole("Minutes")
                    };
                    Check(item);
                    read.Add((row, route, direction, row.Whole("Order"), item));
                }
                catch (ImportException ex)
                {
                    outcomes[row.Line] = new Outcome(ERROR, ex.Message);
                    if (route != null && direction != 0) read.Add((row, route, direction, null, null));
                }
            }

            foreach (var group in read.GroupBy(r => (r.Route.Id, r.Direction)))
            {
                var list = group.ToList();
                var bad = list.FirstOrDefault(r => r.Item == null);
                Outcome outcome = bad.Row != null
                    ? new Outcome(ERROR, $"Not added, because row {bad.Row.Line} of the same route has a problem.")
                    : await Try(async () =>
                    {
                        if (list.Any(r => r.Order.HasValue))
                        {
                            var missing = list.FirstOrDefault(r => !r.Order.HasValue);
                            if (missing.Row != null) throw new ImportException($"Order is empty in row {missing.Row.Line}.");
                            var twice = list.GroupBy(r => r.Order).FirstOrDefault(g => g.Count() > 1);
                            if (twice != null) throw new ImportException($"Order {twice.Key} is used twice for this route and direction.");
                            list = list.OrderBy(r => r.Order).ToList();
                        }

                        RouteStopsRequest request = new() { Direction = group.Key.Direction, Stops = list.Select(r => r.Item!).ToList() };
                        Check(request);
                        string? invalid = RouteController.ValidateStops(request.Stops);
                        if (invalid != null) throw new ImportException(invalid);

                        bool exists = await dbContext.RouteStops.AnyAsync(x => x.Route_id == group.Key.Id && x.Direction == group.Key.Direction);
                        if (exists && !updateExisting) return new Outcome(SKIPPED, "This route already has stops in this direction.");

                        using RouteRepository repoRoute = new(dbContext);
                        await repoRoute.ReplaceStops((await repoRoute.SelectOne(group.Key.Id))!, request, userName);
                        return exists ? new Outcome(UPDATED, "Replaces the old stop list.") : new Outcome(ADDED);
                    }, transaction);

                foreach (var item in list) outcomes.TryAdd(item.Row.Line, outcome);
            }
        }

        private async Task<Outcome> Timetable(ImportRow row)
        {
            Route route = FindRoute(row);
            short day = FindDay(row.Need("Day")).Id;
            string start = NeedTime(row, "From"), end = NeedTime(row, "To");
            int every = row.Whole("Every Minutes") ?? throw new ImportException("Every Minutes is empty.");
            if (every is < 1 or > 240) throw new ImportException("Every Minutes must be between 1 and 240.");
            if (string.CompareOrdinal(end, start) <= 0) throw new ImportException("To time must be later than From time.");
            TimeOnly from = TimeOnly.ParseExact(start, "HH:mm"), to = TimeOnly.ParseExact(end, "HH:mm");

            using RouteFrequencyRepository repoFrequency = new(dbContext);
            int added = 0, updated = 0;
            foreach (short direction in Direction(row, allowBoth: true))
            {
                OnlyOnce($"{route.Id}|{day}|{direction}|{start}|{end}", row, "This timetable row");
                RouteFrequency? old = await dbContext.RouteFrequencies.FirstOrDefaultAsync(x => x.Route_id == route.Id && x.Day_type_id == day
                    && x.Direction == direction && x.Window_start == from && x.Window_end == to);
                if (old != null && !updateExisting) continue;

                RouteFrequencyRequest request = new() { Id = old?.Id, Route_id = route.Id, Day_type_id = day, Direction = direction, Window_start = start, Window_end = end, Headway_minutes = (short)every };
                Check(request);
                RouteFrequency entry = mapper.Map(request, old ?? new RouteFrequency());
                entry.Modified_by = userName;
                entry.Modified_date = now;
                if (await repoFrequency.Overlaps(entry))
                    throw new ImportException($"Direction {direction} already has other times on this day that overlap {start} - {end}.");
                if (old == null) { dbContext.RouteFrequencies.Add(entry); added++; } else updated++;
                await dbContext.SaveChangesAsync();
            }
            return added > 0 ? new Outcome(ADDED) : updated > 0 ? new Outcome(UPDATED) : Exists;
        }

        private async Task<Outcome> Fare(ImportRow row)
        {
            TransportMode mode = FindMode(row.Need("Mode"));
            int? routeId = row.Text("Route Number") == null ? null : FindRoute(row).Id;
            FareRuleRequest request = new()
            {
                Transport_mode_id = mode.Id,
                Route_id = routeId,
                From_km = Need(row.Number("From Km"), "From Km"),
                To_km = Need(row.Number("To Km"), "To Km"),
                Fare_amount = Need(row.Number("Fare"), "Fare"),
                Effective_from = row.Date("Effective From") ?? throw new ImportException("Effective From is empty."),
                Effective_to = row.Date("Effective To"),
                Data_source_id = Source(row)
            };
            Check(request);
            if (request.To_km <= request.From_km) throw new ImportException("To Km must be more than From Km.");
            if (request.Effective_to < request.Effective_from) throw new ImportException("Effective To cannot be before Effective From.");
            OnlyOnce($"{mode.Id}|{routeId}|{request.From_km:0.00}|{request.To_km:0.00}|{request.Effective_from:yyyyMMdd}", row, "This fare slab");

            FareRule? old = await dbContext.FareRules.FirstOrDefaultAsync(x => x.Transport_mode_id == mode.Id && x.Route_id == routeId
                && x.From_km == request.From_km && x.To_km == request.To_km && x.Effective_from == request.Effective_from);
            if (old != null && !updateExisting) return Exists;
            request.Effective_to ??= old?.Effective_to;
            request.Data_source_id ??= old?.Data_source_id;

            FareRule rule = mapper.Map(request, old ?? new FareRule());
            rule.Modified_by = userName;
            rule.Modified_date = now;
            using FareRuleRepository repoFare = new(dbContext);
            if (await repoFare.Overlaps(rule)) throw new ImportException("Another fare slab already covers part of this km range on these dates.");
            if (old == null) dbContext.FareRules.Add(rule);
            await dbContext.SaveChangesAsync();
            return Done(old != null);
        }

        private async Task<Outcome> Notice(ImportRow row)
        {
            string title = row.Need("Title");
            DateTime starts = row.DateAndTime("Starts") ?? throw new ImportException("Starts is empty.");
            OnlyOnce($"{title.ToLowerInvariant()}|{starts:yyyyMMddHHmm}", row, "This notice");

            string type = row.Need("Type");
            type = Enum.GetNames<Core.Enumeration.NoticeType>().FirstOrDefault(n => ImportFile.Key(n) == ImportFile.Key(type))
                ?? throw new ImportException($"Type \"{type}\" must be Diversion, Delay, Cancellation or General.");

            Notice? old = await dbContext.Notices.FirstOrDefaultAsync(x => x.Title.ToLower() == title.ToLower() && x.Starts_at == starts);
            if (old != null && !updateExisting) return Exists;

            NoticeRequest request = new()
            {
                Id = old?.Id,
                Title = title,
                Message = row.Text("Message") ?? throw new ImportException("Message is empty."),
                Notice_type = type,
                Route_id = row.Text("Route Number") == null ? old?.Route_id : FindRoute(row).Id,
                Stop_id = row.Name("Stop") is string stop ? FindStop(stop).Id : old?.Stop_id,
                Starts_at = starts,
                Ends_at = row.DateAndTime("Ends") ?? old?.Ends_at,
                Is_active = row.YesNo("Active") ?? old?.Is_active ?? true
            };
            Check(request);
            if (request.Ends_at <= request.Starts_at) throw new ImportException("Ends must be after Starts.");

            Notice notice = mapper.Map(request, old ?? new Notice());
            notice.Modified_by = userName;
            notice.Modified_date = now;
            if (old == null)
            {
                notice.Created_by_user_id = userId;
                dbContext.Notices.Add(notice);
            }
            await dbContext.SaveChangesAsync();
            return Done(old != null);
        }

        #endregion One record of each type

        #region Helpers

        private static Outcome Exists => new(SKIPPED, "Already there.");
        private static Outcome Done(bool updated) => new(updated ? UPDATED : ADDED);
        private static decimal Need(decimal? value, string column) => value ?? throw new ImportException($"{column} is empty.");
        private static string NeedTime(ImportRow row, string column) => row.Time(column) ?? throw new ImportException($"{column} is empty.");

        /// <summary>The same rules as the admin forms (the attributes on the request classes).</summary>
        private static void Check(object request)
        {
            List<ValidationResult> problems = new();
            if (!Validator.TryValidateObject(request, new ValidationContext(request), problems, true))
                throw new ImportException(string.Join(" ", problems.Select(p => p.ErrorMessage)));
        }

        private void OnlyOnce(string record, ImportRow row, string what)
        {
            if (!seen.TryAdd(record, row.Line)) throw new ImportException($"{what} is already in row {seen[record]} of the file.");
        }

        private static T? Find<T>(List<T> list, Func<T, string> name, string? wanted, string what) where T : class
        {
            if (wanted == null) return null;
            return list.FirstOrDefault(x => ImportFile.Key(name(x)) == ImportFile.Key(wanted))
                ?? throw new ImportException(list.Count is > 0 and <= 6
                    ? $"There is no {what} \"{wanted}\". Use: {string.Join(", ", list.Select(name))}."
                    : $"There is no {what} \"{wanted}\".");
        }

        private TransportMode FindMode(string name) => Find(modes, m => m.Name, name, "transport mode")!;

        /// <summary>"Sunday" or "Holiday" also mean "Sunday and Holiday", and "Weekdays" means "Weekday".</summary>
        private DayType FindDay(string text)
        {
            string key = ImportFile.Key(text).TrimEnd('s');
            List<DayType> found = key.Length < 6 ? new() : dayTypes.Where(d => ImportFile.Key(d.Name).Contains(key)).ToList();
            return found.Count == 1 ? found[0] : Find(dayTypes, d => d.Name, text, "day")!;
        }

        private int? Source(ImportRow row) => Find(sources, s => s.Name, row.Name("Data Source"), "data source")?.Id;

        private Route FindRoute(ImportRow row)
        {
            string number = row.Need("Route Number").ToUpperInvariant();
            short? modeId = row.Name("Mode") is string mode ? FindMode(mode).Id : null;
            List<Route> found = routes.Where(r => r.Route_number == number && (modeId == null || r.Transport_mode_id == modeId)).ToList();
            return found.Count switch
            {
                0 => throw new ImportException($"There is no route {number}. Add it in Routes first."),
                1 => found[0],
                _ => throw new ImportException($"Route {number} is in more than one mode. Fill in the Mode column.")
            };
        }

        /// <summary>Same name, ignoring capitals; when there is none, also ignoring dots, dashes and spaces.</summary>
        private List<StopName> SameName(string name)
        {
            List<StopName> found = stops.Where(s => string.Equals(s.Name, name, StringComparison.OrdinalIgnoreCase)).ToList();
            string key = ImportFile.Key(name);
            return found.Count > 0 ? found : stops.Where(s => s.Key == key && key.Length > 0).ToList();
        }

        private StopName FindStop(string text)
        {
            List<StopName> found = SameName(text);
            if (found.Count == 0) found = stops.Where(s => string.Equals(s.Code, text, StringComparison.OrdinalIgnoreCase)).ToList();
            return found.Count switch
            {
                0 => throw new ImportException($"There is no stop \"{text}\". Add it in Stops first, or correct the spelling."),
                1 => found[0],
                _ => throw new ImportException($"{found.Count} stops match \"{text}\". Use the stop's code instead.")
            };
        }

        private static short[] Direction(ImportRow row, bool allowBoth)
        {
            string text = row.Need("Direction");
            return ImportFile.Key(text) switch
            {
                "1" or "outbound" or "out" or "up" => new short[] { 1 },
                "2" or "return" or "inbound" or "down" => new short[] { 2 },
                "both" or "12" when allowBoth => new short[] { 1, 2 },
                _ => throw new ImportException($"Direction \"{text}\" must be 1 (outbound){(allowBoth ? "," : " or")} 2 (return){(allowBoth ? " or Both" : "")}.")
            };
        }

        #endregion Helpers
    }
}
