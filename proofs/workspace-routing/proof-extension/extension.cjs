// App-owned test instrumentation. Every editor, language and PTY operation uses the real VS Code API.
const vscode = require('vscode');
const fs = require('node:fs/promises');
const path = require('node:path');

function activate(context) {
  const output = vscode.window.createOutputChannel('Canvas routing proof');
  context.subscriptions.push(output);
  context.subscriptions.push(vscode.commands.registerCommand('canvasProof.language', async () => {
    try {
      const root = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
      if (root !== '/workspace/repo') throw new Error(`Unexpected explicit workspace root: ${root}`);
      const uri = vscode.Uri.file(path.join(root, 'src/identity.ts'));
      const document = await vscode.workspace.openTextDocument(uri);
      await vscode.window.showTextDocument(document);
      const extension = vscode.extensions.getExtension('vscode.typescript-language-features');
      if (!extension) throw new Error('Real TypeScript language extension is absent');
      await extension.activate();
      const lines = document.getText().split('\n');
      const declaration = lines.findIndex(line => line.startsWith('export const identity'));
      const use = lines.findIndex(line => line === 'identity.');
      const completions = await vscode.commands.executeCommand('vscode.executeCompletionItemProvider', uri, new vscode.Position(use, 9), '.');
      const hovers = await vscode.commands.executeCommand('vscode.executeHoverProvider', uri, new vscode.Position(declaration, 14));
      const definitions = await vscode.commands.executeCommand('vscode.executeDefinitionProvider', uri, new vscode.Position(use, 3));
      const runtime = JSON.parse(await fs.readFile(path.join(extension.extensionPath, 'deps/typescript/package.json'), 'utf8'));
      const editorConfiguration = vscode.workspace.getConfiguration('editor', document.uri);
      const report = {
        root, uri: uri.toString(), vscodeApi: vscode.version, extension: { id: extension.id, active: extension.isActive, version: extension.packageJSON.version, path: extension.extensionPath },
        runtime: { version: runtime.version, path: path.join(extension.extensionPath, 'deps/typescript/lib/tsserver.js') },
        editorConfiguration: { wordBasedSuggestions: editorConfiguration.get('wordBasedSuggestions'), snippetSuggestions: editorConfiguration.get('snippetSuggestions') },
        publicCompletionCommand: { id: 'vscode.executeCompletionItemProvider', requestedPosition: { line: use, character: 9 }, rawKeys: Object.keys(completions || {}), unsupported: 'Theia1.77 wrapper has a zero/one-based position mismatch and returns raw suggestions. ARCH-01 completion is verified through the actual editor UI.' },
        rawCompletionLabels: (completions?.suggestions || completions?.items || []).map(item => typeof item.label === 'string' ? item.label : item.label.label),
        hovers: (hovers || []).flatMap(hover => hover.contents.map(content => typeof content === 'string' ? content : content.value)),
        definitions: (definitions || []).map(definition => ({ uri: (definition.uri || definition.targetUri)?.toString(), range: definition.range || definition.targetRange })),
        observedAt: new Date().toISOString()
      };
      await fs.mkdir(path.join(root, '.proof'), { recursive: true });
      await fs.writeFile(path.join(root, '.proof/language.json'), JSON.stringify(report, null, 2));
      output.appendLine(JSON.stringify(report));
      output.show(true);
      vscode.window.showInformationMessage('Canvas proof: real language report written');
    } catch (error) {
      output.appendLine(String(error.stack || error));
      output.show();
      vscode.window.showErrorMessage(`Canvas proof failed: ${error.message}`);
      throw error;
    }
  }));
  context.subscriptions.push(vscode.commands.registerCommand('canvasProof.terminal', async () => {
    const root = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    if (root !== '/workspace/repo') throw new Error('No explicit proof workspace');
    const terminal = vscode.window.createTerminal({ name: 'Canvas workspace process', cwd: root });
    terminal.show();
    const pid = await terminalReady(terminal);
    await fs.writeFile(path.join(root, '.proof/terminal-created.json'), JSON.stringify({ pid, root, observedAt: new Date().toISOString() }));
    // Foreground ordinary process: deliberately no nohup, disown, daemon or background replacement.
    terminal.sendText('node /workspace/repo/app.mjs', true);
  }));
  context.subscriptions.push(vscode.commands.registerCommand('canvasProof.command', async () => {
    const root = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    if (root !== '/workspace/repo') throw new Error('No explicit proof workspace');
    const nonce = await vscode.window.showInputBox({ title: 'Workspace command nonce', prompt: 'A verifier-selected value written by the real terminal after a five-second delay' });
    if (nonce === undefined) return;
    const terminal = vscode.window.createTerminal({ name: 'Canvas scoped command', cwd: root });
    terminal.show();
    await terminalReady(terminal);
    const program = 'const fs=require("node:fs");const identity=JSON.parse(fs.readFileSync("workspace.json","utf8"));setTimeout(()=>{const value={...identity,cwd:process.cwd(),pid:process.pid,nonce:Buffer.from(process.argv[1],"base64").toString()};fs.writeFileSync(".proof/command.json",JSON.stringify(value));console.log("CANVAS_COMMAND",JSON.stringify(value));},5000)';
    // Only fixed program text and base64 data reach the shell; user input is never shell code.
    terminal.sendText(`node -e '${program}' '${Buffer.from(nonce).toString('base64')}'`, true);
  }));
}
async function terminalReady(terminal) {
  let timeout;
  try {
    const pid = await Promise.race([terminal.processId, new Promise((_, reject) => { timeout = setTimeout(() => reject(new Error('Real PTY process readiness timed out')), 15000); })]);
    if (!Number.isInteger(pid) || pid <= 0) throw new Error('No real PTY process identity');
    return pid;
  } finally { clearTimeout(timeout); }
}
exports.activate = activate;
