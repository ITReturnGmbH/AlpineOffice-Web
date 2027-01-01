"""Reproduce the office, filter and en-US registries of the pinned WASM build.

The source tree is never used as a working directory. Stage an exact, pinned
subset before invoking the Core fragment merger or loading XML and stylesheets.
"""
from hashlib import sha256
from pathlib import Path
import re
import subprocess
import sys

from lxml import etree

from registry_inputs import require

source_digest = 'f061286ed26c42e0b651a1f75ab73c7523c6d9abab6422a29450085bfabff387'
fragments = 'filter/source/config/fragments'
merger = 'filter/source/config/tools/merge/pyAltFCFGMerge'
# Observed build variables for postprocess_main_SED. These are comparison
# parameters for LibreOfficeDev, not the web application's configuration.
product = dict(STARTCENTER_INFO_URL='https://www.libreoffice.org/', PRIVACY_POLICY_URL='undefined',
               PRODUCTNAME='LibreOfficeDev', PRODUCTVERSION='24.8', ABOUTBOXPRODUCTVERSION='24.8.8.0.0',
               ABOUTBOXPRODUCTVERSIONSUFFIX='+', OOOVENDOR='ubuntu', PRODUCTEXTENSION='.8.0.0')


def stage(core, target):
    paths = ['officecfg/registry/component-update.dtd', 'solenv/gbuild/Configuration.mk',
             'postprocess/CustomTarget_registry.mk', 'officecfg/Configuration_officecfg.mk',
             'solenv/bin/packregistry.xslt', 'solenv/bin/removereportbuilder.xslt',
             'officecfg/util/alllang.xsl', 'officecfg/util/schema_trim.xsl',
             'filter/Configuration_filter.mk', merger, 'filter/source/config/tools/merge/FCFGMerge.cfg',
             fragments+'/langfilter.xsl']
    for directory in ['officecfg/registry/schema', 'officecfg/registry/data', fragments,
                      'sdext/source/pdfimport/config']:
        paths.extend(p.relative_to(core).as_posix() for p in (core/directory).rglob('*')
                     if p.suffix in ('.xcs', '.xcu'))
    require(len(set(paths)) == len(paths) == 668, 'Core configuration input count')
    listing = sha256()
    for path in sorted(paths):
        source = core/path
        require(source.is_file() and not source.is_symlink() and source.stat().st_size < 500_000, path)
        raw = source.read_bytes()
        listing.update((sha256(raw).hexdigest()+'  '+path+'\n').encode())
        file = target/path
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_bytes(raw)
    require(listing.hexdigest() == source_digest, 'Core configuration input digest')


def filters(root, work):
    # Recreate the response files in Configuration_filter.mk. GNU make's $^
    # retains the first occurrence of each prerequisite, in declaration order.
    def merge(name, package, groups, *extra):
        args = []
        for key, items in groups.items():
            response = work/(key+'.txt')
            response.write_text('items='+','.join(dict.fromkeys(items))+'\n', encoding='utf-8')
            args.append(f'{key}={response}')
        subprocess.run([sys.executable, '-I', root/merger, f'tempdir={work}', 'share_subdir_name=share',
                        f'fragmentsdir={root/fragments}', f'outdir={work}', f'pkg={work/name}',
                        f'xmlpackage={package}', *args, *extra], cwd=work, env={'SRCDIR': str(root)},
                       timeout=30, check=True)

    rules = (root/'filter/Configuration_filter.mk').read_text(encoding='utf-8')
    pattern = r'filter_Configuration_add_(\w+),fcfg_langpack,(fcfg_\w+\.xcu),[^,]+,(.*?)\)\)'
    ui = []
    for kind, name, fields in re.findall(pattern, rules, re.S):
        if name.startswith(('fcfg_database_', 'fcfg_reportbuilder_')):
            continue
        items = fields.replace('\\', ' ').split()
        if kind == 'filters':
            merge(name, 'Filter', {'fcfg': items})
            ui.extend(items)
        elif kind == 'types':
            merge(name, 'Types', {'tcfg': items})
        elif kind == 'internal_filters':
            merge(name, 'GraphicFilter', {'fcfg': items}, 'subdir_filters=internalgraphicfilters')
        elif kind == 'others':
            groups = [('lcfg', 'frameloaders'), ('ccfg', 'contenthandlers')]
            merge(name, 'Misc', {key: [Path(i).name for i in items if i.startswith(folder+'/')]
                                 for key, folder in groups})
        else:
            raise ValueError('Unexpected filter group '+kind)
    require(len(list(work.glob('fcfg_*.xcu'))) == 32, 'filter package count')
    merge('all.xcu', 'Filter', {'fcfg': ui}, 'languagepack=true')


