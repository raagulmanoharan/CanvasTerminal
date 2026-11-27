import type * as V1 from "/workspace/canvas-ide-integration/packages/contracts/src/index.ts";
import type * as V2 from "/workspace/canvas-ide-integration/packages/contracts/src/source-v2.ts";
import * as f from './common.js';
const forged = { ...f.binaryManifest, eolRevision: f.sourceId }; const rejected: V2.ManifestFileV2 = forged;
