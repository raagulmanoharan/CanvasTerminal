import {createSourceDoc,decodeSubmission,decodeResult,decodeSessionInfo,Y} from '@canvas/source-runtime';
import type {SourceSubmissionV2} from '@canvas/contracts/source-v2.js';
const doc:Y.Doc=createSourceDoc();
const submission:SourceSubmissionV2=decodeSubmission({});
const session=decodeResult({},decodeSessionInfo);
void [doc,submission,session];
