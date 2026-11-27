import type * as V1 from "/workspace/canvas-ide-integration/packages/contracts/src/index.ts";
import type * as V2 from "/workspace/canvas-ide-integration/packages/contracts/src/source-v2.ts";
import * as f from './common.js';
const forged = { ...f.createText, encoding: 'utf8' as const, eol: 'lf' as const, utf8Bom: true }; const rejected: V2.SourceCreateV2 = forged;
