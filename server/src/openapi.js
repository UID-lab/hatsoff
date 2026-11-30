// OpenAPI 3.1 description of the HATSOFF API, served at /api/openapi.json and shown
// by Swagger UI at /api/docs. Keep it in step with routes/api.js, chat/routes.js, admin/routes.js and admin/chatLeads.js
// (test/openapi.test.js checks that the documented endpoints exist and the file is valid).

const str = { type: 'string' };
const nstr = { type: ['string', 'null'] };
const int = { type: 'integer' };
const bool = { type: 'boolean' };
const ref = (name) => ({ $ref: `#/components/schemas/${name}` });
const arrayOf = (schema) => ({ type: 'array', items: schema });
const json = (schema, description = 'OK') => ({ description, content: { 'application/json': { schema } } });
const body = (schema, required = true) => ({ required, content: { 'application/json': { schema } } });
const err = (description) => json(ref('Error'), description);

const E400 = err('Invalid input (details lists each problem)');
const E401 = err('Not logged in, or the session has ended');
const E403 = err('Missing X-Hatsoff-Admin header, or not allowed for your role');
const E404 = err('Not found');
const E409 = err('Refused by the database, e.g. an undo that would overwrite newer work');

// Admin endpoints accept either the browser session (the JWT in the hatsoff_admin cookie,
// plus the X-Hatsoff-Admin header for changes) or a JWT sent as "Authorization: Bearer".
const session = [{ adminSession: [] }, { bearerAuth: [] }];
const sessionWrite = [{ adminSession: [], adminHeader: [] }, { bearerAuth: [] }];
const E429 = err('Too many attempts: wait 15 minutes');

const tableParam = {
  name: 'table',
  in: 'path',
  required: true,
  schema: {
    type: 'string',
    enum: ['pages', 'page_sections', 'section_items', 'home_highlights', 'nav_links', 'site_settings', 'contact_details', 'news_items',
      'chat_suggestions'],
  },
};
const idParam = (description) => ({ name: 'id', in: 'path', required: true, description, schema: str });

