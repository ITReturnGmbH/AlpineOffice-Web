"""Check the exact PDF.js font inputs and their OFL notice against the web build."""
from base64 import b64encode
from hashlib import sha512
from pathlib import Path
import sys
import tarfile

dist = Path(__file__).resolve().parents[1] / 'suite-030/dist/assets/pdfjs/standard_fonts'
archive = Path(sys.argv[1]) / 'pdfjs-dist-5.6.205.tgz'
# https://registry.npmjs.org/pdfjs-dist/5.6.205, dist.integrity
integrity = 'tlUj+2IDa7G1SbvBNN74UHRLJybZDWYom+k6p5KIZl7huBvsA4APi6mKL+zCxd3tLjN5hOOEE9Tv7VdzO88pfg=='
if b64encode(sha512(archive.read_bytes()).digest()).decode() != integrity:
    raise ValueError('Unexpected PDF.js package')
files = ['LICENSE_LIBERATION']
files.extend(f'LiberationSans-{face}.ttf' for face in ['Regular', 'Bold', 'Italic', 'BoldItalic'])
with tarfile.open(archive, 'r:gz') as package:
    for name in files:
        data = (dist / name).read_bytes()
        if data != package.extractfile('package/standard_fonts/' + name).read():
            raise ValueError('Changed font or notice: ' + name)
        print('PASS pdfjs-dist 5.6.205', name)
