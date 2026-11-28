// Invalid program: must produce an assignment/shape diagnostic, not an import error.
import type { SourceErrorCodeV2 } from './support.mjs';
{
  const invalid: SourceErrorCodeV2 = 'stale_review';
}
