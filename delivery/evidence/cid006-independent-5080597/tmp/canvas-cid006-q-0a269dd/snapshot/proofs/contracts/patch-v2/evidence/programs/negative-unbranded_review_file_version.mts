// Invalid program: must produce an assignment/shape diagnostic, not an import error.
import type { PatchReviewV2 } from './support.mjs';
import { fileId, review } from './support.mjs';
{
  const invalid: PatchReviewV2 = { ...review, reviewedVersions: { [fileId]: 3 } };
}
