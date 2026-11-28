// Exact source slices are evaluated with their ordinary imported dependencies.
// Service tokens, provider/model/transport sinks and event tracing are controlled.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { Emitter } from './source/node_modules/@theia/monaco-editor-core/esm/vs/base/common/event.js';
import { CancellationToken, CancellationTokenSource } from './source/node_modules/@theia/monaco-editor-core/esm/vs/base/common/cancellation.js';
import { CancellationError, isCancellationError } from './source/node_modules/@theia/monaco-editor-core/esm/vs/base/common/errors.js';
import { Disposable, DisposableStore } from './source/node_modules/@theia/monaco-editor-core/esm/vs/base/common/lifecycle.js';
import { coalesce, equals, isNonEmptyArray } from './source/node_modules/@theia/monaco-editor-core/esm/vs/base/common/arrays.js';
import { HierarchicalKind } from './source/node_modules/@theia/monaco-editor-core/esm/vs/base/common/hierarchicalKind.js';
import { Range } from './source/node_modules/@theia/monaco-editor-core/esm/vs/editor/common/core/range.js';
import { CodeActionKind, filtersAction, mayIncludeActionsOfKind } from './source/node_modules/@theia/monaco-editor-core/esm/vs/editor/contrib/codeAction/common/types.js';
import { ResourceTextEdit } from './source/node_modules/@theia/monaco-editor-core/esm/vs/editor/browser/services/bulkEditService.js';
import { SourceProofControls } from './source/packages/theia-source/src/browser/proof-controls.js';
import { canonicalPath } from './source/packages/theia-source/src/common/positions.js';
const inputs = JSON.parse(fs.readFileSync(new URL('inputs.json', import.meta.url))), hash = value => createHash('sha256').update(value).digest('hex');
const slice = name => { const origin = inputs.extractions[name], bytes = fs.readFileSync(new URL(origin.output, import.meta.url)); assert.equal(hash(bytes), origin.outputSha256); return bytes.toString(); };
export { CancellationToken, CancellationTokenSource, Range };
export function nativeHarness(f) {
  const unexpected = [], commands = [], messages = [], telemetry = [], timers = new Set(), sets = [], emitters = new Map(); let modelSubscriptions = 0, registrySubscriptions = 0;
  const externalError = error => { unexpected.push({ name: error.name, code: error.code, message: error.message }); f.note('native-external-error', { code: error.code ?? null, message: error.message }); };
  const RenameSkeleton = new Function('nls','Range','CancellationError', slice('RenameSkeleton') + '; return RenameSkeleton;')({ localize: (_id, message) => message }, Range, CancellationError);
  const CodeActionItem = new Function('onUnexpectedExternalError', slice('CodeActionItem') + '; return CodeActionItem;')(externalError);
  const ModelCTS = new Function('CancellationTokenSource', slice('TextModelCancellationTokenSource') + '; return TextModelCancellationTokenSource;')(CancellationTokenSource);
  const startTimer = (callback, delay) => { const handle = setTimeout(callback, delay); timers.add(handle); f.note('discovery-timer-start', { delay }); return handle; };
  const stopTimer = handle => { clearTimeout(handle); assert.ok(timers.delete(handle), 'Native discovery clears an owned timer exactly once'); f.note('discovery-timer-cleared'); };
  const getCodeActions = new Function('Disposable','DisposableStore','coalesce','equals','isNonEmptyArray','TextModelCancellationTokenSource','CodeActionKind','CodeActionItem','filtersAction','mayIncludeActionsOfKind','HierarchicalKind','isCancellationError','onUnexpectedExternalError','setTimeout','clearTimeout', slice('getCodeActions') + '; return getCodeActions;')(Disposable,DisposableStore,coalesce,equals,isNonEmptyArray,ModelCTS,CodeActionKind,CodeActionItem,filtersAction,mayIncludeActionsOfKind,HierarchicalKind,isCancellationError,externalError,startTimer,stopTimer);
  const keys = Object.fromEntries(['bulk','command','telemetry','notification','signal'].map(name => [name, Symbol(name)]));
  const applyCodeAction = new Function('IBulkEditService','ICommandService','ITelemetryService','INotificationService','IAccessibilitySignalService','CancellationToken','AccessibilitySignal','ApplyCodeActionReason','EditSources','languages','CODE_ACTION_SOUND_APPLIED_DURATION','nls', slice('applyCodeAction') + '; return applyCodeAction;')(keys.bulk,keys.command,keys.telemetry,keys.notification,keys.signal,CancellationToken,{ codeActionTriggered:'trigger',codeActionApplied:'applied' },{ OnSave:'onSave' },{ codeAction: x => x },{ ProviderId:{ fromExtensionId: id => id } },1000,{localize:(_id,text)=>text});
  const Service = new Function('MonacoBulkEditService','ResourceTextEdit','canonicalPath', 'return ' + slice('SourceBulkEditService'))(class { apply(input, options) { return f.nativeFallback ? f.nativeFallback(input, options) : { isApplied:false, controlledNoncanonicalFallback:true }; } },ResourceTextEdit,canonicalPath);
  f.session.configuration = { proofInstrumentation:true }; f.session.revision = { id:'controlled-native-1', sequence:1, writerEpoch:1, scope:{tenantId:'q-component',roomId:'q-component',workspaceId:'q-component'} };
  f.session.proofControls = new SourceProofControls(f.session); const service = new Service(); service.sourceSession = f.session;
  for (const [key, model] of f.native) {
    const emitter = new Emitter(); emitters.set(key, emitter);
    model.onDidChangeContent = listener => { modelSubscriptions++; let live = true; const d = emitter.event(listener); return { dispose() { if (live) { live=false; modelSubscriptions--; d.dispose(); } } }; };
  }
  const binding = f.bindings.get('A'), model = f.native.get('A');
  const originalHooks = new Function('session','return ({' + slice('SourceBindingHooks') + '\n});').call(binding,f.session);
  model.canvasSourceAdapter = { ...originalHooks, async beginWorkspaceEdit() { const capture = await originalHooks.beginWorkspaceEdit(); f.note('native-capture-complete', { versions:[...capture.files.values()].map(file=>({id:file.id,version:file.version})), modelVersion:capture.modelVersion }); return capture; } };
  const install = (key,...args) => { const before=f.native.get(key).value, result=f.install(key,...args); const seq=f.session.revision.sequence+1; f.session.revision={...f.session.revision,id:'controlled-native-'+seq,sequence:seq}; if (before!==f.native.get(key).value) emitters.get(key).fire({}); return result; };
  const accessor = { get(key) {
    if(key===keys.bulk)return service;
    if(key===keys.command)return {executeCommand(...args){commands.push(args);f.note('native-command',{args});}};
    if(key===keys.telemetry)return {publicLog2(...args){telemetry.push(args);}};
    if(key===keys.notification)return {error(message){messages.push(message);f.note('native-notification',{message});}};
    if(key===keys.signal)return {playSignal(){}};
    throw Error('Unexpected service token');
  } };
  return { service, commands, messages, unexpected, telemetry, install, controls:f.session.proofControls,
    rename(provider,token=CancellationToken.None){return new RenameSkeleton(model,{lineNumber:1,column:18},{ordered:()=>[provider]}).provideRenameEdits('renamedValue',token);},
    async actions(provider,token=CancellationToken.None,queryModel=model){
      const emitter=new Emitter(),registry={all:()=>[provider],onDidChange(listener){registrySubscriptions++;let live=true;const d=emitter.event(listener);return{dispose(){if(live){live=false;registrySubscriptions--;d.dispose();}}};}};
      try{const set=await getCodeActions(registry,queryModel,new Range(1,1,1,18),{type:1,filter:{includeSourceActions:true}},{report(){f.note('native-provider-progress');}},token);sets.push(set);return set;}finally{emitter.dispose();}
    },
    apply(item,token=CancellationToken.None){return applyCodeAction(accessor,item,'fromCodeActions',undefined,token);},
    counters(){return{modelSubscriptions,registrySubscriptions,discoveryTimers:timers.size};},
    close(){for(const set of sets)set.dispose();for(const timer of timers)clearTimeout(timer);for(const emitter of emitters.values())emitter.dispose();},
  };
}
