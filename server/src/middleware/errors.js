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

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  // PostgreSQL connection problems -> 503 so clients know to retry.
  const dbDown =
    ['ECONNREFUSED', 'ENOTFOUND', 'ETIMEDOUT', '57P01', '57P03', '3D000', '28P01', '57014', '53300'].includes(err.code) ||
    /timeout exceeded when trying to connect|Connection terminated/i.test(err.message || '');
  const status = err.status || (dbDown ? 503 : 500);
  if (status >= 500) console.error(`[${req.method} ${req.originalUrl}]`, err);
  res.status(status).json({
    error: {
      status,
      message:
        status >= 500
          ? dbDown
            ? 'The content database is unavailable. Please try again shortly.'
            : 'Something went wrong while loading content.'
          : err.message,
      ...(err.details ? { details: err.details } : {}),
    },
  });
}
