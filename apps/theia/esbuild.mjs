// Reuse the official generated Theia build; pin its collaboration runtime aliases.
import { browserOptions, watch } from './gen-esbuild.browser.mjs';
import { nodeOptions } from './gen-esbuild.node.mjs';
import esbuild from 'esbuild';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { writeFile, mkdir, realpath } from 'node:fs/promises';
const require = createRequire(import.meta.url);
const monacoRoot = dirname(require.resolve('@theia/monaco-editor-core/package.json'));
const yjsEntry = resolve(dirname(require.resolve('yjs/package.json')), 'dist/yjs.mjs');
browserOptions.alias = { ...browserOptions.alias, yjs: yjsEntry, '@theia/monaco-editor-core': monacoRoot };
browserOptions.metafile = true;
const browserContext = await esbuild.context(browserOptions);
const nodeContext = await esbuild.context(nodeOptions);
if (watch) {
  await Promise.all([browserContext.watch(), nodeContext.watch()]);
} else {
  try {
    const browser = await browserContext.rebuild();
    const inputs = Object.keys(browser.metafile.inputs);
    const yjs = inputs.filter(path => /(?:^|\/)yjs\/dist\/yjs\.(?:mjs|cjs)$/.test(path));
    if (yjs.length !== 1) throw new Error(`Expected one Yjs bundle input, found ${yjs.length}`);
    const monacoRoots = [...new Set(inputs.filter(path => path.includes('@theia/monaco-editor-core/')).map(path => path.split('@theia/monaco-editor-core/')[0]))];
    if (monacoRoots.length !== 1) throw new Error('More than one Monaco registry root in the bundle');
    await mkdir('lib/source-proof', { recursive: true });
    await writeFile('lib/source-proof/runtime-inputs.json', JSON.stringify({ yjs, monacoRoots, yjsEntry: await realpath(yjsEntry), monacoRoot: await realpath(monacoRoot), inputs }, null, 2));
    await nodeContext.rebuild();
  } finally { await Promise.all([browserContext.dispose(), nodeContext.dispose()]); }
}
