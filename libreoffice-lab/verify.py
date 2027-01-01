from zipfile import ZipFile
from pathlib import Path
from subprocess import check_output
import xml.etree.ElementTree as ET
p=Path('qa-output')
def check_manual_pages(stem,expected):
 w='{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
 with ZipFile(p/(stem+'.docx')) as z:
  paragraphs=ET.fromstring(z.read('word/document.xml')).find(w+'body').findall(w+'p')
  assert [''.join(t.text or '' for t in para.iter(w+'t')) for para in paragraphs]==expected
  a=paragraphs[-2]
  br,=[br for para in paragraphs for br in para.iter(w+'br')]
  assert br.get(w+'type')=='page' and a[-1][-1] is br
 ns='urn:oasis:names:tc:opendocument:xmlns:'
 t='{'+ns+'text:1.0}'
 style='{'+ns+'style:1.0}'
 fo='{'+ns+'xsl-fo-compatible:1.0}'
 with ZipFile(p/(stem+'.odt')) as z:
  root=ET.fromstring(z.read('content.xml'))
  paragraphs=root.find('.//{'+ns+'office:1.0}text').findall(t+'p')
  assert [''.join(para.itertext()) for para in paragraphs]==expected
  starts={s.get(style+'name') for s in root.iter(style+'style')
          if any(prop.get(fo+'break-before')=='page' for prop in s.findall(style+'paragraph-properties'))}
  assert [i for i,para in enumerate(paragraphs) if para.get(t+'style-name') in starts]==[len(expected)-1]
 print('PASS manual page boundary retained in DOCX and ODT')

check_manual_pages('manual-page',['Wien','Graz geprüft'])
check_manual_pages('manual-shift',['Wien','Zusatz','Graz'])
check_manual_pages('manual-join',['WienZusatz','Graz'])
check_manual_pages('manual-replace',['Wien','Zwischen','Zusatz','Graz'])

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

native=p/'native-edited.docx'
if native.exists():
 check_doc('native-edited.docx','Native AlpineWriter Probe',True)
 w='{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
 with ZipFile(p/'original.docx') as a,ZipFile(native) as b:
  old=ET.fromstring(a.read('word/document.xml'))
  new=ET.fromstring(b.read('word/document.xml'))
  def paras(root):return [''.join(t.text or '' for t in para.iter(w+'t')) for para in root.iter(w+'p')]
  expected=paras(old)
  assert expected[0]=='AlpineOffice Test',expected
  expected[0]='Native AlpineWriter Probe'
  assert paras(new)==expected,'Native save altered unrelated paragraph content'
  assert len(list(old.iter(w+'tbl')))==len(list(new.iter(w+'tbl'))),'Table count changed'
  def bold(root):
   first=next(root.iter(w+'p'))
   return any(x.tag==w+'b' and x.get(w+'val','1') not in ('0','false','off') for x in first.iter())
  assert bold(old)==bold(new),'Heading bold formatting changed'
  assert len(list(old.iter(w+'drawing')))==len(list(new.iter(w+'drawing'))),'Image count changed'
 native_pdf=check_output(['pdftotext',str(p/'native-edited.pdf'),'-']).decode()
 assert 'Native AlpineWriter Probe' in native_pdf and 'AlpineOffice Test' not in native_pdf
 assert 'Menge 12' in native_pdf and 'MUS TER' in native_pdf
 print('PASS independent native DOCX text, heading format, tables, and searchable PDF')
else:
 assert (p/'native-rejected.docx').read_bytes()==(p/'original.docx').read_bytes()
 print('FAIL native edit rejected; independently verified original bytes preserved')
 raise SystemExit(1)

