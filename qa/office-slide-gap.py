"""Measure movement of the PPTX picture and caption after independent PDF rendering."""
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

import pymupdf

root = Path(__file__).resolve().parents[1] / 'suite-030' / 'results'
# Expected shifts in EMU from the original offsets, for a 5 mm gap.
shifts = {
    'input': (0, 0, 0, 0),
    'before': (3249000, 2101850, 0, 0),
    'after': (0, 0, -3249000, -2101850),
    'above': (0, 0, -5372100, -3380400),
    'below': (0, 0, -5372100, -823300),
}
with TemporaryDirectory(prefix='slides-gap-') as name:
    target = Path(name)
    files = [root / f'align-{side}.pptx' for side in shifts]
    subprocess.run(['soffice', '-env:UserInstallation='+(target/'profile').as_uri(),
                    '--headless', '--convert-to', 'pdf', '--outdir', target, *files],
                   check=True, timeout=240, env=dict(os.environ, XDG_CACHE_HOME=str(target/'cache')))
    for side, expected in shifts.items():
        with pymupdf.open(target / f'align-{side}.pdf') as pdf:
            assert len(pdf) == 2
            page = pdf[0]
            picture, = page.get_image_info()
            caption, = page.search_for('Bergsee')
            coordinates = (*picture['bbox'][:2], caption.x0, caption.y0)
            if side == 'input':
                original = coordinates
                continue
            delta = [v-u for u, v in zip(original, coordinates, strict=True)]
            assert all(abs(n-u/12700) < 1 for n, u in zip(delta, expected, strict=True)), (side, delta, expected)
            print('PASS Impress picture and caption movement in points', side, delta)
