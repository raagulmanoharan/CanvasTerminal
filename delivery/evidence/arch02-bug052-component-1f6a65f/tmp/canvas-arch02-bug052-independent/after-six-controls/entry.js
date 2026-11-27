
import * as monaco from '@theia/monaco-editor-core';
import * as Y from 'yjs';
import {Disposable,DisposableCollection} from '@theia/core/lib/common/disposable';
import {Emitter} from '@theia/core/lib/common/event';
import {SourcePublication} from "/tmp/canvas-arch02-bug052-independent/after/packages/theia-source/src/browser/publication.js";
import {contiguousChange,lfPosition} from "/tmp/canvas-arch02-bug052-independent/after/packages/theia-source/src/common/positions.js";
// Only the wrapper is a fixture; every control below is a real StandaloneEditor.
class MonacoEditor { constructor(control) { this.control=control; this.selection=new Emitter(); this.onSelectionChanged=this.selection.event; } getControl(){return this.control;} }
class SimpleMonacoEditor{}; class MonacoDiffEditor{};
const TextEditorCursorStyle={Line:1},TextEditorLineNumbersStyle={Off:0,On:1,Relative:2,Interval:3};
class TextEditorMain {
    constructor(id, model, editor) {
        this.id = id;
        this.model = model;
        this.onPropertiesChangedEmitter = new Emitter();
        this.toDispose = new DisposableCollection(Disposable.create(() => this.properties = undefined), this.onPropertiesChangedEmitter);
        this.toDisposeOnEditor = new DisposableCollection();
        this.toDispose.push(this.model.onDidChangeOptions(() => this.updateProperties(undefined)));
        this.setEditor(editor);
        this.updateProperties(undefined);
    }
    dispose() {
        this.toDispose.dispose();
    }
    updateProperties(source) {
        this.setProperties(TextEditorPropertiesMain.readFromEditor(this.properties, this.model, this.editor), source);
    }
    setProperties(newProperties, source) {
        const result = newProperties.generateDelta(this.properties, source);
        this.properties = newProperties;
        if (result) {
            this.onPropertiesChangedEmitter.fire(result);
        }
    }
    setEditor(editor) {
        if (this.editor === editor) {
            return;
        }
        this.toDisposeOnEditor.dispose();
        this.toDispose.push(this.toDisposeOnEditor);
        this.editor = editor;
        this.toDisposeOnEditor.push(Disposable.create(() => this.editor = undefined));
        if (this.editor) {
            const monacoEditor = this.editor.getControl();
            this.toDisposeOnEditor.push(this.editor.onSelectionChanged(_ => {
                this.updateProperties();
            }));
            this.toDisposeOnEditor.push(monacoEditor.onDidChangeModel(e => {
                // Ignore visibility-related model changes (null ↔ model) triggered by
                // the setModel(null) workaround in MonacoEditor.handleVisibilityChanged().
                // cf. https://github.com/eclipse-theia/theia/issues/14880
                // Only react to genuine model swaps where both old and new models exist.
                // In practice, this condition is never met because MonacoEditor instances
                // are created with a fixed document and never swap to a different model.
                if (e.oldModelUrl && e.newModelUrl) {
                    this.setEditor(undefined);
                }
            }));
            this.toDisposeOnEditor.push(monacoEditor.onDidChangeCursorSelection(e => {
                this.updateProperties(e.source);
            }));
            this.toDisposeOnEditor.push(monacoEditor.onDidChangeConfiguration(() => {
                this.updateProperties();
            }));
            this.toDisposeOnEditor.push(monacoEditor.onDidLayoutChange(() => {
                this.updateProperties();
            }));
            this.toDisposeOnEditor.push(monacoEditor.onDidScrollChange(() => {
                this.updateProperties();
            }));
            this.updateProperties();
        }
    }
    getId() {
        return this.id;
    }
    getModel() {
        return this.model;
    }
    getProperties() {
        return this.properties;
    }
    get onPropertiesChangedEvent() {
        return this.onPropertiesChangedEmitter.event;
    }
    get diffInformation() {
        if (!(this.editor instanceof MonacoDiffEditor)) {
            return [];
        }
        return this.editor.diffInformation;
    }
    getDiffEditor() {
        return this.editor instanceof MonacoDiffEditor ? this.editor : undefined;
    }
    setSelections(selections) {
        if (this.editor) {
            this.editor.getControl().setSelections(selections);
            return;
        }
        const monacoSelections = selections.map(TextEditorMain.toMonacoSelections);
        this.setProperties(new TextEditorPropertiesMain(monacoSelections, this.properties.options, this.properties.visibleRanges), undefined);
    }
    setConfiguration(newConfiguration) {
        this.setIndentConfiguration(newConfiguration);
        if (!this.editor) {
            return;
        }
        if (newConfiguration.cursorStyle) {
            const newCursorStyle = cursorStyleToString(newConfiguration.cursorStyle);
            this.editor.getControl().updateOptions({
                cursorStyle: newCursorStyle
            });
        }
        if (typeof newConfiguration.lineNumbers !== 'undefined') {
            let lineNumbers;
            switch (newConfiguration.lineNumbers) {
                case TextEditorLineNumbersStyle.On:
                    lineNumbers = 'on';
                    break;
                case TextEditorLineNumbersStyle.Relative:
                    lineNumbers = 'relative';
                    break;
                case TextEditorLineNumbersStyle.Interval:
                    lineNumbers = 'interval';
                    break;
                default:
                    lineNumbers = 'off';
            }
            this.editor.getControl().updateOptions({
                lineNumbers: lineNumbers
            });
        }
    }
    setIndentConfiguration(newConfiguration) {
        if (newConfiguration.tabSize === 'auto' || newConfiguration.insertSpaces === 'auto') {
            const creationOpts = this.model.getOptions();
            let insertSpaces = creationOpts.insertSpaces;
            let tabSize = creationOpts.tabSize;
            if (newConfiguration.insertSpaces !== 'auto' && typeof newConfiguration.insertSpaces !== 'undefined') {
                insertSpaces = newConfiguration.insertSpaces;
            }
            if (newConfiguration.tabSize !== 'auto' && typeof newConfiguration.tabSize !== 'undefined') {
                tabSize = newConfiguration.tabSize;
            }
            this.model.detectIndentation(insertSpaces, tabSize);
            return;
        }
        const newOpts = {};
        if (typeof newConfiguration.insertSpaces !== 'undefined') {
            newOpts.insertSpaces = newConfiguration.insertSpaces;
        }
        if (typeof newConfiguration.tabSize !== 'undefined') {
            newOpts.tabSize = newConfiguration.tabSize;
        }
        if (typeof newConfiguration.indentSize !== 'undefined') {
            if (newConfiguration.indentSize === 'tabSize') {
                newOpts.indentSize = newConfiguration.tabSize;
            }
            else if (typeof newConfiguration.indentSize == 'number') {
                newOpts.indentSize = newConfiguration.indentSize;
            }
        }
        this.model.updateOptions(newOpts);
    }
    revealRange(range, revealType) {
        if (!this.editor || this.editor instanceof SimpleMonacoEditor) {
            return;
        }
        switch (revealType) {
            case TextEditorRevealType.Default:
                this.editor.getControl().revealRange(range, monaco.editor.ScrollType.Smooth);
                break;
            case TextEditorRevealType.InCenter:
                this.editor.getControl().revealRangeInCenter(range, monaco.editor.ScrollType.Smooth);
                break;
            case TextEditorRevealType.InCenterIfOutsideViewport:
                this.editor.getControl().revealRangeInCenterIfOutsideViewport(range, monaco.editor.ScrollType.Smooth);
                break;
            case TextEditorRevealType.AtTop:
                this.editor.getControl().revealRangeAtTop(range, monaco.editor.ScrollType.Smooth);
                break;
            default:
                console.warn(`Unknown revealType: ${revealType}`);
                break;
        }
    }
    applyEdits(versionId, edits, opts) {
        if (this.model.getVersionId() !== versionId) {
            // model changed in the meantime
            return false;
        }
        if (!this.editor) {
            return false;
        }
        if (opts.setEndOfLine === EndOfLine.CRLF && !this.isSimpleWidget(this.model)) {
            this.model.setEOL(monaco.editor.EndOfLineSequence.CRLF);
        }
        else if (opts.setEndOfLine === EndOfLine.LF && !this.isSimpleWidget(this.model)) {
            this.model.setEOL(monaco.editor.EndOfLineSequence.LF);
        }
        else if (opts.setEndOfLine === EndOfLine.CRLF && this.isSimpleWidget(this.model)) {
            this.model.setEOL(1 /* EndOfLineSequence.CRLF */);
        }
        else if (opts.setEndOfLine === EndOfLine.LF && this.isSimpleWidget(this.model)) {
            this.model.setEOL(1 /* EndOfLineSequence.CRLF */);
        }
        const editOperations = [];
        for (const edit of edits) {
            const { range, text } = edit;
            if (!range && !text) {
                continue;
            }
            if (range && range.startLineNumber === range.endLineNumber && range.startColumn === range.endColumn && !edit.text) {
                continue;
            }
            editOperations.push({
                range: range ? monaco.Range.lift(range) : this.editor.getControl().getModel().getFullModelRange(),
                /* eslint-disable-next-line no-null/no-null */
                text: text || null,
                forceMoveMarkers: edit.forceMoveMarkers
            });
        }
        if (opts.undoStopBefore) {
            this.editor.getControl().pushUndoStop();
        }
        this.editor.getControl().executeEdits('MainThreadTextEditor', editOperations);
        if (opts.undoStopAfter) {
            this.editor.getControl().pushUndoStop();
        }
        return true;
    }
    insertSnippet(template, ranges, opts) {
        const snippetController = this.editor?.getControl().getContribution('snippetController2');
        if (!snippetController || !this.editor) {
            return false;
        }
        const selections = ranges.map(r => new monaco.Selection(r.startLineNumber, r.startColumn, r.endLineNumber, r.endColumn));
        this.editor.getControl().setSelections(selections);
        this.editor.focus();
        snippetController.insert(template, {
            undoStopBefore: opts.undoStopBefore,
            undoStopAfter: opts.undoStopAfter,
            adjustWhitespace: !opts.keepWhitespace,
            overwriteBefore: 0,
            overwriteAfter: 0
        });
        return true;
    }
    setDecorations(key, ranges) {
        if (!this.editor) {
            return;
        }
        this.editor.getControl()
            .setDecorationsByType('Plugin decorations', key, ranges.map(option => Object.assign(option, { color: undefined })));
    }
    setDecorationsFast(key, _ranges) {
        if (!this.editor) {
            return;
        }
        const ranges = [];
        const len = Math.floor(_ranges.length / 4);
        for (let i = 0; i < len; i++) {
            ranges[i] = new monaco.Range(_ranges[4 * i], _ranges[4 * i + 1], _ranges[4 * i + 2], _ranges[4 * i + 3]);
        }
        this.editor.getControl().setDecorationsByTypeFast(key, ranges);
    }
    static toMonacoSelections(selection) {
        return new monaco.Selection(selection.selectionStartLineNumber, selection.selectionStartColumn, selection.positionLineNumber, selection.positionColumn);
    }
    isSimpleWidget(model) {
        return !!model.isForSimpleWidget;
    }
}
class TextEditorPropertiesMain {
    constructor(selections, options, visibleRanges) {
        this.selections = selections;
        this.options = options;
        this.visibleRanges = visibleRanges;
    }
    generateDelta(old, source) {
        const result = {
            options: undefined,
            selections: undefined,
            visibleRanges: undefined
        };
        if (!old || !TextEditorPropertiesMain.selectionsEqual(old.selections, this.selections)) {
            result.selections = {
                selections: this.selections,
                source: source
            };
        }
        if (!old || !TextEditorPropertiesMain.optionsEqual(old.options, this.options)) {
            result.options = this.options;
        }
        if (!old || !TextEditorPropertiesMain.rangesEqual(old.visibleRanges, this.visibleRanges)) {
            result.visibleRanges = this.visibleRanges;
        }
        if (result.selections || result.visibleRanges || result.options) {
            return result;
        }
        return undefined;
    }
    static readFromEditor(prevProperties, model, editor) {
        const selections = TextEditorPropertiesMain.getSelectionsFromEditor(prevProperties, editor);
        const options = TextEditorPropertiesMain.getOptionsFromEditor(prevProperties, model, editor);
        const visibleRanges = TextEditorPropertiesMain.getVisibleRangesFromEditor(prevProperties, editor);
        return new TextEditorPropertiesMain(selections, options, visibleRanges);
    }
    static getSelectionsFromEditor(prevProperties, editor) {
        let result = undefined;
        if (editor && editor instanceof MonacoEditor) {
            result = editor.getControl().getSelections() || undefined;
        }
        else if (editor && editor instanceof SimpleMonacoEditor) {
            result = editor.getControl().getSelections()?.map(selection => {
                const monacoSelection = new monaco.Selection(selection.selectionStartLineNumber, selection.selectionStartColumn, selection.positionLineNumber, selection.positionColumn);
                monacoSelection.setStartPosition(selection.startLineNumber, selection.startColumn);
                monacoSelection.setEndPosition(selection.endLineNumber, selection.endColumn);
                return monacoSelection;
            });
        }
        if (!result && prevProperties) {
            result = prevProperties.selections;
        }
        if (!result) {
            result = [new monaco.Selection(1, 1, 1, 1)];
        }
        return result;
    }
    static getOptionsFromEditor(prevProperties, model, editor) {
        if (model.isDisposed()) {
            return prevProperties.options;
        }
        let cursorStyle;
        let lineNumbers;
        if (editor && editor instanceof MonacoEditor) {
            const editorOptions = editor.getControl().getOptions();
            const lineNumbersOpts = editorOptions.get(monaco.editor.EditorOption.lineNumbers);
            cursorStyle = editorOptions.get(monaco.editor.EditorOption.cursorStyle);
            switch (lineNumbersOpts.renderType) {
                case monaco.editor.RenderLineNumbersType.Off:
                    lineNumbers = TextEditorLineNumbersStyle.Off;
                    break;
                case monaco.editor.RenderLineNumbersType.Relative:
                    lineNumbers = TextEditorLineNumbersStyle.Relative;
                    break;
                case monaco.editor.RenderLineNumbersType.Interval:
                    lineNumbers = TextEditorLineNumbersStyle.Interval;
                    break;
                default:
                    lineNumbers = TextEditorLineNumbersStyle.On;
                    break;
            }
        }
        else if (editor && editor instanceof SimpleMonacoEditor) {
            const editorOptions = editor.getControl().getOptions();
            const lineNumbersOpts = editorOptions.get(76 /* EditorOption.lineNumbers */);
            cursorStyle = editorOptions.get(34 /* EditorOption.cursorStyle */);
            switch (lineNumbersOpts.renderType) {
                case 0 /* RenderLineNumbersType.Off */:
                    lineNumbers = TextEditorLineNumbersStyle.Off;
                    break;
                case 2 /* RenderLineNumbersType.Relative */:
                    lineNumbers = TextEditorLineNumbersStyle.Relative;
                    break;
                case 3 /* RenderLineNumbersType.Interval */:
                    lineNumbers = TextEditorLineNumbersStyle.Interval;
                    break;
                default:
                    lineNumbers = TextEditorLineNumbersStyle.On;
                    break;
            }
        }
        else if (prevProperties) {
            cursorStyle = prevProperties.options.cursorStyle;
            lineNumbers = prevProperties.options.lineNumbers;
        }
        else {
            cursorStyle = TextEditorCursorStyle.Line;
            lineNumbers = TextEditorLineNumbersStyle.On;
        }
        const modelOptions = model.getOptions();
        return {
            insertSpaces: modelOptions.insertSpaces,
            indentSize: modelOptions.indentSize,
            tabSize: modelOptions.tabSize,
            cursorStyle,
            lineNumbers,
        };
    }
    static getVisibleRangesFromEditor(prevProperties, editor) {
        if (editor) {
            return editor.getControl().getVisibleRanges();
        }
        return [];
    }
    static selectionsEqual(a, b) {
        if (a.length !== b.length) {
            return false;
        }
        for (let i = 0; i < a.length; i++) {
            if (!a[i].equalsSelection(b[i])) {
                return false;
            }
        }
        return true;
    }
    static optionsEqual(a, b) {
        if (a && !b || !a && b) {
            return false;
        }
        if (!a && !b) {
            return true;
        }
        return (a.tabSize === b.tabSize
            && a.insertSpaces === b.insertSpaces
            && a.indentSize === b.indentSize
            && a.cursorStyle === b.cursorStyle
            && a.lineNumbers === b.lineNumbers);
    }
    static rangesEqual(a, b) {
        if (a.length !== b.length) {
            return false;
        }
        for (let i = 0; i < a.length; i++) {
            if (!a[i].equalsRange(b[i])) {
                return false;
            }
        }
        return true;
    }
}
//# sourceMappingURL=text-editor-main.js.map
class Binding {   install(capturedSelections) {
    if (this.session.draft) { this.refreshDirty(); return; }
    const file = this.session.files.get(this.fileId);
    if (!file) { this.model.resource.notifyReadOnly(); this.refreshDirty(); return; }
    const selections = capturedSelections ?? [];
    const logical = this.session.getText(this.fileId).toString();
    this.applying = true;
    try {
      if (logical !== this.logical) this.model.textEditorModel.applyEdits([contiguousChange(this.logical, logical)]);
      this.logical = logical;
      this.model.textEditorModel.setEOL(file.eol === 'crlf' ? 1 : 0);
      this.model.resourceVersion = file.version;
      this.refreshDirty();
      // TextModel content is installed before its deferred view projections update.
      // Native cursor/property reads must wait for every model's content release.
      this.session.publication.deferNotification(() => {
        if (this.disposed || this.model.textEditorModel.isDisposed()) return;
        const current = this.session.getText(this.fileId).toString();
        for (const { editor, selections: saved } of selections) {
          if (editor.getModel() !== this.model.textEditorModel) continue;
          const restored = saved.map(value => {
            const anchor = Y.createAbsolutePositionFromRelativePosition(value.anchor, this.session.doc);
            const head = Y.createAbsolutePositionFromRelativePosition(value.head, this.session.doc);
            if (!anchor || !head) return undefined;
            const a = lfPosition(current, anchor.index), h = lfPosition(current, head.index);
            return new monaco.Selection(a.lineNumber, a.column, h.lineNumber, h.column);
          }).filter(Boolean);
          if (restored.length) editor.setSelections(restored);
        }
      });
    } finally { this.applying = false; }
  }
 refreshDirty(){} }
