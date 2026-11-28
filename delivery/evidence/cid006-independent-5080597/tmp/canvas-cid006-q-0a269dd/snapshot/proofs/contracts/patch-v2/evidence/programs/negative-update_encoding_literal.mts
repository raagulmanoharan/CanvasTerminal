// Invalid program: must produce an assignment/shape diagnostic, not an import error.
import type { PatchFileChangeV2 } from './support.mjs';
import { legacyUpdate, binary } from './support.mjs';
{
  const invalid: PatchFileChangeV2 = { ...legacyUpdate, encoding: 'binary' };
}
