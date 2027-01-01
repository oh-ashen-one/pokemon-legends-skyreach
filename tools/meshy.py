import json, os, pathlib, sys, time, urllib.request, urllib.error, base64
KEY = os.environ.get('MESHY_API_KEY') or pathlib.Path(os.environ.get('MESHY_KEY_FILE', '~/.meshy.key')).expanduser().read_text().strip()
def api(method, path, body=None):
    req = urllib.request.Request('https://api.meshy.ai' + path, method=method, data=json.dumps(body).encode() if body is not None else None,
        headers={'Authorization': 'Bearer ' + KEY, 'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=180) as r: return json.load(r)
    except urllib.error.HTTPError as e: raise SystemExit(f'HTTP {e.code}: {e.read().decode()[:800]}')
def wait(path, tid):
    while True:
        t = api('GET', f'{path}/{tid}')
        if t['status'] in ('SUCCEEDED', 'FAILED', 'CANCELED'): return t
        time.sleep(8)
def dl(u, p): urllib.request.urlretrieve(u, p); print('saved', p)
if __name__ == '__main__':
    print(json.dumps(api('GET', sys.argv[1])))
