"""Reproduce selected Core resources using pinned GNU Make and Perl inputs."""
import argparse
import hashlib
import io
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from urllib.request import urlopen
import zipfile

base = Path(__file__).resolve().parent
suite = base.parent/'suite-030'
revision = 'd1c9e0e4e1ddeb24fe8f93e56860b3765043f8b1'
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--core', type=Path, help='Read a local Core source tree instead of GitHub')
args = parser.parse_args()


def check(ok, label):
    if not ok:
        raise ValueError('Review '+label)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def sources(work):
    listing = (base/'generated-inputs.sha256').read_bytes()
    check(digest(listing)=='0d3e36f0fd88f285a3b93d60373c3e482c3e2ce6be2c9770124efe2e2b505ac3', 'input manifest')
    for line in listing.decode().splitlines():
        expected, path = line.split('  ')
        if args.core:
            data = (args.core/path).read_bytes()
        else:
            url = 'https://raw.githubusercontent.com/LibreOffice/core/'+revision+'/'+path
            with urlopen(url, timeout=40) as response:
                data = response.read(1_000_000)
        check(digest(data)==expected, path)
        target = work/path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)


def compare(path, raw):
    check(path not in done and raw==embedded[path], path)
    done.add(path)
    print('PASS byte comparison', path)


def startup(work):
    # Replace the two git-log calls with the pinned commit, since this
    # temporary directory deliberately contains no checkout or Git metadata.
    recipe = (work/'instsetoo_native/CustomTarget_setup.mk').read_text()
    query = '$(shell cd $(SRCDIR) && git log -1 --format=%H)'
    check(recipe.count(query)==2, 'revision expressions')
    (work/'setup.mk').write_text(recipe.replace(query, revision))
    (work/'config.mk').write_text("""gb_CustomTarget_workdir := output
gb_Helper_get_rcfile = $(1)rc
LIBO_SHARE_FOLDER := share
LIBO_SHARE_RESOURCE_FOLDER := program/resource
LIBO_SHARE_JAVA_FOLDER := program/classes
LIBO_LIB_FOLDER := program
LIBO_ETC_FOLDER := program
LIBO_URE_BIN_FOLDER := program
PRODUCTNAME := LibreOfficeDev
PRODUCTVERSION := 24.8
LIBO_VERSION_MAJOR := 24
OOO_VENDOR := ubuntu
DEFAULT_CRASHDUMP_VALUE := true
OS := EMSCRIPTEN
SRCDIR := .
include setup.mk
""")
    folder = Path('output/instsetoo_native/setup')
    (work/folder).mkdir(parents=True)
    names = ['bootstraprc','fundamentalrc','lounorc','setuprc','sofficerc','unorc','versionrc']
    subprocess.run(['make','-srR','-f','config.mk',*(folder/name for name in names)],
                   env=env, cwd=work, check=True, timeout=30)
    for name in names:
        compare('program/'+name, (work/folder/name).read_bytes())


def filters(work):
    for option, name in [('drawingml-adj-names','oox-drawingml-adj-names'),
                         ('vml-shape-types','vml-shape-types')]:
        result = subprocess.run(['perl','oox/source/export/preset-definitions-to-shape-types.pl',
                                 '--'+option+'-data','oox/source/drawingml/customshapes/presetShapeDefinitions.xml',
                                 'oox/source/export/presetTextWarpDefinitions.xml'],
                                env=env, cwd=work, capture_output=True, check=True, timeout=60)
        compare('share/filter/'+name, result.stdout)


def repack(path, members, autotext=False):
    # ZIP timestamps are observations, not a reconstruction of build dates.
    output = io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(embedded[path])) as original, zipfile.ZipFile(output,'w') as archive:
        check(original.namelist()==list(members),path+' entries')
        for name, data in members.items():
            entry = zipfile.ZipInfo(name, original.getinfo(name).date_time)
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            if autotext:
                entry.create_version = 30
                if name=='mimetype':
                    entry.extract_version = 10
                else:
                    entry.internal_attr = 1
                    entry.compress_type = zipfile.ZIP_DEFLATED
            elif name=='links.txt':
                entry.compress_type = zipfile.ZIP_DEFLATED
            archive.writestr(entry, data)
    compare(path, output.getvalue())


def packages(work):
    source = work/'extras/source/autotext/mytexts'
    repack('presets/autotext/mytexts.bau', {
        'mimetype': b'', 'BlockList.xml': (source/'BlockList.xml').read_bytes(),
        'META-INF/manifest.xml': (source/'META-INF/manifest.xml').read_bytes(),
    }, autotext=True)
    # Mirror read_links/create_links_file in solenv/bin/pack_images.py.
    lines = (work/'icon-themes/colibre/links.txt').read_text().splitlines()
    links = dict(t.strip().split(' ') for t in lines if t.strip() and not t.strip().startswith('#'))
    check(len(links)==2308, 'Colibre links')
    content = ''.join(key+' '+links[key]+'\n' for key in sorted(links)).encode()
    path = 'share/config/images_colibre.zip'
    # Reuse the image payloads after verifying their Core identities. Run
    # core-resources.py separately to compare these IDs with GitHub.
    members = {'links.txt': content}
    with zipfile.ZipFile(io.BytesIO(embedded[path])) as archive:
        for row in report['colibre']:
            name = row['path']
            if name=='links.txt':
                continue
            raw = archive.read(name)
            check(row['corePath']=='icon-themes/colibre/'+name and digest(raw)==row['sha256']
                  and hashlib.sha1(f'blob {len(raw)}\0'.encode()+raw).hexdigest()==row['gitBlob'],name)
            members[name] = raw
    check(len(members)==4527, 'Colibre images')
    repack(path, members)


def registry_rules(work, rows):
    registry = (work/'postprocess/CustomTarget_registry.mk').read_text().replace('$(lang)','en-US')
    for row in rows:
        path = Path(row['path'])
        rule = (work/row['generated']['buildRule']).read_text()
        if path.suffix=='.xcd':
            check(path.name in registry, path.name)
        elif 'components' in row['generated']:
            target = 'ure/services' if path.parent.name=='program' else 'services'
            check('gb_Rdb_Rdb_install,'+target in rule, str(path))
        else:
            api = 'udkapi' if path.name=='types.rdb' else path.stem
            check('gb_UnoApi_UnoApi,'+api+')' in rule, str(path))
    check(len(rows)==22, 'registry count')
    print('PASS 22 registry build references only, no registry regeneration')


env = {'PATH':'/usr/bin:/bin', 'LC_ALL':'C'}
report = json.loads((suite/'results/engine-inventory.json').read_bytes())
check(report['coreBuildId']==revision, 'Core revision')
embedded, done, registries = {}, set(), []
with (suite/'dist/writer/wasm/soffice.data').open('rb') as stream:
    for row in report['resources']:
        if 'generated' not in row:
            continue
        stream.seek(row['start'])
        data = stream.read(row['size'])
        check(digest(data)==row['sha256'], row['path'])
        if row['generated']['comparison']=='structure-only':
            registries.append(row)
        else:
            embedded[row['path'].removeprefix('/instdir/')] = data
with TemporaryDirectory(prefix='lo-resources-') as name:
    work = Path(name)
    sources(work)
    startup(work)
    filters(work)
    packages(work)
    check(len(done)==len(embedded)==11, 'reconstructed file count')
    registry_rules(work, registries)
