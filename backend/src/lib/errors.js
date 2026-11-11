export class HttpError extends Error {
  constructor(status, code, message, details) {
    super(message || code);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}
export const badRequest = (code, msg, details) => new HttpError(400, code, msg, details);
export const unauthorized = (code = 'unauthorized', msg) => new HttpError(401, code, msg);
export const forbidden = (code = 'forbidden', msg, details) => new HttpError(403, code, msg, details);
export const notFound = (code = 'not_found', msg, details) => new HttpError(404, code, msg, details);
export const conflict = (code, msg, details) => new HttpError(409, code, msg, details);
export const tooMany = (code = 'too_many_requests', msg) => new HttpError(429, code, msg);
