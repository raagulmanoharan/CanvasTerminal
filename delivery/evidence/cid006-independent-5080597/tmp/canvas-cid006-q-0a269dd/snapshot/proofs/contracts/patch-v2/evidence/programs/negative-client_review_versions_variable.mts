// Invalid program: must produce an assignment/shape diagnostic, not an import error.
import type { PatchAcceptanceSubmissionV2 } from './support.mjs';
import { fileId, fileVersion, submission } from './support.mjs';
{
  const input = { ...submission, reviewedVersions: { [fileId]: fileVersion } };
  const invalid: PatchAcceptanceSubmissionV2 = input;
}