export const openapi = {
  openapi: '3.1.0',
  info: {
    title: 'HATSOFF Helicopter Training — website API',
    version: '1.0.0',
    description: [
      'All website content comes from PostgreSQL through this API.',
      '',
      '**Public content** endpoints are read-only and need no login.',
      '',
      '**Chat** endpoints serve the chat assistant on the website: a visitor leaves an email address and phone number (`POST /chat/leads`), gets a chat token, and asks questions with it (`POST /chat/ask`). Answers come from the website content only.',
      '',
      '**Admin** endpoints power the admin portal at `/admin`. Logging in gives a **JSON Web Token** (JWT, HS256, valid 12 hours). Two ways to use one here:',
      '',
      '- **Bearer token** (easiest): run `POST /admin/token` with your email and password, copy `access_token`, click **Authorize** and paste it under `bearerAuth`.',
      '- **Browser session**: log in at `/admin` in this browser (or run `POST /admin/login`); the token is kept in an HttpOnly cookie. Click **Authorize** and enter `1` for `adminHeader`: changes made with the cookie must send `X-Hatsoff-Admin: 1`.',
      '',
      'Logging out, changing your password, or an admin changing your role or deactivating you ends all your tokens at once.',
      '',
      'Changes made through the admin API are recorded in the change history under the logged-in user and can be undone.',
    ].join('\n'),
  },
  servers: [{ url: '/api' }],
  tags: [
    { name: 'Public content', description: 'Read-only content used by the website' },
    { name: 'Chat', description: 'The chat assistant on the website (no login; questions need a chat token)' },
    { name: 'Admin: session', description: 'Log in, log out, your account' },
    { name: 'Admin: content', description: 'Read and change rows in the content tables' },
    { name: 'Admin: history', description: 'Change history and undo' },
    { name: 'Admin: media', description: 'Images, PDFs and videos' },
    { name: 'Admin: chat', description: 'Visitors who left their details in the chat, and their questions' },
    { name: 'Admin: users', description: 'Admin portal accounts (admin role only)' },
  ],
  paths: {
    // ------------------------------------------------------------------ public
    '/health': {
      get: {
        tags: ['Public content'],
        summary: 'Server and database status',
        responses: { 200: json(ref('Health')), 503: err('The database is unavailable') },
      },
    },
    '/site': {
      get: {
        tags: ['Public content'],
        summary: 'Everything the site shell needs: settings, menus, contact details, news',
        responses: { 200: json(ref('Site')) },
      },
    },
    '/settings': { get: { tags: ['Public content'], summary: 'Site settings as key → value', responses: { 200: json(ref('Settings')) } } },
    '/navigation': {
      get: {
        tags: ['Public content'],
        summary: 'All menus, as trees keyed by menu name',
        responses: { 200: json({ type: 'object', additionalProperties: arrayOf(ref('NavLink')) }) },
      },
    },
    '/contact': { get: { tags: ['Public content'], summary: 'Contact details', responses: { 200: json(arrayOf(ref('ContactDetail'))) } } },
    '/news': { get: { tags: ['Public content'], summary: 'Press / news links', responses: { 200: json(arrayOf(ref('NewsItem'))) } } },
    '/home': {
      get: {
        tags: ['Public content'],
        summary: 'The home page with its sections and the training cards',
        responses: { 200: json(ref('HomePage')), 404: E404 },
      },
    },
    '/pages': { get: { tags: ['Public content'], summary: 'All visible pages', responses: { 200: json(arrayOf(ref('PageSummary'))) } } },
    '/pages/{slug}': {
      get: {
        tags: ['Public content'],
        summary: 'One page with its sections and their items',
        parameters: [
          { name: 'slug', in: 'path', required: true, example: 'facilities', schema: { type: 'string', pattern: '^[a-z0-9]+(-[a-z0-9]+)*$' } },
        ],
        responses: { 200: json(ref('Page')), 400: E400, 404: E404 },
      },
    },

    // ------------------------------------------------------------------ chat assistant
    '/chat/suggestions': {
      get: {
        tags: ['Chat'],
        summary: 'The buttons offered after "How can I help you?"',
        responses: { 200: json({ type: 'object', properties: { suggestions: arrayOf(ref('ChatSuggestion')) } }), 404: err('The chat is switched off (site setting chat_enabled)') },
      },
    },
    '/chat/leads': {
      post: {
        tags: ['Chat'],
        summary: "A visitor's email address and phone number → a chat token",
        description:
          'One row per email address: the same email again updates the phone number and returns a token for the same visitor. ' +
          'A new visitor is emailed to CHAT_NOTIFY_EMAIL, if set. At most 10 per hour per IP address.',
        requestBody: body(ref('ChatLeadRequest')),
        responses: {
          200: json(ref('ChatLeadResponse'), 'A returning visitor'),
          201: json(ref('ChatLeadResponse'), 'A new visitor'),
          400: E400,
          404: err('The chat is switched off'),
          429: err('Too many attempts'),
        },
      },
    },
    '/chat/ask': {
      post: {
        tags: ['Chat'],
        summary: 'Ask a question; the answer comes from the website content',
        description: 'Every question is stored with how it was answered, for the team (admin portal → Chat enquiries). At most 60 per 10 minutes per IP address.',
        requestBody: body(ref('ChatQuestion')),
        responses: { 200: json(ref('ChatAnswer')), 400: E400, 401: err('No valid chat token: ask for the email and phone again'), 429: err('Too many questions') },
      },
    },

    // ------------------------------------------------------------------ admin: session
    '/admin/token': {
      post: {
        tags: ['Admin: session'],
        summary: 'Get a JWT for API tools (send it as "Authorization: Bearer …")',
        description:
          'For Swagger, Postman, scripts. Nothing is stored in the browser, so no X-Hatsoff-Admin header is needed. ' +
          'Shares the login limit: 10 attempts per 15 minutes per IP address.',
        security: [],
        requestBody: body(ref('LoginRequest')),
        responses: { 200: json(ref('TokenResponse')), 400: E400, 401: err('Wrong email or password'), 429: E429 },
      },
    },
    '/admin/login': {
      post: {
        tags: ['Admin: session'],
        summary: 'Log in from the browser: the JWT is stored in an HttpOnly cookie',
        security: [{ adminHeader: [] }],
        requestBody: body(ref('LoginRequest')),
        responses: {
          200: json({ type: 'object', properties: { user: ref('AdminUser') } }),
          400: E400,
          401: err('Wrong email or password'),
          403: E403,
          429: E429,
        },
      },
    },
    '/admin/logout': {
      post: {
        tags: ['Admin: session'],
        summary: 'Log out: ends every token of this user (on every device) and clears the cookie',
        security: [{ adminHeader: [] }, { bearerAuth: [] }],
        responses: { 200: json(ref('Ok')), 403: E403 },
      },
    },
    '/admin/password/forgot': {
      post: {
        tags: ['Admin: session'],
        summary: 'Email a link to choose a new password',
        description:
          'Always answers 200, whether or not the address belongs to an account, so it cannot be used to find out who has one. ' +
          'Active accounts get an email with a single-use link to /admin/reset-password, valid 60 minutes (at most one email per minute). ' +
          '5 requests per 15 minutes per IP address.',
        security: [{ adminHeader: [] }],
        requestBody: body({ type: 'object', required: ['email'], properties: { email: { type: 'string', format: 'email' } } }),
        responses: {
          200: json(ref('Ok')),
          400: E400,
          403: E403,
          429: E429,
          503: err('Password reset by email is not set up on this server (SMTP_HOST / SITE_URL)'),
        },
      },
    },
    '/admin/password/reset': {
      post: {
        tags: ['Admin: session'],
        summary: 'Choose a new password with the token from the reset link',
        description: 'The token is the part after `#token=` in the emailed link. Using it logs the user out everywhere.',
        security: [{ adminHeader: [] }],
        requestBody: body({
          type: 'object',
          required: ['token', 'password'],
          properties: { token: str, password: { type: 'string', minLength: 12 } },
        }),
        responses: { 200: json(ref('Ok')), 400: err('The link is invalid, used or expired, or the password is too short'), 403: E403, 429: E429 },
      },
    },
    '/admin/me': {
      get: {
        tags: ['Admin: session'],
        summary: 'The logged-in user',
        security: session,
        responses: {
          200: json({ type: 'object', properties: { user: ref('AdminUser'), environment: ref('Environment') } }),
          401: E401,
        },
      },
    },
    '/admin/me/password': {
      post: {
        tags: ['Admin: session'],
        summary: 'Change your password (logs out your other devices)',
        description: 'This device stays logged in: with the cookie it gets a new cookie; with a Bearer token the answer contains a new token.',
        security: sessionWrite,
        requestBody: body({
          type: 'object',
          required: ['currentPassword', 'newPassword'],
          properties: { currentPassword: str, newPassword: { type: 'string', minLength: 12 } },
        }),
        responses: {
          200: json({ type: 'object', properties: { ok: bool, access_token: str, token_type: str, expires_in: int } }),
          400: E400,
          401: E401,
          403: E403,
        },
      },
    },
    '/admin/summary': {
      get: {
        tags: ['Admin: session'],
        summary: 'Dashboard: row counts and the latest changes',
        security: session,
        responses: { 200: json(ref('Summary')), 401: E401 },
      },
    },

    // ------------------------------------------------------------------ admin: content
    '/admin/tables': {
      get: {
        tags: ['Admin: content'],
        summary: 'The editable tables, their columns and how to edit each one',
        security: session,
        responses: { 200: json(arrayOf(ref('TableMeta'))), 401: E401 },
      },
    },
    '/admin/tables/{table}/rows': {
      get: {
        tags: ['Admin: content'],
        summary: 'All rows of a table, plus the choices for its drop-down columns',
        security: session,
        parameters: [tableParam],
        responses: { 200: json(ref('RowsResponse')), 401: E401, 404: E404 },
      },
      post: {
        tags: ['Admin: content'],
        summary: 'Add a row',
        description: 'Send the column values (see GET /admin/tables for the columns). Read-only columns are ignored.',
        security: sessionWrite,
        parameters: [tableParam],
        requestBody: body(ref('Row')),
        responses: { 201: json(ref('Row'), 'Created'), 400: E400, 401: E401, 403: E403, 404: E404 },
      },
    },
    '/admin/tables/{table}/rows/{id}': {
      put: {
        tags: ['Admin: content'],
        summary: 'Change a row (only the columns you send)',
        security: sessionWrite,
        parameters: [tableParam, idParam('The row id (for site_settings: the key)')],
        requestBody: body(ref('Row')),
        responses: { 200: json(ref('Row')), 400: E400, 401: E401, 403: E403, 404: E404 },
      },
      delete: {
        tags: ['Admin: content'],
        summary: 'Delete a row (rows inside it are deleted too)',
        description: 'Returns the txid: POST /admin/history/transactions/{txid}/undo brings everything back.',
        security: sessionWrite,
        parameters: [tableParam, idParam('The row id (for site_settings: the key)')],
        responses: {
          200: json({ type: 'object', properties: { ok: bool, txid: str } }),
          401: E401,
          403: E403,
          404: E404,
        },
      },
    },
    '/admin/tables/{table}/reorder': {
      post: {
        tags: ['Admin: content'],
        summary: 'Put rows in a new order (drag and drop)',
        description:
          'ids: every row of one group (e.g. all sections of one page, see orderGroup in GET /admin/tables), in the new order. ' +
          'They get sort_order 10, 20, 30 … in one save; undo it with POST /admin/history/transactions/{txid}/undo.',
        security: sessionWrite,
        parameters: [tableParam],
        requestBody: body({ type: 'object', required: ['ids'], properties: { ids: { type: 'array', items: int, example: [12, 7, 9] } } }),
        responses: {
          200: json({ type: 'object', properties: { ok: bool, changed: { type: 'integer', description: 'Rows whose order changed' }, txid: str } }),
          400: err('Not a table with an order, or rows from different groups'),
          401: E401,
          403: E403,
          409: err('The list changed meanwhile (rows added, removed or missing): reload it'),
        },
      },
    },
    '/admin/preview': {
      post: {
        tags: ['Admin: content'],
        summary: 'What a public endpoint would return if an unsaved change were saved',
        description:
          'Applies the change (table + id + values, as for PUT/POST of a row; id null = a new row) inside a transaction that is always ' +
          'rolled back, and returns the JSON of the public endpoint at path. Nothing is stored or recorded. The admin portal\'s preview uses it.',
        security: sessionWrite,
        requestBody: body({
          type: 'object',
          required: ['path'],
          properties: {
            path: { type: 'string', example: '/pages/facilities', description: '/site, /home, /pages, /pages/{slug}, /settings, /navigation, /contact or /news' },
            table: { type: 'string', example: 'page_sections' },
            id: { type: ['string', 'integer', 'null'], example: 7 },
            values: { type: 'object', additionalProperties: true, example: { heading: 'New heading' } },
          },
        }),
        responses: { 200: json({ type: 'object', additionalProperties: true }), 400: E400, 401: E401, 403: E403, 404: E404 },
      },
    },

    // ------------------------------------------------------------------ admin: history
    '/admin/history': {
      get: {
        tags: ['Admin: history'],
        summary: 'Recorded changes, newest first',
        security: session,
        parameters: [
          { name: 'table', in: 'query', schema: str, description: 'Only this table' },
          { name: 'rowKey', in: 'query', schema: str, description: 'Only this row (id, or key for site_settings)' },
          { name: 'before', in: 'query', schema: int, description: 'Only changes with a smaller id (paging)' },
          { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 200, default: 50 } },
        ],
        responses: { 200: json(arrayOf(ref('HistoryEntry'))), 400: E400, 401: E401 },
      },
    },
    '/admin/history/{id}/undo': {
      post: {
        tags: ['Admin: history'],
        summary: 'Undo one change',
        security: sessionWrite,
        parameters: [idParam('The change id')],
        responses: { 200: json(ref('Message')), 401: E401, 403: E403, 409: E409 },
      },
    },
    '/admin/history/transactions/{txid}/undo': {
      post: {
        tags: ['Admin: history'],
        summary: 'Undo everything saved together (e.g. a page and the sections deleted with it)',
        security: sessionWrite,
        parameters: [{ name: 'txid', in: 'path', required: true, schema: str }],
        responses: { 200: json(ref('Message')), 401: E401, 403: E403, 409: E409 },
      },
    },

    // ------------------------------------------------------------------ admin: media
    '/admin/media': {
      get: {
        tags: ['Admin: media'],
        summary: 'Files in the media library, newest first, with how many places use each',
        security: session,
        responses: { 200: json(arrayOf(ref('MediaFile'))), 401: E401 },
      },
      delete: {
        tags: ['Admin: media'],
        summary: 'Delete a file (only when nothing uses it)',
        description: 'The file goes to media/.trash for 30 days; POST /admin/media/restore with trashId brings it back.',
        security: sessionWrite,
        parameters: [{ name: 'path', in: 'query', required: true, example: '/media/images/old-photo.jpg', schema: str }],
        responses: {
          200: json({ type: 'object', properties: { ok: bool, trashId: str, path: str } }),
          400: E400,
          401: E401,
          403: E403,
          404: E404,
          409: err('Still used in the content (details lists where)'),
        },
      },
      post: {
        tags: ['Admin: media'],
        summary: 'Upload a file (jpg, png, webp, gif, pdf, mp4, webm)',
        description:
          'Stored under /media/images, /media/pdf or /media/video. An existing file is never overwritten: a number is added to the name. ' +
          'JPG, PNG and WebP photos are turned upright, scaled down to fit IMAGE_MAX_PX (default 2000 px) and stripped of camera/GPS data; ' +
          'GIFs and animated images are kept as uploaded.',
        security: sessionWrite,
        requestBody: {
          required: true,
          content: {
            'multipart/form-data': {
              schema: { type: 'object', required: ['file'], properties: { file: { type: 'string', format: 'binary' } } },
            },
          },
        },
        responses: { 201: json(ref('UploadedFile'), 'Uploaded'), 400: E400, 401: E401, 403: E403 },
      },
    },

    '/admin/media/usage': {
      get: {
        tags: ['Admin: media'],
        summary: 'Where one file is used in the content',
        security: session,
        parameters: [{ name: 'path', in: 'query', required: true, example: '/media/images/logo.jpg', schema: str }],
        responses: { 200: json({ type: 'object', properties: { path: str, uses: arrayOf(ref('MediaUse')) } }), 400: E400, 401: E401, 404: E404 },
      },
    },
    '/admin/media/rename': {
      post: {
        tags: ['Admin: media'],
        summary: 'Rename a file; links to it in the content change with it',
        description:
          'The name is cleaned like an upload (lowercase, hyphens) and keeps its extension. The link changes are one save in the change history. ' +
          'exact: true keeps the name as given (used to undo a rename).',
        security: sessionWrite,
        requestBody: body({
          type: 'object',
          required: ['path', 'name'],
          properties: { path: { type: 'string', example: '/media/images/IMG_0042.jpg' }, name: { type: 'string', example: 'hangar' }, exact: bool },
        }),
        responses: {
          200: json({ type: 'object', properties: { path: str, name: str, previousPath: str, previousName: str, linksChanged: int } }),
          400: E400,
          401: E401,
          403: E403,
          404: E404,
          409: err('A file with that name already exists'),
        },
      },
    },
    '/admin/media/restore': {
      post: {
        tags: ['Admin: media'],
        summary: 'Bring back a deleted file',
        security: sessionWrite,
        requestBody: body({ type: 'object', required: ['trashId'], properties: { trashId: str } }),
        responses: { 200: json({ type: 'object', properties: { path: str, name: str } }), 400: E400, 401: E401, 403: E403, 404: E404, 409: E409 },
      },
    },
    '/admin/media/optimize': {
      post: {
        tags: ['Admin: media'],
        summary: 'Make the images already in the library web-sized (admins only)',
        description:
          'apply: false (default) only reports what would change. Images too large for IMAGE_MAX_PX are scaled down, and photos that get at ' +
          'least 30 % and 100 KB smaller are re-compressed; names stay the same. Originals are kept in media/.originals.',
        security: sessionWrite,
        requestBody: body({ type: 'object', properties: { apply: { type: 'boolean', default: false } } }, false),
        responses: { 200: json(ref('OptimizeReport')), 400: E400, 401: E401, 403: E403 },
      },
    },

    // ------------------------------------------------------------------ admin: users
    // ------------------------------------------------------------------ admin: chat enquiries
    '/admin/chat/leads': {
      get: {
        tags: ['Admin: chat'],
        summary: 'Visitors who left their details in the chat, most recent first (50 per page)',
        security: session,
        parameters: [
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['new', 'contacted', 'closed'] } },
          { name: 'q', in: 'query', schema: str, description: 'Search in email, phone and notes' },
          { name: 'page', in: 'query', schema: { type: 'integer', minimum: 1, default: 1 } },
        ],
        responses: {
          200: json({
            type: 'object',
            properties: {
              leads: arrayOf(ref('ChatLead')),
              hasMore: bool,
              page: int,
              counts: { type: 'object', properties: { new: int, contacted: int, closed: int } },
            },
          }),
          401: E401,
        },
      },
    },
    '/admin/chat/leads/{id}': {
      get: {
        tags: ['Admin: chat'],
        summary: 'One visitor and every question they asked',
        security: session,
        parameters: [idParam('Chat enquiry id')],
        responses: { 200: json({ type: 'object', properties: { lead: ref('ChatLead'), messages: arrayOf(ref('ChatMessage')) } }), 401: E401, 404: E404 },
      },
      put: {
        tags: ['Admin: chat'],
        summary: 'Change the status or the notes',
        security: sessionWrite,
        parameters: [idParam('Chat enquiry id')],
        requestBody: body({
          type: 'object',
          properties: { status: { type: 'string', enum: ['new', 'contacted', 'closed'] }, notes: { type: ['string', 'null'], maxLength: 4000 } },
        }),
        responses: { 200: json(ref('ChatLead')), 400: E400, 401: E401, 403: E403, 404: E404 },
      },
      delete: {
        tags: ['Admin: chat'],
        summary: 'Delete the visitor and their questions for good (admin role)',
        security: sessionWrite,
        parameters: [idParam('Chat enquiry id')],
        responses: { 200: json({ type: 'object', properties: { ok: bool } }), 401: E401, 403: E403, 404: E404 },
      },
    },
    '/admin/chat/export': {
      get: {
        tags: ['Admin: chat'],
        summary: 'The chat enquiries as a spreadsheet (CSV, opens in Excel)',
        security: session,
        parameters: [
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['new', 'contacted', 'closed'] } },
          { name: 'q', in: 'query', schema: str },
        ],
        responses: { 200: { description: 'CSV file', content: { 'text/csv': { schema: str } } }, 401: E401 },
      },
    },

    '/admin/users': {
      get: {
        tags: ['Admin: users'],
        summary: 'All admin portal users',
        security: session,
        responses: { 200: json(arrayOf(ref('AdminUser'))), 401: E401, 403: E403 },
      },
      post: {
        tags: ['Admin: users'],
        summary: 'Create a user',
        security: sessionWrite,
        requestBody: body({
          type: 'object',
          required: ['email', 'name', 'password'],
          properties: {
            email: { type: 'string', format: 'email' },
            name: str,
            role: { type: 'string', enum: ['admin', 'editor'], default: 'editor' },
            password: { type: 'string', minLength: 12 },
          },
        }),
        responses: { 201: json(ref('AdminUser'), 'Created'), 400: E400, 401: E401, 403: E403 },
      },
    },
    '/admin/users/{id}': {
      put: {
        tags: ['Admin: users'],
        summary: "Change a user's name, role or active state",
        description: 'You cannot deactivate yourself or remove your own admin role, and one active admin must always remain.',
        security: sessionWrite,
        parameters: [idParam('The user id')],
        requestBody: body({
          type: 'object',
          properties: { name: str, role: { type: 'string', enum: ['admin', 'editor'] }, isActive: bool },
        }),
        responses: { 200: json(ref('AdminUser')), 400: E400, 401: E401, 403: E403, 404: E404 },
      },
    },
    '/admin/users/{id}/password': {
      post: {
        tags: ['Admin: users'],
        summary: "Set a user's password (logs them out everywhere)",
        security: sessionWrite,
        parameters: [idParam('The user id')],
        requestBody: body({ type: 'object', required: ['password'], properties: { password: { type: 'string', minLength: 12 } } }),
        responses: { 200: json(ref('Ok')), 400: E400, 401: E401, 403: E403, 404: E404 },
      },
    },
  },

  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'The access_token from POST /admin/token (paste it without the word "Bearer").',
      },
      adminSession: {
        type: 'apiKey',
        in: 'cookie',
        name: 'hatsoff_admin',
        description: 'The JWT set by POST /admin/login (HttpOnly). Log in at /admin in this browser and it is sent automatically.',
      },
      adminHeader: {
        type: 'apiKey',
        in: 'header',
        name: 'X-Hatsoff-Admin',
        description: 'Enter 1. Required on every change, as protection against cross-site requests.',
      },
    },
    schemas: {
      Error: {
        type: 'object',
        required: ['error'],
        properties: {
          error: {
            type: 'object',
            required: ['status', 'message'],
            properties: {
              status: int,
              message: str,
              details: arrayOf({ type: 'object', properties: { field: str, message: str } }),
            },
          },
        },
      },
      Ok: { type: 'object', properties: { ok: { type: 'boolean', const: true } } },
      Message: { type: 'object', properties: { message: str } },
      Environment: { type: 'string', enum: ['development', 'staging', 'production'] },
      Health: { type: 'object', properties: { status: { type: 'string', const: 'ok' }, database: { type: 'string', const: 'ok' } } },
      Settings: { type: 'object', additionalProperties: { type: 'string' }, example: { site_name: 'Hatsoff Helicopter Training PVT.LTD.' } },
      NavLink: {
        type: 'object',
        properties: { id: int, label: str, url: nstr, openInNewTab: bool, children: arrayOf(ref('NavLink')) },
      },
      ContactDetail: {
        type: 'object',
        properties: { id: int, kind: { type: 'string', enum: ['address', 'phone', 'fax', 'email', 'website'] }, label: str, value: str },
      },
      NewsItem: { type: 'object', properties: { id: int, source: nstr, title: str, url: nstr } },
      Highlight: {
        type: 'object',
        properties: { id: int, title: str, summary: str, accentColor: str, linkUrl: nstr, linkLabel: str, imageUrl: nstr, imageAlt: nstr },
      },
      Item: {
        type: 'object',
        properties: { id: int, text: nstr, col2: nstr, col3: nstr, url: nstr, imageUrl: nstr, imageAlt: nstr },
      },
      Section: {
        type: 'object',
        properties: {
          id: int,
          type: {
            type: 'string',
            enum: ['text', 'list', 'table', 'image', 'link', 'map', 'gallery', 'video', 'contact', 'sitemap',
              'hero', 'stats', 'highlights', 'split', 'cards', 'cta'],
          },
          column: { type: 'string', enum: ['main', 'aside'] },
          heading: nstr,
          subheading: nstr,
          body: nstr,
          imageUrl: nstr,
          imageAlt: nstr,
          linkUrl: nstr,
          linkLabel: nstr,
          columnHeaders: { type: ['array', 'null'], items: str },
          items: arrayOf(ref('Item')),
        },
      },
      Page: {
        type: 'object',
        properties: {
          slug: str,
          title: str,
          subtitle: nstr,
          metaDescription: nstr,
          bannerImageUrl: nstr,
          bannerImageAlt: nstr,
          subnavMenu: nstr,
          sections: arrayOf(ref('Section')),
        },
      },
      HomePage: { allOf: [ref('Page'), { type: 'object', properties: { highlights: arrayOf(ref('Highlight')) } }] },
      PageSummary: { type: 'object', properties: { slug: str, title: str } },
      Site: {
        type: 'object',
        properties: {
          settings: ref('Settings'),
          navigation: { type: 'object', additionalProperties: arrayOf(ref('NavLink')) },
          contact: arrayOf(ref('ContactDetail')),
          news: arrayOf(ref('NewsItem')),
          environment: ref('Environment'),
        },
      },

      LoginRequest: {
        type: 'object',
        required: ['email', 'password'],
        properties: { email: { type: 'string', format: 'email' }, password: str },
      },
      TokenResponse: {
        type: 'object',
        properties: {
          access_token: { type: 'string', description: 'A JWT (HS256). Send it as "Authorization: Bearer <access_token>".' },
          token_type: { type: 'string', const: 'Bearer' },
          expires_in: { type: 'integer', description: 'Seconds until it expires', example: 43200 },
          user: ref('AdminUser'),
        },
      },
      AdminUser: {
        type: 'object',
        properties: {
          id: int,
          email: str,
          name: str,
          role: { type: 'string', enum: ['admin', 'editor'] },
          isActive: bool,
          lastLoginAt: { type: ['string', 'null'], format: 'date-time' },
        },
      },
      TableColumn: {
        type: 'object',
        properties: {
          name: str,
          label: str,
          help: nstr,
          kind: { type: 'string', enum: ['text', 'textarea', 'number', 'boolean', 'select', 'relation', 'list', 'image', 'link', 'color', 'datetime'] },
          required: bool,
          nullable: bool,
          readOnly: bool,
          default: {},
          choices: { type: ['array', 'null'], items: str },
          relation: nstr,
          format: { type: ['string', 'null'], enum: ['full', 'inline', null], description: 'Text shown formatted on the site (the portal shows a toolbar)' },
        },
      },
      TableMeta: {
        type: 'object',
        properties: {
          name: str,
          label: str,
          group: str,
          help: str,
          pk: str,
          titleColumns: arrayOf(str),
          listColumns: arrayOf(str),
          filters: arrayOf(str),
          children: { type: ['object', 'null'], properties: { table: str, column: str, label: str } },
          sortable: { type: 'boolean', description: 'Rows have an order (sort_order) that POST …/reorder can change' },
          orderGroup: { ...arrayOf(str), description: 'Rows sharing these columns form one ordered list, e.g. ["page_id"]' },
          columns: arrayOf(ref('TableColumn')),
        },
      },
      Row: { type: 'object', additionalProperties: true, example: { label: 'Board No', value: '080-25120100' } },
      RowsResponse: {
        type: 'object',
        properties: {
          rows: arrayOf(ref('Row')),
          options: {
            type: 'object',
            description: 'For each drop-down column: the allowed values and their labels',
            additionalProperties: arrayOf({
              type: 'object',
              properties: {
                value: int,
                label: str,
                slug: { type: 'string', description: 'Page and section drop-downs: the page slug' },
                sectionType: { type: 'string', description: 'Section drop-downs: the block type' },
              },
            }),
          },
        },
      },
      HistoryEntry: {
        type: 'object',
        properties: {
          id: str,
          changed_at: { type: 'string', format: 'date-time' },
          who: str,
          app_user: nstr,
          db_user: str,
          client: nstr,
          table_name: str,
          row_key: str,
          action: { type: 'string', enum: ['INSERT', 'UPDATE', 'DELETE'] },
          summary: str,
          note: nstr,
          txid: str,
          changes_in_save: int,
        },
      },
      MediaFile: {
        type: 'object',
        properties: {
          path: { type: 'string', example: '/media/images/logo.jpg' },
          name: str,
          folder: { type: 'string', enum: ['images', 'pdf', 'video'] },
          type: str,
          size: int,
          modified: { type: 'string', format: 'date-time' },
          uses: { type: 'integer', description: 'How many places in the content use this file' },
        },
      },
      MediaUse: {
        type: 'object',
        properties: { table: str, tableLabel: str, rowKey: str, title: str, column: str, columnLabel: str },
        example: { table: 'pages', tableLabel: 'Pages', rowKey: '5', title: 'Facilities', column: 'banner_image_url', columnLabel: 'Header photo' },
      },
      OptimizeReport: {
        type: 'object',
        properties: {
          applied: bool,
          checked: int,
          bytesBefore: int,
          bytesAfter: int,
          changed: arrayOf({
            type: 'object',
            properties: { path: str, before: int, after: int, resized: bool, from: { type: 'string', example: '3200×2000' }, to: { type: 'string', example: '2000×1250' } },
          }),
        },
      },
      UploadedFile: {
        type: 'object',
        properties: {
          path: { type: 'string', example: '/media/images/hangar.jpg' },
          name: str,
          folder: { type: 'string', enum: ['images', 'pdf', 'video'] },
          type: str,
          size: { type: 'integer', description: 'Bytes stored' },
          originalSize: { type: 'integer', description: 'Bytes uploaded' },
          width: { type: ['integer', 'null'], description: 'Images only' },
          height: { type: ['integer', 'null'], description: 'Images only' },
          resized: { type: 'boolean', description: 'Images only: scaled down to fit IMAGE_MAX_PX' },
          optimized: { type: 'boolean', description: 'Images only: stored re-compressed (upright, without camera/GPS data)' },
          originalWidth: { type: 'integer', description: 'When resized' },
          originalHeight: { type: 'integer', description: 'When resized' },
        },
      },
      ChatSuggestion: {
        type: 'object',
        required: ['label', 'question'],
        properties: {
          label: str,
          question: str,
          slug: { ...str, description: 'Answer from this page (send it with the question)' },
        },
        example: { label: 'Accommodation', question: 'I want to know about the accommodation', slug: 'accommodation' },
      },
      ChatLeadRequest: {
        type: 'object',
        required: ['email', 'phone'],
        properties: {
          email: { type: 'string', format: 'email', maxLength: 200 },
          phone: { type: 'string', maxLength: 30, description: '7 to 15 digits; spaces, +, -, ( ) allowed' },
          page: { ...str, description: 'Where the chat was started, e.g. /facilities' },
          website: { ...str, description: 'Leave empty (hidden field that catches spam robots)' },
        },
        example: { email: 'pilot@example.com', phone: '+91 98450 12345', page: '/facilities' },
      },
      ChatLeadResponse: {
        type: 'object',
        properties: { token: str, expiresInDays: int, suggestions: arrayOf(ref('ChatSuggestion')) },
      },
      ChatQuestion: {
        type: 'object',
        required: ['token', 'question'],
        properties: {
          token: { ...str, description: 'From POST /chat/leads' },
          question: { type: 'string', maxLength: 500 },
          slug: { ...str, description: 'Answer from this page (from a suggestion button)' },
        },
        example: { token: 'eyJ…', question: 'I want to know about the accommodation' },
      },
      ChatAnswer: {
        type: 'object',
        required: ['kind', 'text'],
        properties: {
          kind: {
            type: 'string',
            enum: ['page', 'list', 'contact', 'handoff', 'smalltalk', 'none'],
            description: 'page: from one page; list: several pages; contact: details or address; handoff/none: passed to the team',
          },
          title: str,
          text: str,
          points: { ...arrayOf(str), description: 'The main points of the page section' },
          more: { ...int, description: 'How many more points the page has' },
          items: arrayOf({ type: 'object', properties: { title: str, text: str, url: str } }),
          contact: arrayOf({ type: 'object', properties: { kind: str, label: str, value: str } }),
          links: arrayOf({ type: 'object', properties: { label: str, url: str } }),
          suggestions: arrayOf(ref('ChatSuggestion')),
        },
        example: {
          kind: 'page',
          title: 'Accommodation',
          text: 'HATSOFF provides facility for stay of the visiting pilots within the campus…',
          points: ['Fully Equipped Gymnasium.'],
          more: 0,
          links: [{ label: 'Open the Accommodation page', url: '/accommodation' }],
          suggestions: [{ label: 'Facilities', question: 'What facilities do you have?', slug: 'facilities' }],
        },
      },
      ChatLead: {
        type: 'object',
        properties: {
          id: int,
          email: str,
          phone: str,
          sourcePage: nstr,
          status: { type: 'string', enum: ['new', 'contacted', 'closed'] },
          notes: nstr,
          createdAt: { type: 'string', format: 'date-time' },
          lastSeenAt: { type: 'string', format: 'date-time' },
          questions: int,
          forTeam: { ...int, description: 'Questions the assistant passed to the team (no answer, prices, bookings)' },
          lastQuestion: nstr,
        },
      },
      ChatMessage: {
        type: 'object',
        properties: {
          id: int,
          question: str,
          outcome: { type: 'string', enum: ['page', 'list', 'contact', 'handoff', 'smalltalk', 'none'] },
          answerSlug: nstr,
          answerTitle: nstr,
          createdAt: { type: 'string', format: 'date-time' },
        },
      },
      Summary: {
        type: 'object',
        properties: {
          counts: { type: 'object', additionalProperties: int },
          chat: { type: 'object', properties: { new: int, total: int }, description: 'Chat enquiries: new ones, and all' },
          recentChanges: arrayOf(ref('HistoryEntry')),
          environment: ref('Environment'),
        },
      },
    },
  },
};
