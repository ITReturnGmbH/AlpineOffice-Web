"""Read the pinned Emscripten data index as text, without evaluating JavaScript."""
import hashlib
import io
import re
from zipfile import ZipFile

number = r'(?:0|[1-9][0-9]{0,9})(?:e[0-9])?'
entry = re.compile(r'\{filename:"(/[^"\\\x00-\x1f]+)",start:('+number+'),end:('+number+r')\}')


def offset(token):
    base, _, exponent = token.partition('e')
    return int(base) * 10**int(exponent or '0')


def file_ranges(script, size):
    prefix = 'loadPackage({files:['
    if script.count(prefix) != 1:
        raise ValueError('Expected one Emscripten data index')
    body = script.split(prefix, 1)[1]
    result = []
    paths = set()
    pos = cursor = 0
    while True:
        match = entry.match(body, pos)
        if not match:
            raise ValueError('Malformed Emscripten entry at '+str(pos))
        path, start, end = match.groups()
        start, end = offset(start), offset(end)
        if path in paths or any(part in ('', '.', '..') for part in path[1:].split('/')):
            raise ValueError('Unsafe or duplicate path '+path)
        if start != cursor or not start < end <= size:
            raise ValueError('Invalid data range for '+path)
        paths.add(path)
        result.append((path, start, end))
        cursor = end
        pos = match.end()
        if not body.startswith(',', pos):
            break
        pos += 1
    tail = re.compile(r'\],remote_package_size:('+number+r')\}\)').match(body, pos)
    if not tail or offset(tail[1]) != size or cursor != size:
        raise ValueError('Incomplete data index or wrong package size')
    return result


def metadata(path, raw):
    blob = hashlib.sha1(f'blob {len(raw)}\0'.encode()+raw).hexdigest()
    return dict(path=path, size=len(raw), sha256=hashlib.sha256(raw).hexdigest(), gitBlob=blob)


def icons(raw):
    # Only called after verifying the pinned data package and index.
    with ZipFile(io.BytesIO(raw)) as archive:
        entries = archive.infolist()
        if len(entries) != 4527 or len(set(archive.namelist())) != len(entries) or sum(e.file_size for e in entries) != 2432270:
            raise ValueError('Review Colibre archive')
        rows = [metadata(e.filename, archive.read(e)) for e in entries]
    for row in rows:
        if row['path'] != 'links.txt':
            row['corePath'] = 'icon-themes/colibre/'+row['path']
    return rows


def generated_resource(path, raw):
    """Describe the Core build rule, independently of any external rebuild."""
    from xml.etree import ElementTree

    def evidence(rule, method, **details):
        return {'buildRule': rule, 'comparison': method, **details}

    if path.startswith('/instdir/program/') and path.endswith('rc'):
        return evidence('instsetoo_native/CustomTarget_setup.mk', 'make')
    if path in ('/instdir/share/filter/vml-shape-types', '/instdir/share/filter/oox-drawingml-adj-names'):
        return evidence('oox/CustomTarget_generated.mk', 'perl')
    if path=='/instdir/presets/autotext/mytexts.bau':
        return evidence('extras/CustomTarget_autotextuser.mk', 'zip-with-original-timestamps')
    if path=='/instdir/share/config/images_colibre.zip':
        return evidence('postprocess/CustomTarget_images.mk', 'zip-with-original-order-and-timestamps')
    if path.startswith('/instdir/share/registry/') and path.endswith('.xcd'):
        root=ElementTree.fromstring(raw)
        if root.tag!='{http://openoffice.org/2001/registry}data':
            raise ValueError('Unexpected registry structure '+path)
        return evidence('postprocess/CustomTarget_registry.mk', 'structure-only', children=len(root))
    services={
        '/instdir/program/services.rdb': ('ure/Rdb_ure.mk',11),
        '/instdir/program/services/services.rdb': ('postprocess/Rdb_services.mk',117),
    }
    if path in services:
        rule,count=services[path]
        ns='{http://openoffice.org/2010/uno-components}'
        root=ElementTree.fromstring(raw)
        if root.tag!=ns+'components' or len(root)!=count or any(node.tag!=ns+'component' for node in root):
            raise ValueError('Unexpected component registry '+path)
        return evidence(rule,'structure-only',components=count)
    types={
        '/instdir/program/types.rdb':'udkapi',
        '/instdir/program/types/offapi.rdb':'offapi',
        '/instdir/program/types/oovbaapi.rdb':'oovbaapi',
    }
    if path in types:
        api=types[path]
        producer='LibreOffice 24.8.8.0 unoidl-write'
        if not raw.startswith(b'UNOIDL\xff\0') or producer.encode() not in raw[:96]:
            raise ValueError('Unexpected UNO type registry '+path)
        return evidence(f'{api}/UnoApi_{api}.mk','structure-only',producer=producer)
    return None
