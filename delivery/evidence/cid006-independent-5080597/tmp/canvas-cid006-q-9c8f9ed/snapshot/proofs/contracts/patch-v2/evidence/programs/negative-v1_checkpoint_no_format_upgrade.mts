// Invalid program: must produce an assignment/shape diagnostic, not an import error.
import type { CheckpointV2 } from './support.mjs';
import { legacyCheckpoint } from './support.mjs';
{
  const invalid: CheckpointV2 = legacyCheckpoint;
}
