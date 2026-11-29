from pathlib import Path
import hashlib,json,re,subprocess

root=Path('/workspace/canvas-ide')
def sha(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def git(*args):return subprocess.check_output(['git',*args],cwd=root,text=True)
checks=[]
def check(name,condition):
    if not condition:raise AssertionError(name)
    checks.append(name)

files=['AGENTS.md','README.md','docs/north-star-delivery-plan.md','docs/build-specification.md','docs/architecture-contracts.md','docs/product-research.md','delivery/board.json']
before={p:sha(root/p) for p in files}
final=json.loads(Path('/tmp/canvas-north-star-plan-consistency-final.json').read_text())
initial=json.loads(Path('/tmp/canvas-north-star-plan-consistency.json').read_text())
check('exact_seven_final_input_hashes',len(final['files'])==7 and {x['path']:x['sha256'] for x in final['files']}==before)
check('base_revision_and_historical_initial_report_binding',git('rev-parse','HEAD').strip()=='e3d995ff85fd8f7e9813fd2b32c4e590a156d6f4' and final['initialReport']['sha256']==sha('/tmp/canvas-north-star-plan-consistency.json'))
b=json.loads((root/'delivery/board.json').read_text());old=json.loads(git('show','HEAD:delivery/board.json'))
check('revision100_and_same54_cardIDs',b['revision']==100 and len(b['cards'])==54 and [x['id'] for x in b['cards']]==[x['id'] for x in old['cards']])
allowed={'acceptanceCriteria','validationPlan'}
check('card_status_dependency_check_scope_owner_review_verifier_preservation',all(all(x.get(k)==y.get(k) for k in set(x)|set(y) if k not in allowed) for x,y in zip(old['cards'],b['cards'])))
check('no_acceptance_restriction_removed',all(all(v in y['acceptanceCriteria'] for v in x['acceptanceCriteria']) for x,y in zip(old['cards'],b['cards'])))
check('all10_gates_and_originalS0STOP_unchanged',len(b['gates'])==10 and b['gates']==old['gates'] and b['gates'][0]['valueReview']['decision']=='stop' and not any(x['status']=='passed' for x in b['gates']))
check('bugs_risks_registered_evidence_and8acceptedcards_preserved',b['bugs']==old['bugs'] and len(b['bugs'])==66 and b['risks']==old['risks'] and b['evidence']==old['evidence'] and [x for x in b['cards'] if x['status']=='done']==[x for x in old['cards'] if x['status']=='done'] and sum(x['status']=='done' for x in b['cards'])==8 and b['metadata']['verifiedProductBuilds']==0)
mapping=json.loads((root/'delivery/modules.json').read_text());refs=[c for m in mapping['modules'] for c in m['cardIds']]
check('11modules_exact_once_54card_coverage_unchanged_map',len(mapping['modules'])==11 and len(refs)==54 and len(set(refs))==54 and set(refs)=={x['id'] for x in b['cards']} and mapping==json.loads(git('show','HEAD:delivery/modules.json')))
check('10concrete_planned_sprint_goals_validation_success_S9fourweeks',len(b['sprints'])==10 and [x['id'] for x in b['sprints']]==[x['id'] for x in old['sprints']] and all(x.get('goal') and x.get('validation') and x.get('successDefinition') and x.get('validationStatus')=='planned_not_observed' for x in b['sprints']) and 'four actual weeks' in b['sprints'][-1]['weeks'])
plan=(root/'docs/north-star-delivery-plan.md').read_text()
check('manual_percard_run_and_fixed_explicit_handoffCTA','Run each card' in plan and 'no automatic downstream launch' in plan and 'default action for a new handoff is **Accept input & Run**' in plan and 'Standalone **Accept input** records the selection without executing' in plan and 'ordinary **Run** action' in plan)
check('same_preview_resource_and_no_new_PRapproval_requirement','expanding it uses the same preview resource and creates no new process' in plan and 'does not add a GitHub PR-approval or merge requirement' in plan and 'neither merges it nor adds a required GitHub PR-approval round' in plan)
check('stage_fair_evidence_liveblocks_and3human_oracle_retained','three independently authenticated users and both harnesses' in plan and 'existing API CSV fixture and independent oracle unchanged' in plan and 'Six developers provide formative evidence, not a statistical adoption claim' in plan and 'Prototype tasks establish comprehension only' in plan and 'all eight genuine architecture proofs remain required for G0' in plan and 'no source, execution or approval endpoints' in plan and 'Real lifecycle acceptance remains blocked' in plan)
changed=git('diff','--name-only').splitlines();status=git('status','--porcelain')
check('planning_only_no_application_contract_test_or_package_change',set(changed)<=set(files) and not git('diff','--name-only','--','apps','services','packages','scripts','tests','evals','fixtures','package.json','package-lock.json').strip() and 'planned_not_implemented'==b['metadata']['plan']['state'])
badlinks=[]
for name in files:
    if not name.endswith('.md'):continue
    for link in re.findall(r'\]\(([^)]+)\)',(root/name).read_text()):
        target=link.split('#',1)[0]
        if not target or re.match(r'^[a-zA-Z][a-zA-Z0-9+.-]*:',target):continue
        if not ((root/name).parent/target).exists():badlinks.append({'file':name,'link':link})
check('reviewed_documents_relative_links_exist',not badlinks)
check('initial_findings_successor_limited_to_plan_and_board',set(x['path'] for x in initial['files'] if before[x['path']]!=x['sha256'])=={'docs/north-star-delivery-plan.md','delivery/board.json'})
check('reviewed_source_bytes_unchanged_during_pure_audit',before=={p:sha(root/p) for p in files})
print(json.dumps({'result':'passed','checks':checks,'checkCount':len(checks),'sourceBaseCommit':git('rev-parse','HEAD').strip(),'sourceDirty':True,'sourceFiles':[{'path':p,'sha256':before[p],'bytes':(root/p).stat().st_size} for p in files],'referenceFiles':[{'path':p,'sha256':sha(root/p)} for p in ['delivery/modules.json','docs/sprint-value-review.md','docs/evaluation-protocol.md','packages/contracts/src/index.ts']],'gitStatus':status,'boundary':'Pure planning/board/module/source-byte consistency only. No runtime, provider, human UX, value gate or product acceptance.'},indent=2))
