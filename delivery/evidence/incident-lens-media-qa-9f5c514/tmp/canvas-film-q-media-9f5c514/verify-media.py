from pathlib import Path
import subprocess,json,hashlib,time,traceback
out=Path('/tmp/canvas-film-q-media-9f5c514');media=Path('/workspace/outputs/incident-lens/incident-lens.mp4')
expected='20558943db61ed21ba568fc51feaeece0a7f81d49a381f28eec55d7358d85c58'
r={'subjectSource':'9f5c514e2ced5fabf3f9d8a76d3fefcb307b2775','media':str(media),'expectedHash':expected,'scope':'Independent actual MP4 format, decode and bounded visual evidence only; not production or real multiplayer acceptance','commands':[],'checks':[],'frames':[],'fatal':None}
def h(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def check(name,ok,evidence):
 r['checks'].append({'id':name,'status':'pass' if ok else 'fail','evidence':evidence});print(name,r['checks'][-1]['status'],flush=True)
def run(name,args):
 start=time.time();p=subprocess.run(args,capture_output=True,text=True)
 (out/(name+'.stdout')).write_text(p.stdout);(out/(name+'.stderr')).write_text(p.stderr)
 r['commands'].append({'name':name,'argv':args,'exitCode':p.returncode,'wallSeconds':round(time.time()-start,3),'stdout':name+'.stdout','stderr':name+'.stderr'})
 return p
try:
 r['beforeHash']=h(media);r['bytes']=media.stat().st_size
 check('movie-hash-before',r['beforeHash']==expected and r['bytes']==9990161,{'sha256':r['beforeHash'],'bytes':r['bytes']})
 probe=run('ffprobe',['ffprobe','-v','error','-show_format','-show_streams','-of','json',str(media)])
 r['probe']=json.loads(probe.stdout) if probe.returncode==0 else None
 videos=[s for s in (r['probe'] or {}).get('streams',[]) if s['codec_type']=='video'];v=videos[0] if videos else {}
 check('actual-metadata',probe.returncode==0 and len(videos)==1 and v.get('codec_name')=='h264' and v.get('width')==1920 and v.get('height')==1080 and v.get('avg_frame_rate')=='30/1' and v.get('nb_frames')=='4500' and float(v.get('duration',0))==150 and float(r['probe']['format']['duration'])==150,v)
 dec=run('full-decode',['ffmpeg','-hide_banner','-v','error','-xerror','-i',str(media),'-map','0:v:0','-f','null','-','-progress','pipe:1','-nostats'])
 progress={k:v for line in dec.stdout.splitlines() if '=' in line for k,v in [line.split('=',1)]};r['decodeProgress']=progress
 check('full-decode-4500-frames',dec.returncode==0 and progress.get('frame')=='4500' and progress.get('progress')=='end' and dec.stderr=='',{'exitCode':dec.returncode,'finalProgress':progress,'stderr':dec.stderr})
 times=[8.5,27.5,43,48.6,58.8,61.1,61.6,62.5,86.5,91.5,100.5,103.7,108.5,118.2,122,133.5,138,142.5,147.5,149.9]
 boundaryframes=[round(t*30)+delta for t in [37.5,75,112.5] for delta in [-1,0,1]]
 indexes=sorted(set([round(t*30) for t in times]+boundaryframes))
 (out/'frames').mkdir(exist_ok=True)
 filt='select='+ '+'.join('eq(n\\,%d)'%i for i in indexes)
 ext=run('extract-decoded-frames',['ffmpeg','-hide_banner','-v','error','-xerror','-i',str(media),'-vf',filt,'-fps_mode','passthrough','-start_number','0',str(out/'frames'/'selected-%02d.png')])
 for seq,index in enumerate(indexes):
  p=out/'frames'/('selected-%02d.png'%seq)
  if not p.exists():continue
  dest=out/'frames'/('frame-%04d-t%08.3f.png'%(index,index/30));p.rename(dest)
  r['frames'].append({'index':index,'time':index/30,'path':str(dest),'sha256':h(dest),'workerBoundary':index in boundaryframes})
 check('decoded-frame-extraction',ext.returncode==0 and len(r['frames'])==len(indexes) and ext.stderr=='',{'expected':len(indexes),'actual':len(r['frames']),'exitCode':ext.returncode,'stderr':ext.stderr})
 from PIL import Image,ImageChops,ImageStat
 r['boundaryContinuity']=[]
 frameLookup={f['index']:Path(f['path']) for f in r['frames']}
 for t in [37.5,75,112.5]:
  middle=round(t*30);imgs=[Image.open(frameLookup[middle+d]).convert('RGB') for d in [-1,0,1]]
  metrics=[]
  for a,b in zip(imgs,imgs[1:]):
   stat=ImageStat.Stat(ImageChops.difference(a,b));metrics.append({'meanAbsoluteChannelDifference':stat.mean,'channelRMS':stat.rms,'exactPixels':a.tobytes()==b.tobytes()})
  r['boundaryContinuity'].append({'boundarySeconds':t,'beforeToAt':metrics[0],'atToAfter':metrics[1]})
 check('all-decoded-witnesses-1080p',all(Image.open(Path(f['path'])).size==(1920,1080) for f in r['frames']),{'frames':len(r['frames'])})
 # Numerical continuity is evidence; visual acceptance is recorded separately after actual inspection.
except Exception as e:r['fatal']=traceback.format_exc();print(r['fatal'],flush=True)
finally:
 r['afterHash']=h(media);check('movie-hash-after-unchanged',r['afterHash']==r.get('beforeHash')==expected,{'sha256':r['afterHash']})
 r['qualification']='Executed media checks only; decoded image witnesses await independent visual review record. No production/provider/real-user/Site claim.'
 (out/'report.json').write_text(json.dumps(r,indent=2)+'\n')
 print(json.dumps({'report':str(out/'report.json'),'fatal':r['fatal'],'failed':sum(c['status']=='fail' for c in r['checks'])}),flush=True)
 raise SystemExit(1 if r['fatal'] or any(c['status']=='fail' for c in r['checks']) else 0)
