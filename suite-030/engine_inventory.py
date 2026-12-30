"""Review embedded resources without running any code from the engine."""
import hashlib
import io
import json
from pathlib import Path
import re

from fontTools.ttLib import TTFont

here=Path(__file__).resolve().parent
engine=here/'dist'/'writer'
manifest=json.loads((engine/'engine-sources.json').read_text())
script=(engine/'wasm'/'soffice.js').read_text()
# Check the archived notices against the two upstream Git blob IDs.
for filename,blob in [('LibreOffice-NOTICE.txt','15a5e5ad4101b933fa5ba9a697dac29e7fb12561'),
                      ('LibreOffice-license.xml.txt','8fd7da94aa24f11f823637d185a21f7cae30b1a7')]:
    raw=(engine/filename).read_bytes()
    if hashlib.sha1(f'blob {len(raw)}\0'.encode()+raw).hexdigest()!=blob:
        raise ValueError(f'Unexpected LibreOffice notice: {filename}')
entries=re.findall(r'filename:"([^"]+)",start:(\d+),end:(\d+)',script)
fonts=[]
builds=[]
with (engine/'wasm'/'soffice.data').open('rb') as data:
    if hashlib.file_digest(data,'sha256').hexdigest()!=manifest['inputSha256']['soffice.data']:
        raise ValueError('Unreviewed Writer data file')
    for path,start,end in entries:
        version=path=='/instdir/program/versionrc'
        if not version and not path.lower().endswith(('.ttf','.otf','.ttc')):
            continue
        length=int(end)-int(start)
        if length<=0:
            raise ValueError(path)
        data.seek(int(start))
        raw=data.read(length)
        if len(raw)!=length:
            raise ValueError('Truncated '+path)
        if version:
            builds.extend(re.findall(r'^buildid=([0-9a-f]{40})$',raw.decode(),re.MULTILINE))
            continue
        with TTFont(io.BytesIO(raw),lazy=True) as font:
            name=font['name'].getDebugName
            fonts.append(dict(file=path,sha256=hashlib.sha256(raw).hexdigest(),
                              family=name(1),copyright=name(0),licenseText=name(13),licenseUrl=name(14)))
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
report=dict(review='open',coreBuildId=builds[0],fonts=fonts,missingLicenseText=missing,
            archiveMatches=matched,fontSources=sources,coreFontSources=core,coreArchiveMatches=38,coreDigestMatches=copies)
out=here/'results'
out.mkdir(exist_ok=True)
(out/'engine-inventory.json').write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n')
print(f"Core build ID {builds[0]}, {len(fonts)} embedded fonts, {len(missing)} without name ID 13")
