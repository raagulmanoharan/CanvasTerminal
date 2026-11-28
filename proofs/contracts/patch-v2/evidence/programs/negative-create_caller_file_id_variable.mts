// Invalid program: must produce an assignment/shape diagnostic, not an import error.
import type { PatchCreateV2 } from './support.mjs';
import { fileId, textLf } from './support.mjs';
{
  const input = { ...textLf, fileId };
  const invalid: PatchCreateV2 = input;
}
