using System.ComponentModel.DataAnnotations;

namespace Core.Enumeration
{
    /// <summary>Stored as text in feedback.feedback_type.</summary>
    public enum FeedbackType
    {
        [Display(Name = "Wrong timing")] WrongTiming,
        [Display(Name = "Wrong stop")] WrongStop,
        [Display(Name = "Wrong fare")] WrongFare,
        [Display(Name = "Suggestion")] Suggestion,
        [Display(Name = "Other")] Other
    }
}
