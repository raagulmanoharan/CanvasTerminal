// Invalid program: must produce an assignment/shape diagnostic, not an import error.
import type { PatchEolChangeV2 } from './support.mjs';
import { eol } from './support.mjs';
{
  const input = { ...eol, utf8Bom: true };
  const invalid: PatchEolChangeV2 = input;
}
