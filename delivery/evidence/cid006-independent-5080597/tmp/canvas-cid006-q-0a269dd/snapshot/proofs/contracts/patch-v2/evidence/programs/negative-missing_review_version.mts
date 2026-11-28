// Invalid program: must produce an assignment/shape diagnostic, not an import error.
import type { PatchReviewV2 } from './support.mjs';
import { legacyReview } from './support.mjs';
{
  const invalid: PatchReviewV2 = legacyReview;
}
