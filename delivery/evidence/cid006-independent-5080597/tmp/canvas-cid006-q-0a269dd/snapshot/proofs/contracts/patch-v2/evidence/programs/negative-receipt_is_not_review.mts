// Invalid program: must produce an assignment/shape diagnostic, not an import error.
import type { PatchResultV2, PatchReviewV2 } from './support.mjs';
import { saved } from './support.mjs';
{
  const invalid: PatchResultV2<PatchReviewV2> = { ok: true, value: saved };
}
