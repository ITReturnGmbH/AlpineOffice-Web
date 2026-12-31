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
