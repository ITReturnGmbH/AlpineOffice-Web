"""Review embedded resources without running any code from the engine."""
import hashlib
import mmap
from zipfile import ZipFile
import io
import json
from pathlib import Path
import re
import subprocess

from fontTools.ttLib import TTFont
from engine_resources import file_ranges, metadata, icons, generated_resource

here=Path(__file__).resolve().parent
engine=here/'dist'/'writer'
manifest=json.loads((engine/'engine-sources.json').read_text())
original=here.parent/'libreoffice-lab'

# These strings are evidence, not proof of the full dependency graph. Match
# exact NUL-delimited values, not numeric substrings of unrelated identifiers.
markers={
    'libjpeg-turbo':['libjpeg-turbo version 2.1.5.1 (build 20230315)'],
    'libpng':['libpng error: %s','1.6.47'],
    'ICU':['icudt74l/root.res','icudt74l/en.res'],
    'Emscripten':['3.1.74'],
    'Pixman':['_pixman_implementation_create','PIXMAN_DISABLE'],
    'libwebp':['WebPGetInfo() failed','WebPPictureInit() failed'],
    'Little CMS':['_cmsWriteXYZNumber','_cmsReadXYZNumber'],
    'Graphite2':['N9graphite210CachedCmapE','N9graphite210DirectCmapE'],
    'librevenge':['N10librevenge15RVNGInputStreamE','N10librevenge17RVNGTextInterfaceE'],
    'libodfgen':['libodfgen/','N9libodfgen12DummyDeleterE'],
    'libmwaw':['N7libmwaw13FileExceptionE','N7libmwaw14ParseExceptionE'],
    'libwps':['XYWriteParser::update: no input','<<([^>]+)>>([^:]+):([A-Z]+)([0-9]+)'],
    'Hunspell':['error: %s: not in hzip format\n','COMPOUNDMORESUFFIXES'],
    'MyThes':['Error - bad index %d\n',"Error - can't open %s or %s\n"],
    'Raptor':['Failed to create raptor URI avltree','raptor_namespaces_init() failed'],
    'Rasqal':['Out of memory in rasqal_uri_init()','rasqal_new_typed_literal failed'],
    'Redland':['Model backed by a Redland storage','failed to initialize raptor'],
    'libxslt':['libxslt (SAXON 6.2 compatible)','xsltTransformCacheCreate : malloc failed\n'],
    'Hyphen':['COMPOUNDRIGHTHYPHENMIN','COMPOUNDLEFTHYPHENMIN'],
    'Cairo':['cairo_surface_destroy','1.17.6'],
    'OpenSSL':['OPENSSL_init_crypto','3.0.16'],
    'FreeType':['FREETYPE_PROPERTIES','error occurred in libfreetype'],
    'Expat':['EXPAT_ENTITY_DEBUG','EXPAT_ENTROPY_DEBUG'],
    'HarfBuzz':['hb_object_destroy','hb_object_reference'],
    'libxml2':['libxml2: out of memory\n','libxml2 error: '],
    'libtiff':['LIBTIFF_ALLOW_LARGE_LIBJPEG_MEM_ALLOC','LIBTIFF_STRILE_ARRAY_MAX_RESIZE_COUNT'],
    'zlib':['invalid stored block lengths','incorrect header check','invalid distance too far back'],
}
with (engine/'wasm/soffice.wasm').open('rb') as binary, mmap.mmap(binary.fileno(),0,access=mmap.ACCESS_READ) as wasm:
    if hashlib.sha256(wasm).hexdigest()!=manifest['inputSha256']['soffice.wasm']:
        raise ValueError('Unreviewed Writer WASM binary')
    for component,values in markers.items():
        if any(wasm.find(b'\0'+value.encode()+b'\0')<0 for value in values):
            raise ValueError('Review WASM evidence for '+component)

def git_blob(raw):
    return hashlib.sha1(f'blob {len(raw)}\0'.encode()+raw).hexdigest()

