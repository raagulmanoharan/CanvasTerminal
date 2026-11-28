// Invalid program: must produce an assignment/shape diagnostic, not an import error.
import type { PatchCreateV2 } from './support.mjs';
import { textCrlf } from './support.mjs';
{
  const input = { ...textCrlf, utf8Bom: true };
  const invalid: PatchCreateV2 = input;
}
