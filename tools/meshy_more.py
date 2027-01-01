import sys, json
sys.path.insert(0, 'tools'); from meshy_job import job, D; from meshy import dl
rid = json.load(open(D / 'ledger.json'))['rig']['id']
a = job('animC', '/openapi/v1/animations', dict(rig_task_id=rid, action_ids=[243, 251, 11, 133, 132, 136, 125, 412, 376]))
dl(a['result']['animation_glb_url'], D / 'animC.glb')
