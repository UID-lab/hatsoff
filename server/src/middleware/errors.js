export class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

/** Wrap async route handlers so rejected promises reach the error handler. */
export const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

export function notFoundApi(req, res) {
  res.status(404).json({ error: { status: 404, message: `No API route for ${req.method} ${req.originalUrl}` } });
}

// Plain-language messages for the database rules people are most likely to hit.
const FRIENDLY = {
  pages_slug_check: 'The slug may only use lowercase letters, numbers and single hyphens, e.g. "flying-training"',
  pages_slug_key: 'Another page already uses this slug',
  site_settings_key_check: 'The key may only use lowercase letters, numbers and underscores',
  site_settings_pkey: 'A setting with this key already exists',
  home_highlights_accent_color_check: 'The colour must look like #b3cb15',
  page_sections_section_type_check: 'That block type does not exist',
  page_sections_column_position_check: 'The column must be "main" or "aside"',
  contact_details_kind_check: 'The type must be address, phone, fax, email or website',
  nav_links_menu_check: 'The menu name may only use lowercase letters, numbers and underscores',
  admin_users_email_key: 'An admin user with this email already exists',
  admin_users_email_check: 'Enter a valid email address',
  page_sections_page_id_fkey: 'Choose an existing page (or other rows still use this one)',
  section_items_section_id_fkey: 'Choose an existing section (or other rows still use this one)',
  nav_links_parent_id_fkey: 'Choose an existing menu link (or other links still sit under this one)',
  chat_suggestions_label_check: 'The button text must have 1 to 40 characters',
  chat_suggestions_question_check: 'The question may have at most 200 characters',
  chat_suggestions_page_id_fkey: 'Choose an existing page',
  chat_leads_status_check: 'The status must be new, contacted or closed',
  chat_leads_notes_check: 'The notes may have at most 4000 characters',
};

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  // PostgreSQL connection problems -> 503 so clients know to retry.
  const dbDown =
    ['ECONNREFUSED', 'ENOTFOUND', 'ETIMEDOUT', '57P01', '57P03', '3D000', '28P01', '57014', '53300'].includes(err.code) ||
    /timeout exceeded when trying to connect|Connection terminated/i.test(err.message || '');
  // Data the database refused (e.g. an admin-portal edit): explain instead of a 500.
  const INVALID = {
    23505: 'That value is already used by another row',
    23503: 'This refers to something that does not exist, or other rows still depend on it',
    23502: 'A required field is empty',
    23514: 'A value is not allowed here',
    '22P02': 'A value has the wrong format',
    '22001': 'A value is too long',
  };
  if (INVALID[err.code]) {
    const message =
      FRIENDLY[err.constraint] ||
      INVALID[err.code] + (err.constraint ? ` (${err.constraint})` : err.column ? ` (${err.column})` : '');
    return res.status(400).json({ error: { status: 400, message } });
  }
  // A refusal raised on purpose by a database function (e.g. undo_change): pass the reason on.
  if (err.code === 'P0001') {
    return res.status(409).json({ error: { status: 409, message: err.message } });
  }
  const status = err.status || (dbDown ? 503 : 500);
  if (status >= 500) console.error(`[${req.method} ${req.originalUrl}]`, err);
  res.status(status).json({
    error: {
      status,
      message:
        status >= 500 && !err.expose
          ? dbDown
            ? 'The content database is unavailable. Please try again shortly.'
            : 'Something went wrong while loading content.'
          : err.message,
      ...(err.details ? { details: err.details } : {}),
    },
  });
}
