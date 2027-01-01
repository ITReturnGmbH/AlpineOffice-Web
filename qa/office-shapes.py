"""Verify synthetic PPTX shapes after conversion to ODP in desktop Impress."""
from pathlib import Path
import os
import subprocess
from tempfile import TemporaryDirectory
from xml.etree import ElementTree as ET
from zipfile import ZipFile

source = Path(__file__).resolve().parents[1] / 'suite-030' / 'results'
draw = '{urn:oasis:names:tc:opendocument:xmlns:drawing:1.0}'
style = '{urn:oasis:names:tc:opendocument:xmlns:style:1.0}'
svg = '{urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0}'
expected = [
    ('ooxml-rect', '#175aa6', (2, 3, 5.08, 3.81)),
    ('ooxml-ellipse', '#127456', (10.795, 8.09625, 2.54, 1.905)),
    ('ooxml-triangle', '#175aa6', (12.7, 9.525, 5.08, 3.81)),
]


def verify(path, count, shapes_expected=expected):
    with ZipFile(path) as archive:
        root = ET.fromstring(archive.read('content.xml'))
    props = {node.get(style+'name'): node.find(style+'graphic-properties')
             for node in root.iter(style+'style') if node.get(style+'family') == 'graphic'}
    shapes = [node for node in root.iter(draw+'custom-shape') if not ''.join(node.itertext()).strip()]
    assert len(shapes) == count
    for shape, (kind, color, bounds) in zip(shapes, shapes_expected[:count]):
        assert shape.find(draw+'enhanced-geometry').get(draw+'type') == kind
        paint = props[shape.get(draw+'style-name')]
        assert paint.get(draw+'fill') == 'solid' and paint.get(draw+'fill-color') == color
        for key, value in zip(('x', 'y', 'width', 'height'), bounds):
            actual = shape.get(svg+key)
            # Impress can subtract one hundredth of a millimeter from extents.
            assert actual.endswith('cm') and abs(float(actual[:-2])-value) <= 0.00101, (key, actual, value)
    print('PASS desktop Impress shape type, color and geometry', path.name)


def verify_textbox(path, left, last):
    with ZipFile(path) as archive:
        root = ET.fromstring(archive.read('content.xml'))
    boxes = [node for node in root.iter() if node.get(draw+'name', '').startswith('Textfeld ')]
    assert len(boxes) == int(left is not None)
    if boxes:
        box = boxes[0]
        assert ''.join(box.itertext()) == 'Berg <A> & Tal' + last
        assert len(box.findall('.//{*}line-break')) == 1
        for key, value in zip(('x', 'y', 'width', 'height'), (left, 3, 10, 4)):
            actual = box.get(svg+key)
            assert actual.endswith('cm') and abs(float(actual[:-2])-value) <= 0.00101, (key, actual, value)
    print('PASS desktop Impress text box contents and geometry', path.name)


def verify_native_labels(path):
    with ZipFile(path) as archive:
        root = ET.fromstring(archive.read('content.xml'))
    pages = list(root.iter(draw+'page'))
    styles = {el.get(style+'name'):el for el in root.iter(style+'style')}
    txt = '{urn:oasis:names:tc:opendocument:xmlns:text:1.0}'
    fo = '{urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0}'
    assert len(pages) == 3
    for i, page in enumerate(pages):
        expected_labels = [('Zweite Zeile', 60, 470)]
        if not i:
            expected_labels.insert(0, ('Grüße <Tirol> & Wien', 590, 10))
        for text, x, y in expected_labels:
            box, = [node for node in page if ''.join(node.itertext()) == text]
            paragraph = styles[next(box.iter(txt+'p')).get(txt+'style-name')]
            run = styles[next(box.iter(txt+'span')).get(txt+'style-name')]
            right = text=='Zweite Zeile'
            assert paragraph.find(style+'paragraph-properties').get(fo+'text-align') == ('right' if right else 'left')
            assert run.find(style+'text-properties').get(style+'text-underline-style') == ('none' if right else 'solid')
            for key, pt in zip(('x', 'y', 'width', 'height'), (x, y, 360, 40)):
                actual = box.get(svg+key)
                assert actual.endswith('cm') and abs(float(actual[:-2])-pt*2.54/72) < 0.002, (key, actual, pt)
    print('PASS desktop Impress native text box geometry across three slides', path.name)


