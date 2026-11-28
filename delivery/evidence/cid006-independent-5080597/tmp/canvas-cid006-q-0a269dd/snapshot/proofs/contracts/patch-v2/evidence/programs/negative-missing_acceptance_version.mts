// Invalid program: must produce an assignment/shape diagnostic, not an import error.
import type { PatchAcceptanceV2 } from './support.mjs';
import { legacyAcceptance } from './support.mjs';
{
  const invalid: PatchAcceptanceV2 = legacyAcceptance;
}
