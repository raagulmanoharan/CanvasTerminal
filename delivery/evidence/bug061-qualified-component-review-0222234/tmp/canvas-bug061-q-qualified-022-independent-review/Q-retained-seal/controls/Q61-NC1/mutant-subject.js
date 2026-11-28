import { ResourceEdit } from '@theia/monaco-editor-core/esm/vs/editor/browser/services/bulkEditService.js';
import { SourceProtocolError } from '@canvas/source-runtime';
import { canonicalPath } from '../common/positions.js';

const actionFields = ['title', 'command', 'edit', 'diagnostics', 'kind', 'isPreferred', 'isAI', 'disabled', 'ranges'];
const optionFields = ['overwrite', 'ignoreIfNotExists', 'ignoreIfExists', 'recursive', 'copy', 'folder', 'skipTrashBin', 'maxSize', 'contents'];
const rangeFields = ['startLineNumber', 'startColumn', 'endLineNumber', 'endColumn'];
const fileFields = ['id', 'path', 'version', 'encoding', 'eol', 'eolRevision', 'utf8Bom', 'executable'];
const nativeWriters = new Set(['undoredo.rename', 'undoredo.codeAction']);
const sourceRejection = Symbol.for('canvas.source.provider-rejection.v1');
const stale = message => Object.defineProperty(new SourceProtocolError(message, 'stale_source'), sourceRejection, { value: true });
const resources = edit => [edit.resource, edit.oldResource, edit.newResource].filter(Boolean);
const sameFile = (a, b) => a === undefined ? b === undefined : Boolean(b && fileFields.every(key => a[key] === b[key]));
const sameView = (a, b) => a.length === b.length && a.every((value, index) => Object.is(value, b[index]));
function project(value, fields) {
  const result = { ...value };
  for (const key of fields) if (key in value) result[key] = value[key];
  return result;
}
function projectRange(range) { return range && project(range, rangeFields); }
function projectCommand(command) {
  if (!command) return command;
  const result = project(command, ['id', 'title', 'arguments']);
  if (command.arguments) result.arguments = [...command.arguments];
  return result;
}
function projectEdit(edit) {
  const result = project(edit, ['resource', 'oldResource', 'newResource', 'versionId', 'textEdit', 'options', 'metadata']);
  if (edit.textEdit) {
    result.textEdit = project(edit.textEdit, ['range', 'text', 'eol', 'insertAsSnippet', 'keepWhitespace']);
    if (edit.textEdit.range) result.textEdit.range = projectRange(edit.textEdit.range);
  }
  if (edit.options) result.options = project(edit.options, optionFields);
  return result;
}
// Compare supported observable values, without copying opaque provider data or source text.
function actionView(action, includeEdit = true) {
  const keys = Object.keys(action).filter(key => includeEdit || key !== 'edit').sort();
  const fields = [...new Set([...keys, ...actionFields.filter(key => includeEdit || key !== 'edit')])];
  const view = [keys.join('\0'), ...fields.flatMap(key => [key, action[key]])];
  const command = action.command;
  if (command) view.push(command.id, command.title, command.arguments, ...(command.arguments ?? []));
  for (const range of action.ranges ?? []) view.push(range, ...rangeFields.map(key => range[key]));
  if (includeEdit && action.edit) {
    view.push(action.edit.edits, action.edit.edits.length);
    for (const edit of action.edit.edits) {
      view.push(edit, ...['resource', 'oldResource', 'newResource', 'versionId', 'metadata', 'textEdit', 'options'].map(key => edit[key]));
      if (edit.textEdit) {
        view.push(...['text', 'eol', 'insertAsSnippet', 'keepWhitespace', 'range'].map(key => edit.textEdit[key]));
        if (edit.textEdit.range) view.push(...rangeFields.map(key => edit.textEdit.range[key]));
      }
      if (edit.options) view.push(...optionFields.map(key => edit.options[key]));
    }
  }
  return view;
}