for file,expected in [('native-literal.docx','Empfaenger Native Empfaenger.'),('native-inline.docx','AlpineDirekt')]:
 check_doc(file,expected,True)
 with ZipFile(p/file) as z:
  root=ET.fromstring(z.read('word/document.xml'))
  actual=paras(root)
  expected_paras=paras(old)
  if file=='native-literal.docx':
   expected_paras[1]='Empfaenger Native Empfaenger.'
   assert actual==expected_paras,file
  else:
   assert actual[0]=='AlpineDirekt Test',actual[0]
   assert actual[1:]==expected_paras[1:],file
 print('PASS independent native edit verification:',file)
large_pdf=check_output(['pdftotext',str(p/'multipage.pdf'),'-']).decode()
for i in range(1,151):assert f'Absatz {i:03d}' in large_pdf,i
assert 'Menge 12' in large_pdf
assert (p/'multipage.odt').read_bytes()==(p/'after-invalid.odt').read_bytes()
print('PASS independent multipage PDF text and invalid import recovery')

with ZipFile(p/'native-format.docx') as z:
 root=ET.fromstring(z.read('word/document.xml'))
 assert paras(root)==paras(old),'Native format changed document text'
 recipient=list(root.iter(w+'p'))[1]
 hits=[r for r in recipient.iter(w+'r') if 'MUS TER' in ''.join(t.text or '' for t in r.iter(w+'t'))]
 assert hits,'Formatted run not found'
 for run in hits:
  for key in ('b','i','u'):
   prop=run.find(f'{w}rPr/{w}{key}')
   assert prop is not None and prop.get(w+'val','1') not in ('0','false','off','none'),key
print('PASS independent real DOCX bold italic underline properties')
style_ns='{urn:oasis:names:tc:opendocument:xmlns:style:1.0}'
fo_ns='{urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0}'
text_ns='{urn:oasis:names:tc:opendocument:xmlns:text:1.0}'
odt_attrs={'bold':(fo_ns+'font-weight','bold'),'italic':(fo_ns+'font-style','italic'),
           'underline':(style_ns+'text-underline-style','solid')}
for kind in odt_attrs:
 with ZipFile(p/f'selection-{kind}.odt') as archive:
  root=ET.fromstring(archive.read('content.xml'))
  paragraph,=root.iter(text_ns+'p')
  span,=paragraph.iter(text_ns+'span')
  assert paragraph.text=='Österreich – ' and span.text=='Grüße' and not span.tail,kind
  name=span.get(text_ns+'style-name')
  ref,=[node for node in root.iter(style_ns+'style') if node.get(style_ns+'name')==name and node.get(style_ns+'family')=='text']
  props=ref.find(style_ns+'text-properties')
  assert [flag for flag,(attr,value) in odt_attrs.items() if props.get(attr)==value]==[kind],kind
print('PASS independent ODT direct bold, italic and underline only on selected word')
for key,expected_text in [('word-Backspace','Österreich – '),('word-Delete','Österreich – '),
                          ('selection-delete','Österreich – '),('selection-replace','Österreich – Wien')]:
 with ZipFile(p/f'{key}.odt') as archive:
  root=ET.fromstring(archive.read('content.xml'))
  text_ns='{urn:oasis:names:tc:opendocument:xmlns:text:1.0}'
  for node in root.iter(text_ns+'s'):
   node.text=' '*int(node.get(text_ns+'c','1'))
  remaining=[''.join(line.itertext()) for line in root.iter(text_ns+'p')]
  assert remaining==[expected_text],(key,remaining)
print('PASS independent ODT selection replacement and deletion, word deletion in both directions')
for ext,part,ns in [('odt','content.xml',text_ns),('docx','word/document.xml','{http://schemas.openxmlformats.org/wordprocessingml/2006/main}')]:
 with ZipFile(p/f'block-replaced.{ext}') as archive:
  root=ET.fromstring(archive.read(part))
  actual=[''.join(line.itertext()) for line in root.iter(ns+'p')]
  assert actual==['ÖWieX','','Örazsterreich – Grüße'],(ext,actual)
