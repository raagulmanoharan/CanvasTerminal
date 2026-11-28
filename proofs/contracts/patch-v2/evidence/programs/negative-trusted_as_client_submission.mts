// Invalid program: must produce an assignment/shape diagnostic, not an import error.
import type { PatchAcceptanceSubmissionV2 } from './support.mjs';
import { trusted } from './support.mjs';
{
  const invalid: PatchAcceptanceSubmissionV2 = trusted;
}
