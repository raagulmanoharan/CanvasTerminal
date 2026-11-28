// Invalid program: must produce an assignment/shape diagnostic, not an import error.
import type { PatchFileChangeV2 } from './support.mjs';
import { legacyUpdate, binary } from './support.mjs';
{
  const input = { ...legacyUpdate, encoding: 'binary' as const };
  const invalid: PatchFileChangeV2 = input;
}
