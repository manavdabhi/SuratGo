using System.ComponentModel.DataAnnotations;

namespace Core.Enumeration
{
    public enum Direction : short
    {
        [Display(Name = "Outbound")] Outbound = 1,
        [Display(Name = "Return")] Return = 2
    }
}