def rebuild(core, work):
    root = work/'source'
    stage(core, root)
    filters(root, work)
    registry = root/'officecfg/registry'
    parser = etree.XMLParser(no_network=True, resolve_entities=False, load_dtd=False)
    access = etree.XSLTAccessControl(write_file=False, create_dir=False,
                                     read_network=False, write_network=False)

    def stylesheet(path):
        return etree.XSLT(etree.parse(root/path, parser), access_control=access)

    trim = stylesheet('officecfg/util/schema_trim.xsl')
    lang = stylesheet('officecfg/util/alllang.xsl')
    pack = stylesheet('solenv/bin/packregistry.xslt')
    folders = dict(LIBO_SHARE_FOLDER=etree.XSLT.strparam('share'),
                   LIBO_SHARE_HELP_FOLDER=etree.XSLT.strparam('help'))
    for path in (registry/'schema').rglob('*.xcs'):
        output = work/path.relative_to(registry/'schema')
        output.parent.mkdir(exist_ok=True, parents=True)
        output.write_bytes(bytes(trim(etree.parse(path, parser), **folders)))

    def data(name, module='', locale=''):
        source = etree.parse(registry/'data'/(name+'.xcu'), parser)
        return bytes(lang(source, module=etree.XSLT.strparam(module), locale=etree.XSLT.strparam(locale),
                          xcs=etree.XSLT.strparam((work/(name+'.xcs')).as_uri()),
                          schemaRoot=etree.XSLT.strparam((registry/'schema').as_uri()), **folders))

    rule = (root/'postprocess/CustomTarget_registry.mk').read_text(encoding='utf-8')
    result = {}

    def combine(stem, parts, localized=False):
        listing = etree.Element('list')
        for key, attrs in [('DEPS', {}), ('OPTDEPS', {'optional': 'true'})]:
            match = re.search('^postprocess_'+key+'_'+stem+' := (.*)$', rule, re.M)
            if match:
                for dependency in match[1].split():
                    etree.SubElement(listing, 'dependency', file=dependency, **attrs)
        for index, content in enumerate(parts):
            path = work/f'{stem}-{index}.xml'
            path.write_bytes(content)
            etree.SubElement(listing, 'filename').text = path.as_uri()
        xml = bytes(pack(listing))
        if stem == 'main':
            for key, value in product.items():
                token = ('${'+key+'}').encode()
                require(token in xml, key)
                xml = xml.replace(token, value.encode())
        if stem == 'registry_en-US':
            remove = stylesheet('solenv/bin/removereportbuilder.xslt')
            xml = bytes(remove(etree.fromstring(xml, parser)))
        prefix = '/instdir/share/registry/' + ('res/' if localized else '')
        result[prefix+stem+'.xcd'] = xml

    # No database filter package, no report builder, internal text and number
    # data, 32-bit target. Keep the order declared in the pinned Makefile.
    pattern = r'\$\((postprocess_\w+|SRCDIR)\)/([\w./-]+)|,(fcfg_\w+\.xcu)'
    for stem in ('base', 'calc', 'draw', 'impress', 'math', 'writer', 'graphicfilter',
                 'pdfimport', 'xsltfilter', 'main'):
        declaration = rule.split('postprocess_FILES_'+stem+' :=', 1)[1].split('\n\n')[0]
        parts = []
        for kind, path, package in re.findall(pattern, declaration):
            if package:
                if not package.startswith('fcfg_database_'):
                    parts.append((work/package).read_bytes())
            elif kind == 'SRCDIR':
                # pdf_types.xcu declares its install namespace through the
                # checked, local component-update.dtd.
                local = etree.XMLParser(load_dtd=True, attribute_defaults=True,
                                        no_network=True, resolve_entities=False)
                parts.append(etree.tostring(etree.parse(root/path, local).getroot()))
            elif kind == 'postprocess_XCS':
                parts.append((work/'org/openoffice'/path).read_bytes())
            elif kind == 'postprocess_XCU':
                parts.append(data('org/openoffice/'+path[:-4]))
            elif kind == 'postprocess_MOD':
                parts.append(data(*path[:-4].rsplit('-', 1)))
            else:
                raise ValueError('Unexpected input '+path)
        if stem == 'main':
            for name, module in [('Paths', 'internallibexttextcatdata'),
                                 ('Paths', 'internallibnumbertextdata'), ('Common', '32bit')]:
                parts.append(data('org/openoffice/Office/'+name, module))
        combine(stem, parts)

    ui = stylesheet(fragments+'/langfilter.xsl')
    combine('fcfg_langpack_en-US', [bytes(ui(etree.parse(work/'all.xcu', parser),
                                            lang=etree.XSLT.strparam('en-US')))], localized=True)
    rules = (root/'officecfg/Configuration_officecfg.mk').read_text(encoding='utf-8')
    block = rules.split('gb_Configuration_add_localized_datas,registry,')[1].split('))')[0]
    block = re.sub(r'\$\(call gb_Helper_optional,.*?\)', '', block, flags=re.S)
    names = sorted(re.findall(r'org/openoffice/[a-zA-Z/0-9_]+\.xcu', block))
    require(len(names) == 43, 'localized component count')
    combine('registry_en-US', [data(name[:-4], locale='en-US') for name in names], localized=True)
    return result
