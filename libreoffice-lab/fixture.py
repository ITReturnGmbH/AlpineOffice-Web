from zipfile import ZipFile, ZIP_STORED, ZIP_DEFLATED
from pathlib import Path
p=Path('qa-output');p.mkdir(exist_ok=True)
content='''<?xml version="1.0" encoding="UTF-8"?>
<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" office:version="1.2"><office:automatic-styles><style:style style:name="B" style:family="text"><style:text-properties fo:font-weight="bold"/></style:style></office:automatic-styles><office:body><office:text><text:p><text:span text:style-name="B">AlpineOffice Test</text:span></text:p><text:p>Empfaenger MUS TER.</text:p><text:p>Unveraenderter Absatz.</text:p><table:table table:name="Test"><table:table-column table:number-columns-repeated="2"/><table:table-row><table:table-cell office:value-type="string"><text:p>Artikel</text:p></table:table-cell><table:table-cell office:value-type="string"><text:p>Menge 12</text:p></table:table-cell></table:table-row></table:table></office:text></office:body></office:document-content>'''
manifest='''<?xml version="1.0" encoding="UTF-8"?><manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2"><manifest:file-entry manifest:full-path="/" manifest:media-type="application/vnd.oasis.opendocument.text"/><manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/></manifest:manifest>'''
with ZipFile(p/'fixture.odt','w') as z:
 z.writestr('mimetype','application/vnd.oasis.opendocument.text',compress_type=ZIP_STORED)
 z.writestr('content.xml',content,compress_type=ZIP_DEFLATED)
 z.writestr('META-INF/manifest.xml',manifest,compress_type=ZIP_DEFLATED)

# A true multipage file with unique paragraph markers and an intact final table.
large=content.replace('<text:p>Unveraenderter Absatz.</text:p>','<text:p>Unveraenderter Absatz.</text:p>'+''.join(f'<text:p>Absatz {i:03d} – AlpineOffice Mehrseitentest. Dies ist ein neutraler Testtext für die Seitennavigation und den PDF-Export.</text:p>' for i in range(1,151)))
with ZipFile(p/'multipage.odt','w') as z:
 z.writestr('mimetype','application/vnd.oasis.opendocument.text',compress_type=ZIP_STORED)
 z.writestr('content.xml',large,compress_type=ZIP_DEFLATED)
 z.writestr('META-INF/manifest.xml',manifest,compress_type=ZIP_DEFLATED)

# DOCX uses the same element name for tab stop metadata and a typed tab.
with ZipFile(p/'tabstop.docx','w',compression=ZIP_DEFLATED) as z:
 z.writestr('[Content_Types].xml','''<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
 <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
 <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
 </Types>''')
 z.writestr('_rels/.rels','''<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
 <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
 </Relationships>''')
 z.writestr('word/document.xml','''<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>
 <w:p><w:pPr><w:tabs><w:tab w:val="left" w:pos="1440"/></w:tabs></w:pPr><w:r><w:t>Titel</w:t></w:r></w:p>
 <w:p><w:pPr><w:tabs><w:tab w:val="left" w:pos="2880"/></w:tabs></w:pPr><w:r><w:t>Ort</w:t><w:tab/><w:t>Ziel</w:t></w:r></w:p>
 </w:body></w:document>''')

# Footnotes and endnotes use independent ID spaces.
word='http://schemas.openxmlformats.org/wordprocessingml/2006/main'
rels='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
notes={'footnote':[(1,'Quelle Österreich'),(2,'Seite 42')],'endnote':[(1,'Anhang Süd')]}
with ZipFile(p/'tabstop.docx') as source, ZipFile(p/'notes.docx','w',compression=ZIP_DEFLATED) as z:
 z.writestr('_rels/.rels',source.read('_rels/.rels'))
 types=source.read('[Content_Types].xml').decode()
 types=types.replace('</Types>','<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>')
 z.writestr('word/styles.xml',f'<w:styles xmlns:w="{word}"><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>')
 links=f'<Relationship Id="relStyles" Type="{rels}/styles" Target="styles.xml"/>'
 refs=''
 for kind,items in notes.items():
  path=kind+'s.xml'
  mime='application/vnd.openxmlformats-officedocument.wordprocessingml.'+kind+'s+xml'
  types=types.replace('</Types>',f'<Override PartName="/word/{path}" ContentType="{mime}"/></Types>')
  links+=f'<Relationship Id="rel{kind}" Type="{rels}/{kind}s" Target="{path}"/>'
  parts=''.join(f'<w:{kind} w:id="{i}" w:type="{flag}"><w:p><w:r><w:{flag}/></w:r></w:p></w:{kind}>' for i,flag in [(-1,'separator'),(0,'continuationSeparator')])
  for ident,text in items:
   refs+=f'<w:r><w:t>Beleg {ident}</w:t></w:r><w:r><w:{kind}Reference w:id="{ident}"/></w:r>'
   parts+=f'<w:{kind} w:id="{ident}"><w:p><w:r><w:{kind}Ref/></w:r><w:r><w:t xml:space="preserve"> {text}</w:t></w:r></w:p></w:{kind}>'
  z.writestr('word/'+path,f'<w:{kind}s xmlns:w="{word}">{parts}</w:{kind}s>')
 z.writestr('[Content_Types].xml',types)
 z.writestr('word/_rels/document.xml.rels',f'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">{links}</Relationships>')
 z.writestr('word/document.xml',f'<w:document xmlns:w="{word}"><w:body><w:p><w:r><w:t>Titel</w:t></w:r></w:p><w:p>{refs}</w:p></w:body></w:document>')
