// Invalid program: must produce an assignment/shape diagnostic, not an import error.
import type { PatchFileChangeV2 } from './support.mjs';
import { legacyUpdate } from './support.mjs';
{
  const input = { ...legacyUpdate, utf8Bom: false };
  const invalid: PatchFileChangeV2 = input;
}