def verify_free_picture(path, bounds=(10, 438, 184, 92)):
    with ZipFile(path) as archive:
        root = ET.fromstring(archive.read('content.xml'))
    page, = root.iter(draw+'page')
    frame, = [node for node in page if node.find(draw+'image') is not None]
    for key, pt in zip(('x', 'y', 'width', 'height'), bounds):
        actual = frame.get(svg+key)
        assert actual.endswith('cm') and abs(float(actual[:-2])-pt*2.54/72) < 0.002, (key, actual, pt)
    print('PASS desktop Impress free picture placement', path.name)


def verify_reference_size(path):
    with ZipFile(path) as archive:
        page = ET.fromstring(archive.read('content.xml')).find('.//'+draw+'page')
    picture, = [node for node in page if node.find(draw+'image') is not None]
    caption, = [node for node in page if ''.join(node.itertext()) == 'Bergsee']
    original = (1143000, 825500)
    image_size = (2743200, 1981200) if path.stem == 'size-picture' else original
    text_size = original if path.stem == 'size-caption' else (2743200, 1371600)
    for obj, bounds in [(picture, (914400, 1828800, *image_size)), (caption, (5486400, 3657600, *text_size))]:
        for key, emu in zip(('x', 'y', 'width', 'height'), bounds, strict=True):
            actual = obj.get(svg+key)
            # Impress rounds to 0.001 cm and can subtract one unit from extents.
            assert actual.endswith('cm') and abs(float(actual[:-2])-emu/360000) <= 0.00151, (key, actual, emu)
    print('PASS desktop Impress reference sizes and unchanged anchors', path.name)


if __name__ == '__main__':
    with TemporaryDirectory(prefix='slides-shapes-') as name:
        target = Path(name)
        env = dict(os.environ, XDG_CACHE_HOME=str(target/'cache'))
        subprocess.run(['soffice', '-env:UserInstallation='+(target/'profile').as_uri(),
                        '--headless', '--convert-to', 'odp', '--outdir', target,
                        source/'shapes.pptx', source/'shapes-removed.pptx', source/'shapes-edited.pptx', source/'native-shapes.pptx',
                        source/'textbox.pptx', source/'textbox-edited.pptx', source/'textbox-removed.pptx',
                        source/'labels.pptx', source/'labels-edited.pptx', source/'picture-free.pptx',
                        source/'resize-image.pptx', source/'resize-shape.pptx',
                        source/'size-caption.pptx', source/'size-picture.pptx', source/'size-restored.pptx'],
                       check=True, env=env, timeout=330)
        for name in ('size-caption.odp', 'size-picture.odp', 'size-restored.odp'):
            verify_reference_size(target/name)
        verify_free_picture(target/'picture-free.odp')
        verify_free_picture(target/'resize-image.odp', (280, 200, 276, 138))
        verify_native_labels(target/'labels.odp')
        verify_native_labels(target/'labels-edited.odp')
        verify_textbox(target/'textbox.odp', 2, 'Grüße')
        verify_textbox(target/'textbox-edited.odp', 3, 'Grüße aus Wien')
        verify_textbox(target/'textbox-removed.odp', None, None)
        verify(target/'shapes.odp', 3)
        verify(target/'shapes-removed.odp', 2)
        verify(target/'shapes-edited.odp', 3, [('ooxml-rect', '#b54708', (2, 3, 6, 2.5)), *expected[1:]])

        native = [
            ('ooxml-rect', '#175aa6', (532, 192, 368, 276)),
            ('ooxml-ellipse', '#127456', (106, 226.5, 276, 207)),
            ('ooxml-triangle', '#b54708', (766, 10, 184, 138)),
        ]
        resized = [*native[:2], ('ooxml-triangle', '#b54708', (500, 200, 276, 207))]
        for file, shapes in [('native-shapes.odp', native), ('resize-shape.odp', resized)]:
            verify(target/file, 3, [
                (kind, color, tuple(round(pt * 2.54 / 72, 3) for pt in bounds))
                for kind, color, bounds in shapes
            ])
