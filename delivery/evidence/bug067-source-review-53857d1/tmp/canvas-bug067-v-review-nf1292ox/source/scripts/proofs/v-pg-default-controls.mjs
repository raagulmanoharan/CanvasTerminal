import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { fixture } from './v-component-fixture.mjs';
import { validateFixtureMetadata as before } from './source-fixture-inspect-before.mjs';
import { validateFixtureMetadata as after } from './source-fixture-inspect.mjs';
const controls=[];
function run(name, fn){fn();controls.push({name,passed:true});}
function shape(){const d=fixture();delete d.images.postgres.Config.User;return d;}
function rejects(input,role,code){assert.throws(()=>after(input),e=>e.role===role&&e.code===code);}
const causal=shape();
run('unchanged actual-shape input rejects before and passes after',()=>{
 assert.throws(()=>before(causal),e=>e.role==='postgres'&&e.code==='missing_image_user');
 const out=after(causal);assert.equal(out.images.postgres.user,'');assert.equal(out.images.postgres.userDefaulted,true);assert.equal(out.containers.postgres.User,'');
});
run('absent image user does not mutate supplied metadata',()=>{const d=shape();const saved=structuredClone(d);after(d);assert.deepEqual(d,saved);assert.equal(Object.hasOwn(d.images.postgres.Config,'User'),false);});
run('explicit empty user retains absence of default marker',()=>{const r=after(fixture());assert.equal(r.images.postgres.user,'');assert.equal(Object.hasOwn(r.images.postgres,'userDefaulted'),false);});
for(const [label,value] of [['null',null],['number',0],['array',[]],['nondefault','postgres'],['explicit undefined',undefined]]){
 run('present PG image '+label+' rejected',()=>{const d=fixture();d.images.postgres.Config.User=value;rejects(d,'postgres','invalid_postgres_image_user');});
}
for(const [label,value] of [['null',null],['number',0],['nondefault','postgres'],['explicit undefined',undefined]]){
 run('defaulted PG container '+label+' rejected',()=>{const d=shape();d.containers.postgres.Config.User=value;rejects(d,'postgres','container_user_mismatch');});
}
run('defaulted PG container absent user rejected',()=>{const d=shape();delete d.containers.postgres.Config.User;rejects(d,'postgres','container_user_mismatch');});
for(const role of ['source','gateway','theia']){
 run(role+' absent image user stays rejected',()=>{const d=shape();delete d.images[role].Config.User;rejects(d,role,'missing_image_user');});
 run(role+' null image user stays rejected',()=>{const d=shape();d.images[role].Config.User=null;rejects(d,role,'missing_image_user');});
}
run('normalization preserves pin binding',()=>{const d=shape();d.containers.postgres.Config.Image='postgres:latest';rejects(d,'postgres','container_image_mismatch');});
run('normalization preserves selected image ID binding',()=>{const d=shape();d.containers.postgres.Image='sha256:'+'9'.repeat(64);rejects(d,'postgres','container_image_mismatch');});
run('normalization preserves role ownership',()=>{const d=shape();d.containers.postgres.Config.Labels['org.canvas-ide.proof.run']='arch02-9999999999';rejects(d,'postgres','container_ownership_mismatch');});
run('normalization preserves read-only canonical projection',()=>{const d=shape();d.containers.theia.Mounts[0].RW=true;rejects(d,'theia','mount_type_or_access_mismatch');});
run('normalization preserves named volume identity',()=>{const d=shape();delete d.containers.postgres.Mounts[0].Name;rejects(d,'postgres','volume_name_mismatch');});
run('normalization preserves curated output redaction',()=>{const result=JSON.stringify(after(shape()));for(const s of ['fixture-env-secret','fixture-label-secret','/tmp/fixture-metadata','/var/lib/docker/volumes','192.0.2.123','UNSELECTED_SECRET'])assert.equal(result.includes(s),false,s);});
writeFileSync(process.argv[2],JSON.stringify({boundary:'Pure comparisons on author fixture factory; independent assertions, no independent fixture oracle, no Docker/SQL/browser.',count:controls.length,pass:controls.length,fail:0,controls},null,2)+'\n');
console.log(JSON.stringify({controls:controls.length,pass:controls.length,fail:0}));
