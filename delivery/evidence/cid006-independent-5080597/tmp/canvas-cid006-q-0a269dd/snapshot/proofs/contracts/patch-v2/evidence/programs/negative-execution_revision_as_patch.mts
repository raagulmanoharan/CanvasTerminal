// Invalid program: must produce an assignment/shape diagnostic, not an import error.
import type { PatchAcceptanceSubmissionV2 } from './support.mjs';
import { patchId, executionRevision, submission } from './support.mjs';
{
  const invalid: PatchAcceptanceSubmissionV2 = { ...submission, patchId: executionRevision };
}