print('PASS independent multiline replacement with empty paragraph in ODT and DOCX')
for mode,expected in [('single',['Österreich – Grüße']),('multi',['Erster Absatz','','Über die Alpen'])]:
 for ext,part in [('odt','content.xml'),('docx','word/document.xml')]:
  with ZipFile(p/f'blank-{mode}.{ext}') as z:
   root=ET.fromstring(z.read(part))
   actual=paras(root) if ext=='docx' else [''.join(n.itertext()) for n in root.iter('{urn:oasis:names:tc:opendocument:xmlns:text:1.0}p')]
   assert actual==expected,(mode,ext,actual)
print('PASS independent first paragraph and blank lines on an empty page in ODT and DOCX')
expected=['Neuer Text – Österreich','Zweiter Absatz mit Umlauten: äöü']
with ZipFile(p/'created.odt') as z:
 root=ET.fromstring(z.read('content.xml'))
 t='{urn:oasis:names:tc:opendocument:xmlns:text:1.0}'
 assert [''.join(n.itertext()) for n in root.iter(t+'p')]==expected
with ZipFile(p/'created.docx') as z:
 root=ET.fromstring(z.read('word/document.xml'))
 assert paras(root)==expected
text=check_output(['pdftotext',str(p/'created.pdf'),'-']).decode()
assert all(line in text for line in expected)
print('PASS independent new ODT DOCX PDF Unicode text')

with ZipFile(p/'native-image.odt') as z:
 root=ET.fromstring(z.read('content.xml'))
 assert [''.join(n.itertext()) for n in root.iter(t+'p')]==expected
 assert sum(x.tag.endswith('}image') for x in root.iter())==1
 assert any(n.startswith('Pictures/') and not n.endswith('/') and z.getinfo(n).file_size>0 for n in z.namelist())
with ZipFile(p/'native-image.docx') as z:
 root=ET.fromstring(z.read('word/document.xml'))
 assert paras(root)==expected
 assert len(list(root.iter(w+'drawing')))==1
 assert any(n.startswith('word/media/') and not n.endswith('/') and z.getinfo(n).file_size>0 for n in z.namelist())
assert len(check_output(['pdfimages','-list',str(p/'native-image.pdf')]).decode().splitlines())>2
print('PASS independent embedded PNG in ODT DOCX and PDF image objects')

# Real PNG then JPEG are inserted as distinct native objects; conversion to
# DOCX/PDF must preserve both, and rejection must not change any package bytes.
with ZipFile(p/'native-images.odt') as z:
 root=ET.fromstring(z.read('content.xml'))
 assert [''.join(n.itertext()) for n in root.iter(t+'p')]==expected
 assert sum(x.tag.endswith('}image') for x in root.iter())==2
 assert len([n for n in z.namelist() if n.startswith('Pictures/') and not n.endswith('/') and z.getinfo(n).file_size>0])>=2
with ZipFile(p/'native-images.docx') as z:
 root=ET.fromstring(z.read('word/document.xml'))
 assert paras(root)==expected
 assert len(list(root.iter(w+'drawing')))==2
 assert len([n for n in z.namelist() if n.startswith('word/media/') and not n.endswith('/') and z.getinfo(n).file_size>0])>=2
assert len(check_output(['pdfimages','-list',str(p/'native-images.pdf')]).decode().splitlines())>=4
assert (p/'native-images-after-rejected.odt').read_bytes()==(p/'native-images.odt').read_bytes()
print('PASS independent native PNG JPEG roundtrip and corrupt image no-change guarantee')

warm=check_output(['pdftotext',str(p/'warm-offline.pdf'),'-']).decode()
assert warm==large_pdf
assert (p/'recovered.odt').read_bytes()==(p/'multipage.odt').read_bytes()
print('PASS independent warm offline PDF and exact recovered ODT')

