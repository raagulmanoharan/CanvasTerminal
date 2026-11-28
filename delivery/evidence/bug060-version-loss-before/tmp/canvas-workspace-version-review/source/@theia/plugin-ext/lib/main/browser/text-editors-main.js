// *****************************************************************************
// Copyright (C) 2018 Red Hat, Inc. and others.
//
// This program and the accompanying materials are made available under the
// terms of the Eclipse Public License v. 2.0 which is available at
// http://www.eclipse.org/legal/epl-2.0.
//
// This Source Code may also be made available under the following Secondary
// Licenses when the conditions for such availability set forth in the Eclipse
// Public License v. 2.0 are satisfied: GNU General Public License, version 2
// with the GNU Classpath Exception which is available at
// https://www.gnu.org/software/classpath/license.html.
//
// SPDX-License-Identifier: EPL-2.0 OR GPL-2.0-only WITH Classpath-exception-2.0
// *****************************************************************************
import { MAIN_RPC_CONTEXT, WorkspaceNotebookCellEditDto, } from '../../common/plugin-api-rpc.js';
import { Disposable, DisposableCollection } from '@theia/core/lib/common/disposable';
import { disposed } from '../../common/errors.js';
import { toMonacoWorkspaceEdit } from './languages-main.js';
import { MonacoBulkEditService } from '@theia/monaco/lib/browser/monaco-bulk-edit-service';
import { Endpoint } from '@theia/core/lib/browser/endpoint';
import * as monaco from '@theia/monaco-editor-core';
import { ResourceEdit } from '@theia/monaco-editor-core/esm/vs/editor/browser/services/bulkEditService.js';
import { StandaloneServices } from '@theia/monaco-editor-core/esm/vs/editor/standalone/browser/standaloneServices.js';
import { ICodeEditorService } from '@theia/monaco-editor-core/esm/vs/editor/browser/services/codeEditorService.js';
import { ArrayUtils, URI } from '@theia/core';
import { DiffUris } from '@theia/core/lib/browser/diff-uris';
import { TextEditorChangeKind } from '../../plugin/types-impl.js';
import { Change } from '@theia/scm/lib/browser/dirty-diff/diff-computer';
import { ScmDecorationsService } from '@theia/scm/lib/browser/decorations/scm-decorations-service';
import { toNotebookWorspaceEdit } from './notebooks/notebooks-main.js';
import { NotebookService } from '@theia/notebook/lib/browser';
export class TextEditorsMainImpl {
    constructor(editorsAndDocuments, documents, rpc, container) {
        this.editorsAndDocuments = editorsAndDocuments;
        this.documents = documents;
        this.toDispose = new DisposableCollection();
        this.editorsToDispose = new Map();
        this.fileEndpoint = new Endpoint({ path: 'file' }).getRestUrl();
        this.proxy = rpc.getProxy(MAIN_RPC_CONTEXT.TEXT_EDITORS_EXT);
        this.bulkEditService = container.get(MonacoBulkEditService);
        this.notebookService = container.get(NotebookService);
        this.scmDecorationsService = container.get(ScmDecorationsService);
        this.toDispose.push(editorsAndDocuments);
        this.toDispose.push(editorsAndDocuments.onTextEditorAdd(editors => editors.forEach(this.onTextEditorAdd, this)));
        this.toDispose.push(editorsAndDocuments.onTextEditorRemove(editors => editors.forEach(this.onTextEditorRemove, this)));
        this.toDispose.push(this.scmDecorationsService.onDirtyDiffUpdate(update => this.onDirtyDiffUpdate(update)));
    }
    dispose() {
        this.toDispose.dispose();
    }
    onTextEditorAdd(editor) {
        const id = editor.getId();
        const toDispose = new DisposableCollection(editor.onPropertiesChangedEvent(e => {
            this.proxy.$acceptEditorPropertiesChanged(id, e);
        }), Disposable.create(() => this.editorsToDispose.delete(id)));
        this.editorsToDispose.set(id, toDispose);
        this.toDispose.push(toDispose);
        const diffEditor = editor.getDiffEditor();
        if (diffEditor) {
            const pushDiffEditorInfo = () => this.pushDiffEditorDiffInformation(id, editor);
            toDispose.push(diffEditor.diffEditor.onDidUpdateDiff(pushDiffEditorInfo));
            pushDiffEditorInfo();
        }
    }
    onDirtyDiffUpdate(update) {
        const editorUri = update.editor.uri.toString();
        const editorIds = this.findEditorIdsByUri(editorUri, true);
        if (editorIds.length === 0) {
            return;
        }
        const originalUri = update.previousRevisionUri?.toComponents();
        const changes = update.changes.map(change => {
            let kind;
            if (Change.isAddition(change)) {
                kind = TextEditorChangeKind.Addition;
            }
            else if (Change.isRemoval(change)) {
                kind = TextEditorChangeKind.Deletion;
            }
            else {
                kind = TextEditorChangeKind.Modification;
            }
            return {
                original: {
                    startLineNumber: change.previousRange.start + 1,
                    endLineNumberExclusive: change.previousRange.end + 1
                },
                modified: {
                    startLineNumber: change.currentRange.start + 1,
                    endLineNumberExclusive: change.currentRange.end + 1
                },
                kind
            };
        });
        // Push diff information to all editors with this URI (regular editors and diff editor modified sides).
        for (const editorId of editorIds) {
            const editor = this.editorsAndDocuments.getEditor(editorId);
            if (!editor) {
                continue;
            }
            const model = editor.getModel();
            const modifiedUri = URI.fromComponents(model.uri).toComponents();
            this.proxy.$acceptEditorDiffInformation(editorId, [{
                    documentVersion: model.getVersionId(),
                    original: originalUri,
                    modified: modifiedUri,
                    changes,
                    isStale: false
                }]);
        }
    }
    pushDiffEditorDiffInformation(id, editor) {
        const diffEditor = editor.getDiffEditor();
        if (!diffEditor) {
            return;
        }
        let originalUri;
        let modifiedUri;
        try {
            const [left, right] = DiffUris.decode(diffEditor.uri);
            originalUri = left.toComponents();
            modifiedUri = right.toComponents();
        }
        catch {
            // Not a valid DiffUri; fall back to model URIs
            originalUri = new URI(diffEditor.originalModel.uri).toComponents();
            modifiedUri = new URI(diffEditor.modifiedModel.uri).toComponents();
        }
        const lineChanges = diffEditor.diffInformation;
        const changes = lineChanges.map(change => {
            let kind;
            if (change.originalEndLineNumber === 0) {
                kind = TextEditorChangeKind.Addition;
            }
            else if (change.modifiedEndLineNumber === 0) {
                kind = TextEditorChangeKind.Deletion;
            }
            else {
                kind = TextEditorChangeKind.Modification;
            }
            // ILineChange uses 1-based lines where 0 means empty range.
            // TextEditorLineRange uses 1-based startLineNumber and endLineNumberExclusive.
            const toLineRange = (start, end) => end === 0
                ? { startLineNumber: start + 1, endLineNumberExclusive: start + 1 }
                : { startLineNumber: start, endLineNumberExclusive: end + 1 };
            return {
                original: toLineRange(change.originalStartLineNumber, change.originalEndLineNumber),
                modified: toLineRange(change.modifiedStartLineNumber, change.modifiedEndLineNumber),
                kind
            };
        });
        const model = editor.getModel();
        this.proxy.$acceptEditorDiffInformation(id, [{
                documentVersion: model.getVersionId(),
                original: originalUri,
                modified: modifiedUri,
                changes,
                isStale: false
            }]);
    }
    findEditorIdsByUri(uri, excludeDiffEditors = false) {
        const ids = [];
        for (const id of this.editorsToDispose.keys()) {
            const editor = this.editorsAndDocuments.getEditor(id);
            if (editor && editor.getModel().uri.toString() === uri) {
                if (excludeDiffEditors && editor.getDiffEditor()) {
                    continue;
                }
                ids.push(id);
            }
        }
        return ids;
    }
    onTextEditorRemove(id) {
        const disposables = this.editorsToDispose.get(id);
        if (disposables) {
            disposables.dispose();
        }
    }
    $tryShowTextDocument(uri, options) {
        return this.documents.$tryShowDocument(uri, options);
    }
    $trySetOptions(id, options) {
        if (!this.editorsAndDocuments.getEditor(id)) {
            return Promise.reject(disposed(`TextEditor: ${id}`));
        }
        this.editorsAndDocuments.getEditor(id).setConfiguration(options);
        return Promise.resolve();
    }
    $trySetSelections(id, selections) {
        if (!this.editorsAndDocuments.getEditor(id)) {
            return Promise.reject(disposed(`TextEditor: ${id}`));
        }
        this.editorsAndDocuments.getEditor(id).setSelections(selections);
        return Promise.resolve();
    }
    $tryRevealRange(id, range, revealType) {
        if (!this.editorsAndDocuments.getEditor(id)) {
            return Promise.reject(disposed(`TextEditor(${id})`));
        }
        this.editorsAndDocuments.getEditor(id).revealRange(new monaco.Range(range.startLineNumber, range.startColumn, range.endLineNumber, range.endColumn), revealType);
        return Promise.resolve();
    }
    $tryApplyEdits(id, modelVersionId, edits, opts) {
        if (!this.editorsAndDocuments.getEditor(id)) {
            return Promise.reject(disposed(`TextEditor(${id})`));
        }
        return Promise.resolve(this.editorsAndDocuments.getEditor(id).applyEdits(modelVersionId, edits, opts));
    }
    async $tryApplyWorkspaceEdit(dto, metadata) {
        const [notebookEdits, monacoEdits] = ArrayUtils.partition(dto.edits, edit => WorkspaceNotebookCellEditDto.is(edit));
        try {
            if (notebookEdits.length > 0) {
                const workspaceEdit = toNotebookWorspaceEdit({ edits: notebookEdits });
                return this.notebookService.applyWorkspaceEdit(workspaceEdit);
            }
            if (monacoEdits.length > 0) {
                const workspaceEdit = toMonacoWorkspaceEdit({ edits: monacoEdits });
                const edits = ResourceEdit.convert(workspaceEdit);
                const { isApplied } = await this.bulkEditService.apply(edits, { respectAutoSaveConfig: metadata?.isRefactoring });
                return isApplied;
            }
            return false;
        }
        catch {
            return false;
        }
    }
    $tryInsertSnippet(id, template, ranges, opts) {
        if (!this.editorsAndDocuments.getEditor(id)) {
            return Promise.reject(disposed(`TextEditor(${id})`));
        }
        return Promise.resolve(this.editorsAndDocuments.getEditor(id).insertSnippet(template, ranges, opts));
    }
    $registerTextEditorDecorationType(key, options) {
        this.injectRemoteUris(options);
        StandaloneServices.get(ICodeEditorService).registerDecorationType('Plugin decoration', key, options);
        this.toDispose.push(Disposable.create(() => this.$removeTextEditorDecorationType(key)));
    }
    injectRemoteUris(options) {
        if (options.before) {
            options.before.contentIconPath = this.toRemoteUri(options.before.contentIconPath);
        }
        if (options.after) {
            options.after.contentIconPath = this.toRemoteUri(options.after.contentIconPath);
        }
        if ('gutterIconPath' in options) {
            options.gutterIconPath = this.toRemoteUri(options.gutterIconPath);
        }
        if ('dark' in options && options.dark) {
            this.injectRemoteUris(options.dark);
        }
        if ('light' in options && options.light) {
            this.injectRemoteUris(options.light);
        }
    }
    toRemoteUri(uri) {
        if (uri && uri.scheme === 'file') {
            return this.fileEndpoint.withQuery(URI.fromComponents(uri).toString()).toComponents();
        }
        return uri;
    }
    $removeTextEditorDecorationType(key) {
        StandaloneServices.get(ICodeEditorService).removeDecorationType(key);
    }
    $tryHideEditor(id) {
        return this.editorsAndDocuments.hideEditor(id);
    }
    $trySetDecorations(id, key, ranges) {
        if (!this.editorsAndDocuments.getEditor(id)) {
            return Promise.reject(disposed(`TextEditor(${id})`));
        }
        this.editorsAndDocuments.getEditor(id).setDecorations(key, ranges);
        return Promise.resolve();
    }
    $trySetDecorationsFast(id, key, ranges) {
        if (!this.editorsAndDocuments.getEditor(id)) {
            return Promise.reject(disposed(`TextEditor(${id})`));
        }
        this.editorsAndDocuments.getEditor(id).setDecorationsFast(key, ranges);
        return Promise.resolve();
    }
    $save(uri) {
        return this.editorsAndDocuments.save(URI.fromComponents(uri)).then(u => u?.toComponents());
    }
    $saveAs(uri) {
        return this.editorsAndDocuments.saveAs(URI.fromComponents(uri)).then(u => u?.toComponents());
    }
    $saveAll(includeUntitled) {
        return this.editorsAndDocuments.saveAll(includeUntitled);
    }
    $getDiffInformation(id) {
        return Promise.resolve(this.editorsAndDocuments.getDiffInformation(id));
    }
}
//# sourceMappingURL=text-editors-main.js.map