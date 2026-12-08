// ---- API errors (mirror backend API_ERROR_MESSAGES) ----
const bundle = {
  AUTH_REQUIRED: 'Authentication required',
  TOKEN_INVALID: 'Invalid or expired token',
  INVALID_CREDENTIALS: 'Invalid credentials',
  EMAIL_REQUIRED: 'A valid email address is required',
  NAME_LENGTH: 'Name must be 1-100 characters',
  PASSWORD_MIN: 'Password must be at least 8 characters',
  EMAIL_REGISTERED: 'Email already registered',
  PASSWORD_INCORRECT: 'Current password is incorrect',
  USER_NOT_FOUND_OR_INACTIVE: 'User not found or inactive',
  NOT_AUTHENTICATED: 'Not authenticated',
  OWN_TICKETS_ONLY: 'You may only view your own tickets',
  NO_INTERNAL_NOTES: 'Cannot post internal notes',
  EDIT_OWN_COMMENTS_ONLY: 'You can only edit your own comments',
  CANNOT_DELETE_COMMENTS: 'Cannot delete comments',
  EMAIL_INVALID: 'A valid email address is required',
  FULLNAME_REQUIRED: 'Full name is required',
  USERNAME_TAKEN: 'Username already taken',
  GENERIC_ERROR: 'Request failed',
};

export default bundle;