def runtime_notices(archive):
    base='licenses/runtime/'
    runtime=manifest['runtimeNotices']
    if set(runtime)!={'cairo-COPYING.txt','cairo-COPYING-LGPL-2.1.txt','cairo-COPYING-MPL-1.1.txt',
                      'expat-COPYING.txt','zlib-LICENSE.txt','openssl-LICENSE.txt','harfbuzz-COPYING.txt',
                      'freetype-FTL.txt','freetype-GPLv2.txt','freetype-LICENSE.txt','libtiff-LICENSE.md.txt',
                      'libxml2-Copyright.txt','libxml2-dict.c.txt','libxml2-list.c.txt',
                      'fontconfig-COPYING.txt','liblangtag-README.txt','liblangtag-COPYING.txt',
                      'libjpeg-turbo-LICENSE.md.txt','libjpeg-turbo-README.ijg.txt','libpng-LICENSE.txt',
                      'pixman-COPYING.txt','libwebp-COPYING.txt','libwebp-PATENTS.txt',
                      'libwebp-AUTHORS.txt','lcms2-LICENSE.txt','graphite2-COPYING.txt',
                      'graphite2-LICENSE.txt','librevenge-AUTHORS.txt','librevenge-COPYING.LGPL.txt',
                      'librevenge-COPYING.MPL.txt','libodfgen-AUTHORS.txt','libodfgen-COPYING.LGPL.txt',
                      'libodfgen-COPYING.MPL.txt','libmwaw-COPYING.LGPL.txt','libmwaw-COPYING.MPL.txt',
                      'libwps-COPYING.LGPL.txt','libwps-COPYING.MPL.txt',
                      'hunspell-AUTHORS.txt','hunspell-license.hunspell.txt',
                      'hunspell-license.myspell.txt','hunspell-COPYING.txt',
                      'hunspell-COPYING.LESSER.txt','hunspell-COPYING.MPL.txt',
                      'mythes-AUTHORS.txt','mythes-COPYING.txt',
                      'raptor2-AUTHORS.txt','raptor2-COPYING.LIB.txt',
                      'raptor2-COPYING.txt','raptor2-LICENSE-2.0.txt',
                      'raptor2-LICENSE.txt','raptor2-NOTICE.txt',
                      'rasqal-AUTHORS.txt','rasqal-COPYING.LIB.txt',
                      'rasqal-COPYING.txt','rasqal-LICENSE-2.0.txt',
                      'rasqal-LICENSE.txt','rasqal-NOTICE.txt',
                      'redland-AUTHORS.txt','redland-COPYING.LIB.txt',
                      'redland-COPYING.txt','redland-LICENSE-2.0.txt',
                      'redland-LICENSE.txt','redland-NOTICE.txt',
                      'libxslt-AUTHORS.txt','libxslt-Copyright.txt',
                      'hyphen-AUTHORS.txt','hyphen-COPYING.txt',
                      'hyphen-COPYING.LGPL.txt','hyphen-COPYING.MPL.txt',
                      'icu-LICENSE.txt','cldr-unicode-license.txt','emscripten-LICENSE.txt','emscripten-AUTHORS.txt','emscripten-COPYRIGHT.txt'}:
        raise ValueError('Review runtime notice set')
    product=(engine/'ENGINE-NOTICE.txt').read_bytes()
    if b'\nThis software is based in part on the work of the Independent JPEG Group.\n' not in product:
        raise ValueError('Missing JPEG credit')
    if '© 1996-2024 The FreeType Project (www.freetype.org).'.encode() not in product:
        raise ValueError('Missing FreeType credit')
    for name,item in runtime.items():
        raw=archive.read(base+name)
        if (raw!=(original/base/name).read_bytes() or git_blob(raw)!=item['gitBlob'] or
                hashlib.sha256(raw).hexdigest()!=item['sha256'] or raw not in product or
                item['source'].encode() not in product):
            raise ValueError('Incorrect Writer runtime notice '+name)
    downloads=archive.read(base+'download.lst')
    if (git_blob(downloads)!='b8220406b0aceda26b1db3d4571d5014332e202d' or
            hashlib.sha256(downloads).hexdigest()!=manifest['coreDownloadsSha256'] or
            downloads!=(original/base/'download.lst').read_bytes()):
        raise ValueError('Unexpected Core dependency list')
    inputs=dict(re.findall(r'^(\w+)_TARBALL := (\S+)$',downloads.decode(),re.M))
    micro=dict(re.findall(r'^(\w+_VERSION_MICRO) := (\d+)$',downloads.decode(),re.M))
    for key,name in [('CAIRO','cairo-1.17.6.tar.xz'),('LIBXML','libxml2-2.13.8.tar.xz'),
                     ('PIXMAN','pixman-0.42.2.tar.gz'),('LIBWEBP','libwebp-1.5.0.tar.gz'),
                     ('LCMS2','lcms2-2.16.tar.gz'),('GRAPHITE','graphite2-minimal-1.3.14.tgz'),
                     ('REVENGE','librevenge-0.0.5.tar.bz2'),('ODFGEN','libodfgen-0.1.8.tar.xz'),
                     ('WPS','libwps-0.4.14.tar.xz'),
                     ('HUNSPELL','hunspell-1.7.2.tar.gz'),
                     ('MYTHES','mythes-1.2.5.tar.xz'),
                     ('HYPHEN','5ade6ae2a99bc1e9e57031ca88d36dad-hyphen-2.8.8.tar.gz'),
                     ('RAPTOR','a39f6c07ddb20d7dd2ff1f95fa21e2cd-raptor2-2.0.15.tar.gz'),
                     ('RASQAL','1f5def51ca0026cd192958ef07228b52-rasqal-0.9.33.tar.gz'),
                     ('REDLAND','e5be03eda13ef68aabab6e42aa67715e-redland-1.0.17.tar.gz'),
                     ('LIBXSLT','libxslt-1.1.43.tar.xz'),
                     ('MWAW','libmwaw-0.3.22.tar.xz'),
                     ('OPENSSL','openssl-3.0.16.tar.gz'),('LIBTIFF','tiff-4.7.0.tar.xz'),
                     ('EXPAT','expat-2.7.1.tar.xz'),('HARFBUZZ','harfbuzz-8.5.0.tar.xz'),
                     ('FREETYPE','freetype-2.13.3.tar.xz'),('ZLIB','zlib-1.3.1.tar.xz'),
                     ('FONTCONFIG','fontconfig-2.15.0.tar.xz'),('LIBLANGTAG','liblangtag-0.6.7.tar.bz2'),
                     ('LIBJPEG_TURBO','libjpeg-turbo-2.1.5.1.tar.gz'),('LIBPNG','libpng-1.6.47.tar.xz'),
                     ('ICU','icu4c-74_2-src.tgz'),('ICU_DATA','icu4c-74_2-data.zip')]:
        if re.sub(r'\$\((\w+)\)',lambda match:micro[match[1]],inputs.get(key,''))!=name:
            raise ValueError('Unexpected Core reference '+key)
    if b'EMSDK_VERSION="${EMSDK_VERSION:-3.1.74}"' not in archive.read('upstream/build/build-wasm.sh'):
        raise ValueError('Review Emscripten default')
    print('PASS runtime notices, JPEG credit, Core dependency references and WASM markers')
    return {base+name for name in [*runtime,'download.lst']}

