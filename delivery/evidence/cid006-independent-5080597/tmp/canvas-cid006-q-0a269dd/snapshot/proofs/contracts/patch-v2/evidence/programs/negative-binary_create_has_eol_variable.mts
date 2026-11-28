// Invalid program: must produce an assignment/shape diagnostic, not an import error.
import type { PatchCreateV2 } from './support.mjs';
import { binary, eol } from './support.mjs';
{
  const input = { ...binary, eol: 'lf' as const };
  const invalid: PatchCreateV2 = input;
}
