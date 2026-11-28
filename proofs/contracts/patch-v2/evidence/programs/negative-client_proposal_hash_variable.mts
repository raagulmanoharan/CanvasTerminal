// Invalid program: must produce an assignment/shape diagnostic, not an import error.
import type { PatchAcceptanceSubmissionV2 } from './support.mjs';
import { blob, submission } from './support.mjs';
{
  const input = { ...submission, proposalHash: blob };
  const invalid: PatchAcceptanceSubmissionV2 = input;
}
