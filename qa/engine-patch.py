"""Check the upstream patch against a local Core tree without modifying it."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess
from tempfile import TemporaryDirectory

base = Path(__file__).resolve().parents[1] / 'libreoffice-lab'
manifest = json.loads((base / 'engine-sources.json').read_bytes())
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('core', type=Path, help='LibreOffice/core at '+manifest['coreBuildId'])
args = parser.parse_args()
name = 'build/patches/wasm-build-fixes.patch'
patch = (base / 'upstream' / name).read_bytes()
if hashlib.sha256(patch).hexdigest() != manifest['upstreamBuildSha256'][name]:
    raise SystemExit('Patch digest mismatch')


def check_blob(data, prefix, path):
    blob = b'blob ' + str(len(data)).encode() + b'\0' + data
    if not hashlib.sha1(blob).hexdigest().startswith(prefix):
        raise SystemExit('Git blob mismatch for ' + path)


targets = {}
with TemporaryDirectory() as work:
    root = Path(work)
    for section in re.split(r'^diff --git ', patch.decode(), flags=re.M)[1:]:
        path = re.fullmatch(r'a/([\w./-]+) b/\1', section.splitlines()[0])[1]
        if Path(path).is_absolute() or '..' in Path(path).parts or path in targets:
            raise SystemExit('Unexpected path ' + path)
        before, after = re.search(r'^index ([0-9a-f]{9})\.\.([0-9a-f]{9})\b', section, re.M).groups()
        targets[path] = after
        src = args.core / path
        if before == '000000000':
            if src.exists():
                raise SystemExit('Expected new file ' + path)
            continue
        data = src.read_bytes()
        check_blob(data, before, path)
        dest = root / path
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(data)
    if len(targets) != 34 or sum(p.is_file() for p in root.rglob('*')) != 29:
        raise SystemExit('Review changed patch scope')
    subprocess.run(['git', 'apply', '--whitespace=nowarn', '-'], cwd=root, input=patch, check=True)
    for path, after in targets.items():
        check_blob((root / path).read_bytes(), after, path)
    if (root / 'autogen.input').read_bytes() != (base / 'upstream/build/autogen.input').read_bytes():
        raise SystemExit('Unexpected autogen.input override')
print('PASS Core patch: 29 original files, 5 additions, 34 resulting blob prefixes and autogen.input')
