from zipfile import ZipFile
from pathlib import Path
from subprocess import check_output
import xml.etree.ElementTree as ET
p=Path('qa-output')
def check_doc(file, expected, word):
 with ZipFile(p/file) as z:
  name='word/document.xml' if word else 'content.xml'
  data=z.read(name)
  assert expected in ''.join(ET.fromstring(data).itertext()), file
  assert b'Unveraenderter Absatz.' in data and b'Menge 12' in data, file
  root=ET.fromstring(data)
  assert any(x.tag.endswith('}tbl' if word else '}table') for x in root.iter()), file
check_doc('original.docx','MUS TER',True)
check_doc('edited.docx','Alpine AG',True)
check_doc('edited.odt','Alpine AG',False)
check_doc('restored.docx','MUS TER',True)
for file,word in [('original.pdf','MUS TER'),('edited.pdf','Alpine AG')]:
 text=check_output(['pdftotext',str(p/file),'-']).decode()
 assert word in text and 'Unveraenderter Absatz.' in text and 'Menge 12' in text, file
print('PASS independent OOXML, ODF, PDF text and table structure checks')
