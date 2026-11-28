// Invalid program: must produce an assignment/shape diagnostic, not an import error.
import type { PatchFileChangeV2 } from './support.mjs';
import { legacyUpdate } from './support.mjs';
{
  const input = { ...legacyUpdate, beforeEol: 'lf' as const, afterEol: 'crlf' as const };
  const invalid: PatchFileChangeV2 = input;
}