multi_expected=['Erster Absatz – Österreich','Zweiter Absatz: äöü ÄÖÜ','Dritter Absatz: AlpineOffice 0.3']
with ZipFile(p/'multi-paragraph.odt') as z:
 root=ET.fromstring(z.read('content.xml'))
 assert [''.join(n.itertext()) for n in root.iter(t+'p')]==multi_expected
with ZipFile(p/'multi-paragraph.docx') as z:
 root=ET.fromstring(z.read('word/document.xml'))
 assert paras(root)==multi_expected
pdf_text=check_output(['pdftotext',str(p/'multi-paragraph.pdf'),'-']).decode()
assert all(line in pdf_text for line in multi_expected)
assert (p/'multi-paragraph-after-rejected.odt').read_bytes()==(p/'multi-paragraph.odt').read_bytes()
print('PASS independent native multi-paragraph Unicode ODT DOCX PDF and rejected changes')

# Opt-in local recovery must retain the native ODT byte-for-byte.
assert (p/'autosave-original.odt').read_bytes()==(p/'autosave-restored.odt').read_bytes()
with ZipFile(p/'autosave-restored.odt') as z:
 assert 'Auto-Sicherung mit äöü' in ''.join(ET.fromstring(z.read('content.xml')).itertext())
print('PASS independent exact opt-in local autosave recovery')

# Native insertion can occur in any text paragraph, not only the first.
# Compare the saved native DOCX against the original to detect unrelated edits.
with ZipFile(p/'original.docx') as old_zip, ZipFile(p/'native-caret.docx') as new_zip:
 original_root=ET.fromstring(old_zip.read('word/document.xml'))
 updated_root=ET.fromstring(new_zip.read('word/document.xml'))
 before=paras(original_root)
 after=paras(updated_root)
 assert len(before)==len(after),'Native caret insertion changed paragraph count'
 changed=[i for i,(before_text,after_text) in enumerate(zip(before,after)) if before_text!=after_text]
 assert len(changed)==1,(changed,before,after)
 idx=changed[0]
 assert idx==0 and 0<after[idx].index('CursorProbe')<len('AlpineOffice'),(idx,after[idx])
 assert after[idx].count('CursorProbe')==1,(idx,after[idx])
 assert after[idx].replace('CursorProbe','',1)==before[idx],(idx,before[idx],after[idx])
 assert len(list(original_root.iter(w+'tbl')))==len(list(updated_root.iter(w+'tbl'))),'Native caret insertion lost table'
 assert len(list(original_root.iter(w+'drawing')))==len(list(updated_root.iter(w+'drawing'))),'Native caret insertion changed image count'
print('PASS independent native click-position text insertion and object preservation')

# Only the selected 'be' in CursorProbe may acquire italics. Compare
# individual characters across run splits, including neighboring paragraphs.
def run_flags(root):
 flags=[]
 for run in root.iter(w+'r'):
  bits=[]
  for key in ('b','i','u'):
   prop=run.find(w+'rPr/'+w+key)
   bits.append(prop is not None and prop.get(w+'val') not in ('false','0','off','none'))
  for node in run.findall(w+'t'):
   flags.extend([(ch,*bits) for ch in node.text or ''])
 return flags

# Search formatting must preserve every unselected character and style.
for stage in ('mixed','full','clear'):
 with ZipFile(p/f'search-{stage}.docx') as archive:
  doc=ET.fromstring(archive.read('word/document.xml'))
  word_flags=run_flags(doc)
 with ZipFile(p/f'search-{stage}.odt') as archive:
  doc=ET.fromstring(archive.read('content.xml'))
  styles={style.get(style_ns+'name'):style.find(style_ns+'text-properties')
          for style in doc.iter(style_ns+'style') if style.get(style_ns+'family')=='text'}
  odt_flags=[]
  for para in doc.iter(text_ns+'p'):
   odt_flags.extend((ch,False,False,False) for ch in para.text or '')
   for span in para:
    assert span.tag==text_ns+'span'
    props=styles[span.get(text_ns+'style-name')]
    bits=[props.get(attr)==value for attr,value in odt_attrs.values()]
    odt_flags.extend((ch,*bits) for ch in span.text or '')
    odt_flags.extend((ch,False,False,False) for ch in span.tail or '')
 expected=[]
 for part in ('Österreich','Vor',' ','Mus','ter',' Ende','aaaa'):
  bold=stage=='mixed' and part=='Mus' or stage=='full' and part in ('Mus','ter')
  underline=stage=='clear' and part in ('Mus','ter')
  expected.extend((ch,bold,part=='Vor',underline) for ch in part)
 assert word_flags==expected and odt_flags==expected,stage
