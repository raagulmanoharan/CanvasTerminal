import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
const [snapshot, compiler, output] = process.argv.slice(2);
assert.ok(snapshot?.startsWith('/tmp/') && output?.startsWith('/tmp/'));
await mkdir(output);
const ts = createRequire(import.meta.url)(compiler);
assert.equal(ts.version, '5.9.3');
const sha = text => createHash('sha256').update(text).digest('hex');
const patchFile = path.join(snapshot,'packages/contracts/src/patch-v2.ts');
const sourceFile = path.join(snapshot,'packages/contracts/src/source-v2.ts');
const originalPatch = await readFile(patchFile,'utf8'), originalSource = await readFile(sourceFile,'utf8');
const blockStart = originalPatch.indexOf('type ExistingPatchChangeV2 =');
const blockEnd = originalPatch.indexOf('/** Distribute',blockStart);
assert.ok(blockStart >= 0 && blockEnd > blockStart);
function changeExisting(replacements) {
  let block = originalPatch.slice(blockStart,blockEnd);
  for (const [before,after] of replacements) { assert.equal(block.split(before).length-1,1); block=block.replace(before,after); }
  return originalPatch.slice(0,blockStart)+block+originalPatch.slice(blockEnd);
}
const cases = [
 {name:'update_encoding_variable',target:patchFile,kind:'remove_only_forbidden_variable_property',replacements:[['  readonly encoding?: never;\n','']]},
 {name:'update_encoding_literal',target:patchFile,kind:'explicitly_allow_only_literal_encoding_property',replacements:[['  readonly encoding?: never;',"  readonly encoding?: 'utf8' | 'binary';"]]},
 {name:'update_bom_variable',target:patchFile,kind:'remove_only_forbidden_variable_property',replacements:[['  readonly utf8Bom?: never;\n','']]},
 {name:'update_eol_variable',target:patchFile,kind:'remove_only_forbidden_variable_property',replacements:[['  readonly eol?: never;\n','']]},
 {name:'update_eol_pair_variable',target:patchFile,kind:'remove_only_forbidden_eol_pair',replacements:[['  readonly beforeEol?: never;\n',''],['  readonly afterEol?: never;\n','']]},
 {name:'binary_create_has_eol_variable',target:sourceFile,kind:'allow_only_source_binary_create_eol',replacements:[["  | { readonly encoding: 'binary'; readonly eol?: never }","  | { readonly encoding: 'binary'; readonly eol?: TextEolV2 }"]]},
];
const options={target:ts.ScriptTarget.ES2023,module:ts.ModuleKind.NodeNext,moduleResolution:ts.ModuleResolutionKind.NodeNext,strict:true,noEmit:true,allowImportingTsExtensions:true,skipLibCheck:true,types:[]};
function compile(file,target,text){
 const host=ts.createCompilerHost(options);const baseGet=host.getSourceFile.bind(host);
 if(target)host.getSourceFile=(filename,languageVersion,onError,shouldCreateNewSourceFile)=>path.resolve(filename)===path.resolve(target)?ts.createSourceFile(filename,text,languageVersion,true):baseGet(filename,languageVersion,onError,shouldCreateNewSourceFile);
 const program=ts.createProgram([file],options,host);
 if(target)assert.equal(program.getSourceFile(target)?.text,text,'The exact overlay must be used by the real compiler');
 return ts.getPreEmitDiagnostics(program).map(d=>({file:d.file?.fileName,line:d.file&&d.start!==undefined?d.file.getLineAndCharacterOfPosition(d.start).line+1:null,code:d.code,message:ts.flattenDiagnosticMessageText(d.messageText,'\n')}));
}
const results=[];
for(const c of cases){
 const file=path.join(snapshot,'proofs/contracts/patch-v2/evidence/programs',`negative-${c.name}.mts`);
 const baseline=compile(file);
 assert.ok(baseline.length>0);assert.ok(baseline.every(d=>path.resolve(d.file)===path.resolve(file)&&[2322,2345,2353,2739,2740,2741,2820].includes(d.code)));
 let modified;
 if(c.target===patchFile)modified=changeExisting(c.replacements);
 else{modified=originalSource;for(const [before,after]of c.replacements){assert.equal(modified.split(before).length-1,1);modified=modified.replace(before,after);}}
 const weakened=compile(file,c.target,modified);
 const record={name:c.name,program:file,programSha256:sha(await readFile(file)),target:c.target,kind:c.kind,replacements:c.replacements,originalSourceSha256:sha(c.target===patchFile?originalPatch:originalSource),overlaySha256:sha(modified),baseline,weakeningDiagnostics:weakened,passed:weakened.length===0};results.push(record);
 await writeFile(path.join(output,`${c.name}.json`),JSON.stringify(record,null,2)+'\n');
 console.log(`${record.passed?'PASS':'FAIL'} ${c.name}: baseline diagnostics=${baseline.length}; intended weakening diagnostics=${weakened.length}`);
}
assert.equal(await readFile(patchFile,'utf8'),originalPatch);assert.equal(await readFile(sourceFile,'utf8'),originalSource);
const report={schemaVersion:1,scope:'Actual TypeScript5.9.3 in-memory targeted negative-oracle controls; no source files altered',compiler,compilerVersion:ts.version,options,snapshot,checks:results,passed:results.every(r=>r.passed),passCount:results.filter(r=>r.passed).length,failCount:results.filter(r=>!r.passed).length};
await writeFile(path.join(output,'result.json'),JSON.stringify(report,null,2)+'\n');
process.exitCode=report.passed?0:1;
