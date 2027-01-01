"""Rebuild both Writer service registries from pinned Core XML inputs.

The component order and library URIs were observed in the original build.
No component XML or implementation names are copied from the tested registries.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from time import sleep
from urllib.request import urlopen

from lxml import etree

base = Path(__file__).resolve().parent
sys.path.insert(0, str(base.parent/'suite-030'))
from engine_resources import file_ranges

lab = base.parent/'libreoffice-lab'
revision = 'd1c9e0e4e1ddeb24fe8f93e56860b3765043f8b1'
manifest_hash = 'b1f35610add926019e0883fdc65d5f3d4596fdb856ce76435caac194f82cde95'
registers = {
    'ure': ('/instdir/program/services.rdb', 11),
    'services': ('/instdir/program/services/services.rdb', 117),
}


def require(ok, label):
    if not ok:
        raise ValueError('Check '+label)


def inputs(core):
    listing = (base/'service-inputs.sha256').read_bytes()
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
    require(len(files) == len(rows) == 140, 'unique Core files')
    return files, [row[1:] for row in rows if len(row) == 4]


def rebuild(files, rows, directory):
    parser = etree.XMLParser(no_network=True, resolve_entities=False, load_dtd=False)

    def stylesheet(name):
        # Only the pinned packer uses document(), with filenames supplied
        # exclusively by the temporary output directory below.
        access = etree.XSLTAccessControl(read_file=name == 'packcomponents', write_file=False,
                                         create_dir=False, read_network=False, write_network=False)
        return etree.XSLT(etree.fromstring(files['solenv/bin/'+name+'.xslt'], parser),
                          access_control=access)

    optional = stylesheet('optionalimplementations')
    create = stylesheet('createcomponent')
    pack = stylesheet('packcomponents')
    lists = {name: etree.Element('list') for name in registers}
    enabled = excluded = 0
    for index, (path, group, uri) in enumerate(rows):
        root = etree.fromstring(files[path], parser)
        optional(root)
        available = {item.message for item in optional.error_log}
        selected = {line for key, data in files.items() if key.startswith(path+'.')
                    for line in data.decode().splitlines() if line.strip() and not line.startswith('#')}
        require(selected <= available, path+' optional implementations')
        enabled += len(selected)
        excluded += len(available - selected)
        # ComponentTarget.mk filters out the optional implementations
        # that were not selected by the platform and feature lists.
        params = dict(uri=uri, cppu_env='gcc3', filtered=' '.join(sorted(available - selected)))
        xml = create(root, **{key: etree.XSLT.strparam(value) for key, value in params.items()})
        file = directory/f'{index}.xml'
        file.write_bytes(bytes(xml))
        etree.SubElement(lists[group], 'filename').text = file.as_uri()
    require((enabled, excluded) == (44, 33), 'optional selection')
    result = {}
    for group, (path, count) in registers.items():
        require(len(lists[group]) == count, group+' component count')
        result[path] = bytes(pack(lists[group]))
    return result


def compare(engine, generated):
    specs = json.loads((lab/'engine-sources.json').read_bytes())
    require(specs['coreBuildId'] == revision, 'Core build ID')
    script = (engine/'soffice.js').read_bytes()
    data = (engine/'soffice.data').read_bytes()
    for name, content in [('soffice.js', script), ('soffice.data', data)]:
        require(sha256(content).hexdigest() == specs['inputSha256'][name], name)
    found = set()
    for path, start, end in file_ranges(script.decode(), len(data)):
        if path in generated:
            require(generated[path] == data[start:end], path)
            print('PASS', path, end-start, sha256(generated[path]).hexdigest())
            found.add(path)
    require(found == set(generated), 'registry coverage')


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--core', type=Path, help='Local Core source tree, no downloads')
    args = cli.parse_args()
    with TemporaryDirectory(prefix='writer-registers-') as name:
        generated = rebuild(*inputs(args.core), Path(name).resolve())
    compare(lab/'node_modules/@matbee/libreoffice-converter/wasm', generated)
