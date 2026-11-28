// Invalid program: must produce an assignment/shape diagnostic, not an import error.
import type { SavedAcknowledgment, PatchResultV2 } from './support.mjs';
{
  const invalid: PatchResultV2<SavedAcknowledgment> = { ok: true };
}
