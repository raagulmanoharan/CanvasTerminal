import hashlib,json,pathlib
root=pathlib.Path(__file__).parent
path=root/'review.json'
initial=root/'review.initial.json'
if not initial.exists():
    initial.write_bytes(path.read_bytes())
review=json.loads(path.read_text())
review['commands']['index']={'path':str(root/'command-index.json'),'binding':'Final bytes are hashed by the flat manifest; metadata includes the final review-generation command.'}
review['reviewerFailuresRetained'].append({'classification':'Initial unsealed review included a command-index hash before the final generation command was appended. Initial review bytes retained as review.initial.json; sealed review uses the flat manifest binding to the final index.'})
path.write_text(json.dumps(review,indent=2)+'\n')
print(json.dumps({'review':str(path),'reviewSha256':hashlib.sha256(path.read_bytes()).hexdigest(),'classification':review['actualResult']['classification']}))
