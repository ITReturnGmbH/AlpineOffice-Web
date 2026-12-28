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
check_doc('edited-direct.odt','Alpine AG',False)
for original,edited,xml in [('original.docx','edited.docx','word/document.xml'),('fixture.odt','edited-direct.odt','content.xml')]:
 with ZipFile(p/original) as a,ZipFile(p/edited) as b:
  assert {x for x in a.namelist() if not x.endswith('/')}=={x for x in b.namelist() if not x.endswith('/')}
  for name in a.namelist():
   if name!=xml: assert a.read(name)==b.read(name),name
  def normalized(data,replace=False):
   root=ET.fromstring(data)
   if replace:
    for node in root.iter():
     if node.text: node.text=node.text.replace('MUS TER','Alpine AG')
   return ET.tostring(root)
  assert normalized(a.read(xml),True)==normalized(b.read(xml)),edited
print('PASS all unrelated package members and original XML structure preserved')
for file,word in [('original.pdf','MUS TER'),('edited.pdf','Alpine AG'),('edited-direct.pdf','Alpine AG')]:
 text=check_output(['pdftotext',str(p/file),'-']).decode()
 assert word in text and 'Unveraenderter Absatz.' in text and 'Menge 12' in text, file
print('PASS independent OOXML, ODF, PDF text and table structure checks')
