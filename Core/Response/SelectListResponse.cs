namespace Core.Response
{
    /// <summary>Id + name pair used to fill dropdowns.</summary>
    public class SelectListResponse
    {
        public int id { get; set; }
        public string name { get; set; } = string.Empty;
    }
}