with ZipFile(p/'search-tab.docx') as archive:
 doc=ET.fromstring(archive.read('word/document.xml'))
 assert len(doc.findall('.//'+w+'r/'+w+'tab'))==1
 assert run_flags(doc)==[(ch,False,i>=8,False) for i,ch in enumerate('TitelOrtZiel')]
print('PASS independent mixed literal formats in DOCX and ODT, including DOCX tab')

# The last digit on page one and first letter on page two are the
# only characters that may have changed. Layout varies between formats.
page_lines=[f'Zeile {i:03d}' for i in range(1,131)]
for ext in ('odt','docx'):
 boundary=int((p/f'page-format-{ext}.txt').read_text())
 assert 10<boundary<len(page_lines)
 edited=page_lines[:boundary-1]+['Entwurf','','Test'+page_lines[boundary]]+page_lines[boundary+1:]
 for operation,expected in [('replace',edited),('cut',page_lines[:boundary]+page_lines[boundary+1:])]:
  with ZipFile(p/f'page-{operation}.{ext}') as source:
   xml=ET.fromstring(source.read('word/document.xml' if ext=='docx' else 'content.xml'))
  actual=paras(xml) if ext=='docx' else [''.join(para.itertext()) for para in xml.iter(text_ns+'p')]
  assert actual==expected,(ext,operation,boundary)
 for key,kind in zip('biu',('bold','italic','underline')):
  with ZipFile(p/f'page-format-{key}.{ext}') as source:
   xml=ET.fromstring(source.read('word/document.xml' if ext=='docx' else 'content.xml'))
  if ext=='docx':
   assert paras(xml)==page_lines
   mid=len(''.join(page_lines[:boundary]))
   assert run_flags(xml)==[(ch,*(i in (mid-1,mid) and k==key for k in 'biu'))
                           for i,ch in enumerate(''.join(page_lines))]
  else:
   styles={s.get(style_ns+'name'):s.find(style_ns+'text-properties') for s in xml.iter(style_ns+'style')
           if s.get(style_ns+'family')=='text'}
   paragraphs=list(xml.iter(text_ns+'p'))
   assert len(paragraphs)==len(page_lines)
   for i,para in enumerate(paragraphs):
    assert para.get(text_ns+'style-name')=='Standard'
    assert ''.join(para.itertext())==page_lines[i]
    spans=list(para.iter(text_ns+'span'))
    if i not in (boundary-1,boundary):
     assert not spans
     continue
    span,=spans
    assert span.text==(page_lines[i][-1] if i<boundary else 'Z')
    props=styles[span.get(text_ns+'style-name')]
    assert [flag for flag,(attr,value) in odt_attrs.items() if props.get(attr)==value]==[kind]
print('PASS independent page boundary cut and multiline replacement in DOCX and ODT')
print('PASS independent automatic page boundary character formatting in DOCX and ODT')

