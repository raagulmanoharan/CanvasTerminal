import * as fs from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { canonicalJson, sha256 } from '@canvas/source-runtime';
import { noFault } from './errors.js';

/** One supervised source process owns this writer; no concurrent takeover. */
export class Projector {
  constructor(authority, fault=noFault) {this.authority=authority;this.root=resolve(authority.config.projectionDirectory);this.fault=fault;this.completed=null;}
  async files(directory=this.root,prefix='') {
    const result=[];
    for(const entry of await fs.readdir(directory,{withFileTypes:true})) {
      const relative=prefix+entry.name,absolute=join(directory,entry.name);
      if(entry.isSymbolicLink()||(!entry.isFile()&&!entry.isDirectory()))throw new Error('Unsupported projection entry');
      if(entry.isDirectory())result.push(...await this.files(absolute,`${relative}/`));else result.push(relative);
    } return result;
  }
  async prune(directory=this.root) {
    for(const entry of await fs.readdir(directory,{withFileTypes:true}))if(entry.isDirectory()) {const path=join(directory,entry.name);await this.prune(path);if(!(await fs.readdir(path)).length)await fs.rmdir(path);}
  }
  async run() {
    const scope=this.authority.config.sharedScope;
    const row=await this.authority.workspace(scope.workspaceId);
    await this.authority.verifyState(row);
    if(row.projector_id!==this.authority.projectorId)throw new Error('Projector ownership changed');
    if(!row.projection_error&&this.completed===row.head_revision.id&&row.projection_ack?.revision.id===this.completed)return;
    await fs.mkdir(this.root,{recursive:true,mode:0o755});if(!(await fs.lstat(this.root)).isDirectory())throw new Error('Invalid projection root');
    const wanted=new Set(row.manifest.map(file=>file.path));
    for(const oldPath of await this.files())if(!wanted.has(oldPath))await fs.unlink(join(this.root,oldPath));
    await this.prune();
    for(const file of row.manifest) {
      const metadata={workspaceId:scope.workspaceId,revisionId:row.head_revision.id,manifestHash:row.manifest_hash,fileId:file.id,projectorId:this.authority.projectorId};
      await this.fault('projection.before_file',metadata);
      const destination=join(this.root,file.path);await fs.mkdir(dirname(destination),{recursive:true,mode:0o755});
      const bytes=await this.authority.cas.read(file.blob);
      const temporary=`${destination}.canvas-tmp-${randomUUID()}`;
      await fs.writeFile(temporary,bytes,{flag:'wx',mode:file.executable?0o755:0o644});await fs.rename(temporary,destination);
      await fs.chmod(destination,file.executable?0o755:0o644);await this.fault('projection.after_file',metadata);
    }
    const actual=await this.files();if(actual.length!==wanted.size||actual.some(path=>!wanted.has(path)))throw new Error('Projection paths differ');
    for(const file of row.manifest) {const target=join(this.root,file.path),stat=await fs.lstat(target);if(!stat.isFile()||stat.isSymbolicLink()||stat.size!==file.bytes||Boolean(stat.mode&0o111)!==file.executable||await sha256(await fs.readFile(target))!==file.blob)throw new Error('Projection bytes differ');}
    await this.fault('projection.before_ack',{workspaceId:scope.workspaceId,revisionId:row.head_revision.id,manifestHash:row.manifest_hash});
    await this.authority.acknowledgeProjection(this.authority.projectorId,scope,row.head_revision,row.manifest_hash);
    this.completed=row.head_revision.id;
    await this.fault('projection.ack_committed',{workspaceId:scope.workspaceId,revisionId:row.head_revision.id,manifestHash:row.manifest_hash});
  }
}
