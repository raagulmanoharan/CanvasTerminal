// Invalid program: must produce an assignment/shape diagnostic, not an import error.
import type { PatchAcceptanceSubmissionV2 } from './support.mjs';
import { submission } from './support.mjs';
{
  const input = { ...submission, writerEpoch: 3 };
  const invalid: PatchAcceptanceSubmissionV2 = input;
}
