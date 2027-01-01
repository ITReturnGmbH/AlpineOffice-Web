"""Read verified registry payloads from the installed LibreOffice converter."""
from hashlib import sha256
import json
from pathlib import Path
import sys

repo = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(repo/'suite-030'))
from engine_resources import file_ranges

revision = 'd1c9e0e4e1ddeb24fe8f93e56860b3765043f8b1'


def require(ok, label):
    if not ok:
        raise ValueError('Check '+label)


def registries():
    lab = repo/'libreoffice-lab'
    engine = lab/'node_modules/@matbee/libreoffice-converter/wasm'
    specs = json.loads((lab/'engine-sources.json').read_bytes())
    require(specs['coreBuildId'] == revision, 'Core revision')
    script = (engine/'soffice.js').read_bytes()
    data = (engine/'soffice.data').read_bytes()
    for name, raw in [('soffice.js', script), ('soffice.data', data)]:
        require(sha256(raw).hexdigest() == specs['inputSha256'][name], name)
    return {path: data[start:end] for path, start, end in file_ranges(script.decode(), len(data))
            if path.endswith('.rdb')}
