from pathlib import Path
import json,tarfile,io,hashlib,datetime
p=Path('/tmp/canvas-cid007-q-hosted-9918f93');obs=json.loads((p/'selected-native-observations.json').read_text());validated=json.loads((p/'validation.json').read_text());ledger=json.loads((p/'reconstruction.json').read_text());payloads={}
with tarfile.open('/tmp/canvas-tracker-site-1aecfbf.tar.gz')as t:
 for m in t.getmembers():
  if m.isfile():payloads[m.name]=t.extractfile(m).read()
assert len(payloads)==9;buffer=io.BytesIO()
with tarfile.open(fileobj=buffer,mode='w',format=tarfile.PAX_FORMAT)as t:
 for name,data in sorted(payloads.items()):
  m=tarfile.TarInfo(name);m.size=len(data);m.mode=0o644;m.uid=m.gid=m.mtime=0;m.uname=m.gname='';t.addfile(m,io.BytesIO(data))
data=buffer.getvalue();sha=hashlib.sha256(data).hexdigest();assert data==(p/'reconstructed-stored-archive.tar').read_bytes();assert 'sha256:'+sha==obs['version']['archive_storage']['content_hash'];assert len(data)==obs['version']['archive_storage']['size_bytes']==942080
with tarfile.open(fileobj=io.BytesIO(data))as t:
 members=t.getmembers();assert len(members)==9 and all(m.isfile()for m in members)
 for m in members:assert t.extractfile(m).read()==payloads[m.name]
assert ledger['attemptCount']==1 and ledger['match']['sha256']==sha
result={'schemaVersion':1,'kind':'exact_full_SHA256_metadata_payload_binding','result':'passed','verifiedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'nativeReportedArchiveContentHash':'sha256:'+sha,'locallyReconstructedTarSha256':sha,'bytes':len(data),'fileCount':9,'basis':'All9 exact supplied payloads already verified byte-for-byte against Site Git1aec and real canonical991 static builder. First conventional zero-mtime/zero-owner sorted-file PAX reconstruction matches native saved archive metadata fullSHA256 exactly.','representation':{'format':'PAX tar','entries':'9 sorted regular files, no explicit directories','uid':0,'gid':0,'uname':'','gname':'','mtime':0,'mode':'0644'},'suppliedGzipSha256':validated['suppliedArchive']['gzipSha256'],'suppliedDecodedTarSha256':validated['suppliedArchive']['decodedTarSha256'],'directNativeArchiveDownloaded':False,'deniedDownloadPreserved':True,'boundaries':'Hash binds known payload representation to service-reported archive content metadata; native stored bytes and owner page were not downloaded/visited. Raw supplied gzip/tar byte identity is not claimed.'};(p/'reconstruction-proof.json').write_text(json.dumps(result,indent=2)+'\n');print(json.dumps(result,indent=2))