window.runProbe=async scenario=>{
 const before=scenario==='grow'?'single base\n':'single base\nlocal history abc\n';
 const after=scenario==='grow'?'single base\nlocal history abc\n':'single base\n';
 const nativeModel=monaco.editor.createModel(before,'plaintext',monaco.Uri.parse('file:///workspace/repo/renamed.txt'));
 const count=scenario==='two-editors'?2:1, editors=[], mains=[], wrappers=[], observed=[];
 for(let index=0;index<count;index++){
  const node=document.createElement('div');node.style.cssText='width:900px;height:240px';document.body.append(node);
  const editor=monaco.editor.create(node,{model:nativeModel,automaticLayout:false,minimap:{enabled:false}});
  editor.setPosition({lineNumber:nativeModel.getLineCount(),column:1});editor.focus();editors.push(editor);
  const wrapper=new MonacoEditor(editor);wrappers.push(wrapper);
  const main=new TextEditorMain('proof-'+index,nativeModel,wrapper);mains.push(main);
  main.onPropertiesChangedEvent(()=>observed.push({index,lines:nativeModel.getLineCount(),range:editor.getVisibleRanges()}));
 }
 await new Promise(resolve=>setTimeout(resolve,30));
 const doc=new Y.Doc(),text=doc.getText('file');text.insert(0,before);
 const relative=Y.createRelativePositionFromTypeIndex(text,text.length);
 if(scenario==='grow')text.insert(text.length,'local history abc\n');else text.delete(after.length,text.length-after.length);
 const publication=new SourcePublication();
 const session={isVariant:()=>false,publication,doc,files:new Map([['file',{eol:'lf',version:2}]]),getText:()=>text};publication.session=session;
 const binding=new Binding();Object.assign(binding,{model:{textEditorModel:nativeModel},session,fileId:'file',logical:before,disposed:false});
 const selections=editors.map(editor=>({editor,selections:[{anchor:relative,head:relative}]}));
 let thrown,replacement,selectionWrites=0;for(const editor of editors){const original=editor.setSelections.bind(editor);editor.setSelections=(...args)=>{selectionWrites++;return original(...args);};}
 try{
  if(scenario==='ordinary')binding.install(selections);
  else publication.install('local-history:probe',[nativeModel],()=>{
   binding.install(selections);
   if(scenario==='closed-control'){for(const editor of editors)editor.dispose();binding.disposed=true;}
   if(scenario==='rebound-control'){replacement=monaco.editor.createModel('replacement\nsecond\nthird\n','plaintext');for(const editor of editors){editor.setModel(replacement);editor.setPosition({lineNumber:4,column:1});}}
  });
 }catch(error){thrown={message:error.message,stack:error.stack};}
 await new Promise(resolve=>setTimeout(resolve,100));
 const live=scenario!=='closed-control';
 const result={scenario,thrown,before,after,text:nativeModel.getValue(),lines:nativeModel.getLineCount(),selectionWrites,
  selections:live?editors.map(editor=>editor.getSelection()):[],visibleRanges:live?editors.map(editor=>editor.getVisibleRanges()):[],boundToReplacement:replacement?editors.every(editor=>editor.getModel()===replacement):undefined,observed};
 for(const main of mains)main.dispose();for(const wrapper of wrappers)wrapper.selection.dispose();for(const editor of editors)editor.dispose();replacement?.dispose();nativeModel.dispose();doc.destroy();return result;
};