import { HttpError } from './errors.js';

/** Validate req.params / req.query against zod schemas; replaces them with parsed values. */
export const validate = (schemas) => (req, res, next) => {
  for (const key of ['params', 'query']) {
    if (!schemas[key]) continue;
    const result = schemas[key].safeParse(req[key]);
    if (!result.success) {
      return next(
        new HttpError(
          400,
          `Invalid request ${key}`,
          result.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }))
        )
      );
    }
    req.validated = { ...(req.validated || {}), [key]: result.data };
  }
  next();
};
