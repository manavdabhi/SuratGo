using System.ComponentModel.DataAnnotations;
using System.Reflection;

namespace Core
{
    public static class Utility
    {
        public static string GetEnumDisplayName(Enum value)
        {
            DisplayAttribute? attribute = value.GetType().GetField(value.ToString())?.GetCustomAttribute<DisplayAttribute>();
            return attribute?.Name ?? value.ToString();
        }

        private static readonly TimeZoneInfo IndiaTimeZone = FindIndiaTimeZone();

        private static TimeZoneInfo FindIndiaTimeZone()
        {
            try { return TimeZoneInfo.FindSystemTimeZoneById("Asia/Kolkata"); }
            catch (TimeZoneNotFoundException) { return TimeZoneInfo.FindSystemTimeZoneById("India Standard Time"); }
        }

        /// <summary>Current date and time in Surat (India Standard Time), whatever the server's time zone is.</summary>
        public static DateTime IndiaNow() => TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, IndiaTimeZone);
    }
}
