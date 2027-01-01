"""Reproduce the language and linguistic configuration registries in soffice.data."""
import argparse
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory

from lxml import etree

from registry_inputs import inputs, registries, require

manifest_hash = '0801a6db83781c30e447a7fc47f925d1d3ea468be867de20187b9219b0bee1e3'


def rebuild(files, work):
    parser = etree.XMLParser(no_network=True, resolve_entities=False, load_dtd=False)
    access = etree.XSLTAccessControl(write_file=False, create_dir=False,
                                     read_network=False, write_network=False)

    def stylesheet(path):
        return etree.XSLT(etree.fromstring(files[path], parser), access_control=access)

    trim = stylesheet('officecfg/util/schema_trim.xsl')
    lang = stylesheet('officecfg/util/alllang.xsl')
    pack = stylesheet('solenv/bin/packregistry.xslt')
    folders = dict(LIBO_SHARE_FOLDER=etree.XSLT.strparam('share'),
                   LIBO_SHARE_HELP_FOLDER=etree.XSLT.strparam('help'))

    def module(name, key):
        path = 'org/openoffice/Office/'+name
        schema = work/(path+'.xcs')
        schema.parent.mkdir(parents=True, exist_ok=True)
        definition = etree.fromstring(files['officecfg/registry/schema/'+path+'.xcs'], parser)
        schema.write_bytes(bytes(trim(definition, **folders)))
        source = etree.fromstring(files['officecfg/registry/data/'+path+'.xcu'], parser)
        return bytes(lang(source, module=etree.XSLT.strparam(key),
                          xcs=etree.XSLT.strparam(schema.as_uri()),
                          schemaRoot=etree.XSLT.strparam(work.as_uri()+'/'), **folders))

    # File order and dependencies follow postprocess/CustomTarget_registry.mk.
    # ctlseqcheck is named there but has neither dependencies nor input files.
    template = files['officecfg/registry/data/org/openoffice/Langpack.xcu.tmpl']
    require(template.count(b'__LANGUAGE__') == 1, 'language placeholder')
    groups = {
        'Langpack-en-US': [template.replace(b'__LANGUAGE__', b'en-US')],
        'ctlseqcheck': [],
        'ctl': [module('Common', 'ctl')],
        'cjk': [module(name, 'cjk') for name in ('Common', 'Writer')],
        'lingucomponent': [files[f'lingucomponent/config/Linguistic-lingucomponent-{key}.xcu']
                          for key in ('hyphenator', 'spellchecker', 'grammarchecker', 'thesaurus')],
    }
    result = {}
    for key, sources in groups.items():
        listing = etree.Element('list')
        if key != 'ctlseqcheck':
            etree.SubElement(listing, 'dependency', file='main')
        for index, content in enumerate(sources):
            file = work/f'{key}-{index}.xcu'
            file.write_bytes(content)
            etree.SubElement(listing, 'filename').text = file.as_uri()
        result['/instdir/share/registry/'+key+'.xcd'] = bytes(pack(listing))
    return result


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--core', type=Path, help='Local Core source tree, no downloads')
    cli.add_argument('--full', action='store_true', help='Also build the twelve office registries from --core')
    args = cli.parse_args()
    if args.full and not args.core:
        cli.error('--full requires --core')
    files, _ = inputs(args.core, 'xcd-inputs.sha256', manifest_hash, 15)
    with TemporaryDirectory(prefix='writer-xcd-') as name:
        generated = rebuild(files, Path(name).resolve())
    if args.full:
        import office_xcd
        with TemporaryDirectory(prefix='writer-office-xcd-') as name:
            generated.update(office_xcd.rebuild(args.core, Path(name).resolve()))
    original = registries('.xcd')
    if args.full:
        require(set(original) == set(generated), 'complete XCD coverage')
    require(len(original) == 17, 'XCD count')
    for path, data in generated.items():
        require(data == original[path], path)
        print('PASS', path, len(data), sha256(data).hexdigest())
