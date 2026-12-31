"""Render only synthetic native typing and deletion fixtures from the Writer lab."""
import os
from pathlib import Path
from shutil import copyfile
import subprocess
from tempfile import TemporaryDirectory

source = Path(__file__).resolve().parents[1] / 'libreoffice-lab' / 'qa-output'
expected = {
    'block-replaced.odt': 'ÖWieX Örazsterreich – Grüße',
    'block-replaced.docx': 'ÖWieX Örazsterreich – Grüße',
    'paragraph-replaced.odt': 'ÖWieXrazsterreich – Grüße',
    'paragraph-replaced.docx': 'ÖWieXrazsterreich – Grüße',
    'word-Backspace.odt': 'Österreich –',
    'word-Delete.odt': 'Österreich –',
    'selection-replace.odt': 'Österreich – Wien',
    'selection-delete.odt': 'Österreich –',
    'blank-shortcut.odt': 'Österreich – Grüße',
    'blank-single.docx': 'Österreich – Grüße',
    'blank-multi.docx': 'Erster Absatz Über die Alpen',
    'manual-page.docx': 'Wien\fGraz geprüft',
    'manual-page.odt': 'Wien\fGraz geprüft',
    'manual-shift.docx': 'Wien Zusatz\fGraz',
    'manual-shift.odt': 'Wien Zusatz\fGraz',
    'manual-join.docx': 'WienZusatz\fGraz',
    'manual-join.odt': 'WienZusatz\fGraz',
    'manual-replace.docx': 'Wien Zwischen Zusatz\fGraz',
    'manual-replace.odt': 'Wien Zwischen Zusatz\fGraz',
}


def verify(target):
    for name, text in expected.items():
        pdf = target / (name + '.pdf')
        output = subprocess.check_output(['pdftotext', '-enc', 'UTF-8', pdf, '-'],
                                         timeout=60).decode()
        pages = output.split('\f')
        assert pages.pop() == '', name
        assert [' '.join(page.split()) for page in pages] == text.split('\f'), (name, output)
        print('PASS desktop Writer rendering', name)
    # The PDF reader collapses whitespace. XML validation in verify.py
    # separately checks the retained space and the empty paragraph.
    for actual, reference in [('blank-undo.odt', 'blank-original.odt'),
                             ('blank-shortcut.odt', 'blank-single.odt')]:
        assert (source / actual).read_bytes() == (source / reference).read_bytes(), (
            f'{actual} differs from {reference}. Check that both came from the same Writer run.')
        print('PASS byte-identical ODT files', actual, reference)


if __name__ == '__main__':
    with TemporaryDirectory(prefix='alpine-input-') as name:
        target = Path(name)
        env = dict(os.environ, XDG_CACHE_HOME=str(target / 'cache'))
        # soffice drops the last extension. Keep the format in the stem
        # so the ODT and DOCX results cannot overwrite each other.
        inputs = [copyfile(source / file, target / (file + Path(file).suffix))
                  for file in expected]
        subprocess.run(['soffice', '-env:UserInstallation=' + (target / 'profile').as_uri(),
                        '--headless', '--convert-to', 'pdf', '--outdir', target,
                        *inputs], env=env, check=True, timeout=300)
        verify(target)
