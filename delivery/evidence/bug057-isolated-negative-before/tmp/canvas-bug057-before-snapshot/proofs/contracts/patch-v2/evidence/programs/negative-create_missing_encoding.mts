// Invalid program: must produce an assignment/shape diagnostic, not an import error.
import type { PatchCreateV2 } from './support.mjs';
import { legacyCreate } from './support.mjs';
{
  const invalid: PatchCreateV2 = legacyCreate;
}
