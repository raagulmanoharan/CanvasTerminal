import type * as V1 from "/workspace/canvas-ide-integration/packages/contracts/src/index.ts";
import type * as V2 from "/workspace/canvas-ide-integration/packages/contracts/src/source-v2.ts";
import * as f from './common.js';
const rejected: V2.SetEolV2 = { kind: 'set_eol', fileId: f.fileA, expectedVersion: f.version, eol: 'lf' };
