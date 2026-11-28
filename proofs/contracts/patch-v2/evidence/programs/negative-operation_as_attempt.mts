// Invalid program: must produce an assignment/shape diagnostic, not an import error.
import type { PatchProposalV2 } from './support.mjs';
import { operationId, proposal } from './support.mjs';
{
  const invalid: PatchProposalV2 = { ...proposal, producerAttemptId: operationId };
}
