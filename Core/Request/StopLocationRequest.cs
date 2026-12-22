using System.ComponentModel.DataAnnotations;

namespace Core.Request
{
    /// <summary>A stop's map position. Both empty = remove the position.</summary>
    public class StopLocationRequest
    {
        [Range(20.8, 21.5, ErrorMessage = "Latitude must be inside Surat (between 20.8 and 21.5).")]
        public double? Latitude { get; set; }

        [Range(72.5, 73.2, ErrorMessage = "Longitude must be inside Surat (between 72.5 and 73.2).")]
        public double? Longitude { get; set; }
    }
}