/** Internal native-call provenance. Provider-owned objects never key freshness. */
export class SourceProviderEdits {
  constructor(session) {
    this.session = session;
    this.contexts = new WeakMap(); this.pathIndexes = new WeakMap(); this.actionOwners = new WeakMap();
  }
  paths(files) {
    let paths = this.pathIndexes.get(files);
    if (!paths) { paths = new Map([...files.values()].map(file => [file.path, file])); this.pathIndexes.set(files, paths); }
    return paths;
  }
  assertInitiator(capture) {
    const { binding, model, modelVersion, path, file } = capture;
    const current = this.session.files.get(binding.fileId);
    if (binding.disposed || model.isDisposed() || binding.model.textEditorModel !== model
      || model.getVersionId() !== modelVersion || current?.path !== path
      || this.session.bindingForUri(model.uri) !== binding || (file && !sameFile(file, current))) {
      throw stale('Source provider result has a stale initiating model');
    }
  }
  async begin(binding, earlier) {
    const model = binding.model.textEditorModel;
    const capture = { binding, model, modelVersion: model.getVersionId(), path: canonicalPath(model.uri) };
    this.session.assertWritable(binding.fileId); this.assertInitiator(capture);
    if (earlier) this.assertInitiator(earlier);
    await this.session.flush();
    const files = this.session.files;
    await this.session.publication.settled();
    if (files !== this.session.files || this.session.pending.length) throw stale('Source changed while preparing provider computation; retry the action');
    this.assertInitiator(capture);
    if (earlier) this.assertInitiator(earlier);
    // Production session manifests/descriptors are replaced, never mutated.
    return { ...capture, files, paths: this.paths(files), file: files.get(binding.fileId) };
  }
  context(input) { return this.contexts.get(input) ?? (input && this.contexts.get(input.edits)); }
  transfer(input, edits) {
    const context = this.context(input);
    if (context) this.contexts.set(edits, context);
    return edits;
  }
  convert(input) { return this.transfer(input, Array.isArray(input) ? input : ResourceEdit.convert(input)); }
  wrapWorkspaceEdit(capture, result, earlier, checkOwner) {
    if (!result) return result;
    if (!Array.isArray(result.edits)) throw new SourceProtocolError('Invalid native provider WorkspaceEdit', 'unsupported_writer');
    const wrapped = project(result, ['rejectReason']);
    wrapped.edits = result.edits.map(projectEdit);
    const context = { captures: (earlier ? [earlier, capture] : [capture]).map(c => ({ ...c, files: this.session.files, paths: this.paths(this.session.files), file: this.session.files.get(c.binding.fileId) })), checkOwner };
    this.contexts.set(wrapped, context); this.contexts.set(wrapped.edits, context);
    return wrapped;
  }
  bindCodeAction(item, capture) {
    const original = item.action;
    const previous = this.actionOwners.get(original);
    if (previous && previous.capture !== capture) previous.active = false;
    const owner = previous?.capture === capture ? previous : {
      active: true, capture, view: actionView(original), nonEditView: actionView(original, false), rawEdit: original.edit,
    };
    this.actionOwners.set(original, owner);
    const checkOwner = () => {
      if (!owner.active || !sameView(owner.view, actionView(original))) throw stale('Source code action was reused or changed; request it again');
    };
    const action = project(original, actionFields);
    action.command = projectCommand(original.command);
    action.ranges = original.ranges?.map(projectRange);
    action.edit = original.edit && this.wrapWorkspaceEdit(capture, original.edit, undefined, checkOwner);
    item.action = action;
    Object.defineProperty(item, 'canvasSourceEditGuard', { value: {
      originalAction: original,
      beginResolve: async () => { checkOwner(); const next = await this.begin(capture.binding, capture); checkOwner(); return next; },
      resolved: (next, edit) => {
        if (!owner.active || !sameView(owner.nonEditView, actionView(original, false))
          || (original.edit !== owner.rawEdit && original.edit !== edit)) throw stale('Source code action changed during resolution');
        // A native resolver may install its returned edit on the original candidate.
        // Updating this payload observation never changes either source capture.
        owner.view = actionView(original); owner.rawEdit = original.edit;
        return edit && this.wrapWorkspaceEdit(next, edit, capture, checkOwner);
      },
    } });
    return item;
  }
  assertFresh(input, edits, options = {}) {
    const context = this.context(input);
    if (!context) {
      if (nativeWriters.has(options.code)) throw stale('Native source provider result has no computation basis; request it again');
      return;
    }
    context.checkOwner?.();
    const paths = new Set(edits.flatMap(resources).map(uri => canonicalPath(uri)).filter(path => path !== undefined));
    const currentPaths = this.paths(this.session.files), relevantIds = new Set(), relevantPaths = new Set(paths);
    for (const capture of context.captures) {
      this.assertInitiator(capture); relevantIds.add(capture.binding.fileId); relevantPaths.add(capture.path);
      for (const path of paths) {
        const expected = capture.paths.get(path), current = currentPaths.get(path);
        if (!sameFile(expected, current)) throw stale(`Source provider result is stale for ${path}`);
        if (expected) relevantIds.add(expected.id);
      }
    }
    for (const record of this.session.pending) {
      const destinationChanged = record.request.operations.some(operation => ['create', 'rename'].includes(operation.kind) && relevantPaths.has(operation.path));
      if (destinationChanged || record.fileIds.some(id => relevantIds.has(id))) throw stale('Source provider result conflicts with pending source changes');
    }
  }
  expectedVersion(input, fileId) { return this.context(input)?.captures[0].files.get(fileId)?.version; }
}