# Only 'ien' of the second Wien and its following Graz are selected.
# ODT records the partial run and the entire paragraph in different styles.
for stem,keys in [('paragraph-format-'+key,key) for key in 'biu']+[('combined-2','biu'),('combined-3','iu')]:
 expected=[kind for key,kind in zip('biu',('bold','italic','underline')) if key in keys]
 with ZipFile(p/f'{stem}.docx') as source:
  xml=ET.fromstring(source.read('word/document.xml'))
  assert paras(xml)==['Wien','Graz','Wien','Graz']
  assert run_flags(xml)==[(ch,i>=9 and 'b' in keys,i>=9 and 'i' in keys,i>=9 and 'u' in keys)
                          for i,ch in enumerate('WienGrazWienGraz')],stem
 with ZipFile(p/f'{stem}.odt') as source:
  xml=ET.fromstring(source.read('content.xml'))
  first,second,partial,whole=xml.iter(text_ns+'p')
  assert [node.text for node in (first,second,partial,whole)]==['Wien','Graz','W','Graz']
  assert all(node.get(text_ns+'style-name')=='Standard' for node in (first,second,partial))
  assert not any(len(node) for node in (first,second,whole))
  span,=partial
  assert span.tag==text_ns+'span' and span.text=='ien' and not span.tail and not len(span)
  for node,family in [(span,'text'),(whole,'paragraph')]:
   name=node.get(text_ns+'style-name')
   ref,=[s for s in xml.iter(style_ns+'style') if s.get(style_ns+'name')==name and s.get(style_ns+'family')==family]
   props=ref.find(style_ns+'text-properties')
   assert [flag for flag,(attr,value) in odt_attrs.items() if props.get(attr)==value]==expected,stem
print('PASS independent partial paragraph formatting in ODT and DOCX')

# Apply the same attribute first to the final word and then to the full line.
for key,kind in zip('biu',('bold','italic','underline')):
 with ZipFile(p/f'mixed-{key}.docx') as source:
  xml=ET.fromstring(source.read('word/document.xml'))
  assert run_flags(xml)==[(ch,key=='b',key=='i',key=='u') for ch in 'Österreich – Grüße'],kind
 with ZipFile(p/f'mixed-{key}.odt') as source:
  xml=ET.fromstring(source.read('content.xml'))
  paragraph,=xml.iter(text_ns+'p')
  assert paragraph.text=='Österreich – Grüße' and len(paragraph)==0,kind
  name=paragraph.get(text_ns+'style-name')
  ref,=[node for node in xml.iter(style_ns+'style') if node.get(style_ns+'name')==name and node.get(style_ns+'family')=='paragraph']
  props=ref.find(style_ns+'text-properties')
  assert [flag for flag,(attr,value) in odt_attrs.items() if props.get(attr)==value]==[kind],kind
print('PASS independent mixed selections in DOCX and ODT for all three direct attributes')

with ZipFile(p/'native-selected-format.docx') as formatted_zip:
 formatted_root=ET.fromstring(formatted_zip.read('word/document.xml'))
 assert paras(formatted_root)==after
 expected=run_flags(updated_root)
 first=''.join(row[0] for row in expected).index('CursorProbe')+len('CursorPro')
 for index in (first,first+1):
  char,bold,italic,underline=expected[index]
  assert not italic
  expected[index]=(char,bold,True,underline)
 assert run_flags(formatted_root)==expected
 assert (p/'native-selected-undo.docx').read_bytes()==(p/'native-caret.docx').read_bytes()
print('PASS independent DOCX italic range and unchanged adjacent text')

# Native one-character deletion must preserve paragraph count and content order.
with ZipFile(p/'original.docx') as old_zip, ZipFile(p/'native-caret-delete.docx') as new_zip:
 original_root=ET.fromstring(old_zip.read('word/document.xml'))
 updated_root=ET.fromstring(new_zip.read('word/document.xml'))
 before=paras(original_root)
 after=paras(updated_root)
 assert len(before)==len(after),'Native deletion changed paragraph count'
 changed=[i for i,(before_text,after_text) in enumerate(zip(before,after)) if before_text!=after_text]
 assert len(changed)==1,(changed,before,after)
 idx=changed[0]
 assert len(before[idx])==len(after[idx])+1,(idx,before[idx],after[idx])
 assert any(after[idx]==before[idx][:i]+before[idx][i+1:] for i in range(len(before[idx]))),(idx,before[idx],after[idx])
 assert len(list(original_root.iter(w+'tbl')))==len(list(updated_root.iter(w+'tbl'))),'Native deletion changed table count'
