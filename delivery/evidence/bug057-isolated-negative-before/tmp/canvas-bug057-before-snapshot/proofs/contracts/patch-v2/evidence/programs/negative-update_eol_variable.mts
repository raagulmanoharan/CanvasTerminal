// Invalid program: must produce an assignment/shape diagnostic, not an import error.
import type { PatchFileChangeV2 } from './support.mjs';
import { legacyUpdate, eol } from './support.mjs';
{
  const input = { ...legacyUpdate, eol: 'crlf' as const };
  const invalid: PatchFileChangeV2 = input;
}
