import sys, json
sys.path.insert(0, 'tools'); from meshy_job import job, D; from meshy import dl
rid = json.load(open(D / 'ledger.json'))['rig']['id']
a = job('animD', '/openapi/v1/animations', dict(rig_task_id=rid, action_ids=[2, 54, 61, 298, 336, 365, 679, 617, 618, 615]))
dl(a['result']['animation_glb_url'], D / 'animD.glb')
