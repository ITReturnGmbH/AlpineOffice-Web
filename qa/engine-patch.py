"""Check the upstream patch with pinned Core files in a disposable directory."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess
from tempfile import TemporaryDirectory
from urllib.request import urlopen

base = Path(__file__).resolve().parents[1] / 'libreoffice-lab'
manifest = json.loads((base / 'engine-sources.json').read_bytes())
parser = argparse.ArgumentParser(description=__doc__)
source = parser.add_mutually_exclusive_group(required=True)
revision = manifest['coreBuildId']
source.add_argument('core', nargs='?', type=Path, help='LibreOffice/core at '+revision)
source.add_argument('--upstream', action='store_true', help='Read public files at the pinned Core revision')
args = parser.parse_args()
name = 'build/patches/wasm-build-fixes.patch'
patch = (base / 'upstream' / name).read_bytes()
if hashlib.sha256(patch).hexdigest() != manifest['upstreamBuildSha256'][name]:
    raise SystemExit('Patch digest mismatch')


def check_blob(data, prefix, path):
    blob = b'blob ' + str(len(data)).encode() + b'\0' + data
    if not hashlib.sha1(blob).hexdigest().startswith(prefix):
        raise SystemExit('Git blob mismatch for ' + path)


def fetch(url, limit):
    with urlopen(url, timeout=45) as response:
        data = response.read(limit+1)
    if not data or len(data) > limit:
        raise SystemExit('Unexpected source size for ' + url)
    return data


def verify_digest(data, relative):
    if hashes.pop(relative, None) != hashlib.sha256(data).hexdigest():
        raise SystemExit('SHA-256 mismatch for ' + relative)


lines = Path(__file__).with_suffix('.sha256').read_text().splitlines()
hashes = {path: digest for digest, path in (line.split('  ', 1) for line in lines)}
if len(lines) != 63 or len(hashes) != 63:
    raise SystemExit('Review Core patch file inventory')
if args.upstream:
    listing = json.loads(fetch('https://api.github.com/repos/LibreOffice/core/git/trees/'+revision, 500000))
    if listing['sha'] != revision or listing['truncated'] or not listing['tree']:
        raise SystemExit('Incomplete Core root listing')
    existing = {entry['path'] for entry in listing['tree']}
    if not {'.gitignore', 'Repository.mk', 'configure.ac'} <= existing:
        raise SystemExit('Unexpected Core root')

targets = {}
with TemporaryDirectory() as work:
    root = Path(work)
    for section in re.split(r'^diff --git ', patch.decode(), flags=re.M)[1:]:
        path = re.fullmatch(r'a/([\w./-]+) b/\1', section.splitlines()[0])[1]
        if Path(path).is_absolute() or '..' in Path(path).parts or path in targets:
            raise SystemExit('Unexpected path ' + path)
        before, after = re.search(r'^index ([0-9a-f]{9})\.\.([0-9a-f]{9})\b', section, re.M).groups()
        targets[path] = after
        if before == '000000000':
            # All additions in this patch are at the root of the Core tree.
            if '/' in path or (path in existing if args.upstream else (args.core / path).exists()):
                raise SystemExit('Expected new file ' + path)
            continue
        if args.upstream:
            data = fetch(f'https://raw.githubusercontent.com/LibreOffice/core/{revision}/{path}', 1000000)
        else:
            data = (args.core / path).read_bytes()
        verify_digest(data, 'core/' + path)
        check_blob(data, before, path)
        dest = root / path
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(data)
    if len(targets) != 34 or sum(p.is_file() for p in root.rglob('*')) != 29:
        raise SystemExit('Review changed patch scope')
    subprocess.run(['git', 'apply', '--whitespace=nowarn', '-'], cwd=root, input=patch, check=True)
    for path, after in targets.items():
        result = (root / path).read_bytes()
        check_blob(result, after, path)
        verify_digest(result, 'checked/' + path)
    if hashes:
        raise SystemExit('Unverified patch files')
    if (root / 'autogen.input').read_bytes() != (base / 'upstream/build/autogen.input').read_bytes():
        raise SystemExit('Unexpected autogen.input override')
print('PASS Core patch: 29 original files, 5 additions, 34 resulting files, 63 SHA-256 checks and autogen.input')
