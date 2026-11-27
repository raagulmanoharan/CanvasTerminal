import type * as V1 from "/workspace/canvas-ide-integration/packages/contracts/src/index.ts";
import type * as V2 from "/workspace/canvas-ide-integration/packages/contracts/src/source-v2.ts";
import * as f from './common.js';
const forged = { ...f.createBinary, encoding: 'binary' as const, eol: 'lf' as const }; const rejected: V2.SourceCreateV2 = forged;
