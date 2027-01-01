"""Rebuild both Writer service registries from pinned Core XML inputs.

The component order and library URIs were observed in the original build.
No component XML or implementation names are copied from the tested registries.
"""
import argparse
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory

from lxml import etree

from registry_inputs import inputs, registries, require

manifest_hash = 'b1f35610add926019e0883fdc65d5f3d4596fdb856ce76435caac194f82cde95'
registers = {
    'ure': ('/instdir/program/services.rdb', 11),
    'services': ('/instdir/program/services/services.rdb', 117),
}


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


def compare(generated):
    original = registries()
    for path, _ in registers.values():
        require(generated[path] == original[path], path)
        print('PASS', path, len(original[path]), sha256(generated[path]).hexdigest())


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--core', type=Path, help='Local Core source tree, no downloads')
    args = cli.parse_args()
    with TemporaryDirectory(prefix='writer-registers-') as name:
        files, rows = inputs(args.core, 'service-inputs.sha256', manifest_hash, 140)
        generated = rebuild(files, rows, Path(name).resolve())
    compare(generated)
