// Invalid program: must produce an assignment/shape diagnostic, not an import error.
import type { PatchReviewRequestV2 } from './support.mjs';
import { scope, patchId } from './support.mjs';
{
  const invalid: PatchReviewRequestV2 = { scope, patchId };
}
