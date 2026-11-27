import type * as V1 from "/workspace/canvas-ide-integration/packages/contracts/src/index.ts";
import type * as V2 from "/workspace/canvas-ide-integration/packages/contracts/src/source-v2.ts";
import * as f from './common.js';
const rejected: V2.SourceCreateV2 = { kind: 'create', fileId: f.fileA, path: f.path, blob: f.hash, encoding: 'utf8', executable: false };