with ZipFile(engine/'converter-sources.zip') as archive:
    checks=manifest['typescriptSha256']
    local={'build.mjs','converter-sources.mjs','engine-sources.json','LICENSE-MPL-2.0.txt'}
    inputs=manifest['upstreamBuildSha256']
    if set(inputs)!={'build/Dockerfile.build','build/autogen.input','build/build-wasm.sh',
                     'build/docker-compose.yml','build/patches/wasm-build-fixes.patch'}:
        raise ValueError('Review converter build files')
    for path,digest in inputs.items():
        data=archive.read('upstream/'+path)
        if data!=(original/'upstream'/path).read_bytes() or hashlib.sha256(data).hexdigest()!=digest:
            raise ValueError('Unexpected converter build source '+path)
    patch=archive.read('upstream/build/patches/wasm-build-fixes.patch').decode()
    names=runtime_notices(archive)|set(checks)|local|{'README.txt'}|{'upstream/'+path for path in inputs}
    if len(checks)!=12 or sorted(archive.namelist())!=sorted(names):
        raise ValueError('Unexpected converter source archive contents')
    for path,digest in checks.items():
        if hashlib.sha256(archive.read(path)).hexdigest()!=digest:
            raise ValueError('Unexpected converter source '+path)
    for path in local:
        if archive.read(path)!=(original/path).read_bytes():
            raise ValueError('Stale local file in converter sources '+path)
    if manifest['source'] not in archive.read('README.txt').decode():
        raise ValueError('Missing source reference')