print('PASS independent native one-character deletion preserves document structure')

# Keyboard composition must insert two actual paragraphs at exactly one
# document point, retaining the original text, order, and all tables.
with ZipFile(p/'original.docx') as source, ZipFile(p/'native-keyboard.docx') as result:
 before_root=ET.fromstring(source.read('word/document.xml'))
 after_root=ET.fromstring(result.read('word/document.xml'))
 old=paras(before_root);new=paras(after_root)
 assert len(new)==len(old)+1,(old,new)
 old_text='\n'.join(old);new_text='\n'.join(new)
 inserted='Tastatur äöü\nZweite Zeile'
 assert any(new_text==old_text[:i]+inserted+old_text[i:] for i in range(1,len('AlpineOffice'))),(old_text,new_text)
 assert len(list(before_root.iter(w+'tbl')))==len(list(after_root.iter(w+'tbl'))),'Keyboard typing changed table count'
print('PASS independent native Unicode keyboard paragraphs and document preservation')

# Touchscreen synthetic Chromium tap: only one Unicode insertion may change
# original plain text; paragraph count, table and drawing counts must remain.
with ZipFile(p/'original.docx') as source, ZipFile(p/'native-touch.docx') as mobile:
 before_root=ET.fromstring(source.read('word/document.xml'))
 after_root=ET.fromstring(mobile.read('word/document.xml'))
 before=paras(before_root);after=paras(after_root)
 assert len(after)==len(before),'Touch insertion altered paragraph count'
 changed=[i for i,(old,new) in enumerate(zip(before,after)) if old!=new]
 assert len(changed)==1,(changed,before,after)
 idx=changed[0]
 assert idx==0 and 0<after[idx].index('Mobil Probe äöü')<len('AlpineOffice'),(idx,after[idx])
 assert after[idx].count('Mobil Probe äöü')==1,after[idx]
 assert after[idx].replace('Mobil Probe äöü','',1)==before[idx],(before[idx],after[idx])
 for kind in ('tbl','drawing'):
  assert len(list(before_root.iter(w+kind)))==len(list(after_root.iter(w+kind))),'Touch changed '+kind
print('PASS independent Chromium touchscreen Unicode DOCX and object preservation')

# Exported portable backups are independent files, not browser-only IndexedDB.
# Both original and edited Office documents must retain their exact bytes.
import hashlib,json,struct
backup=(p/'portable.alpinebackup').read_bytes()
assert backup[:9]==b'ALPINEWB1'
meta_length=struct.unpack_from('<I',backup,9)[0]
meta=json.loads(backup[13:13+meta_length])
assert meta['type']=='alpineoffice-writer-portable-backup' and meta['version']==1
header_hash=meta.pop('headerSha256')
assert hashlib.sha256(json.dumps(meta,ensure_ascii=False,separators=(',',':')).encode()).hexdigest()==header_hash
assert meta['name']=='fixture.odt' and meta['format']=='odt'
start=13+meta_length
original=backup[start:start+meta['originalLength']]
working=backup[start+meta['originalLength']:]
assert hashlib.sha256(original).hexdigest()==meta['originalSha256']
assert hashlib.sha256(working).hexdigest()==meta['workingSha256']
assert original==(p/'fixture.odt').read_bytes()
assert working==(p/'portable-working.odt').read_bytes()
assert (p/'portable-restored.odt').read_bytes()==working
assert (p/'portable-original-restored.odt').read_bytes()==original
assert (p/'portable-after-rejected.odt').read_bytes()==working
print('PASS independent portable backup lengths SHA-256 integrity and exact two-document restoration')

