// Invalid program: must produce an assignment/shape diagnostic, not an import error.
import type { PatchEolChangeV2 } from './support.mjs';
import { binary, eol } from './support.mjs';
{
  const input = { ...eol, encoding: 'binary' as const };
  const invalid: PatchEolChangeV2 = input;
}