print('PASS converter TypeScript sources, build inputs, local changes and licence')

# Compile only for static inspection. Never instantiate the module or run its startup code.
inspect_js='''
import {readFileSync} from 'node:fs';
const mod=await WebAssembly.compile(readFileSync(process.argv[1]));
console.log(JSON.stringify(WebAssembly.Module.exports(mod).filter(e=>e.kind==='function').map(e=>e.name)));
'''
exports=json.loads(subprocess.check_output(['node','--input-type=module','-e',inspect_js,
                                          str(engine/'wasm/soffice.wasm')],timeout=120))
actual={name for name in exports if name.startswith('lok_')}
line,=[s for s in patch.splitlines() if s.startswith('+') and 'EXPORTED_FUNCTIONS=[' in s]
expected=set(re.findall(r'"_(lok_\w+)"',line))
if len(expected)!=56 or actual!=expected:
    raise ValueError('Review LibreOfficeKit exports '+str(sorted(actual^expected)))
wrappers=set(re.findall(r'createExportWrapper\("(lok_\w+)"',(engine/'wasm/soffice.js').read_text()))
missing={'lok_abortOperation','lok_setOperationTimeout','lok_getOperationState','lok_resetAbort'}
if wrappers!=expected-missing:
    raise ValueError('Review LibreOfficeKit JavaScript wrappers')
print('PASS 56 LibreOfficeKit exports, 52 JS wrappers, 4 known omissions')
# Check the archived notices against the two upstream Git blob IDs.
for filename,blob in [('LibreOffice-NOTICE.txt','15a5e5ad4101b933fa5ba9a697dac29e7fb12561'),
                      ('LibreOffice-license.xml.txt','8fd7da94aa24f11f823637d185a21f7cae30b1a7')]:
    raw=(engine/filename).read_bytes()
    if hashlib.sha1(f'blob {len(raw)}\0'.encode()+raw).hexdigest()!=blob:
        raise ValueError(f'Unexpected LibreOffice notice: {filename}')
# Restore the single build-time pool-size change before trusting the index.
launcher=(engine/'wasm/soffice.js').read_bytes()
pool=b'var pthreadPoolSize=8;'
if launcher.count(pool)!=1 or hashlib.sha256(launcher.replace(pool,b'var pthreadPoolSize=4;')).hexdigest()!=manifest['inputSha256']['soffice.js']:
    raise ValueError('Unreviewed Writer data index')
if hashlib.sha256((engine/'wasm/soffice.worker.js').read_bytes()).hexdigest()!=manifest['inputSha256']['soffice.worker.js']:
    raise ValueError('Unreviewed Writer thread worker')
entries=file_ranges(launcher.decode(),(engine/'wasm/soffice.data').stat().st_size)
index=(here/'core-resources.txt').read_bytes()
if hashlib.sha256(index).hexdigest()!='2fb9f65f7f508c9dccee3f0ed0bac54f6cc4ddd762a75c6a93631a0057c5d7d3':
    raise ValueError('Review Core resource references')
paths=dict(line.split(' ',1) for line in index.decode().splitlines())
resources=[]
colibre=[]
fonts=[]
builds=[]
with (engine/'wasm'/'soffice.data').open('rb') as data:
    if hashlib.file_digest(data,'sha256').hexdigest()!=manifest['inputSha256']['soffice.data']:
        raise ValueError('Unreviewed Writer data file')
    for path,start,end in entries:
        version=path=='/instdir/program/versionrc'
        data.seek(start)
        raw=data.read(end-start)
        if len(raw)!=end-start:
            raise ValueError('Truncated '+path)
        item=metadata(path,raw)
        item['start']=start
        resources.append(item)
        if item['gitBlob'] in paths:
            item['corePath']=paths[item['gitBlob']]
        generated=generated_resource(path,raw)
        if generated:
            item['generated']=generated
        if path=='/instdir/share/config/images_colibre.zip':
            colibre=icons(raw)
        if not version and not path.lower().endswith(('.ttf','.otf','.ttc')):
            continue
        if version:
            builds.extend(re.findall(r'^buildid=([0-9a-f]{40})$',raw.decode(),re.MULTILINE))
            continue
        with TTFont(io.BytesIO(raw),lazy=True) as font:
            name=font['name'].getDebugName
            fonts.append(dict(file=path,sha256=hashlib.sha256(raw).hexdigest(),
                              family=name(1),copyright=name(0),licenseText=name(13),licenseUrl=name(14)))
