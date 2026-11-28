// Invalid program: must produce an assignment/shape diagnostic, not an import error.
import type { PatchErrorCodeV2 } from './support.mjs';
{
  const invalid: PatchErrorCodeV2 = 'provider_unavailable';
}
