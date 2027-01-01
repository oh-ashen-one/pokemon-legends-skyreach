import sys, json, pathlib, time
sys.path.insert(0, 'tools'); from meshy import api, wait, dl
D = pathlib.Path('work/meshy'); LEDGER = D / 'ledger.json'
def job(name, path, body):
    led = json.loads(LEDGER.read_text()) if LEDGER.exists() else {}
    if name not in led:
        if len(led) >= 15: raise SystemExit('generation cap reached')
        tid = api('POST', path, body)['result']; led[name] = {'id': tid, 'path': path}; LEDGER.write_text(json.dumps(led, indent=1))
    t = wait(path, led[name]['id']); (D / f'{name}.json').write_text(json.dumps(t, indent=1))
    print(name, t['status'], t.get('task_error'), t.get('consumed_credits'), flush=True)
    if t['status'] != 'SUCCEEDED': raise SystemExit(1)
    return t
if __name__ == '__main__':
    name, path, body = sys.argv[1], sys.argv[2], json.loads(sys.argv[3])
    t = job(name, path, body)
    for i, u in enumerate(t.get('image_urls') or []): dl(u, D / f'{name}_{i}.png')
    if (t.get('model_urls') or {}).get('glb'): dl(t['model_urls']['glb'], D / f'{name}.glb')
    if t.get('thumbnail_url'): dl(t['thumbnail_url'], D / f'{name}_thumb.png')
