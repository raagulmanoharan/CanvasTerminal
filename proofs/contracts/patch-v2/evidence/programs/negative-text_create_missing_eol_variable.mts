// Invalid program: must produce an assignment/shape diagnostic, not an import error.
import type { PatchCreateV2 } from './support.mjs';
import { path, blob } from './support.mjs';
{
  const input = { kind: 'create' as const, path, blob, executable: false, encoding: 'utf8' as const };
  const invalid: PatchCreateV2 = input;
}
