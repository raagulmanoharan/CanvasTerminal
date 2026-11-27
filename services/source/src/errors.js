import { SourceProtocolError } from '@canvas/source-runtime';
export function reject(code, message, retryable = false) { throw new SourceProtocolError(message, code, retryable); }
export function publicError(error) {
  return error instanceof SourceProtocolError
    ? { code: error.code, retryable: error.retryable, message: error.message.slice(0, 256) }
    : { code: 'storage_unavailable', retryable: true, message: 'Source storage unavailable' };
}
export function errorStatus(error) {
  return ({ forbidden:403, revoked:403, stale_writer:409, stale_source:409, path_conflict:409,
    idempotency_conflict:409, invalid_source_update:422, unsupported_writer:422, storage_unavailable:503 })[error.code] ?? 503;
}
/** Internal injection only: no user route/configuration can arm fault points. */
export const noFault = async (_point, _metadata) => {};
