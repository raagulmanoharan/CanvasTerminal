// Invalid program: must produce an assignment/shape diagnostic, not an import error.
import type { Result, SavedAcknowledgment } from './support.mjs';
{
  const invalid: Result<SavedAcknowledgment> = { ok: false, error: { code: 'storage_unavailable', retryable: true, message: 'Storage failed' } };
}
