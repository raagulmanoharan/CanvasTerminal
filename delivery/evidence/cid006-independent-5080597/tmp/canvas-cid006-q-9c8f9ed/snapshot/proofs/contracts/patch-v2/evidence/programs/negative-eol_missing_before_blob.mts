// Invalid program: must produce an assignment/shape diagnostic, not an import error.
import type { PatchEolChangeV2 } from './support.mjs';
import { fileId } from './support.mjs';
{
  const invalid: PatchEolChangeV2 = { kind: 'set_eol', fileId, beforeEol: 'lf', afterEol: 'crlf' };
}
