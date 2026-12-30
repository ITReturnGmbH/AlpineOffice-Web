"""Check the tested build against the complete development inventory."""
from pathlib import Path
import hashlib
import json
import sys


def manifest(root):
    entries = []
    for path in sorted(root.rglob('*')):
        if path.is_symlink():
            raise ValueError(f'Unexpected symlink in web build: {path}')
        if not path.is_file():
            continue
        name = path.relative_to(root).as_posix()
        if any(c in name for c in '\r\n\\'):
            raise ValueError(f'Unsupported filename: {name!r}')
        with path.open('rb') as stream:
            digest = hashlib.file_digest(stream, 'sha256').hexdigest()
        entries.append(dict(file=name, bytes=path.stat().st_size, sha256=digest))
    return entries


def checksums(files):
    return ''.join(f"{f['sha256']}  {f['file']}\n" for f in files).encode()


if __name__ == '__main__':
    here = Path(__file__).resolve().parent
    root = Path(sys.argv[1]) if len(sys.argv) > 1 else here/'dist'
    directory = Path(sys.argv[2]) if len(sys.argv) > 2 else here/'results'
    inventory = json.loads((directory/'inventory.json').read_text())
    actual = manifest(root)
    expected = inventory['webFiles']
    if not actual or actual != expected:
        before = {f['file']: f for f in expected}
        after = {f['file']: f for f in actual}
        changed = sorted(name for name in before.keys() | after.keys() if before.get(name) != after.get(name))
        raise SystemExit(f'Build differs from inventory: {changed[:20]}')
    data = checksums(actual)
    if (directory/'web.sha256').read_bytes() != data:
        raise SystemExit('Checksum list differs from inventory')
    print(f'PASS {len(actual)} files, web.sha256 digest {hashlib.sha256(data).hexdigest()}')
