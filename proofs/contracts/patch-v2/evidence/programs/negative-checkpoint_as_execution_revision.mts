// Invalid program: must produce an assignment/shape diagnostic, not an import error.
import type { PatchProposalV2 } from './support.mjs';
import { checkpointId, executionRevision, proposal } from './support.mjs';
{
  const invalid: PatchProposalV2 = { ...proposal, executionRevision: checkpointId };
}