cldr=manifest['cldr']
prefix='/instdir/share/liblangtag/'
embedded={r['path'].removeprefix(prefix):r['sha256'] for r in resources
          if r['path'].startswith(prefix+'common/')}
revision='1e28c0fbb43b719b43127432f0a86323578789a4'
if (cldr['release']!=41 or cldr['commit']!=revision or len(embedded)!=13 or embedded!=cldr['files'] or
        manifest['runtimeNotices']['cldr-unicode-license.txt']['source']!=
        f'https://github.com/unicode-org/cldr/blob/{revision}/unicode-license.txt'):
    raise ValueError('Review CLDR 41 resources and licence')

# These references are checked against the pinned archives by qa/config-resources.py.
# Generated configurations are never counted as unmodified archive members.
for row in resources:
    path=row['path']
    if path.startswith('/instdir/share/fontconfig/conf.d/'):
        row['archiveMember']='fontconfig-2.15.0/conf.d/'+path.rsplit('/',1)[1]
    elif path.startswith('/instdir/share/liblangtag/'):
        row['archiveMember']='liblangtag-0.6.7/data/'+path.removeprefix('/instdir/share/liblangtag/')
    elif path=='/instdir/share/fontconfig/fonts.conf':
        row['derivedFrom']=['fontconfig-2.15.0/fonts.conf.in']
    elif path=='/instdir/share/fonts/truetype/fc_local.conf':
        row['derivedFrom']=['extras/source/truetype/symbol/fc_local.snippet','external/more_fonts/fc_local.snippet']
if sum('archiveMember' in row for row in resources)!=55 or sum('derivedFrom' in row for row in resources)!=2:
    raise ValueError('Review Fontconfig and liblangtag data paths')
# Keep external comparisons distinct from the locally checked structure.
for row in resources:
    categories=sum(key in row for key in ('corePath','archiveMember','derivedFrom','generated'))
    if categories+int(row['path'].lower().endswith(('.ttf','.otf','.ttc')))!=1:
        raise ValueError('Review resource classification '+row['path'])
generated=[r['generated'] for r in resources if 'generated' in r]
if len(generated)!=33 or sum(g['comparison']=='structure-only' for g in generated)!=22:
    raise ValueError('Review generated data scope')
print('PASS 33 generated resources classified, 22 registry structures checked')
direct=[r for r in resources if 'corePath' in r]
if len(resources)!=1904 or len(direct)!=1677 or {r['gitBlob'] for r in direct}!=set(paths):
    raise ValueError('Review embedded Core data matches')
icon_index=''.join(sorted(r['gitBlob']+' '+r['corePath']+'\n' for r in colibre if 'corePath' in r))
if hashlib.sha256(icon_index.encode()).hexdigest()!='593cb230c26afdd6a4e4ba40a8b245f05df1ea648060bb788d212b1ba645ffcc':
    raise ValueError('Review Colibre sources')
print('PASS 1904 contiguous resources, 1677 Core matches and 4526 Colibre matches')
if builds!=[manifest['coreBuildId']] or len(fonts)!=137 or len({f['file'] for f in fonts})!=137:
    raise ValueError('Review Core build ID and embedded font inventory')
missing=[f['file'] for f in fonts if not f['licenseText']]
sources=json.loads((engine/'font-sources.json').read_text())
matches={}
for package in sources:
    for member,digest in package['fonts'].items():
        if digest in matches:
            raise ValueError('Ambiguous font origin '+member)
        matches[digest]={'archive':package['archive'],'member':member}
    for member,digest in package['notices'].items():
        notice=engine/(package['name']+'-'+Path(member).name.removesuffix('.txt')+'.txt')
        if hashlib.sha256(notice.read_bytes()).hexdigest()!=digest:
            raise ValueError('Changed font notice '+member)
matched=0
for font in fonts:
    if font['sha256'] in matches:
        font['archiveMatch']=matches[font['sha256']]
        matched+=1
if len(matches)!=97 or matched!=97 or set(matches)-{font['sha256'] for font in fonts}:
    raise ValueError('Review embedded font matches')
