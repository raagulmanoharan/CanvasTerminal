// Invalid program: must produce an assignment/shape diagnostic, not an import error.
import type { PatchAcceptanceSubmissionV2 } from './support.mjs';
import { submission } from './support.mjs';
{
  const input = { ...submission, expiresAt: '2030-01-01T00:10:00Z' };
  const invalid: PatchAcceptanceSubmissionV2 = input;
}
