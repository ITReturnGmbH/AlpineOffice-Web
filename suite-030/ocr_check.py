"""Offline checks for the five browser language files, with optional upstream reproduction."""
import base64
import gzip
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

here = Path(__file__).resolve().parent
notices = here / 'ocr'
manifest = notices / 'OCR-NOTICE.json'


def verify(data, expected, name):
    if hashlib.sha256(data).hexdigest() != expected:
        raise ValueError(f'Unexpected OCR checksum for {name}')


def redundant_cores(tools):
    """Omit standalone WASM only for the checked, self-contained worker."""
    modules = here/'pdf-deps/node_modules'
    worker = (tools/'worker.min.js').read_bytes()
    if worker != (modules/'tesseract.js/dist/worker.min.js').read_bytes():
        raise ValueError('Review OCR worker before reducing offline files')
    redundant = []
    for suffix in ['', '-simd', '-lstm', '-simd-lstm']:
        name = 'tesseract-core'+suffix+'.wasm'
        core = tools/'core'/name
        script = name+'.js'
        wrapper = (tools/'core'/script).read_bytes()
        wasm = core.read_bytes()
        if (wasm != (modules/'tesseract.js-core'/name).read_bytes()
                or wrapper != (modules/'tesseract.js-core'/script).read_bytes()
                or ('/'+script).encode() not in worker
                or b'data:application/octet-stream;base64,'+base64.b64encode(wasm)+b'"' not in wrapper):
            raise ValueError(f'Check offline OCR packaging for {name}')
        redundant.append('assets/pdf-tools/core/'+name)
    return redundant


def check(tools, original=None):
    info = json.loads(manifest.read_text())
    languages = {'deu', 'eng', 'pol', 'ron', 'ukr'}
    if set(info['models']) != languages or {f.name for f in (tools/'lang').glob('*.traineddata*')} != {
            lang+'.traineddata.gz' for lang in languages}:
        raise ValueError('Review OCR model inventory')
    if set(info['licenseFiles']) != {'tessdata-LICENSE.txt', 'tessdata_best-LICENSE.txt'}:
        raise ValueError('Missing OCR license')
    for file, digest in info['licenseFiles'].items():
        verify((notices/file).read_bytes(), digest, file)
    for language, hashes in info['models'].items():
        name = language+'.traineddata'
        archive = name+'.gz'
        data = (tools/'lang'/archive).read_bytes()
        verify(data, hashes['gzip'], archive)
        package = here/'pdf-deps/node_modules/@tesseract.js-data'/language/'4.0.0_best_int'
        if data != (package/archive).read_bytes():
            raise ValueError(f'OCR package mismatch for {language}')
        model = gzip.decompress(data)
        verify(model, hashes['integerized'], name)
        if original is not None:
            source = (original/name).read_bytes()
            verify(source, hashes['original'], name)
            with tempfile.TemporaryDirectory() as folder:
                copy = Path(folder)/name
                copy.write_bytes(source)
                subprocess.run(['combine_tessdata', '-c', copy], check=True, timeout=90)
                if copy.read_bytes() != model:
                    raise ValueError(f'Integerization mismatch for {language}')
    return [manifest.name, *info['licenseFiles']]


def install(tools):
    files = check(tools)
    for file in files:
        shutil.copyfile(notices/file, tools/file)
    return ['assets/pdf-tools/'+file for file in files]


if __name__ == '__main__':
    tools = here/'dist/assets/pdf-tools'
    for file in check(tools, Path(sys.argv[1])):
        if (tools/file).read_bytes() != (notices/file).read_bytes():
            raise ValueError(f'Build differs for {file}')
    print('PASS five reproduced OCR models, package bytes and web notices')
