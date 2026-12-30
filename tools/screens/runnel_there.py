"""Runs on GitHub's machine (which has Chrome), on the branch tool/screen-check of the public game repo: draws one version and leaves the pictures in out/.
Sent there by runnel_send.py, together with runnel.py and runnel.js. Nothing here touches the game or its live site."""
import json, pathlib, subprocess, sys
HERE = pathlib.Path(__file__).resolve().parent; sys.path.insert(0, str(HERE)); import runnel
job = json.loads((HERE / 'job.json').read_text()); n = int(sys.argv[1]); out = pathlib.Path('/tmp/out'); out.mkdir()
if n < len(job['versions']):
    copy = pathlib.Path('/tmp/copy'); subprocess.run(['git', 'worktree', 'add', '-q', '--detach', str(copy), job['versions'][n]], check=True)
    count = {}
    for size, page, theme, im, things in runnel.shoot(copy, job['sizes'], job.get('only')):
        d = out / size; d.mkdir(exist_ok=True); im.save(d / f'{page}~{theme}.png', optimize=True); (d / f'{page}~{theme}.json').write_text(json.dumps(things)); count[size] = count.get(size, 0) + 1
    print('drawn', job['versions'][n], count)
