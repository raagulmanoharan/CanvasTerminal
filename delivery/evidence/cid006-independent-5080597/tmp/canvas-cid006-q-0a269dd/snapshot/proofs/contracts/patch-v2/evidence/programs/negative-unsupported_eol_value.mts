// Invalid program: must produce an assignment/shape diagnostic, not an import error.
import type { PatchCreateV2 } from './support.mjs';
import { textLf, eol } from './support.mjs';
{
  const invalid: PatchCreateV2 = { ...textLf, eol: 'cr' };
}
