import sys, json, base64
sys.path.insert(0, 'tools'); from meshy_job import job, D; from meshy import dl
uri = lambda p: 'data:image/png;base64,' + base64.b64encode((D / p).read_bytes()).decode()
m = job('model', '/openapi/v1/multi-image-to-3d', dict(image_urls=[uri('concept_2.png'), uri('concept_1.png')], should_texture=True, enable_pbr=False, should_remesh=True, topology='triangle', target_polycount=30000, pose_mode='a-pose', target_formats=['glb']))
dl(m['model_urls']['glb'], D / 'model.glb'); dl(m['thumbnail_url'], D / 'model_thumb.png')
r = job('rig', '/openapi/v1/rigging', dict(input_task_id=m['id'], height_meters=1.6))
res = r['result']; dl(res['rigged_character_glb_url'], D / 'rig.glb')
for k in ('walking', 'running'): dl(res['basic_animations'][f'{k}_glb_url'], D / f'{k}.glb')
A = [0, 616, 421, 239, 158, 89, 129, 403, 59, 466]
B = [178, 258, 393, 16, 33, 515, 398, 159, 306, 659]
for n, ids in (('animA', A), ('animB', B)):
    a = job(n, '/openapi/v1/animations', dict(rig_task_id=r['id'], action_ids=ids))
    dl(a['result']['animation_glb_url'], D / f'{n}.glb')
print('ALLDONE')
