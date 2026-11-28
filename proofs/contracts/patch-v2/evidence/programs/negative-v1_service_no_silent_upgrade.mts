// Invalid program: must produce an assignment/shape diagnostic, not an import error.
import type { PatchServiceV2 } from './support.mjs';
import { legacyService } from './support.mjs';
{
  const invalid: PatchServiceV2 = legacyService;
}
