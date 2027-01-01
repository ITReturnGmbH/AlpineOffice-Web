"""Read verified registry payloads from the installed LibreOffice converter."""
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import json
from pathlib import Path
import sys
from time import sleep
from urllib.request import urlopen

repo = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(repo/'suite-030'))
from engine_resources import file_ranges

revision = 'd1c9e0e4e1ddeb24fe8f93e56860b3765043f8b1'


def require(ok, label):
    if not ok:
        raise ValueError('Check '+label)


def registries(suffix=".rdb"):
    lab = repo/'libreoffice-lab'
    engine = lab/'node_modules/@matbee/libreoffice-converter/wasm'
    specs = json.loads((lab/'engine-sources.json').read_bytes())
    require(specs['coreBuildId'] == revision, 'Core revision')
    script = (engine/'soffice.js').read_bytes()
    data = (engine/'soffice.data').read_bytes()
    for name, raw in [('soffice.js', script), ('soffice.data', data)]:
        require(sha256(raw).hexdigest() == specs['inputSha256'][name], name)
    return {path: data[start:end] for path, start, end in file_ranges(script.decode(), len(data))
            if path.endswith(suffix)}


def inputs(core, manifest, manifest_hash, count):
    listing = (repo/'qa'/manifest).read_bytes()
    require(sha256(listing).hexdigest() == manifest_hash, 'source list')
    rows = [line.split() for line in listing.decode().splitlines()]

    def read(row):
        digest, path = row[:2]
        if core:
            data = (core/path).read_bytes()
        else:
            url = f'https://raw.githubusercontent.com/LibreOffice/core/{revision}/{path}'
            for attempt in range(3):
                try:
                    with urlopen(url, timeout=30) as response:
                        data = response.read(1_000_000)
                    break
                except OSError:
                    if attempt == 2:
                        raise
                    sleep(2**attempt)
        require(sha256(data).hexdigest() == digest, path)
        return path, data

    with ThreadPoolExecutor(max_workers=4) as pool:
        files = dict(pool.map(read, rows))
    require(len(files) == len(rows) == count, 'unique Core files')
    return files, [row[1:] for row in rows if len(row) == 4]
