// Invalid program: must produce an assignment/shape diagnostic, not an import error.
import type { SavedAcknowledgment, SourceResultV2 } from './support.mjs';
{
  const invalid: SourceResultV2<SavedAcknowledgment> = { ok: false, error: { code: 'stale_review', retryable: false, message: 'Review stale' } };
}