# Verify DOCX tab positions separately from the text stream.
with ZipFile(p/'tabstop-edited.docx') as archive:
 w='{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
 paragraphs=ET.fromstring(archive.read('word/document.xml')).find(w+'body').findall(w+'p')
 assert len(paragraphs)==2
 for paragraph,position,expected in zip(paragraphs,['1440','2880'],['Neuer Titel','Ort\tErgebnis']):
  stops=paragraph.findall(f'{w}pPr/{w}tabs/{w}tab')
  assert any(stop.get(w+'pos')==position and stop.get(w+'val')=='left' for stop in stops)
  actual=''.join('\t' if node.tag==w+'tab' else node.text or ''
                 for run in paragraph.iter(w+'r') for node in run if node.tag in (w+'tab',w+'t'))
  assert actual==expected,actual
print('PASS DOCX tab positions, typed tab and edited text')

# Compare reference bindings by text because LibreOffice reassigns IDs.
def note_bindings(file):
 w='{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
 with ZipFile(p/file) as package:
  document=ET.fromstring(package.read('word/document.xml'))
  bindings=[]
  for kind in ['footnote','endnote']:
   items=ET.fromstring(package.read('word/'+kind+'s.xml'))
   for ref in document.iter(w+kind+'Reference'):
    matches=[n for n in items.findall(w+kind) if n.get(w+'id')==ref.get(w+'id')]
    assert len(matches)==1
    bindings.append((kind,''.join(t.text or '' for t in matches[0].iter(w+'t'))))
  return ''.join(t.text or '' for t in document.iter(w+'t')),bindings
source,original_notes=note_bindings('notes.docx')
edited,saved_notes=note_bindings('notes-edited.docx')
assert edited==source.replace('Titel','Neuer Titel')
assert saved_notes==original_notes==[('footnote',' Quelle Österreich'),('footnote',' Seite 42'),('endnote',' Anhang Süd')]
note_pdf=check_output(['pdftotext',p/'notes-edited.pdf','-']).decode()
for token in ['Neuer Titel','Quelle Österreich','Seite 42','Anhang Süd']:
 assert token in note_pdf,note_pdf
print('PASS DOCX title, footnote and endnote bindings and PDF text')

with ZipFile(p/'styled-boundary.docx') as source:
 root=ET.fromstring(source.read('word/document.xml'))
 first,second=root.iter(w+'p')
 assert run_flags(first)==[(ch,i>=2,False,False) for i,ch in enumerate('Wien')]
 assert run_flags(second)==[(ch,False,False,False) for ch in 'Neu Graz']
with ZipFile(p/'styled-boundary.odt') as source:
 root=ET.fromstring(source.read('content.xml'))
 first,second=root.iter(text_ns+'p')
 span,=first.iter(text_ns+'span')
 assert first.text=='Wi' and span.text=='en' and not span.tail
 assert second.text=='Neu Graz' and not len(second)
 name=span.get(text_ns+'style-name')
 ref,=[node for node in root.iter(style_ns+'style') if node.get(style_ns+'name')==name and node.get(style_ns+'family')=='text']
 assert ref.find(style_ns+'text-properties').get(fo_ns+'font-weight')=='bold'
print('PASS bold suffix retained after navigation, insertion and reopening DOCX and ODT')

for ext,part,tag in [('odt','content.xml',text_ns+'p'),('docx','word/document.xml',w+'p')]:
 with ZipFile(p/('grapheme.'+ext)) as source:
  paragraph,=ET.fromstring(source.read(part)).iter(tag)
  assert ''.join(paragraph.itertext())=='A A\u0308🇦🇹👍🏽Neu'
print('PASS intact combining mark, flag and skin tone before replaced emoji in DOCX and ODT')
