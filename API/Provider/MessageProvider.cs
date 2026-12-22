namespace Api.Provider
{
    /// <summary>All user-facing API messages in one place. {0} is the entity name.</summary>
    internal static class MessageProvider
    {
        public static readonly string INSERT_FAILED = "Failed to add '{0}'.";
        public static readonly string UPDATE_FAILED = "Failed to update '{0}'.";
        public static readonly string DELETE_SUCCESS = "'{0}' deleted successfully.";
        public static readonly string NOT_FOUND = "'{0}' does not exist.";
        public static readonly string ALREADY_EXISTS = "{0} already exists.";
        public static readonly string CHILD_FOUND = "You can not delete this record because other records use it. Deactivate it instead.";
        public static readonly string SOMETHING_WRONG = "Something went wrong, please try again.";

        #region Authentication

        public static readonly string INVALID_CREDENTIALS = "Invalid email or password.";
        public static readonly string USER_INACTIVE = "Your account is inactive. Please contact the admin.";
        public static readonly string USER_UNAUTHORIZED = "You are not authorized to access this feature.";
        public static readonly string EMAIL_ALREADY_REGISTERED = "This email is already registered.";
        public static readonly string REGISTER_SUCCESS = "Registration successful. You can log in now.";
        public static readonly string REFRESH_TOKEN_INVALID = "Invalid or expired refresh token.";
        public static readonly string TOKEN_REVOKED = "Logged out successfully.";

        #endregion Authentication
    }
}
