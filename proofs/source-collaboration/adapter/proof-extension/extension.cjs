// Local proof instrumentation: every document/edit/write operation uses real APIs.
const vscode = require('vscode');
const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash } = require('node:crypto');

function uri(relative) {
  if (typeof relative !== 'string' || !relative || relative.startsWith('/') || relative.includes('\\') || relative.split('/').some(part => !part || part === '.' || part === '..')) throw Error('Expected a canonical relative fixture path');
  return vscode.Uri.file(path.join('/workspace/repo', relative));
}
function snapshot(paths) {
  const all = vscode.workspace.textDocuments;
  return {
    observedAt: Date.now(),
    openUris: all.filter(document => document.uri.fsPath.startsWith('/workspace/repo/')).map(document => document.uri.toString()).sort(),
    documents: paths.map(relative => {
      const target = uri(relative); const document = all.find(value => value.uri.toString() === target.toString());
      return document ? { path: relative, uri: target.toString(), text: document.getText(), eol: document.eol, version: document.version, isDirty: document.isDirty, isClosed: document.isClosed, languageId: document.languageId } : { path: relative, uri: target.toString(), absent: true };
    }),
  };
}
function activate(context) {
  if (process.env.CANVAS_COLLABORATIVE_SOURCE !== '1') return;
  const observers = new Map();
  const register = (id, handler) => context.subscriptions.push(vscode.commands.registerCommand(`canvasSourceProof.${id}`, handler));
  register('snapshot', paths => snapshot(paths));
  register('observe', async ({ paths, nonce }) => {
    if (!Array.isArray(paths) || paths.length > 32 || typeof nonce !== 'string' || !/^[A-Za-z0-9_-]{1,80}$/.test(nonce)) throw Error('Invalid observation request');
    paths.forEach(uri);
    observers.get(nonce)?.subscriptions.forEach(value => value.dispose());
    const observer = { paths, nonce, events: [], subscriptions: [] };
    const capture = (kind, details) => {
      const entry = { kind, ...details, ...snapshot(paths) };
      if (observer.events.length >= 2048) throw Error('Proof observation buffer exceeded');
      observer.events.push(entry);
    };
    observer.subscriptions.push(
      vscode.workspace.onDidChangeTextDocument(event => capture('change', { uri: event.document.uri.toString(), changes: event.contentChanges.map(change => ({ range: change.range, rangeOffset: change.rangeOffset, rangeLength: change.rangeLength, text: change.text })) })),
      vscode.workspace.onDidSaveTextDocument(document => capture('save', { uri: document.uri.toString(), isDirtyAtCallback: document.isDirty })),
      vscode.workspace.onDidOpenTextDocument(document => capture('open', { uri: document.uri.toString() })),
      vscode.workspace.onDidCloseTextDocument(document => capture('close', { uri: document.uri.toString() })),
      vscode.workspace.onDidCreateFiles(event => capture('create-files', { uris: event.files.map(file => file.toString()) })),
      vscode.workspace.onDidRenameFiles(event => capture('rename-files', { files: event.files.map(file => ({ oldUri: file.oldUri.toString(), newUri: file.newUri.toString() })) })),
      vscode.workspace.onDidDeleteFiles(event => capture('delete-files', { uris: event.files.map(file => file.toString()) })),
    );
    context.subscriptions.push(...observer.subscriptions); observers.set(nonce, observer);
    return { nonce, ...snapshot(paths) };
  });
  register('observations', async nonce => {
    const observer = observers.get(nonce); if (!observer) throw Error('Unknown observation nonce');
    const report = { nonce, vscodeVersion: vscode.version, events: observer.events, current: snapshot(observer.paths), frontend: await vscode.commands.executeCommand('canvas.source.inspect') };
    const directory = path.join(process.env.HOME, 'canvas-source-proof');
    await fs.mkdir(directory, { recursive: true, mode: 0o700 });
    const filename = path.join(directory, `${nonce}.json`);
    await fs.writeFile(filename, JSON.stringify(report, null, 2), { mode: 0o600 });
    return { ...report, reportPath: filename };
  });
  register('apply', async ({ operations }) => {
    if (!Array.isArray(operations) || operations.length > 128) throw Error('Invalid proof WorkspaceEdit');
    const edit = new vscode.WorkspaceEdit();
    for (const operation of operations) {
      const target = uri(operation.path);
      if (operation.kind === 'text') {
        const { startLine, startCharacter, endLine, endCharacter } = operation;
        edit.replace(target, new vscode.Range(startLine, startCharacter, endLine, endCharacter), operation.text);
      } else if (operation.kind === 'create') edit.createFile(target, operation.options);
      else if (operation.kind === 'rename') edit.renameFile(target, uri(operation.newPath), operation.options);
      else if (operation.kind === 'delete') edit.deleteFile(target, operation.options);
      else if (operation.kind === 'eol') edit.set(target, [vscode.TextEdit.setEndOfLine(operation.eol)]);
      else throw Error('Unsupported proof edit kind');
    }
    return { isApplied: await vscode.workspace.applyEdit(edit), snapshot: snapshot([...new Set(operations.flatMap(operation => [operation.path, operation.newPath].filter(Boolean)))]) };
  });
  register('save', async relative => { const document = await vscode.workspace.openTextDocument(uri(relative)); return { saved: await document.save(), snapshot: snapshot([relative]) }; });
  register('format', async relative => { const document = await vscode.workspace.openTextDocument(uri(relative)); await vscode.window.showTextDocument(document); await vscode.commands.executeCommand('editor.action.formatDocument'); return snapshot([relative]); });
  register('writeProbe', async ({ path: relative, kind, text }) => {
    const target = uri(relative); const bytes = Buffer.from(text, 'utf8');
    try {
      if (kind === 'vscode-fs') await vscode.workspace.fs.writeFile(target, bytes);
      else if (kind === 'node-fs') await fs.writeFile(target.fsPath, bytes);
      else throw Error('Unsupported probe writer');
      return { writer: kind, path: relative, succeeded: true };
    } catch (error) { return { writer: kind, path: relative, succeeded: false, code: error.code, message: error.message }; }
  });
  register('task', async ({ nonce, script }) => {
    if (typeof nonce !== 'string' || !/^[A-Za-z0-9_-]{1,80}$/.test(nonce) || typeof script !== 'string' || script.length > 16384) throw Error('Invalid native task proof request');
    const report = { nonce, scriptSha256: createHash('sha256').update(script).digest('hex'), events: [] };
    const task = new vscode.Task({ type: 'canvas-source-proof', nonce }, vscode.TaskScope.Workspace, `Source proof ${nonce}`, 'canvas-source-proof', new vscode.ShellExecution(process.execPath, ['-e', script]));
    task.presentationOptions = { reveal: vscode.TaskRevealKind.Always, panel: vscode.TaskPanelKind.Dedicated, clear: true };
    let resolveEnd, rejectEnd, timer, execution;
    const ended = new Promise((resolve, reject) => { resolveEnd = resolve; rejectEnd = reject; });
    ended.catch(() => {});
    const subscriptions = [
      vscode.tasks.onDidStartTaskProcess(event => {
        if (event.execution.task.definition.nonce !== nonce) return;
        report.events.push({ kind: 'start-process', at: Date.now(), taskName: event.execution.task.name, processId: event.processId });
      }),
      vscode.tasks.onDidEndTaskProcess(event => {
        if (event.execution.task.definition.nonce !== nonce) return;
        report.events.push({ kind: 'end-process', at: Date.now(), taskName: event.execution.task.name, exitCode: event.exitCode });
        resolveEnd(event.exitCode);
      }),
    ];
    try {
      timer = setTimeout(() => rejectEnd(Error('Native task process did not finish within 30 seconds')), 30000);
      execution = await vscode.tasks.executeTask(task);
      report.exitCode = await ended;
      if (!report.events.some(event => event.kind === 'start-process' && Number.isSafeInteger(event.processId))) throw Error('Native task did not report a process identity');
    } catch (error) { report.error = error.message; execution?.terminate(); }
    finally { clearTimeout(timer); subscriptions.forEach(value => value.dispose()); }
    const directory = path.join(process.env.HOME, 'canvas-source-proof'); await fs.mkdir(directory, { recursive: true, mode: 0o700 });
    const filename = path.join(directory, `${nonce}-task.json`); await fs.writeFile(filename, JSON.stringify(report, null, 2), { mode: 0o600 });
    return { ...report, reportPath: filename };
  });
  register('frontend', ({ command, args = [] }) => {
    if (typeof command !== 'string' || !command.startsWith('canvas.source.') || !Array.isArray(args)) throw Error('Expected a source proof observation command');
    return vscode.commands.executeCommand(command, ...args);
  });
}
module.exports = { activate, deactivate() {} };
