import { ZodError } from 'zod';
import { ApiError } from '../utils/api-error.js';
import { logger } from '../utils/logger.js';

export function notFoundHandler(req, _res, next) {
  next(new ApiError(404, `Route not found: ${req.method} ${req.path}`, 'ROUTE_NOT_FOUND'));
}

export function errorHandler(error, req, res, _next) {
  if (res.headersSent) return;

  let statusCode = error.statusCode || 500;
  let message = error.message || 'Unexpected server error.';
  let code = error.code || 'INTERNAL_SERVER_ERROR';

  if (error instanceof ZodError) {
    statusCode = 400;
    message = error.issues[0]?.message || 'Invalid request.';
    code = 'VALIDATION_ERROR';
  } else if (error?.code === 11000) {
    statusCode = 409;
    message = 'That username or email is already registered.';
    code = 'ACCOUNT_ALREADY_EXISTS';
  } else if (error?.type === 'entity.too.large') {
    statusCode = 413;
    message = 'Request body is too large.';
    code = 'PAYLOAD_TOO_LARGE';
  } else if (error?.type === 'entity.parse.failed') {
    statusCode = 400;
    message = 'Request body contains invalid JSON.';
    code = 'INVALID_JSON';
  } else if (!(error instanceof ApiError)) {
    statusCode = 500;
    message = 'Unexpected server error.';
    code = 'INTERNAL_SERVER_ERROR';
  }

  logger.error('Request failed', {
    requestId: req.requestId,
    statusCode,
    code,
    errorName: error.name,
    errorMessage: error.message,
    ...(process.env.NODE_ENV !== 'production' ? { stack: error.stack } : {}),
  });

  res.status(statusCode).json({
    error: message,
    code,
    requestId: req.requestId,
  });
}
