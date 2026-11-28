// Invalid program: must produce an assignment/shape diagnostic, not an import error.
import type { PatchCreateV2 } from './support.mjs';
import { path, blob } from './support.mjs';
{
  const invalid: PatchCreateV2 = { kind: 'create', path, blob, executable: false, encoding: 'utf8' };
}
