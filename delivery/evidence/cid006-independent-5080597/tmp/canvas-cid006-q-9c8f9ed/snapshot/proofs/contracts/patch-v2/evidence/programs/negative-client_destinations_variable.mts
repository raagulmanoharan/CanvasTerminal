// Invalid program: must produce an assignment/shape diagnostic, not an import error.
import type { PatchAcceptanceSubmissionV2 } from './support.mjs';
import { path, submission } from './support.mjs';
{
  const input = { ...submission, destinationPaths: [{ path, expectedOccupant: null }] };
  const invalid: PatchAcceptanceSubmissionV2 = input;
}
