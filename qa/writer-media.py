"""Round-trip a DOCX with six distinct high-entropy images through AlpineWriter."""
import argparse
from io import BytesIO
from pathlib import Path
from random import Random
from subprocess import run
from tempfile import TemporaryDirectory
from zipfile import ZipFile
from xml.etree import ElementTree

from docx import Document
from docx.shared import Inches
from PIL import Image


def check_pixels(data):
    with Image.open(BytesIO(data)) as image:
        assert image.size == (side, side)
        return image.convert("RGB").tobytes()


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--lab", action="store_true", help="test LibreOffice on port 4173 instead of the main editor")
parser.add_argument("--interrupt", action="store_true", help="abort a pending save, retry and restore")
parser.add_argument("--rescue", action="store_true", help="reopen a large Writer project after a quota failure")
args = parser.parse_args()
if args.rescue and (args.interrupt or args.lab):
    parser.error("--rescue tests the main editor separately")
side = 1100 if args.rescue else 1024
with TemporaryDirectory(prefix="alpine-media-") as folder:
    root = Path(folder)
    source = root / "media.docx"
    doc = Document()
    rng = Random(305)
    expected = []
    for i in range(6):
        doc.add_paragraph(f"Motiv {i+1}")
        pixels = rng.randbytes(side * side * 3)
        expected.append(pixels)
        buf = BytesIO()
        Image.frombytes("RGB", (side, side), pixels).save(buf, "PNG")
        doc.add_picture(buf, width=Inches(2))
    doc.add_paragraph("Schluss")
    doc.save(source)
    print("DOCX bytes", source.stat().st_size, flush=True)
    command = ["node", Path(__file__).with_suffix(".mjs"), root]
    if args.lab:
        command.append("--lab")
    if args.interrupt:
        command.append("--interrupt")
    if args.rescue:
        command.append("--rescue")
    run(command, check=True, timeout=500)
    word = Document(root / "copy.docx")
    labels = [f"Motiv {i+1}" for i in range(6)] + ["Schluss – geprüft"]
    assert [p.text for p in word.paragraphs if p.text] == labels
    embed = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}embed"
    ids = [node.get(embed) for node in word.element.xpath("//a:blip")]
    assert [check_pixels(word.part.related_parts[rid].blob) for rid in ids] == expected
    with ZipFile(root / "copy.odt") as odt:
        tree = ElementTree.fromstring(odt.read("content.xml"))
        paragraphs = tree.findall(".//{urn:oasis:names:tc:opendocument:xmlns:text:1.0}p")
        texts = ["".join(p.itertext()).strip() for p in paragraphs]
        assert [text for text in texts if text] == labels
        images = [node.get("{http://www.w3.org/1999/xlink}href")
                  for node in tree.findall(".//{urn:oasis:names:tc:opendocument:xmlns:drawing:1.0}image")]
        assert [check_pixels(odt.read(name)) for name in images] == expected
    print("PASS six pixel-identical images in order and final edit in DOCX and ODT")