# The supplemental manifest names the embedded files, not paths inside
# upstream archives. The separate network audit checks actual archive members.
core=json.loads((engine/'core-fonts.json').read_text())
if core['coreBuildId']!=builds[0]:
    raise ValueError('Different Core version for font comparisons')
remaining={name:(package['archive'],digest) for package in core['archives'].values()
           for name,digest in package['embedded'].items()}
symbol=core['openSymbol']
copies=0
for font in fonts:
    if 'archiveMatch' in font:
        continue
    name=Path(font['file']).name
    if name==symbol['file'] and font['sha256']==symbol['sha256']:
        font['coreDigestMatch']='OPENSYMBOL_SHA256SUM'
        copies+=1
    else:
        archive,expected=remaining.pop(name)
        if font['sha256']!=expected:
            raise ValueError('Unreviewed embedded font '+name)
        font['coreArchiveMatch']=archive
if remaining or copies!=2 or len(fonts)-copies-matched!=38:
    raise ValueError('Review supplemental Core font matches')
print(f'{matched} archive matches, 38 additional CI matches and {copies} OpenSymbol digest matches')
report=dict(review='open',resources=resources,colibre=colibre,wasmMarkers=markers,runtimeNotices=manifest['runtimeNotices'],coreBuildId=builds[0],fonts=fonts,missingLicenseText=missing,
            archiveMatches=matched,fontSources=sources,coreFontSources=core,coreArchiveMatches=38,coreDigestMatches=copies)
out=here/'results'
out.mkdir(exist_ok=True)
(out/'engine-inventory.json').write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n')
print(f"Core build ID {builds[0]}, {len(fonts)} embedded fonts, {len(missing)} without name ID 13")

# The catalogue covers the whole Core distribution. Also give readers a
# searchable index of the actual embedded fonts, including all copyright
# statements, licence strings and URLs selected by the font name reader.
def font_notices():
    groups={}
    for font in sorted(fonts,key=lambda f:f['file']):
        origin=font.get('coreArchiveMatch') or font.get('archiveMatch',{}).get('archive') or font['coreDigestMatch']
        fields=tuple(font[k] for k in ('copyright','licenseText','licenseUrl'))
        if not fields[0]:
            raise ValueError('Review missing copyright in '+font['file'])
        groups.setdefault((origin,*fields),[]).append(font)
    lines=[
        'AlpineWriter · Eingebettete Schriftdateien',
        '',
        'LibreOffice Core '+builds[0],
        f'{len(fonts)} Dateien, gruppiert nach Quelle und Angaben in der Schriftdatei.',
        'Die Angaben stammen aus den Namenseinträgen 0, 13 und 14 der eingebetteten Dateien.',
        'Fehlende Einträge sagen nichts über die Nutzungsrechte aus.',
        'Die Lizenztexte und Quellen stehen im selben Verzeichnis.',
        '',
        'ENGINE-NOTICE.txt',
        'LibreOffice-license.xml.txt',
        'LibreOffice-NOTICE.txt',
        'font-sources.json',
        'core-fonts.json',
        '',
    ]
    for (origin,copyright_text,license_text,url),members in groups.items():
        lines.extend(['='*72,', '.join(sorted({entry['family'] for entry in members})),origin,''])
        for font in members:
            lines.extend([font['file'],'SHA-256 '+font['sha256']])
        for title,body in [('Copyright',copyright_text),('Lizenzangabe',license_text),('Lizenz-URL',url)]:
            lines.extend(['',title,'-'*len(title)])
            lines.extend((body or 'Kein Eintrag in der Schriftdatei.').splitlines())
        lines.append('')
    return '\n'.join(line.rstrip() for line in lines).rstrip()+'\n'


if __name__=='__main__':
    import sys
    text=font_notices().encode('utf-8')
    filename='Embedded-fonts.txt'
    if sys.argv[1:]==['--write-notices']:
        (here.parent/'libreoffice-lab'/'licenses'/filename).write_bytes(text)
        print('Rebuild Writer and the suite, then verify the notices without flags')
    elif sys.argv[1:]:
        raise SystemExit('Use --write-notices to update the source copy')
    elif (engine/filename).read_bytes()!=text:
        raise ValueError('Font notices differ from embedded data')
    else:
        print('PASS shipped font notices match all embedded copyright and licence entries')
