"""Generate independent inputs and validate real downloads in a fresh directory."""
from xml.etree import ElementTree
from pathlib import Path
import csv
from subprocess import check_output
from sys import argv
from zipfile import ZipFile, ZIP_DEFLATED
from docx import Document
from io import BytesIO
from PIL import Image
from openpyxl.styles import Font
from openpyxl.chart import BarChart,Reference
from openpyxl import Workbook,load_workbook
from pptx import Presentation
from pptx.enum.text import PP_ALIGN
from pptx.util import Inches, Pt
from pptx.enum.dml import MSO_THEME_COLOR
from pptx.dml.color import RGBColor

root=Path(__file__).parent/'results'
tier_cases=[(6,-1,1),(6,-1,-1),(6,1,1),(0,1,-1),(0,-1,1),(5,1,1),(5,-1,-1),(-3,-1,1),(10,1,1)]
if argv[1]=='generate':
    root.mkdir(exist_ok=True)
    drawing='<svg xmlns="http://www.w3.org/2000/svg" width="900" height="600" viewBox="0 0 900 600">'
    ink='stroke="#1e4f80" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"'
    line=f'<line {ink} fill="none" x1="451" y1="80" x2="110" y2="200"/>'
    oval=f'<ellipse {ink} fill="#16a34a" cx="230.5" cy="320" rx="60.5" ry="80"/>'
    for name,extra in [('primitives',oval),('unsupported','<g/>'),('outside',oval.replace('230.5','880')),
                       ('styled',oval.replace('<ellipse','<ellipse opacity="0.5"')),
                       ('wrong-namespace','<rect xmlns="urn:other"/>'),('too-many',line*2500)]:
        (root/(name+'.svg')).write_text(drawing+line+extra+'</svg>',encoding='utf-8')
    Image.new('RGB',(480,240),'navy').save(root/'landscape.png')
    Image.new('RGB',(600,1200),'green').save(root/'portrait.jpg')
    (root/'multiline.csv').write_bytes(b'Titel,Anzahl\r\n"Zeile 1\r\nZeile 2",2\r\n')
    with (root/'structured.csv').open('w',encoding='utf-8-sig',newline='') as stream:
        writer=csv.writer(stream)
        writer.writerow(['Artikel; Bezeichnung','ID','Text','Anzahl'])
        writer.writerow(['Öl, "mild"','00123','=1+2',7])
        writer.writerow(['Kaffee','12345678901234567',' @Text',-3])
    (root/'quoted.csv').write_text('"Artikel",Preis;EUR\n"Öl",3;EUR',encoding='utf-8')
    (root/'structured.tsv').write_text('Ort\tPreis\nGraz; Wien\t3,5',encoding='utf-8')
    from odf.opendocument import OpenDocumentSpreadsheet
    from odf.table import Table, TableRow, TableCell
    from odf.text import P
    # Use an intentionally stale cached value to prove that import evaluates both endpoints.
    repeated=OpenDocumentSpreadsheet()
    report=Table(name='Bilanz')
    for area in ["$'O''Brien & Co'.$A1:$'O''Brien & Co'.A$2","$'O''Brien & Co'.A2:$'O''Brien & Co'.A1"]:
        row=TableRow()
        row.addElement(TableCell(valuetype='float',value=999,formula=f'of:=SUM([{area}])'))
        report.addElement(row)
    repeated.spreadsheet.addElement(report)
    amounts=Table(name="O'Brien & Co")
    for number in [3,5]:
        row=TableRow()
        row.addElement(TableCell(valuetype='float',value=number))
        amounts.addElement(row)
    repeated.spreadsheet.addElement(amounts)
    repeated.save(str(root/'repeated-scope.ods'))
    sample=OpenDocumentSpreadsheet()
    tab=Table(name='Artikel')
    row=TableRow(numberrowsrepeated=2)
    for literal in ['00123','=1+2','Grüße & Öl']:
        cell=TableCell(valuetype='string')
        cell.addElement(P(text=literal))
        row.addElement(cell)
    for flag in ['true','false']:
        row.addElement(TableCell(valuetype='boolean',booleanvalue=flag))
    tab.addElement(row)
    logic=TableRow()
    for expr,flag in [('AND([.D1];NOT([.E2]))','true'),('OR([.E1];FALSE())','false')]:
        logic.addElement(TableCell(valuetype='boolean',booleanvalue=flag,formula='of:='+expr))
    tab.addElement(logic)
    sample.spreadsheet.addElement(tab)
    # XML text may be split across ordinary text, spans and CDATA.
    original=BytesIO()
    sample.save(original)
    with ZipFile(original) as src, ZipFile(root/'literal.ods','w') as dest:
        for entry in src.infolist():
            data=src.read(entry)
            if entry.filename=='content.xml':
                data=data.replace(b'>=1+2<',b'><![CDATA[=1+2]]><')
                data=data.replace('Grüße &amp; Öl'.encode(),'Grü<text:span><![CDATA[ße & ]]></text:span>Öl'.encode())
                assert data.count(b'<![CDATA[')==2
            dest.writestr(entry,data)
    row.setAttribute('numberrowsrepeated',201)
    sample.save(str(root/'too-many.ods'))
    from odf.table import TableColumn
    from odf.style import Style, TableCellProperties
    from odf.number import NumberStyle, Number
    calendar=OpenDocumentSpreadsheet()
    money=NumberStyle(name='N42')
    money.addElement(Number(decimalplaces='4',minintegerdigits='1',grouping='true'))
    calendar.styles.addElement(money)
    localized=Style(name='ce42',family='table-cell',datastylename='N42')
    localized.addElement(TableCellProperties(border='0.74pt solid #475569'))
    calendar.automaticstyles.addElement(localized)
    tab=Table(name='Kalender')
    tab.addElement(TableColumn(defaultcellstylename='ce42'))
    row=TableRow()
    row.addElement(TableCell(valuetype='float',value='1234.125'))
    row.addElement(TableCell(valuetype='currency',currency='USD',value='-2.5'))
    row.addElement(TableCell(valuetype='percentage',value='0.125'))
    for day in ['1900-02-28','1900-03-01','2024-02-29T00:00:00','2024-02-29T23:59:59']:
        row.addElement(TableCell(valuetype='date',datevalue=day))
    for duration in ['PT0S','PT12H34M56S','PT23H59M59S']:
        row.addElement(TableCell(valuetype='time',timevalue=duration))
    tab.addElement(row)
    calendar.spreadsheet.addElement(tab)
    calendar.save(str(root/'calendar-masks.ods'))
    # Blank cells inherit a row default before a column default. The
    # repeated runs cross a column style boundary and include an override.
    from odf.style import TextProperties
    from odf.number import PercentageStyle, Text
    defaults=OpenDocumentSpreadsheet()
    grouped=NumberStyle(name='Grouped')
    grouped.addElement(Number(decimalplaces='4',minintegerdigits='1',grouping='true'))
    percent=PercentageStyle(name='Percent')
    percent.addElement(Number(decimalplaces='2',minintegerdigits='1'))
    percent.addElement(Text(text='%'))
    defaults.styles.addElement(grouped)
    defaults.styles.addElement(percent)
    columnStyle=Style(name='ColumnStyle',family='table-cell',datastylename='Grouped')
    columnStyle.addElement(TextProperties(fontweight='bold'))
    rowStyle=Style(name='RowStyle',family='table-cell',datastylename='Percent')
    rowStyle.addElement(TextProperties(fontstyle='italic'))
    for style in [columnStyle,rowStyle,Style(name='Plain',family='table-cell')]:
        defaults.automaticstyles.addElement(style)
    tab=Table(name='Vorlage')
    tab.addElement(TableColumn(defaultcellstylename='ColumnStyle',numbercolumnsrepeated=2))
    tab.addElement(TableColumn(defaultcellstylename='RowStyle'))
    tab.addElement(TableColumn())
    row=TableRow(numberrowsrepeated=2)
    row.addElement(TableCell(numbercolumnsrepeated=4))
    tab.addElement(row)
    row=TableRow(defaultcellstylename='RowStyle',numberrowsrepeated=2)
    row.addElement(TableCell(numbercolumnsrepeated=2))
    row.addElement(TableCell(stylename='ColumnStyle'))
    row.addElement(TableCell(stylename='Plain'))
    tab.addElement(row)
    row=TableRow()
    row.addElement(TableCell(valuetype='float',value='1234.5'))
    tab.addElement(row)
    defaults.spreadsheet.addElement(tab)
    defaults.save(str(root/'blank-defaults.ods'))
    clock_book=Workbook()
    clock_book.active['A1']=0.524259259259259
    clock_book.active['A1'].number_format='hh:mm:ss'
    clock_book.active['B1']=45351.9999884259
    clock_book.active['B1'].number_format=r'yyyy\-mm\-dd\ hh:mm:ss'
    clock_book.active['C1']=45351
    clock_book.active['C1'].number_format=r'yyyy\-mm\-dd'
    clock_book.save(root/'desktop-clock.xlsx')
    document=Document()
    document.add_paragraph('Grüße aus Österreich')
    document.save(root/'input.docx')
    from docx.enum.style import WD_STYLE_TYPE
    hidden_word=Document()
    secret=hidden_word.styles.add_style('Intern',WD_STYLE_TYPE.CHARACTER)
    secret.font.hidden=True
    inherited=hidden_word.styles.add_style('InternKind',WD_STYLE_TYPE.CHARACTER)
    inherited.base_style=secret
    line=hidden_word.add_paragraph('Tal')
    line.add_run('InternDirekt').font.hidden=True
    line.add_run('InternVorlage',inherited)
    line.add_run('blick',secret).font.hidden=False
    hidden_word.save(root/'hidden-word.docx')
    from odf.opendocument import OpenDocumentText
    from odf.style import TextProperties
    from odf.text import Span
    from odf.style import DefaultPageLayout,PageLayout,PageLayoutProperties,FooterStyle,HeaderFooterProperties,MasterPage,Footer
    layout_doc=OpenDocumentText()
    fallback=DefaultPageLayout()
    fallback.addElement(PageLayoutProperties(margin='1cm'))
    layout_doc.styles.addElement(fallback)
    letter=PageLayout(name='Brief')
    letter.addElement(PageLayoutProperties(pagewidth='8.5in',pageheight='11in',margintop='1in',marginbottom='0.5in',marginleft='1.25in',marginright='1.25in'))
    footer_style=FooterStyle()
    footer_style.addElement(HeaderFooterProperties(minheight='0.5in',margintop='0.4602in',dynamicspacing='true'))
    letter.addElement(footer_style)
    layout_doc.automaticstyles.addElement(letter)
    standard=MasterPage(name='Standard',pagelayoutname=letter)
    from odf.style import Header
    from odf.text import PageNumber
    header=Header()
    header_line=P()
    emphasis=Style(name='Kopftext',family='text')
    emphasis.addElement(TextProperties(fontweight='bold',fontstyle='italic',fontsize='12pt',color='#173a52'))
    layout_doc.automaticstyles.addElement(emphasis)
    header_line.addElement(Span(stylename=emphasis,text='Akten 24 '))
    wrapper=Span(stylename=emphasis)
    wrapper.addElement(PageNumber(selectpage='current',text='7'))
    header_line.addElement(wrapper)
    header.addElement(header_line)
    standard.addElement(header)
    footer=Footer()
    footer.addElement(P(text='Archiv Tirol'))
    standard.addElement(footer)
    layout_doc.masterstyles.addElement(standard)
    layout_doc.text.addElement(P(text='Vorlage Brief'))
    layout_doc.save(str(root/'layout-brief.odt'))
    hidden_odt=OpenDocumentText()
    secret_style=Style(name='Intern',family='text')
    secret_style.addElement(TextProperties(display='none'))
    hidden_odt.styles.addElement(secret_style)
    inherited_style=Style(name='InternKind',family='text',parentstylename=secret_style)
    hidden_odt.automaticstyles.addElement(inherited_style)
    line=P(text='Tal')
    line.addElement(Span(stylename=secret_style,text='InternDirekt'))
    line.addElement(Span(stylename=inherited_style,text='InternVorlage'))
    line.addText('blick')
    hidden_odt.text.addElement(line)
    from odf.text import HiddenParagraph
    line.addElement(HiddenParagraph(ishidden='false',condition='ooow:0'))
    private_line=P(text='InternAbsatz')
    private_line.addElement(HiddenParagraph(ishidden='true',condition='ooow:1'))
    private_line.addElement(Span(text='InternDanach'))
    hidden_odt.text.addElement(private_line)
    hidden_odt.save(str(root/'hidden-odf.odt'))
    isolated=OpenDocumentText()
    isolated.text.addElement(P(text='Talblick'))
    nested=P(text='InternAbsatz')
    marker=Span()
    marker.addElement(HiddenParagraph(ishidden='true',condition='ooow:1'))
    nested.addElement(marker)
    isolated.text.addElement(nested)
    isolated.save(str(root/'hidden-paragraph.odt'))
    from docx.shared import Inches as WordInches, Twips
    doc=Document()
    doc.add_paragraph('Grüße aus Österreich')
    p=doc.add_paragraph()
    p.add_run('Höhe ').bold=True
    p.add_run('über dem Meer').italic=True
    table=doc.add_table(rows=2,cols=2)
    for i,text in enumerate(['Ort','Meter','Innsbruck','574']):
        table.cell(i//2,i%2).text=text
    image=BytesIO()
    Image.new('RGB',(90,65),'navy').save(image,format='PNG')
    doc.add_picture(image,width=WordInches(1))
    doc.add_paragraph('Ende März')
    doc.sections[0].header.paragraphs[0].text='Kopfzeile Tirol'
    doc.sections[0].footer.paragraphs[0].text='Fußzeile Tirol'
    doc.sections[0].header_distance=Twips(0)
    doc.sections[0].footer_distance=Twips(815)
    doc.save(root/'rich-writer.docx')
    from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT as VA
    aligned=Document()
    aligned.add_paragraph('Höhenvergleich')
    row=aligned.add_table(rows=1,cols=5).rows[0]
    for cell,text,alignment in zip(row.cells,['Oben','Mitte','Unten','Ändern','Standard'],[VA.TOP,VA.CENTER,VA.BOTTOM,VA.TOP,None]):
        cell.text=text
        if alignment is not None:
            cell.vertical_alignment=alignment
    for extra in ['zwei','drei','vier','fünf']:
        row.cells[0].add_paragraph(extra)
    aligned.save(root/'vertical-cells.docx')
    joined=Document()
    joined.add_paragraph('Bericht')
    matrix=joined.add_table(rows=3,cols=4)
    matrix.autofit=False
    for i,twips in enumerate([1440,2160,2880,2160]):
        matrix.columns[i].width=Twips(twips)
        for row in matrix.rows:
            row.cells[i].width=Twips(twips)
    matrix.cell(0,0).merge(matrix.cell(0,1))
    matrix.cell(0,2).merge(matrix.cell(1,2))
    for i,texts in enumerate([['West',None,'Nord','Ost'],['A','B',None,'Mitte'],['C','D','E','F']]):
        for j,text in enumerate(texts):
            if text is not None:
                cell=matrix.cell(i,j)
                cell.text=text
                cell.vertical_alignment=[VA.TOP,VA.CENTER,VA.BOTTOM][(i+j)%3]
    joined.save(root/'joined.docx')
    inherited=OpenDocumentText()
    family='table-cell'
    base_cell=Style(name='Basis',family=family)
    base_cell.addElement(TableCellProperties(verticalalign='bottom'))
    inherited.styles.addElement(base_cell)
    grid_table=Table(name='Auswahl')
    grid_row=TableRow()
    for name,value in [('Erben',None),('Oben','top'),('Mitte','middle'),('Automatisch','automatic'),('Unten','bottom')]:
        style=Style(name=name,family=family,parentstylename=base_cell)
        if value:
            style.addElement(TableCellProperties(verticalalign=value))
        inherited.automaticstyles.addElement(style)
        entry=TableCell(stylename=style)
        entry.addElement(P(text=name))
        grid_row.addElement(entry)
    grid_table.addElement(grid_row)
    inherited.text.addElement(grid_table)
    inherited.save(str(root/'vertical-inherited.odt'))
    picture_doc=Document(root/'rich-writer.docx')
    picture_prop=picture_doc.inline_shapes[0]._inline.docPr
    picture_prop.set('title','Tal & "See"')
    picture_prop.set('descr','Blau <grün>')
    picture_doc.save(root/'picture-title.docx')
    for name,generator in [('legacy','AlpineWriter'),('external','Writer')]:
        with ZipFile(root/('picture-'+name+'.odt'),'w') as package:
            package.writestr('mimetype','application/vnd.oasis.opendocument.text')
            package.writestr('Pictures/alpine-1.png',image.getvalue())
            package.writestr('meta.xml',f'''<office:document-meta xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"
                xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0">
                <office:meta><meta:generator>{generator}</meta:generator></office:meta></office:document-meta>''')
            package.writestr('content.xml','''<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"
                xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0"
                xmlns:xlink="http://www.w3.org/1999/xlink"><office:body><office:text><text:p>
                <draw:frame draw:name="Bergsee"><draw:image xlink:href="Pictures/alpine-1.png"/></draw:frame>
                </text:p></office:text></office:body></office:document-content>''')
    from docx.shared import Pt as WordPt
    from docx.enum.text import WD_ALIGN_PARAGRAPH
    breaks=Document()
    lines=breaks.add_table(rows=4,cols=1)
    for i,(value,alignment) in enumerate([('Nord\nSüd',WD_ALIGN_PARAGRAPH.RIGHT),
                                           ('Nord Süd',WD_ALIGN_PARAGRAPH.CENTER),
                                           ('NordSüd',WD_ALIGN_PARAGRAPH.LEFT),
                                           ('Nord\nSüd',WD_ALIGN_PARAGRAPH.RIGHT)]):
        para=lines.cell(i,0).paragraphs[0]
        para.alignment=alignment
        run=para.add_run(value)
        run.font.size=WordPt(14+i)
        run.font.name='Arial'
        if i==0:
            run.bold=True
            ending=para.add_run('\n\nGrüße aus Wien')
            ending.italic=True
            ending.font.size=WordPt(12)
    breaks.save(root/'line-styles.docx')
    blanks=Document()
    cell=blanks.add_table(rows=1,cols=1).cell(0,0)
    cell.text='Start'
    for value in ['', 'Mitte','\n','Ende']:
        cell.add_paragraph(value)
    blanks.save(root/'placeholders.docx')
    pages=Document()
    for i in range(75):
        pages.add_paragraph('Absatz Nummer '+str(i+1))
    pages.save(root/'number-blank.docx')
    header_doc=Document(root/'number-blank.docx')
    header_doc.sections[0].header.paragraphs[0].text='Bericht PAGE 12'
    header_doc.save(root/'number-header.docx')
    pages.sections[0].footer.paragraphs[0].text='Archiv PAGE 12'
    pages.save(root/'number-text.docx')
    from docx.oxml import parse_xml
    from docx.oxml.ns import nsdecls
    band=pages.sections[0].footer
    band.paragraphs[0]._p.get_or_add_pPr().append(parse_xml('<w:suppressLineNumbers '+nsdecls('w')+'/>'))
    band._element.append(parse_xml('<w:p '+nsdecls('w')+'>'
        '<w:pPr><w:bidi w:val="0"/><w:jc w:val="end"/></w:pPr>'
        '<w:r><w:fldChar w:fldCharType="begin"/></w:r>'
        '<w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r>'
        '<w:r><w:fldChar w:fldCharType="separate"/></w:r>'
        '<w:r><w:t>3</w:t></w:r>'
        '<w:r><w:fldChar w:fldCharType="end"/></w:r></w:p>'))
    pages.save(root/'number-cached.docx')
    moving=Document(root/'rich-writer.docx')
    movable=moving.tables[0]
    new_row=movable.add_row()
    new_row.cells[0].text='Graz'
    new_row.cells[1].text='353'
    movable.cell(1,1).paragraphs[0].runs[0].bold=True
    for col,inches in zip(movable.columns,[4,2]):
        col.width=WordInches(inches)
        for c in col.cells:
            c.width=col.width
    moving.save(root/'move-writer.docx')
    with ZipFile(root/'rich-writer.docx') as source:
        for mode in ('broken','missing'):
            with ZipFile(root/(mode+'-picture.docx'),'w') as copy:
                for part in source.infolist():
                    media=part.filename.startswith('word/media/')
                    if media and mode=='missing':
                        continue
                    copy.writestr(part.filename,b'broken' if media else source.read(part))
    doc=Document()
    im=BytesIO()
    Image.new('RGB',(90,65),'navy').save(im,format='PNG')
    for i in range(1,601):
        p=doc.add_paragraph()
        p.add_run('Absatz %04d'%i).bold=True
        p.add_run(' · Österreich – Prüfdokument mit Umlauten.')
        if i%100==50:
            table=doc.add_table(rows=2,cols=2)
            for j,text in enumerate(['Ort','Meter','Innsbruck',str(i)]):
                table.cell(j//2,j%2).text=text
            doc.add_picture(im,width=WordInches(1))
    doc.save(root/'volume.docx')
    with ZipFile(root/'input.odt','w') as archive:
        archive.writestr('mimetype','application/vnd.oasis.opendocument.text')
        archive.writestr('content.xml','''<office:document-content
            xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"
            xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0">
            <office:body><office:text><text:p>Grüße aus Österreich</text:p></office:text></office:body>
            </office:document-content>''',compress_type=ZIP_DEFLATED)
    comments=Document()
    first=comments.add_paragraph('Im ')
    run=first.add_run('Hoch')
    bold=first.add_run('gebirge')
    bold.bold=True
    first.add_run(' liegt Schnee.')
    comments.add_comment([run,bold],text='Bereich',author='Anna')
    second=comments.add_paragraph()
    point=second.add_run('Berg')
    second.add_run('land')
    comments.add_comment(point,text='Punkt',author='Franz')
    for tag in ('commentRangeStart','commentRangeEnd'):
        second._p.remove(second._p.xpath('./w:'+tag)[0])
    third=comments.add_paragraph()
    repeated=third.add_run('See')
    third.add_run(' am See')
    comments.add_comment(repeated,text='Doppelt',author='Maria')
    comments.save(root/'comment-anchors.docx')
    # Revision boundaries can split a word. Review metadata must never become body text.
    for ext,part,content in [
        ('odt','content.xml','<office:annotation><text:p>InternerKommentar</text:p></office:annotation>'),
        ('docx','word/document.xml','<w:del w:author="Test" w:id="1"><w:r><w:delText>Verworfen</w:delText></w:r></w:del><w:ins w:author="Test" w:id="2"><w:r><w:t>land</w:t></w:r></w:ins>')]:
        with ZipFile(root/('input.'+ext)) as source, ZipFile(root/('review-source-'+ext+'.'+ext),'w') as target:
            for name in source.namelist():
                data=source.read(name)
                if name==part:
                    xml=data.decode()
                    if ext=='odt':
                        xml=xml.replace('Grüße aus Österreich','Berg'+content+'land')
                    else:
                        xml=xml.replace('Grüße aus Österreich</w:t></w:r>','Berg</w:t></w:r>'+content)
                    data=xml.encode()
                target.writestr(name,data,compress_type=source.getinfo(name).compress_type)
    deck=Presentation()
    page=deck.slides.add_slide(deck.slide_layouts[0])
    page.shapes.title.text='Alpen & Täler'
    image=BytesIO()
    Image.new('RGB',(90,65),'navy').save(image,format='PNG')
    page.shapes.add_picture(image, Inches(1), Inches(2))
    page=deck.slides.add_slide(deck.slide_layouts[1])
    page.shapes.title.text='Übersicht'
    deck.save(root/'input.pptx')
    descriptions=Presentation(root/'input.pptx')
    pictures=descriptions.slides[0].shapes
    for i in range(4):
        picture=pictures.add_picture(BytesIO(image.getvalue()), Inches(i+2), Inches(3))
        props=picture._element.find('./{*}nvPicPr/{*}cNvPr')
        if i==0:
            del props.attrib['descr']
            props.set('title','Bildtitel')
        elif i==1:
            picture._element.find('.//{*}picLocks').set('noSelect','1')
        elif i==2:
            extlist=props.makeelement('{http://schemas.openxmlformats.org/drawingml/2006/main}extLst')
            props.append(extlist)
            ext=extlist.makeelement('{http://schemas.openxmlformats.org/drawingml/2006/main}ext',
                                    {'uri':'{C183D7F6-B498-43B3-948B-1728B52AA6E4}'})
            extlist.append(ext)
            ext.append(ext.makeelement('{http://schemas.microsoft.com/office/drawing/2017/decorative}decorative',{'val':'1'}))
        else:
            picture._element.find('.//{*}blip').set('{http://schemas.openxmlformats.org/officeDocument/2006/relationships}link','rId2')
    jpeg=BytesIO()
    Image.new('RGB',(90,65),'green').save(jpeg,format='JPEG')
    pictures.add_picture(jpeg, Inches(6), Inches(3))._element.find('.//{*}cNvPr').set('descr','JPEG')
    descriptions.save(root/'descriptions.pptx')
    alignment_deck=Presentation(root/'input.pptx')
    caption=alignment_deck.slides[0].shapes.add_textbox(Inches(6),Inches(4),Inches(3),Inches(1.5))
    run=caption.text_frame.paragraphs[0].add_run()
    run.text='Bergsee'
    run.font.bold=True
    run.font.color.rgb=RGBColor(23,90,166)
    alignment_deck.save(root/'align-input.pptx')
    colors=Presentation(root/'input.pptx')
    fill=colors.slides[0].background.fill
    fill.solid()
    fill.fore_color.rgb=RGBColor.from_string('AB3490')
    colors.slides[1].background.fill.gradient()
    colors.save(root/'colors.pptx')
    effects=Presentation(root/'input.pptx')
    for title in ['Ton','Erweiterung','Anderer Effekt','Zeit außerhalb des Bereichs','Unbekannte Geschwindigkeit','Unbekannter Klickmodus']:
        effects.slides.add_slide(effects.slide_layouts[0]).shapes.title.text=title
    from pptx.oxml import parse_xml
    paragraphs=Presentation()
    page=paragraphs.slides.add_slide(paragraphs.slide_layouts[6])
    frame=page.shapes.add_textbox(Inches(1),Inches(1),Inches(8),Inches(5)).text_frame
    first=frame.paragraphs[0]
    first.space_after=Pt(12)
    first.add_run().text='Alpen'
    suffix=first.add_run()
    suffix.text=' und Täler'
    suffix.font.italic=True
    frame.add_paragraph().text='Wien'
    third=frame.add_paragraph()
    third.text='Graz'
    third._p.get_or_add_pPr().set('algn','r')
    fourth=frame.add_paragraph()
    fourth.text='Seite '
    fourth._p.append(parse_xml('<a:fld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" id="{110E8400-E29B-41D4-A716-446655440000}" type="slidenum"><a:t>1</a:t></a:fld>'))
    last=frame.add_paragraph()
    last.text='Vorlage'
    last._p.get_or_add_pPr().set('algn','dist')
    frame.add_paragraph().text='Mehr Text'
    paragraphs.save(root/'paragraph-input.pptx')
    # A character range crosses two runs. A change to either would
    # invalidate its offsets, even if the other run were left untouched.
    timed=Presentation()
    page=timed.slides.add_slide(timed.slide_layouts[6])
    def box(y,text):
        shape=page.shapes.add_textbox(Inches(1),Inches(y),Inches(6),Inches(.5))
        shape.text=text
        return shape
    animated=box(1,'Berg')
    animated.text_frame.paragraphs[0].add_run().text='see'
    destination=timed.slides.add_slide(timed.slide_layouts[6])
    box(2,'Tal').click_action.target_slide=destination
    restricted=box(3,'Gesperrt')
    restricted._element.find('./{*}nvSpPr/{*}cNvSpPr').append(parse_xml(
        '<a:spLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noTextEdit=" true "/>'))
    choice=box(4,'Original')
    fallback=box(4,'Ersatz')
    alternate=parse_xml('''<mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"
        xmlns:a14="http://schemas.microsoft.com/office/drawing/2010/main">
        <mc:Choice Requires="a14"/><mc:Fallback/></mc:AlternateContent>''')
    page.shapes._spTree.append(alternate)
    alternate[0].append(choice._element)
    alternate[1].append(fallback._element)
    page._element.append(parse_xml(f'''<p:timing xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
        <p:tnLst><p:par><p:cTn id="1" dur="indefinite" nodeType="tmRoot"><p:childTnLst>
        <p:animEffect transition="in" filter="fade"><p:cBhvr><p:cTn id="2" dur="500"/>
        <p:tgtEl><p:spTgt spid="{animated.shape_id}"><p:txEl><p:charRg st="2" end="5"/></p:txEl></p:spTgt></p:tgtEl>
        </p:cBhvr></p:animEffect></p:childTnLst></p:cTn></p:par></p:tnLst></p:timing>'''))
    timed.save(root/'character-target.pptx')
    visibility=Presentation()
    page=visibility.slides.add_slide(visibility.slide_layouts[6])
    def mark_hidden(shape,flag='1'):
        meta=shape._element.find('./*/{*}cNvPr')
        meta.set('hidden',flag)
    def labelled(parent,y,text):
        shape=parent.add_textbox(Inches(1), Inches(y), Inches(4), Inches(.5))
        shape.text=text
        shape.name=text
        return shape
    mark_hidden(labelled(page.shapes,1,'Entwurf intern'),' true ')
    group=page.shapes.add_group_shape()
    mark_hidden(group)
    mark_hidden(labelled(group.shapes,2,'Gruppe intern'),'0')
    mark_hidden(labelled(page.shapes,3,'Freigabe'),' false ')
    hidden_pic=page.shapes.add_picture(BytesIO(image.getvalue()), Inches(1), Inches(4))
    mark_hidden(hidden_pic)
    hidden_pic.name='Foto intern'
    hidden_pic._element.find('./*/{*}cNvPr').set('descr','Beschreibung intern')
    visible_pic=page.shapes.add_picture(BytesIO(image.getvalue()), Inches(3), Inches(4))
    mark_hidden(visible_pic,'0')
    visible_pic._element.find('./*/{*}cNvPr').set('descr','Seeblick')
    notes=page.notes_slide
    notes.notes_text_frame.text='Notiz intern'
    mark_hidden(notes.notes_placeholder)
    visibility.save(root/'object-visibility.pptx')
    protected=Presentation(root/'input.pptx')
    paragraph=protected.slides[0].shapes.title.text_frame.paragraphs[0]
    paragraph.runs[0].font.fill.gradient()
    transparent=paragraph.add_run()
    transparent.text=' · Wien'
    transparent.font.color.rgb=RGBColor.from_string('AB1267')
    transparent._r.rPr.find('{*}solidFill/{*}srgbClr').append(parse_xml(
        '<a:alpha xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" val="50000"/>'))
    protected.save(root/'protected-ink.pptx')
    for page,markup in zip(effects.slides,[
        '<p:timing/>',
        '<p:transition advClick="0" advTm="4500" spd="med"><p:fade/></p:transition>',
        '<p:transition><p:fade/><p:sndAc><p:endSnd/></p:sndAc></p:transition>',
        '<p:transition xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main" p14:dur="800"><p:fade/></p:transition>',
        '<p:transition><p:wheel spokes="4"/></p:transition>',
        '<p:transition advTm="4294967296"><p:fade/></p:transition>',
        '<p:transition spd="custom"/>',
        '<p:transition advClick="sometimes"/>'],strict=True):
        wrapper=parse_xml('<root xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">'+markup+'</root>')
        page._element.append(wrapper[0])
    effects.save(root/'effects.pptx')
    # Assign the second slide's notes first. The part numbers then differ
    # from the slide positions and catch code that guesses the relationship.
    deck.slides[1].notes_slide.notes_text_frame.text='Zweiter Vortrag'
    partial=Presentation(BytesIO((root/'input.pptx').read_bytes()))
    partial.slides[1].notes_slide.notes_text_frame.text='Bestehende Notiz'
    for title in ['Leer','Geschützt','Zusatz']:
        extra=partial.slides.add_slide(partial.slide_layouts[1])
        extra.shapes.title.text=title
        if title!='Zusatz':
            frame=extra.notes_slide.notes_text_frame
            if title=='Geschützt':
                frame.text='Unverändert'
    raw=BytesIO()
    partial.save(raw)
    with ZipFile(raw) as source:
        for target in ['partial','wrong-note','full-notes','sections','duplicate-slide','duplicate-link','wrong-slide-type']:
            with ZipFile(root/(target+'.pptx'),'w',ZIP_DEFLATED) as out:
                for name in source.namelist():
                    data=source.read(name)
                    if name=='ppt/notesSlides/notesSlide3.xml':
                        data=data.replace(b'<a:spLocks ',b'<a:spLocks noTextEdit="1" ')
                    if name=='ppt/presentation.xml':
                        if target=='duplicate-slide':
                            assert b'<p:sldId id="257"' in data
                            data=data.replace(b'<p:sldId id="257"',b'<p:sldId id="256"')
                        if target=='sections':
                            data=data.replace(b'</p:presentation>',b'<p:extLst><p:ext uri="test"><p14:sectionLst xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main"/></p:ext></p:extLst></p:presentation>')
                    if name=='ppt/_rels/presentation.xml.rels':
                        if target=='duplicate-link':
                            data=data.replace(b'</Relationships>',b'<Relationship Id="rId7" Type="urn:test" Target="slides/slide2.xml"/></Relationships>')
                        if target=='wrong-slide-type':
                            data=data.replace(b'/relationships/slide"',b'/relationships/image"',1)
                    if target=='wrong-note' and name=='ppt/notesSlides/_rels/notesSlide1.xml.rels':
                        data=data.replace(b'../slides/slide2.xml',b'../slides/slide1.xml')
                    if target=='full-notes' and name=='ppt/notesSlides/notesSlide1.xml':
                        run=b'<a:r><a:t>Bestehende Notiz</a:t></a:r>'
                        assert data.count(run)==1
                        data=data.replace(run,run*4995)
                    out.writestr(name,data)
    for frame in [partial.slides[0].shapes.title.text_frame,partial.slides[1].notes_slide.notes_text_frame]:
        suffix=frame.paragraphs[0].add_run()
        suffix.text=' · Ende'
        suffix.font.italic=True
        suffix.font.size=Pt(17.5)
        suffix.font.color.theme_color=MSO_THEME_COLOR.ACCENT_2
    title_run=partial.slides[0].shapes.title.text_frame.paragraphs[0].runs[0]
    title_run.font.name='Carlito'
    title_run.font.color.rgb=RGBColor.from_string('AB1267')
    partial.save(root/'adjacent-runs.pptx')
    notes=deck.slides[0].notes_slide.notes_text_frame
    notes.text='Erster Vortrag\nNur intern'
    notes.paragraphs[0].runs[0].font.bold=True
    deck.save(root/'notes.pptx')
    book=Workbook()
    sheet=book.active
    sheet.title='Mengen'
    sheet.append([3,5,'=SUM(A1:B1)'])
    sheet['A1'].number_format='0.00'
    chart=BarChart()
    chart.add_data(Reference(sheet,min_col=1,max_col=2,min_row=1,max_row=1))
    sheet.add_chart(chart,'D2')
    book.create_sheet('Büro')['A1']='Graz'
    book.save(root/'input.xlsx')
    # Different relationships can also resolve to the same physical part.
    with ZipFile(root/'input.xlsx') as source:
        for problem in ['duplicate-cell','duplicate-sheet-id','duplicate-rel','aliased-sheet','wrong-type','duplicate-value']:
            with ZipFile(root/(problem+'.xlsx'),'w',ZIP_DEFLATED) as out:
                changed=False
                for path in source.namelist():
                    raw=value=source.read(path)
                    if path=='xl/worksheets/sheet1.xml':
                        if problem=='duplicate-cell':
                            value=value.replace(b'</row>',b'<c r="A1" t="n"><v>99</v></c></row>')
                        if problem=='duplicate-value':
                            value=value.replace(b'<v>3</v>',b'<v>3</v><v>99</v>')
                    if path=='xl/workbook.xml' and problem=='duplicate-sheet-id':
                        value=value.replace(b'sheetId="2"',b'sheetId="1"')
                    if path=='xl/_rels/workbook.xml.rels':
                        if problem=='duplicate-rel':
                            value=value.replace(b'Id="rId2"',b'Id="rId1"')
                        if problem=='aliased-sheet':
                            value=value.replace(b'/xl/worksheets/sheet2.xml',b'worksheets/sheet1.xml')
                        if problem=='wrong-type':
                            value=value.replace(b'/worksheet"',b'/chartsheet"',1)
                    changed |= value!=raw
                    out.writestr(path,value)
                assert changed,problem
    # Hidden values become visible in the flat data copy. Test both import prompts.
    hidden=Workbook()
    hidden.active.title='Übersicht'
    hidden.active.append(['Öffentlich','Interne Spalte'])
    hidden.active.append(['Interne Zeile'])
    hidden.active.row_dimensions[2].hidden=True
    hidden.active.column_dimensions['B'].hidden=True
    private=hidden.create_sheet('Intern')
    private['A1']='Interner Wert'
    private.sheet_state='veryHidden'
    hidden.save(root/'hidden.xlsx')
    with ZipFile(root/'hidden.ods','w') as archive:
        archive.writestr('mimetype','application/vnd.oasis.opendocument.spreadsheet')
        archive.writestr('content.xml','''<office:document-content
          xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"
          xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0"
          xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0">
          <office:automatic-styles xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0">
            <style:style style:name="Hidden" style:family="table">
              <style:table-properties table:display="false"/>
            </style:style>
          </office:automatic-styles>
          <office:body><office:spreadsheet>
            <table:table table:name="Übersicht">
              <table:table-column/><table:table-column table:visibility="collapse"/>
              <table:table-row>
                <table:table-cell office:value-type="string"><text:p>Öffentlich</text:p></table:table-cell>
                <table:table-cell office:value-type="string"><text:p>Interne Spalte</text:p></table:table-cell>
              </table:table-row>
              <table:table-row table:visibility="collapse">
                <table:table-cell office:value-type="string"><text:p>Interne Zeile</text:p></table:table-cell>
              </table:table-row>
            </table:table>
            <table:table table:name="Intern" table:style-name="Hidden">
              <table:table-row><table:table-cell office:value-type="string"><text:p>Interner Wert</text:p></table:table-cell></table:table-row>
            </table:table>
          </office:spreadsheet></office:body></office:document-content>''',compress_type=ZIP_DEFLATED)
    # Shared strings span sheets. Editing one reference must leave the
    # others alone. Rich text must never silently become plain text.
    import xlsxwriter
    with xlsxwriter.Workbook(root/'matrix-results.xlsx') as matrix:
        ws=matrix.add_worksheet()
        ws.write_column('A1',[2,3])
        ws.write_array_formula('B1:B2','{=A1:A2*2}',None,4)
        ws.write_number('B2',6)
    errors=Workbook()
    errors.active.append([2,'#DIV/0!','=SUM(A1:B1)'])
    errors.save(root/'constant-error.xlsx')
    from openpyxl.worksheet.formula import DataTableFormula
    table=Workbook()
    table.active.append([2,DataTableFormula(ref='B1:B2',r1='A1')])
    table.active['B2']=6
    table.save(root/'what-if.xlsx')
    with ZipFile(root/'matrix-results.xlsx') as src, ZipFile(root/'missing-master.xlsx','w',compression=ZIP_DEFLATED) as out:
        for path in src.namelist():
            part=src.read(path)
            if path=='xl/worksheets/sheet1.xml':
                part=part.replace(b'<f t="array" ref="B1:B2">A1:A2*2</f>',b'<f t="shared" si="7"/>')
                assert b'si="7"' in part
            out.writestr(path,part)
    # Valid shared group with cached results, a literal error string and an
    # outdated Excel error cache whose underlying formula must still run.
    with ZipFile(root/'matrix-results.xlsx') as src, ZipFile(root/'grouped.xlsx','w',compression=ZIP_DEFLATED) as out:
        for path in src.namelist():
            part=src.read(path)
            if path=='xl/worksheets/sheet1.xml':
                part=part.replace(b'A1:B2',b'A1:D2').replace(
                    b'<f t="array" ref="B1:B2">A1:A2*2</f>',b'<f t="shared" ref="B1:B2" si="7">A1*2</f>').replace(
                    b'<v>6</v>',b'<f t="shared" si="7"/><v>6</v>').replace(
                    b'</row>',b'<c r="C1" t="inlineStr"><is><t>#DIV/0!</t></is></c><c r="D1" t="e"><f>10/A1</f><v>#DIV/0!</v></c></row>',1)
            out.writestr(path,part)
    with xlsxwriter.Workbook(root/'astral.xlsx') as source:
        tab=source.add_worksheet()
        tab.write_string('A1','Zeichen 💻')
        tab.write_string('B1','Zeichen 💻')
        tab.write_string('C1','&#x1F4BB;')
    with xlsxwriter.Workbook(root/'shared.xlsx') as shared:
        source=shared.add_worksheet('Filialen')
        mirror=shared.add_worksheet('Archiv')
        bold=shared.add_format({'bold': True})
        source.write_string('A1','Wien',bold)
        source.write_string('B1','Wien')
        mirror.write_string('A1','Wien')
        source.write_string('C1','Entwurf')
        source.write_string('D1','Entwurf')
        source.write_rich_string('E1','Nord',bold,'ost')
        source.write_formula('F1','=1+1',None,2)
        source.set_column(0,0,24)
        source.freeze_panes(1,1)
        source.write_string('G1','Einzelwert')
    inline=Workbook()
    inline.active['A1']='Innsbruck'
    inline.active['A1'].style='Headline 1'
    inline.save(root/'inline.xlsx')
    from openpyxl.styles import Border, Side
    framed=Workbook()
    edge=Side(style='thin',color='FF475569')
    for mask in range(1,16):
        cell=framed.active.cell(mask,1,mask)
        cell.border=Border(**{side:edge for i,side in enumerate(('left','right','top','bottom')) if mask & (1<<i)})
    framed.save(root/'borders.xlsx')
    strings=Workbook()
    strings.active.append(['Büro-042','=LEFT(A1,4)','=RIGHT(A1,3)','=MID(A1,2,3)','=LEN(A1)'])
    strings.active.append(['=IF(B1="Büro","#Intern","=1+2")','=IFERROR(1/0,"Grüße & <Ö>")','=IF(E1=8,"","Neu")'])
    strings.active['D2']='=IF(E1=8,"offen",7.5)'
    strings.active['D2'].number_format='0.00'
    strings.active['A4']='  Tirol   Süd  '
    strings.active['A5']='Alp\ten\nsee'
    for key,expr in [('B4','=UPPER(A1)'),('C4','=LOWER(A1)'),('D4','=TRIM(A4)'),('E4','=CLEAN(A5)')]:
        strings.active[key]=expr
    strings.active['A6']='Tal.Tal.Tal'
    strings.active['B6']='=FIND("0",A1,3)'
    strings.active['C6']='=REPLACE(A1,1,FIND("-",A1)-1,"ID")'
    strings.active['D6']='=SUBSTITUTE(A1,"0","X")'
    strings.active['E6']='=SUBSTITUTE(A6,"Tal",LEFT(A1,4),2)'
    strings.save(root/'text-results.xlsx')
    search=Workbook()
    search.active.title='Wien'
    search.active.append(['A','👩‍💻',7,'=C1+7'])
    search.create_sheet('Graz').append(['A\u0308','👩‍💻 und 👩‍💻',8,'=C1+7'])
    search.save(root/'search-book.xlsx')
    calendar=Workbook()
    calendar.active.append([2024,'=DATE(A1,3,0)','=YEAR(B1)','=MONTH(B1)','=DAY(B1+0.75)','=DATE(C1,D1,E1)-DATE(C1,1,1)'])
    calendar.active.append(['=EDATE(DATE(A1,1,31),1)','=EOMONTH(B1,1)','=WEEKDAY(B1+0.75)',
                            '=WEEKDAY(B1,2)','=WEEKDAY(B1,3)','=WEEKDAY(B1,14)'])
    for key in ['B1','A2','B2']:
        calendar.active[key].number_format='yyyy-mm-dd'
    calendar.save(root/'calendar.xlsx')
    times=Workbook()
    times.active.append([23,'=TIME(A1,59,59)','=DATE(2024,2,29)+B1','=HOUR(C1)','=MINUTE(C1)','=SECOND(C1)'])
    times.active.append([0,'=TIME(A1,61,62)','=HOUR(B2)','=MINUTE(B2)','=SECOND(B2)'])
    for key in ['B1','B2']:
        times.active[key].number_format='hh:mm:ss'
    times.active['C1'].number_format='yyyy-mm-dd hh:mm:ss'
    times.save(root/'time-functions.xlsx')
    dispersion=Workbook()
    for value,name in zip([2,'Text',4,None],['STDEV.S','STDEV.P','VAR.S','VAR.P'],strict=True):
        dispersion.active.append([value,'=_xlfn.'+name+'($A$1:A5)'])
    dispersion.active.append([6])
    dispersion.save(root/'dispersion.xlsx')
    ranks=Workbook()
    ranks.active.append([9,9,2,'=LARGE($A$1:B4,C1)'])
    ranks.active.append([-4,0,None,'=SMALL($A$1:B4,C1)'])
    ranks.active.append(['Text',None,None,'=LARGE(A1:B4,5)'])
    ranks.active.append([3,None,None,'=SMALL(A1:B4,5)'])
    ranks.save(root/'rank.xlsx')
    blankBook=Workbook()
    blankBook.active['A1']='Angebot'
    blankBook.active['A1'].number_format='0.000'
    blankBook.active['D4'].font=Font(bold=True)
    blankBook.active['B2'].number_format='0.00%'
    blankBook.active['D4'].number_format='yyyy-mm-dd'
    blankBook.active['Z200'].number_format='0.0000'
    blankCodes=['dd.mm.yyyy','yyyy-mm-dd','m/d/yy','mm-dd-yy','yyyy-mm-dd hh:mm:ss','hh:mm:ss']
    for digits in range(7):
        base='0'+('.'+'0'*digits if digits else '')
        blankCodes.extend([base,'#,##'+base,base+'%','#,##'+base+' "€"','"$"#,##'+base])
    for row,code in enumerate(blankCodes,10):
        blankBook.active[f'A{row}'].number_format=code
    blankBook.save(root/'blank-input.xlsx')
    aggregates=Workbook()
    aggregates.active.append([6,'=SUM(A1:A4,TRUE())','=AVERAGE(A1,FALSE())','=MIN(A1,TRUE())','=MAX(-A1,FALSE())'])
    aggregates.active.append([2,'=COUNT(A1:A4,FALSE())','=PRODUCT(A1,A1>4)','=MEDIAN(A1,TRUE())','=SUM(A1,A1>4)'])
    aggregates.active.append(['Büro','=IFERROR(SUM(A1,"Text"),99)','=COUNT(A1,"Text")'])
    aggregates.active.append(['007'])
    aggregates.save(root/'aggregates.xlsx')
    arithmetic=Workbook()
    arithmetic.active.append([4,'=MEDIAN(A1:A4)','=1E3+E3'])
    arithmetic.active.append([6,'=INT(-A1/3)','=1.5E+2+25E-1*A1'])
    arithmetic.active.append([2,'=SQRT(A1)',None,None,8])
    arithmetic.active.append([10,'=POWER(A1,2)'])
    arithmetic.active.append(['=ROUNDUP(A1/3,2)','=ROUNDDOWN(A1/3,2)','=ROUNDUP(-A1/3,2)','=ROUNDDOWN(-A1/3,2)'])
    arithmetic.active.append(['=ROUNDUP(A1,-1)','=ROUNDDOWN(A1,-1)','=ROUNDUP(-A1,-1)','=ROUNDDOWN(-A1,-1)'])
    arithmetic.active.append(['=ROUND(1.15-A1/4,1)','=ROUND(A1/4-1.15,1)','=ROUND(0.3-0.2-0.05,1)','=ROUND(0.7-0.555,2)'])
    arithmetic.save(root/'arithmetic.xlsx')
    conditions=Workbook()
    sheet=conditions.active
    sheet.append(['Büro!A1, "Q"; <&>',3,'=IF(A1="Büro!A1, ""Q""; <&>",B1,0)','=IFERROR(12/B2,17)'])
    sheet.append(['Wien',0,'=COUNTIF(B1:B3,">=3")','=SUMIF(A1:A3,"Wien",B1:B3)'])
    sheet.append(['Wien',5])
    conditions.save(root/'conditions.xlsx')
    chain=Workbook()
    chain.active.title='Eingabe'
    chain.active.append([1,'=Folge!A200+1'])
    steps=chain.create_sheet('Folge')
    steps.append(['=Eingabe!A1+1'])
    for row in range(2,201):
        steps.append([f'=A{row-1}+1'])
    chain.save(root/'chain.xlsx')
    tiers=Workbook()
    tiers.active.title='Preise'
    for pair in [(9,90),(None,20),(5,51),(5,52),(8,80)]:
        tiers.active.append(pair)
    for index,(key,mode,order) in enumerate(tier_cases,1):
        tiers.active[f'C{index}']=f'=_xlfn.XLOOKUP({key},A1:A5,B1:B5,77,{mode},{order})'
    tiers.save(root/'tiers-gap.xlsx')
    linked=Workbook()
    overview=linked.active
    overview.title='Bericht'
    overview.append(["=SUM('O''Brien & Co'!$A$1:A2)+Büro!A1",'=IF(1=1,Büro!A1,0)'])
    source=linked.create_sheet("O'Brien & Co")
    source.append([3,30,"Graz","Wien","Graz",3,5])
    source.append([5,50,12,24,36,8,3])
    overview["D1"]="=VLOOKUP(5,'O''Brien & Co'!$A$1:$B$2,2,0)"
    overview["E1"]="=MATCH(3,'O''Brien & Co'!A1:A2,0)"
    overview["F1"]="=INDEX('O''Brien & Co'!A1:B2,E1,2)"
    overview["G1"]="=HLOOKUP(30,'O''Brien & Co'!$A$1:$B$2,MATCH(5,'O''Brien & Co'!A1:A2,0),0)"
    overview["H1"]="=_xlfn.XLOOKUP(5,'O''Brien & Co'!A1:A2,'O''Brien & Co'!B1:B2,99,0,-1)"
    for cell,key,mode,order in [('I1','Graz',0,-1),('J1','G*',2,1),('K1','G*',0,1)]:
        overview[cell]=f"""=_xlfn.XLOOKUP("{key}",'O''Brien & Co'!C1:E1,'O''Brien & Co'!C2:E2,99,{mode},{order})"""
    for cell,key,mode,order in [('L1',4,-1,1),('M1',4,1,-1),('N1',2,-1,1),('O1',5,-1,1)]:
        overview[cell]=f"=_xlfn.XLOOKUP({key},'O''Brien & Co'!A1:A2,'O''Brien & Co'!B1:B2,99,{mode},{order})"
    overview["P1"]="=_xlfn.XLOOKUP(2,'O''Brien & Co'!F1:G1,'O''Brien & Co'!B2:C2,99,1,2)"
    overview["Q1"]="=_xlfn.XLOOKUP(9,'O''Brien & Co'!F2:G2,'O''Brien & Co'!B2:C2,99,-1,-2)"
    linked.create_sheet('Büro')['A1']=7
    linked.create_sheet("History")["A1"]=42
    overview["C1"]="=History!A1"
    linked.save(root/'linked.xlsx')
    scoped=Workbook()
    scoped.active.title='Bilanz'
    scoped.active['A1']="=SUM('O''Brien & Co'! $A1 : 'O''BRIEN & CO'! A$2)"
    scoped.active['A2']='=SUM(C1 : C2)'
    scoped.active['C1']=11
    scoped.active['C2']=12
    data=scoped.create_sheet("O'Brien & Co")
    data['A1']=3
    data['A2']=5
    scoped.save(root/'scoped.xlsx')
    from openpyxl.utils.datetime import CALENDAR_MAC_1904
    mac=Workbook()
    mac.epoch=CALENDAR_MAC_1904
    mac.active['A1']=43889
    mac.active['A1'].number_format='yyyy-mm-dd'
    mac.save(root/'mac.xlsx')
    start=b'<office:spreadsheet>'
    def origin(day):
        return b'<table:calculation-settings><table:null-date table:date-value="'+day+b'"/></table:calculation-settings>'
    default=origin(b'1899-12-30')
    def internal_role(role):
        return (b'<Relationship Id="extra" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/'
                +role+b'" Target="part.xml"/></Relationships>')
    # Inert declarations only. No linked resources, code or database credentials.
    # Keep the payload intact and vary one declaration at a time.
    for original,target,part,old,new in [
        ('input.xlsx','data-source.xlsx','xl/_rels/workbook.xml.rels',b'</Relationships>',internal_role(b'connections')),
        ('input.pptx','embedded.pptx','ppt/slides/_rels/slide1.xml.rels',b'</Relationships>',internal_role(b'package')),
        ('rich-writer.docx','import-part.docx','word/document.xml',b'<w:body>',b'<w:body><w:altChunk/>'),
        ('hidden-odf.odt','nested-object.odt','content.xml',b'<office:text>',
         b'<office:text><d:object xmlns:d="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0"/>'),
        ('calendar-masks.ods','floating-frame.ods','styles.xml',b'<office:styles>',
         b'<office:styles><d:floating-frame xmlns:d="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0"/>'),
        ('calendar-masks.ods','nested-chart.ods','META-INF/manifest.xml',b'</manifest:manifest>',
         b'<manifest:file-entry manifest:full-path="Object 1/" manifest:media-type="application/vnd.oasis.opendocument.chart"/></manifest:manifest>'),
        ('calendar-masks.ods','source.ods','content.xml',start,start+b'<table:database-source-query/>'),
        ('hidden-odf.odt','source.odt','content.xml',b'<office:text>',
         b'<office:text><t:source-service xmlns:t="urn:oasis:names:tc:opendocument:xmlns:table:1.0"/>'),
        ('partial.pptx','two-lists.pptx','ppt/presentation.xml',b'</p:sldIdLst>',b'</p:sldIdLst><p:sldIdLst/>'),
        ('partial.pptx','wrong-slide-root.pptx','ppt/slides/slide1.xml',b'p:sld',b'p:notes'),
        ('partial.pptx','two-slide-texts.pptx','ppt/slides/slide1.xml',b'</a:t>',b'</a:t><a:t>Zweiter Text</a:t>'),
        ('partial.pptx','two-note-texts.pptx','ppt/notesSlides/notesSlide1.xml',b'Bestehende Notiz</a:t>',b'Bestehende Notiz</a:t><a:t>Zweite Notiz</a:t>'),
        ('partial.pptx','duplicate-forward.pptx','ppt/slides/_rels/slide2.xml.rels',b'Id="rId2"',b'Id="rId1"'),
        ('partial.pptx','duplicate-reverse.pptx','ppt/notesSlides/_rels/notesSlide1.xml.rels',b'Id="rId2"',b'Id="rId1"'),
        ('input.xlsx','wrong-root.xlsx','_rels/.rels',b'xl/workbook.xml',b'xl/other.xml'),
        ('input.pptx','two-roots.pptx','_rels/.rels',b'</Relationships>',
         b'<Relationship Id="extra" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/></Relationships>'),
        ('rich-writer.docx','template.docx','[Content_Types].xml',b'wordprocessingml.document.main',b'wordprocessingml.template.main'),
        ('rich-writer.docx','wrong-xml.docx','word/document.xml',b'w:document',b'w:other'),
        ('hidden-odf.odt','wrong-manifest.odt','META-INF/manifest.xml',b'opendocument.text',b'opendocument.spreadsheet'),
        ('astral.xlsx','shared-unicode.xlsx','xl/sharedStrings.xml','💻'.encode(),b'&#x1F4BB;'),
        ('calendar-masks.ods','default-origin.ods','content.xml',start,start+default),
        ('calendar-masks.ods','mac.ods','content.xml',start,start+origin(b'1904-01-01')),
        ('calendar-masks.ods','two-origins.ods','content.xml',start,start+default*2),
        ('calendar.xlsx','default-origin.xlsx','xl/workbook.xml',b'<workbookPr/>',b'<workbookPr date1904="false"/>'),
        ('calendar.xlsx','invalid-origin.xlsx','xl/workbook.xml',b'<workbookPr/>',b'<workbookPr date1904="maybe"/>'),
        ('calendar.xlsx','two-origins.xlsx','xl/workbook.xml',b'<workbookPr/>',b'<workbookPr date1904="true"/><workbookPr/>'),
        ('literal.ods','orphan.ods','content.xml',b'<text:p>00123</text:p>',b'<![CDATA[00123]]>'),
        ('literal.ods','long-text.ods','content.xml',b'<![CDATA[=1+2]]>',b'<![CDATA['+b'x'*32768+b']]>'),
        ('literal.ods','untyped.ods','content.xml',b'office:value-type="boolean"',b''),
        ('literal.ods','empty-formula.ods','content.xml',b'office:value-type="string"',b'office:value-type="string" table:formula=""'),
        ('hidden.ods','wrong-body.ods','content.xml',b'office:spreadsheet',b'office:text'),
        ('hidden.ods','two-bodies.ods','content.xml',b'</office:body>',b'<office:text/></office:body>'),
    ]:
        with ZipFile(root/original) as source, ZipFile(root/target,'w',ZIP_DEFLATED) as out:
            assert old in source.read(part)
            for entry in source.namelist():
                data=source.read(entry)
                out.writestr(entry,data.replace(old,new) if entry==part else data)
    (root/'template.dotx').write_bytes((root/'template.docx').read_bytes())
elif argv[1]=='verify':
    multi=load_workbook(root/'multiline.xlsx').active
    assert multi['A2'].value.replace('\r\n','\n')=='Zeile 1\nZeile 2',repr(multi['A2'].value)
    assert multi['B2'].value=='Neu\nText' and multi['C2'].value=='Formel\nLeiste'
    sheet=load_workbook(root/'structured-copy.xlsx').active
    assert sheet['A2'].value=='Öl, "mild"' and sheet['B2'].value=='00123'
    assert sheet['B3'].value=='12345678901234567'
    assert sheet['C2'].data_type=='s' and sheet['C2'].value=='=1+2'
    assert sheet['D2'].value==7 and sheet['D3'].value==-3
    with (root/'structured-copy.csv').open(encoding='utf-8-sig',newline='') as stream:
        lines=list(csv.reader(stream,delimiter=';'))
    assert lines[1]==['Öl, "mild"','00123',"'=1+2",'7'],lines[1]
    assert lines[2]==['Kaffee','12345678901234567',"' @Text",'-3'],lines[2]
    print('PASS literal CSV fields, protected CSV export and XLSX types')
    from odf.opendocument import load
    from odf.table import Table, TableCell
    from odf.style import Style,TextProperties,ParagraphProperties,TableCellProperties
    from office_check import verify_typography
    from odf import teletype
    from odf.table import TableColumn,TableRow
    from odf.style import TableProperties
    for kind in ['xlsx','ods']:
        book=load_workbook(root/f'visibility-{kind}.xlsx')
        assert book.sheetnames==['Übersicht','Intern']
        assert book['Intern'].sheet_state==('veryHidden' if kind=='xlsx' else 'hidden')
        assert book['Intern']['A1'].value=='Interner Wert'
        assert book.active.title=='Übersicht'
        assert book.active['A1'].value=='Geprüft'
        assert book.active['C1'].value=='Interne Spalte' and book.active.column_dimensions['C'].hidden
        assert book.active['A3'].value=='Interne Zeile' and book.active.row_dimensions[3].hidden
        assert not book.active.column_dimensions['B'].hidden and not book.active.row_dimensions[2].hidden
        ods=load(str(root/f'visibility-{kind}.ods'))
        overview,internal=ods.spreadsheet.getElementsByType(Table)
        assert [x.getAttribute('name') for x in (overview,internal)]==['Übersicht','Intern']
        assert teletype.extractText(internal)=='Interner Wert'
        hidden_style,=[s for s in ods.automaticstyles.getElementsByType(Style) if s.getAttribute('name')==internal.getAttribute('stylename')]
        assert hidden_style.getElementsByType(TableProperties)[0].getAttribute('display')=='false'
        for node in [TableColumn,TableRow]:
            assert [n.getAttribute('visibility') for n in overview.getElementsByType(node)]==[None,None,'collapse']
        values=[teletype.extractText(n) for n in overview.getElementsByType(TableCell)]
        assert (values[0],values[2],values[6])==('Geprüft','Interne Spalte','Interne Zeile')
        visible=load_workbook(root/f'unhidden-{kind}.xlsx')
        assert visible['Intern'].sheet_state=='visible' and visible['Intern']['A1'].value=='Interner Wert'
        assert not visible.active.column_dimensions['C'].hidden and not visible.active.row_dimensions[3].hidden
        assert visible.active['C1'].value=='Interne Spalte' and visible.active['A3'].value=='Interne Zeile'
    reordered=load_workbook(root/'visibility-reordered.xlsx')
    assert reordered.sheetnames==['Intern','Übersicht'] and reordered.active.title=='Übersicht'
    assert reordered['Intern'].sheet_state=='veryHidden'
    assert reordered.active.column_dimensions['C'].hidden and reordered.active.row_dimensions[3].hidden
    print('PASS XLSX and ODS sheet visibility, shifted rows and columns, literal values and veryHidden state')
    book=load_workbook(root/'search-result.xlsx')
    tables=load(str(root/'search-result.ods')).spreadsheet.getElementsByType(Table)
    assert book.sheetnames==[table.getAttribute('name') for table in tables]==['Wien','Graz']
    for i,(first,second) in enumerate([('A','=1+2'),('A\u0308','=1+2 und =1+2')]):
        assert [(cell.value,cell.data_type) for cell in book.worksheets[i][1]]==[
            (first,'s'),(second,'s'),(7+i,'n'),('=C1+7','f')]
        cells=tables[i].getElementsByType(TableCell)
        assert [teletype.extractText(c) for c in cells[:2]]==[first,second]
        assert cells[1].getAttribute('valuetype')=='string' and not cells[1].getAttribute('formula')
        assert [float(c.getAttribute('value')) for c in cells[2:]]==[7+i,14+i]
        assert cells[3].getAttribute('formula')=='of:=[.C1]+7'
    print('PASS workbook replacement across XLSX and ODS with intact graphemes, types and formulas')
    replaced=load_workbook(root/'replaced.xlsx').active
    assert [(cell.value,cell.data_type) for cell in replaced[1]]==[
        ('=1+2','s'),('=1+2 und =1+2','s'),('öl','s'),(7,'n'),('=D1+7','f')]
    saved=load(str(root/'replaced.ods')).spreadsheet.getElementsByType(TableCell)
    assert [teletype.extractText(cell) for cell in saved[:3]]==['=1+2','=1+2 und =1+2','öl']
    assert all(cell.getAttribute('valuetype')=='string' and not cell.getAttribute('formula') for cell in saved[:3])
    assert [float(cell.getAttribute('value')) for cell in saved[3:]]==[7,14]
    assert saved[4].getAttribute('formula')=='of:=[.D1]+7'
    print('PASS literal replacement text, unchanged numeric and formula cells in XLSX and ODS')
    verify_typography(root)
    assert load_workbook(root/'typography.xlsx',data_only=True).active['B1'].value==3
    assert load_workbook(root/'typography-extra.xlsx').worksheets[1]['F9'].alignment.horizontal=='left'
    assert load_workbook(root/'typography-extra.xlsx').worksheets[1]['F9'].value is None
    print('PASS XLSX formula cache, multiple sheets and styled blank beyond data bounds')
    framed=load(str(root/'borders.ods'))
    frames={s.getAttribute('name'):s for s in framed.automaticstyles.getElementsByType(Style)}
    cells=framed.spreadsheet.getElementsByType(TableCell)
    assert len(cells)==15
    copied=load_workbook(root/'borders-copy.xlsx').active
    for mask,cell in enumerate(cells,1):
        props,=frames[cell.getAttribute('stylename')].getElementsByType(TableCellProperties)
        assert copied.cell(mask,1).value==mask
        for i,side in enumerate(('left','right','top','bottom')):
            expected=bool(mask & (1<<i))
            line=props.getAttribute('border'+side) or props.getAttribute('border')
            assert line==('0.75pt solid #475569' if expected else None),(mask,side,line)
            edge=getattr(copied.cell(mask,1).border,side)
            assert (edge and edge.style)==('thin' if expected else None),(mask,side,edge)
            if expected: assert edge.color.rgb=='FF475569'
    print('PASS 15 border combinations in ODS and XLSX')
    typed=load(str(root/'typography.ods'))
    attrs={s.getAttribute('name'):s for s in typed.automaticstyles.getElementsByType(Style)}
    styled=typed.spreadsheet.getElementsByType(TableCell)
    assert len(styled)==3 and styled[1].getAttribute('formula')=='of:=1+2'
    assert styled[1].getAttribute('valuetype')=='percentage' and float(styled[1].getAttribute('value'))==3
    for i,cell in enumerate(styled):
        spec=attrs[cell.getAttribute('stylename')]
        paragraph,=spec.getElementsByType(ParagraphProperties)
        assert paragraph.getAttribute('textalign')==('center' if i==0 else 'end')
        if i<2:
            text,=spec.getElementsByType(TextProperties)
            props,=spec.getElementsByType(TableCellProperties)
            assert props.getAttribute('wrapoption')=='wrap'
            assert props.getAttribute('backgroundcolor')=='#fef3c7'
            assert props.getAttribute('border')=='0.75pt solid #475569'
            assert text.getAttribute('color')=='#164e85'
            fields=('fontname','fontweight','fontstyle','fontsize','textunderlinestyle')
            assert [text.getAttribute(key) for key in fields]==['Georgia','bold','italic','16pt','solid']
    print('PASS ODS font, emphasis, alignment, styled blank and percentage formula')
    ods=load(str(root/'copy.ods'))
    sheets=ods.spreadsheet.getElementsByType(Table)
    assert [s.getAttribute('name') for s in sheets]==['Büro','Mengen']
    cells=sheets[1].getElementsByType(TableCell)
    assert cells[2].getAttribute('formula')=='of:=SUM([.A1:.B1])'
    assert float(cells[2].getAttribute('value'))==12
    literal=load_workbook(root/'literal.xlsx')['Artikel']
    for i in [1,2]:
        assert literal['A'+str(i)].value=='00123'
        assert literal['B'+str(i)].data_type=='s' and literal['B'+str(i)].value=='=1+2'
        assert literal['C'+str(i)].value=='Grüße & Öl'
    booleans=load_workbook(root/'literal.xlsx',data_only=True)['Artikel']
    for address,value in [('D1',True),('E1',False),('D2',True),('E2',False),('A3',True),('B3',False)]:
        assert booleans[address].value is value, (address,booleans[address].value)
    assert literal['A3'].value=='=AND(D1,NOT(E2))'
    assert literal['B3'].value=='=OR(E1,FALSE())'
    flags=load(str(root/'logical.ods')).spreadsheet.getElementsByType(TableCell)
    from odf.teletype import extractText
    for offset in (0,5):
        assert [extractText(c) for c in flags[offset:offset+3]]==['00123','=1+2','Grüße & Öl']
        assert all(c.getAttribute('valuetype')=='string' for c in flags[offset:offset+3])
    typed=[c for c in flags if c.getAttribute('valuetype')=='boolean']
    assert [c.getAttribute('booleanvalue') for c in typed]==['true','false']*3
    assert typed[-1].getAttribute('formula')=='of:=OR([.E1];FALSE())'
    print('PASS ODS and XLSX boolean types, repeated constants and nested logical expressions')
    via=load_workbook(root/'via-ods.xlsx')
    assert via['Mengen']['C1'].value=='=SUM(A1:B1)'
    assert via['Mengen']['A1'].value==7 and via['Büro']['A1'].value=='Graz'
    print('PASS ODS via odfpy, roundtrip to XLSX with formulas and values')
    report=load_workbook(root/'scope-move.xlsx')['Bilanz']
    values=load_workbook(root/'scope-move.xlsx',data_only=True)['Bilanz']
    assert [report[key].value for key in ['A1','A2']]==["=SUM('O''Brien & Co'!$B3:B$4)","=SUM('O''Brien & Co'!B4:B3)"]
    assert [values[key].value for key in ['A1','A2']]==[10,10]
    cells=load(str(root/'scope-move.ods')).spreadsheet.getElementsByType(TableCell)
    assert [(c.getAttribute('formula'),float(c.getAttribute('value'))) for c in cells if c.getAttribute('formula')]==[
        ("of:=SUM([$'O''Brien & Co'.$B3:.B$4])",10),("of:=SUM([$'O''Brien & Co'.B4:.B3])",10)]
    print('PASS ODS repeated sheet name, moved mixed and reversed references and refreshed XLSX and ODS values')
    for name,col,end,sep in [('scoped-shift.xlsx','B',3,' : '),('scoped-back.xlsx','A',2,':')]:
        report=load_workbook(root/name)['Bilanz']
        assert report['A1'].value==f"=SUM('O''Brien & Co'!${col}1{sep}{col}${end})"
        assert report['A2'].value==f'=SUM(C1{sep}C2)'
        assert report['A3'].value==f"=SUM('O''Brien & Co'!{col}1{sep}{col}{end})"
    for name,col,end,total in [('scoped.ods','A',2,8),('scoped-shift.ods','B',3,15)]:
        cells=load(str(root/name)).spreadsheet.getElementsByType(TableCell)
        assert [(c.getAttribute('formula'),float(c.getAttribute('value'))) for c in cells if c.getAttribute('formula')]==[
            (f"of:=SUM([$'O''Brien & Co'.${col}1:.{col}${end}])",total),
            ('of:=SUM([.C1:.C2])',23),
            (f"of:=SUM([$'O''Brien & Co'.{col}1:.{col}{end}])",total)]
    print('PASS XLSX and ODS single and repeated sheet qualifiers with mixed anchors and spaced ranges')
    for output,area,lookup,column,coord in [
        ('shifted.xlsx','$B$1:B3','$B$1:$C$3','B1:B3','B3'),
        ('shifted-back.xlsx','$A$1:A2','$A$1:$B$2','A1:A2','A2')
    ]:
        book=load_workbook(root/output)
        report=book['Bericht']
        assert report['A1'].value==f"=SUM('O''Brien & Co'!{area})+'Büro'!A1"
        assert report['D1'].value==f"=VLOOKUP(5,'O''Brien & Co'!{lookup},2,0)"
        assert report['E1'].value==f"=MATCH(3,'O''Brien & Co'!{column},0)"
        assert report['F1'].value==f"=INDEX('O''Brien & Co'!{lookup.replace('$','')},E1,2)"
        assert report['G1'].value==f"=HLOOKUP(30,'O''Brien & Co'!{lookup},MATCH(5,'O''Brien & Co'!{column},0),0)"
        assert book["O'Brien & Co"][coord].value==5
        cached=load_workbook(root/output,data_only=True)
        assert [c.value for c in cached['Bericht'][1][:17]]==[15,7,42,50,1,30,50,50,36,12,99,30,50,99,50,50,50]
    print('PASS row and column changes, mixed references, protected deletion and ODS return')
    moved=load_workbook(root/'moved.xlsx')
    sheet=moved['Mengen']
    assert all(sheet[key].value is None for key in ['A1','B1','C1'])
    assert (sheet['B3'].value,sheet['B3'].number_format,sheet['C3'].value)==(3,'0.00',7)
    assert sheet['D3'].value=='=SUM(B3:C3)' and moved['Büro']['B1'].value=="='Mengen'!D3*2"
    cached=load_workbook(root/'moved.xlsx',data_only=True)
    assert (cached['Mengen']['D3'].value,cached['Büro']['B1'].value)==(10,20)
    with ZipFile(root/'moved.ods') as archive:
        content=ElementTree.fromstring(archive.read('content.xml'))
    formula='{urn:oasis:names:tc:opendocument:xmlns:table:1.0}formula'
    number='{urn:oasis:names:tc:opendocument:xmlns:office:1.0}value'
    assert [(cell.get(formula),cell.get(number)) for cell in content.iter() if formula in cell.attrib]==[
        ('of:=SUM([.B3:.C3])','10'),("of:=[$'Mengen'.D3]*2",'20')]
    print('PASS moved XLSX and ODS formulas, references and cached results')
    chain=load_workbook(root/'chain-copy.xlsx')
    results=load_workbook(root/'chain-copy.xlsx',data_only=True)
    assert chain.sheetnames==['Eingabe','Folge']
    assert chain['Eingabe']['A1'].value==5
    assert chain['Eingabe']['B1'].value=="='Folge'!A200+1"
    assert results['Eingabe']['B1'].value==206
    with ZipFile(root/'chain.ods') as archive:
        content=ElementTree.fromstring(archive.read('content.xml'))
    links=[(cell.get(formula),cell.get(number)) for cell in content.iter() if formula in cell.attrib]
    assert len(links)==201 and links[0]==("of:=[$'Folge'.A200]+1",'211')
    for row in range(1,201):
        ref="'Eingabe'!A1" if row==1 else f'A{row-1}'
        ods_ref="$'Eingabe'.A1" if row==1 else f'.A{row-1}'
        assert chain['Folge'][f'A{row}'].value==f'={ref}+1'
        assert results['Folge'][f'A{row}'].value==5+row
        assert links[row]==(f'of:=[{ods_ref}]+1',str(10+row))
    print('PASS 201 linked formulas and cached results in XLSX and ODS')
    crossed=load_workbook(root/'cross-move.xlsx')
    assert all(crossed['Mengen'][key].value is None for key in ['A1','B1','C1','D1'])
    assert crossed['Mengen']['B2'].value=="='Büro'!E3*2"
    sheet=crossed['Büro']
    assert (sheet['B3'].value,sheet['B3'].number_format,sheet['C3'].value)==(3,'0.00',5)
    assert sheet['D3'].value=='=SUM(B3:C3)' and sheet['E3'].value=="=D3+'Mengen'!$A$2"
    assert sheet['B1'].value=="='Büro'!E3*3"
    cached=load_workbook(root/'cross-move.xlsx',data_only=True)
    assert cached['Mengen']['B2'].value==34 and cached['Büro']['B1'].value==51
    with ZipFile(root/'cross-move.ods') as archive:
        content=ElementTree.fromstring(archive.read('content.xml'))
    assert [(cell.get(formula),cell.get(number)) for cell in content.iter() if formula in cell.attrib]==[
        ("of:=[$'Büro'.E3]*2",'34'),("of:=[$'Büro'.E3]*3",'51'),
        ('of:=SUM([.B3:.C3])','8'),("of:=[.D3]+[$'Mengen'.$A$2]",'17')]
    print('PASS cross-sheet move, local and remote formulas, cached values and preserved number format')
    copied=load_workbook(root/'formula-copy.xlsx')
    results_copy=load_workbook(root/'formula-copy.xlsx',data_only=True)
    for name,key,expected,value in [
        ('Mengen','D2','=$A$1+B$1+$A2+B2',26),('Mengen','E2',"=SUM('Mengen'!A1:B1)",8),
        ('Büro','F4','=$A$1+D$1+$A4+D4',34),('Büro','G4',"=SUM('Mengen'!C3:D3)",34)]:
        assert copied[name][key].value==expected
        assert results_copy[name][key].value==value
    with ZipFile(root/'formula-copy.ods') as archive:
        content=ElementTree.fromstring(archive.read('content.xml'))
    assert [(cell.get(formula),cell.get(number)) for cell in content.iter() if formula in cell.attrib]==[
        ('of:=SUM([.A1:.B1])','8'),('of:=[.$A$1]+[.B$1]+[.$A2]+[.B2]','26'),
        ("of:=SUM([$'Mengen'.A1:.B1])",'8'),('of:=[.$A$1]+[.D$1]+[.$A4]+[.D4]','34'),
        ("of:=SUM([$'Mengen'.C3:.D3])",'34')]
    print('PASS copied XLSX and ODS formulas, source, mixed anchors, sheets and cached values')
    linked=load_workbook(root/'linked-copy.xlsx')
    assert linked.sheetnames==['Bericht',"O'Brien & Co","Büro's Zahlen","History (2)"]
    assert linked['Bericht']['C1'].value=="='History (2)'!A1"
    assert linked['Bericht']['A1'].value=="=SUM('O''Brien & Co'!$A$1:A2)+'Büro''s Zahlen'!A1"
    assert linked['Bericht']['B1'].value=="=IF(1=1,'Büro''s Zahlen'!A1,0)"
    cache=load_workbook(root/'linked-copy.xlsx',data_only=True)
    assert cache['Bericht']['C1'].value==42
    assert cache['Bericht']['A1'].value==19 and cache['Bericht']['B1'].value==11
    print('PASS cross-sheet ranges, renamed references and recalculated XLSX caches')
    inherited=load_workbook(root/'inherited.xlsx')['Vorlage']
    for row in inherited['A1:D4']:
        for cell in row:
            assert cell.value is None,cell.coordinate
            if cell.column==4:
                assert cell.number_format=='General' and not cell.font.bold and not cell.font.italic
            else:
                grouped=(cell.row<=2)==(cell.column<=2)
                assert cell.number_format==('#,##0.0000' if grouped else '0.00%'),cell.coordinate
                assert cell.font.bold==grouped and cell.font.italic!=grouped,cell.coordinate
    assert inherited['A5'].value==1234.5 and inherited['A5'].number_format=='#,##0.0000'
    print('PASS 16 blanks with column, row and explicit defaults after ODS and XLSX export')
    blank=load_workbook(root/'blank-formats.xlsx').active
    assert blank['A1'].value=='Angebot' and blank['A1'].number_format=='0.000'
    assert blank['D4'].font.bold
    for key,code in [('B2','0.00%'),('D4','yyyy-mm-dd'),('Z200','0.0000')]:
        assert blank[key].value is None and blank[key].number_format==code,key
    template=load_workbook(root/'blank-input.xlsx').active
    assert len({template[f'A{row}'].number_format for row in range(10,51)})==41
    for row in range(10,51):
        cell=blank[f'A{row}']
        assert cell.value is None and cell.number_format==template[cell.coordinate].number_format,cell.coordinate
    print('PASS 41 blank formats via XLSX, ODS and XLSX, bold date and formatted text')
    formatted=load_workbook(root/'formatted.xlsx')['Mengen']
    assert formatted['A1'].number_format=='0.000' and formatted['A1'].value==3
    assert formatted['B1'].number_format=='0.00%' and formatted['B1'].value==5
    assert formatted['C1'].number_format=='#,##0.00 "€"' and formatted['C1'].value=='=SUM(A1:B1)'
    assert formatted['D1'].number_format=='dd.mm.yyyy' and formatted['D1'].value.date().isoformat()=='2024-01-01'
    assert load_workbook(root/'formatted.xlsx',data_only=True)['Mengen']['C1'].value==8
    print('PASS XLSX precision, percent, currency, dates, formula and cached value')
    ods_cells=load(str(root/'formatted.ods')).spreadsheet.getElementsByType(Table)[0].getElementsByType(TableCell)
    assert [c.getAttribute('valuetype') for c in ods_cells[:4]]==['float','percentage','currency','date']
    assert [c.getAttribute('value') for c in ods_cells[:3]]==['3','5','8']
    assert ods_cells[2].getAttribute('currency')=='EUR'
    assert ods_cells[2].getAttribute('formula')=='of:=SUM([.A1:.B1])'
    assert ods_cells[3].getAttribute('datevalue')=='2024-01-01'
    via=load_workbook(root/'formatted-via-ods.xlsx')['Mengen']
    assert [c.number_format for c in via[1]]==[c.number_format for c in formatted[1]]
    assert via['C1'].value=='=SUM(A1:B1)' and via['D1'].value==formatted['D1'].value
    assert load_workbook(root/'formatted-via-ods.xlsx',data_only=True)['Mengen']['C1'].value==9
    print('PASS ODS native number types, calendar date, masks and edited formula cache')
    desktop=load(str(root/'desktop-clock.ods')).spreadsheet.getElementsByType(TableCell)
    assert [c.getAttribute('datevalue') for c in desktop[1:3]]==['2024-02-29T23:59:59','2024-02-29']
    calendar=load_workbook(root/'timestamp.xlsx')['Kalender']
    assert calendar['D1'].value.date().isoformat()=='1900-02-28'
    stamp=calendar['G1']
    assert stamp.number_format=='yyyy-mm-dd hh:mm:ss' and stamp.value.isoformat()=='2024-02-29T23:59:59',stamp.value
    stamp_ods=load(str(root/'timestamp.ods')).spreadsheet.getElementsByType(TableCell)[6]
    assert stamp_ods.getAttribute('valuetype')=='date' and stamp_ods.getAttribute('datevalue')=='2024-02-29T23:59:59'
    times=load(str(root/'timestamp.ods')).spreadsheet.getElementsByType(TableCell)[7:10]
    assert len(times)==3
    for cell,key,clock in zip(times,['H1','I1','J1'],['00:00:00','12:34:56','23:59:59']):
        h,m,s=clock.split(':')
        assert cell.getAttribute('valuetype')=='time' and cell.getAttribute('timevalue')==f'PT{h}H{m}M{s}S'
        assert calendar[key].number_format=='hh:mm:ss' and calendar[key].value.isoformat()==clock
    print('PASS ODS and XLSX dates, timestamps and clock times with seconds')
    masks=load(str(root/'masks.ods')).spreadsheet.getElementsByType(TableCell)
    assert len(masks)==40 and len({c.getAttribute('stylename') for c in masks})==40
    assert [c.getAttribute('valuetype') for c in masks]==['date']*5+['float']*14+['percentage']*7+['currency']*14
    assert all(c.getAttribute('datevalue')=='2024-01-01' for c in masks[:4])
    assert all(c.getAttribute('value')=='-1234.125' for c in masks[5:])
    assert [c.getAttribute('currency') for c in masks[-14:]]==['EUR']*7+['USD']*7
    assert masks[4].getAttribute('datevalue')=='2024-01-01T12:00:00'
    print('PASS 40 ODS number formats with native values')
    text_results=load(str(root/'text-results.ods')).spreadsheet.getElementsByType(TableCell)
    text_formulas=[c for c in text_results if c.getAttribute('formula')]
    assert [c.getAttribute('formula') for c in text_formulas]==[
        'of:=LEFT([.A1];4)','of:=RIGHT([.A1];3)','of:=MID([.A1];2;3)','of:=LEN([.A1])',
        'of:=IF([.B1]="Büro";"#Intern";"=1+2")','of:=IFERROR(1/0;"Grüße & <Ö>")',
        'of:=IF([.E1]=8;"";"Neu")','of:=IF([.E1]=8;"offen";7.5)',
        'of:=UPPER([.A1])','of:=LOWER([.A1])','of:=TRIM([.A4])','of:=CLEAN([.A5])',
        'of:=FIND("0";[.A1];3)','of:=REPLACE([.A1];1;FIND("-";[.A1])-1;"ID")',
        'of:=SUBSTITUTE([.A1];"0";"X")','of:=SUBSTITUTE([.A6];"Tal";LEFT([.A1];4);2)']
    assert [c.getAttribute('valuetype') for c in text_formulas]==['string']*3+['float']+['string']*8+['float']+['string']*3
    assert [teletype.extractText(c) for c in text_formulas]==['Büro','042','üro','8','#Intern','Grüße & <Ö>','','offen','BÜRO-042','büro-042','Tirol Süd','Alpensee','6','ID-042','Büro-X42','Tal.Büro.Tal']
    text_source=load_workbook(root/'text-results.xlsx').active
    for filename,values in [
        ('text-first.xlsx',['Büro','042','üro',8,'#Intern','Grüße & <Ö>',None,'offen','BÜRO-042','büro-042','Tirol Süd','Alpensee',6,'ID-042','Büro-X42','Tal.Büro.Tal']),
        ('text-copy.xlsx',['Seil','270','eil',9,'=1+2','Grüße & <Ö>','Neu',7.5,'SEIL-1270','seil-1270','Tirol Süd','Alpensee',9,'ID-1270','Seil-127X','Tal.Seil.Tal'])]:
        saved_formulas=load_workbook(root/filename).active
        saved_values=load_workbook(root/filename,data_only=True).active
        assert saved_values['D2'].number_format=='0.00'
        for key,result in zip(['B1','C1','D1','E1','A2','B2','C2','D2','B4','C4','D4','E4','B6','C6','D6','E6'],values,strict=True):
            assert saved_formulas[key].value==text_source[key].value,(filename,key)
            assert saved_values[key].value==result,(filename,key,saved_values[key].value)
    print('PASS text formula results, leading zeros and switch to formatted number')
    clock_cells=load(str(root/'time-functions.ods')).spreadsheet.getElementsByType(TableCell)
    assert [c.getAttribute('formula') for c in clock_cells if c.getAttribute('formula')]==[
        'of:=TIME([.A1];59;59)','of:=DATE(2024;2;29)+[.B1]','of:=HOUR([.C1])',
        'of:=MINUTE([.C1])','of:=SECOND([.C1])','of:=TIME([.A1];61;62)',
        'of:=HOUR([.B2])','of:=MINUTE([.B2])','of:=SECOND([.B2])']
    assert [clock_cells[i].getAttribute('timevalue') for i in [1,7]]==['PT23H59M59S','PT00H02M02S']
    assert clock_cells[2].getAttribute('datevalue')=='2024-02-29T23:59:59'
    assert [int(clock_cells[i].getAttribute('value')) for i in [3,4,5,8,9,10]]==[23,59,59,0,2,2]
    source_time=load_workbook(root/'time-functions.xlsx').active
    time_copy=load_workbook(root/'time-functions-copy.xlsx').active
    time_values=load_workbook(root/'time-functions-copy.xlsx',data_only=True).active
    for row in source_time:
        for cell in row:
            if cell.data_type=='f':
                assert time_copy[cell.coordinate].value==cell.value
    assert time_values['B1'].value.isoformat()=='09:59:59'
    assert time_values['C1'].value.isoformat()=='2024-02-29T09:59:59'
    assert time_values['B2'].value.isoformat()=='10:02:02'
    assert [time_values[k].value for k in ['D1','E1','F1','C2','D2','E2']]==[9,59,59,10,2,2]
    print('PASS ODS and XLSX clock formulas, edited caches, clock types and timestamp')
    calendar=load(str(root/'calendar.ods')).spreadsheet.getElementsByType(TableCell)
    assert [c.getAttribute('formula') for c in calendar[1:]]==[
        'of:=DATE([.A1];3;0)','of:=YEAR([.B1])','of:=MONTH([.B1])','of:=DAY([.B1]+0.75)',
        'of:=DATE([.C1];[.D1];[.E1])-DATE([.C1];1;1)',
        'of:=EDATE(DATE([.A1];1;31);1)','of:=EOMONTH([.B1];1)','of:=WEEKDAY([.B1]+0.75)',
        'of:=WEEKDAY([.B1];2)','of:=WEEKDAY([.B1];3)','of:=WEEKDAY([.B1];14)']
    assert calendar[1].getAttribute('datevalue')=='2024-02-29'
    assert [float(c.getAttribute('value')) for c in calendar[2:6]]==[2024,2,29,59]
    assert [c.getAttribute('datevalue') for c in calendar[6:8]]==['2024-02-29','2024-03-31']
    assert [float(c.getAttribute('value')) for c in calendar[8:]]==[5,4,3,1]
    original=load_workbook(root/'calendar.xlsx').active
    edited=load_workbook(root/'calendar-copy.xlsx').active
    results=load_workbook(root/'calendar-copy.xlsx',data_only=True).active
    assert [edited[key].value for key in ['B1','C1','D1','E1','F1']]==[c.value for c in original[1][1:]]
    assert results['B1'].value.date().isoformat()=='2023-02-28'
    assert [c.value for c in results[1][2:]]==[2023,2,28,58]
    assert [c.value for c in edited[2]]==[c.value for c in original[2]]
    assert [c.value.date().isoformat() for c in results[2][:2]]==['2023-02-28','2023-03-31']
    assert [c.value for c in results[2][2:]]==[3,2,1,6]
    print('PASS calendar formulas, month shifts, weekdays, date type and changed XLSX caches')

    from math import isclose, sqrt
    functions=['STDEV','STDEVP','VAR','VARP']
    dispersion=load(str(root/'dispersion.ods')).spreadsheet.getElementsByType(TableCell)
    expr=[c for c in dispersion if c.getAttribute('formula')]
    assert [c.getAttribute('formula') for c in expr]==['of:='+fn+'([.$A$1:.A5])' for fn in functions]
    for cell,value in zip(expr,[2,sqrt(8/3),4,8/3],strict=True):
        assert isclose(float(cell.getAttribute('value')),value,rel_tol=1e-12)
    edited=load_workbook(root/'dispersion-copy.xlsx').active
    results=load_workbook(root/'dispersion-copy.xlsx',data_only=True).active
    assert edited['A5'].value==12
    for i,(fn,value) in enumerate(zip(functions,[sqrt(28),sqrt(56/3),28,56/3],strict=True),1):
        assert edited['B'+str(i)].value=='='+fn+'($A$1:A5)'
        assert isclose(results['B'+str(i)].value,value,rel_tol=1e-12)
    print('PASS sample and population dispersion, OpenFormula and recalculated XLSX caches')

    ranked=load(str(root/'rank.ods')).spreadsheet.getElementsByType(TableCell)
    expr=[c for c in ranked if c.getAttribute('formula')]
    assert [c.getAttribute('formula') for c in expr]==[
        'of:=LARGE([.$A$1:.B4];[.C1])','of:=SMALL([.$A$1:.B4];[.C1])',
        'of:=LARGE([.A1:.B4];5)','of:=SMALL([.A1:.B4];5)']
    assert [float(c.getAttribute('value')) for c in expr]==[9,0,-4,9]
    original=load_workbook(root/'rank.xlsx').active
    edited=load_workbook(root/'rank-copy.xlsx').active
    results=load_workbook(root/'rank-copy.xlsx',data_only=True).active
    for key,expected in zip(['D1','D2','D3','D4'],[3,-4,-7,9],strict=True):
        assert edited[key].value==original[key].value,(key,edited[key].value)
        assert results[key].value==expected,(key,results[key].value)
    print('PASS ranked values with duplicate numbers, text, blanks and edited XLSX caches')

    aggregateCells=load(str(root/'aggregates.ods')).spreadsheet.getElementsByType(TableCell)
    expr=[c for c in aggregateCells if c.getAttribute('formula')]
    assert [c.getAttribute('formula') for c in expr]==[
        'of:=SUM([.A1:.A4];TRUE())','of:=AVERAGE([.A1];FALSE())','of:=MIN([.A1];TRUE())','of:=MAX(-[.A1];FALSE())',
        'of:=COUNT([.A1:.A4];FALSE())','of:=PRODUCT([.A1];[.A1]>4)','of:=MEDIAN([.A1];TRUE())','of:=SUM([.A1];[.A1]>4)',
        'of:=IFERROR(SUM([.A1];"Text");99)','of:=COUNT([.A1];"Text")']
    assert [float(c.getAttribute('value')) for c in expr]==[9,3,1,0,3,6,3.5,7,99,1]
    original=load_workbook(root/'aggregates.xlsx').active
    edited=load_workbook(root/'aggregates-copy.xlsx').active
    results=load_workbook(root/'aggregates-copy.xlsx',data_only=True).active
    assert edited['A1'].value==4 and edited['A4'].value=='007'
    for key,expected in zip(['B1','C1','D1','E1','B2','C2','D2','E2','B3','C3'],[7,2,1,0,3,0,2.5,4,99,1],strict=True):
        assert edited[key].value==original[key].value,(key,edited[key].value)
        assert results[key].value==expected,(key,results[key].value)
    print('PASS ten aggregate results, literal text and boolean arguments through ODS and XLSX')
    arithmetic=load(str(root/'arithmetic.ods')).spreadsheet.getElementsByType(TableCell)
    expr=[c for c in arithmetic if c.getAttribute('formula')]
    assert [c.getAttribute('formula') for c in expr]==[
        'of:=MEDIAN([.A1:.A4])','of:=1E3+[.E3]','of:=INT(-[.A1]/3)',
        'of:=1.5E+2+25E-1*[.A1]','of:=SQRT([.A1])','of:=POWER([.A1];2)',
        'of:=ROUNDUP([.A1]/3;2)','of:=ROUNDDOWN([.A1]/3;2)','of:=ROUNDUP(-[.A1]/3;2)','of:=ROUNDDOWN(-[.A1]/3;2)',
        'of:=ROUNDUP([.A1];-1)','of:=ROUNDDOWN([.A1];-1)','of:=ROUNDUP(-[.A1];-1)','of:=ROUNDDOWN(-[.A1];-1)',
        'of:=ROUND(1.15-[.A1]/4;1)','of:=ROUND([.A1]/4-1.15;1)','of:=ROUND(0.3-0.2-0.05;1)','of:=ROUND(0.7-0.555;2)']
    assert [float(c.getAttribute('value')) for c in expr]==[5,1008,-2,160,2,16,1.34,1.33,-1.34,-1.33,10,0,-10,0,0.2,-0.2,0.1,0.15]
    original=load_workbook(root/'arithmetic.xlsx').active
    edited=load_workbook(root/'arithmetic-copy.xlsx').active
    results=load_workbook(root/'arithmetic-copy.xlsx',data_only=True).active
    for key,expected in zip(['B1','C1','B2','C2','B3','B4','A5','B5','C5','D5','A6','B6','C6','D6','A7','B7','C7','D7'],[8,1009,-6,190,4,256,5.34,5.33,-5.34,-5.33,20,10,-20,-10,-2.9,2.9,0.1,0.15],strict=True):
        assert edited[key].value==original[key].value,(key,edited[key].value)
        assert results[key].value==expected,(key,results[key].value)
    print('PASS directional rounding, numeric exponents, E-column reference, integer, root, power and median')

    conditions=load(str(root/'conditions.ods')).spreadsheet.getElementsByType(TableCell)
    expr=[c for c in conditions if c.getAttribute('formula')]
    assert [c.getAttribute('formula') for c in expr]==[
        'of:=IF([.A1]="Büro!A1, ""Q""; <&>";[.B1];0)','of:=IFERROR(12/[.B2];17)',
        'of:=COUNTIF([.B1:.B3];">=3")','of:=SUMIF([.A1:.A3];"Wien";[.B1:.B3])']
    assert [float(c.getAttribute('value')) for c in expr]==[3,17,2,5]
    original=load_workbook(root/'conditions.xlsx').active
    edited=load_workbook(root/'conditions-copy.xlsx').active
    results=load_workbook(root/'conditions-copy.xlsx',data_only=True).active
    for key,expected in zip(['C1','D1','C2','D2'],[0,3,3,12]):
        assert edited[key].value==original[key].value
        assert results[key].value==expected
    print('PASS conditional formulas, quotes and cached values')

    duplicate=load_workbook(root/'duplicated.xlsx')
    cached=load_workbook(root/'duplicated.xlsx',data_only=True)
    tables=load(str(root/'duplicated.ods')).spreadsheet.getElementsByType(Table)
    names=['Bericht',"O'Brien & Co",'Büro','Tabelle 6','History (2)','Tabelle 7']
    assert duplicate.sheetnames==[t.getAttribute('name') for t in tables]==names
    assert duplicate['Tabelle 7']['A1'].value=='Start'
    assert duplicate['Bericht']['B1'].value=="=IF(1=1,'Büro'!A1,0)"
    for index,xlsx_value,ods_value in [(2,49,49),(3,57,62)]:
        name=names[index]
        assert duplicate[name]['B1'].value==f"='{name}'!$A$1+'History (2)'!A1"
        assert duplicate[name]['C1'].value=='="Büro!A1"'
        assert cached[name]['B1'].value==xlsx_value and cached[name]['C1'].value=='Büro!A1'
        cells=tables[index].getElementsByType(TableCell)
        assert cells[1].getAttribute('formula')==f"of:=[$'{name}'.$A$1]+[$'History (2)'.A1]"
        assert float(cells[1].getAttribute('value'))==ods_value
        assert cells[2].getAttribute('formula')=='of:="Büro!A1"'
        assert duplicate[name]['D1'].value==f'''=SUMIFS('{name}'!$A$1:A3,F1:F3,"Wien",A1:A3,">=15")'''
        assert duplicate[name]['E1'].value=='=COUNTIFS(F1:F3,"Wien",A1:A3,">=15")'
        assert cached[name]['D1'].value==(16 if index==2 else 31)
        assert cached[name]['E1'].value==index-1
        assert cells[3].getAttribute('formula')==f'''of:=SUMIFS([$'{name}'.$A$1:.A3];[.F1:.F3];"Wien";[.A1:.A3];">=15")'''
        assert cells[4].getAttribute('formula')=='of:=COUNTIFS([.F1:.F3];"Wien";[.A1:.A3];">=15")'
        assert float(cells[3].getAttribute('value'))==(16 if index==2 else 36)
        assert float(cells[4].getAttribute('value'))==index-1
        assert duplicate[name]['H1'].value=='=AVERAGEIF(F1:F3,"Wien",A1:A3)'
        assert duplicate[name]['I1'].value==f'''=AVERAGEIFS('{name}'!$A$1:A3,F1:F3,"Wien",A1:A3,">=15")'''
        assert cells[7].getAttribute('formula')=='of:=AVERAGEIF([.F1:.F3];"Wien";[.A1:.A3])'
        assert cells[8].getAttribute('formula')==f'''of:=AVERAGEIFS([$'{name}'.$A$1:.A3];[.F1:.F3];"Wien";[.A1:.A3];">=15")'''
        assert [cached[name][k].value for k in ('H1','I1')]==([11.5,16] if index==2 else [15.5,15.5])
        assert [float(cells[k].getAttribute('value')) for k in (7,8)]==([11.5,16] if index==2 else [18,18])
    print('PASS independent duplicated sheet formulas, cached values, text and sheet order')
    gap=load_workbook(root/'lookup-gap.xlsx')
    uncached=load_workbook(root/'lookup-gap.xlsx',data_only=True)
    for address in ('P1','Q1'):
        assert gap['Bericht'][address].value==linked['Bericht'][address].value
        assert uncached['Bericht'][address].value is None
    for address in ('G1','G2'):
        assert gap["O'Brien & Co"][address].value is None
    linked_ods=load(str(root/'linked.ods')).spreadsheet.getElementsByType(Table)
    report=linked_ods[0].getElementsByType(TableCell)
    assert report[0].getAttribute('formula')=="of:=SUM([$'O''Brien & Co'.$A$1:.A2])+[$'Büro''s Zahlen'.A1]"
    assert [float(c.getAttribute('value')) for c in report]==[19,11,42,50,1,30,50,50,36,12,99,30,50,99,50,50,50]
    after=load_workbook(root/'linked-via-ods.xlsx')
    assert after['Bericht']['A1'].value==linked['Bericht']['A1'].value
    assert after['Bericht']['B1'].value==linked['Bericht']['B1'].value
    assert load_workbook(root/'linked-via-ods.xlsx',data_only=True)['Bericht']['A1'].value==21
    for address,fn,value in [('D1','VLOOKUP',50),('E1','MATCH',1),('F1','INDEX',30),('G1','HLOOKUP',50)]+[(cell,'COM.MICROSOFT.XLOOKUP',value) for cell,value in zip(('H1','I1','J1','K1','L1','M1','N1','O1','P1','Q1'),(50,36,12,99,30,50,99,50,50,50))]:
        assert linked['Bericht'][address].value==load_workbook(root/'linked.xlsx')['Bericht'][address].value
        assert after['Bericht'][address].value==linked['Bericht'][address].value
        assert cache['Bericht'][address].value==value
        ods_cell=report[ord(address[0])-65]
        assert ods_cell.getAttribute('formula').startswith('of:='+fn+'(')
        assert float(ods_cell.getAttribute('value'))==value
    assert load_workbook(root/'linked-via-ods.xlsx',data_only=True)['Bericht']['G1'].value==75
    assert load_workbook(root/'linked-via-ods.xlsx',data_only=True)['Bericht']['H1'].value==75
    print('PASS VLOOKUP, HLOOKUP, XLOOKUP, MATCH and INDEX through XLSX and ODS')
    print('PASS ODS and XLSX cross-sheet formulas and recalculated values')
    prices=load_workbook(root/'tiers-copy.xlsx').active
    amounts=load_workbook(root/'tiers-copy.xlsx',data_only=True).active
    assert prices['A2'].value is None and prices['B2'].value==20
    gaps=load(str(root/'tiers-gap.ods')).spreadsheet.getElementsByType(TableCell)
    formulas=[cell for cell in gaps if cell.getAttribute('formula')]
    assert len(formulas)==len(tier_cases)
    for i,((key,mode,order),value) in enumerate(zip(tier_cases,[51,52,80,52,77,51,52,77,77]),1):
        assert prices[f'C{i}'].value==f'=_xlfn.XLOOKUP({key},A1:A5,B1:B5,77,{mode},{order})'
        assert amounts[f'C{i}'].value==value
        assert formulas[i-1].getAttribute('formula')==f'of:=COM.MICROSOFT.XLOOKUP({key};[.A1:.A5];[.B1:.B5];77;{mode};{order})'
        assert float(formulas[i-1].getAttribute('value'))==value
    print('PASS nine XLOOKUP formulas and cached results with a blank key in ODS and XLSX')
    for mode in ('copy','layout'):
        path=root/('grouped-'+mode+'.xlsx')
        sheet=load_workbook(path).active
        assert sheet['A2'].value==9
        keys=['B1','B2','D1']
        assert [sheet[k].value for k in keys]==['=A1*2','=A2*2','=10/A1']
        assert sheet['C1'].data_type=='s' and sheet['C1'].value=='#DIV/0!'
        cached=load_workbook(path,data_only=True).active
        assert [cached[k].value for k in keys]==([4,18,5] if mode=='copy' else [None]*3)
    shared=load_workbook(root/'shared-layout.xlsx',rich_text=True)
    edited=shared['Filialen']
    assert [str(c.value) for c in edited[1]]==['Linz & <Süd>','Wien','Erste','Zweite','Nordost','=1+1','Änderung']
    assert shared['Archiv']['A1'].value=='Wien'
    assert edited['A1'].font.bold and edited['A1'].data_type=='s'
    assert edited['E1'].value[1].font.b
    assert edited.freeze_panes=='B2' and edited.column_dimensions['A'].width>23
    assert load_workbook(root/'shared-layout.xlsx',data_only=True).active['F1'].value is None
    with ZipFile(root/'shared.xlsx') as source,ZipFile(root/'shared-layout.xlsx') as output:
        for entry in source.namelist():
            if entry not in ['xl/workbook.xml','xl/worksheets/sheet1.xml','xl/sharedStrings.xml']:
                assert source.read(entry)==output.read(entry),entry
        strings=output.read('xl/sharedStrings.xml')
        assert b'Entwurf' not in strings and b'Einzelwert' not in strings
    inline=load_workbook(root/'inline-layout.xlsx').active['A1']
    assert inline.value=='Kärnten & Tirol' and inline.style=='Headline 1'
    print('PASS XLSX text layout, shared and inline cells, untouched rich text, styles and other sheets')
    layout=load_workbook(root/'layout.xlsx')
    assert layout['Mengen']['A1'].value==7 and layout['Mengen']['A1'].number_format=='0.00'
    assert layout['Mengen']['C1'].value=='=SUM(A1:B1)'
    with ZipFile(root/'input.xlsx') as source,ZipFile(root/'layout.xlsx') as output:
        for entry in source.namelist():
            if entry not in ['xl/workbook.xml','xl/worksheets/sheet1.xml']:
                assert source.read(entry)==output.read(entry),entry
    book=load_workbook(root/'copy.xlsx')
    assert book.sheetnames==['Büro','Mengen']
    assert book['Mengen']['C1'].value=='=SUM(A1:B1)'
    assert book['Mengen']['A1'].value==7 and book['Büro']['A1'].value=='Graz'
    assert load_workbook(root/'copy.xlsx',data_only=True)['Mengen']['C1'].value==12
    # ZIP containers can differ in timestamps. Check every unpacked part.
    for before,after in [('notes','history-original'),('history','history-redone')]:
        with ZipFile(root/(before+'.pptx')) as source, ZipFile(root/(after+'.pptx')) as output:
            assert set(source.namelist())==set(output.namelist())
            for entry in source.namelist():
                assert source.read(entry)==output.read(entry),entry
    history=Presentation(root/'history-redone.pptx')
    assert [s.shapes.title.text for s in history.slides]==['Übersicht','Neu 2026']
    restored=history.slides[1]
    assert restored._element.get('show')=='0'
    assert restored.shapes.title.text_frame.paragraphs[0].runs[0].font.bold
    assert restored.shapes[-1].text=='Projekt\vAlpen'
    assert restored.shapes[2].left==950400
    assert restored.notes_slide.notes_text_frame.text=='Intern\vWien\nNur intern'
    print('PASS all unpacked PPTX parts after undo and redo, notes and restored text box')
    def description_check(filename,expected):
        original='ppt/slides/slide1.xml'
        with ZipFile(root/'descriptions.pptx') as source, ZipFile(root/filename) as output:
            assert set(source.namelist())==set(output.namelist())
            changed={key for key in source.namelist() if source.read(key)!=output.read(key)}
            assert changed==({original} if expected else set()),changed
            if not expected:
                return
            def metadata(archive):
                xml=ElementTree.fromstring(archive.read(original))
                pics=xml.findall('.//{*}pic/{*}nvPicPr/{*}cNvPr')
                assert len(pics)==6
                values=[node.attrib.pop('descr',None) for node in pics]
                return values,ElementTree.tostring(xml)
            before,base=metadata(source)
            after,actual=metadata(output)
            assert before[:2]==['image.png',None]
            assert after==expected+before[2:5]+['Wiese'],after
            assert base==actual
        assert len(Presentation(root/filename).slides)==2
    description_check('descriptions-undo.pptx',None)
    description_check('descriptions-copy.pptx',['See & <Ufer>\nWien','Berg „Schnee“'])
    description_check('descriptions-clear.pptx',[None,'Berg „Schnee“'])
    print('PASS PPTX picture descriptions, XML attributes, protected images, same media and exact undo')
    deck=Presentation(root/'copy.pptx')
    assert len(deck.slides)==2 and deck.slides[0].shapes.title.text=='Änderung <2026>'
    assert deck.slides[1].shapes.title.text=='Übersicht'
    with ZipFile(root/'input.pptx') as source, ZipFile(root/'copy.pptx') as copy:
        for entry in source.namelist():
            if entry!='ppt/slides/slide1.xml':
                assert source.read(entry)==copy.read(entry),entry
    a=Presentation(root/'input.pptx').slides[0]
    def geometry(page):
        return [(s.left,s.top,s.width,s.height) for s in page.shapes]
    assert geometry(a)==geometry(deck.slides[0])
    slide_ns='{http://schemas.openxmlformats.org/presentationml/2006/main}'
    for mode in ('undo','copy','clear','moved'):
        path=root/('effects-'+mode+'.pptx')
        restored=Presentation(path)
        assert len(restored.slides)==8
        if mode=='moved':
            assert restored.slides[0].shapes.title.text=='Nächster Halt'
            assert restored.slides[1].shapes.title.text=='Alpen & Täler'
        with ZipFile(root/'effects.pptx') as source,ZipFile(path) as output:
            assert set(source.namelist())==set(output.namelist())
            for name in source.namelist():
                if mode=='moved' and name=='ppt/presentation.xml':
                    continue
                if mode=='undo' or name not in ('ppt/slides/slide1.xml','ppt/slides/slide2.xml'):
                    assert source.read(name)==output.read(name),(mode,name)
                    continue
                expected=ElementTree.fromstring(source.read(name))
                if name.endswith('slide1.xml'):
                    if mode=='copy':
                        transition=ElementTree.Element(slide_ns+'transition')
                        ElementTree.SubElement(transition,slide_ns+'push',dir='r')
                        expected.insert(2,transition)
                else:
                    transition=expected.find(slide_ns+'transition')
                    if mode=='moved':
                        expected.find('.//{*}t').text='Nächster Halt'
                    else:
                        transition.remove(transition[0])
                        if mode=='copy':
                            ElementTree.SubElement(transition,slide_ns+'wipe',dir='u')
                actual=ElementTree.fromstring(output.read(name))
                assert ElementTree.tostring(expected)==ElementTree.tostring(actual),(mode,name)
    print('PASS PPTX transition order, timing, protected slides, clear, move and exact undo')
    for mode in ('speed','undo','move','click'):
        path=root/('advance-'+mode+'.pptx')
        moved=mode in ('move','click')
        assert Presentation(path).slides[int(moved)].shapes.title.text=='Alpen & Täler'
        with ZipFile(root/'effects.pptx') as source,ZipFile(path) as output:
            assert set(source.namelist())==set(output.namelist())
            for name in source.namelist():
                if moved and name=='ppt/presentation.xml':
                    continue
                if mode=='undo' or name not in ('ppt/slides/slide1.xml','ppt/slides/slide2.xml'):
                    assert source.read(name)==output.read(name),(mode,name)
                    continue
                expected=ElementTree.fromstring(source.read(name))
                if name.endswith('slide1.xml'):
                    expected.insert(2,ElementTree.Element(slide_ns+'transition',advTm='10000',advClick='1'))
                else:
                    transition=expected.find(slide_ns+'transition')
                    transition.set('spd','slow')
                    if mode=='move':
                        transition.set('advTm','5000')
                    if mode=='click':
                        transition.attrib.clear()
                        transition.set('advClick','1')
                actual=ElementTree.fromstring(output.read(name))
                assert ElementTree.tostring(expected)==ElementTree.tostring(actual),(mode,name)
    print('PASS PPTX advance delay and click flags, speed, protected parts and exact undo')
    for name,color,index in [('reset','AB3490',0),('edited','CCE6D5',0),
                             ('layout',None,0),('reordered','FCE6C8',1)]:
        path=root/('colors-'+name+'.pptx')
        restored=Presentation(path)
        page=restored.slides[index]
        assert geometry(page)==geometry(a)
        assert page.shapes.title.text==('Sand und Berge' if index else 'Alpen & Täler')
        if color is None:
            assert page.follow_master_background
        else:
            assert str(page.background.fill.fore_color.rgb)==color
        with ZipFile(root/'colors.pptx') as source, ZipFile(path) as output:
            changed=set() if name=='reset' else {'ppt/slides/slide1.xml'}
            if index:
                changed.add('ppt/presentation.xml')
            assert set(source.namelist())==set(output.namelist())
            assert {part for part in source.namelist() if source.read(part)!=output.read(part)}==changed
            body=ElementTree.fromstring(output.read('ppt/slides/slide1.xml')).find('{*}cSld')
            assert len(body.findall('{*}bg'))==int(color is not None)
            assert body[0].tag.endswith('}bg' if color else '}spTree')
    print('PASS PPTX backgrounds, unchanged gradient, media, geometry and layout inheritance')
    with ZipFile(root/'object-visibility.pptx') as source, ZipFile(root/'object-visibility-copy.pptx') as output:
        assert set(source.namelist())==set(output.namelist())
        for part in source.namelist():
            original=source.read(part)
            if part!='ppt/slides/slide1.xml':
                assert original==output.read(part),part
                continue
            assert original.count(b'<a:t>Freigabe</a:t>')==original.count(b'descr="Seeblick"')==1
            expected=original.replace(b'<a:t>Freigabe</a:t>',b'<a:t>Ausblick</a:t>').replace(
                b'descr="Seeblick"',b'descr="Bergsee"')
            assert ElementTree.canonicalize(expected)==ElementTree.canonicalize(output.read(part))
    print('PASS PPTX visible edits only, including unchanged hidden group, image metadata and notes part')
    with ZipFile(root/'character-target.pptx') as source, ZipFile(root/'character-target-copy.pptx') as output:
        assert set(source.namelist())==set(output.namelist())
        for part in source.namelist():
            if part!='ppt/slides/slide1.xml':
                assert source.read(part)==output.read(part),part
                continue
            original=source.read(part)
            assert original.count(b'<a:t>Tal</a:t>')==1
            expected=original.replace(b'<a:t>Tal</a:t>',b'<a:t>Tal &amp; H\xc3\xb6he</a:t>')
            # Requires refers to a prefix in an attribute value. Check the
            # binding separately as XML tree comparisons discard it.
            assert b'xmlns:a14="http://schemas.microsoft.com/office/drawing/2010/main"' in output.read(part)
            assert ElementTree.canonicalize(expected)==ElementTree.canonicalize(output.read(part))
    linked=Presentation(root/'character-target-copy.pptx')
    jump=next(shape for shape in linked.slides[0].shapes if shape.text=='Tal & Höhe')
    assert jump.click_action.target_slide==linked.slides[1]
    print('PASS PPTX animation targets, alternative representations, locked content and slide jump preserved')
    with ZipFile(root/'protected-ink.pptx') as source, ZipFile(root/'protected-edited.pptx') as output:
        def protected_fills(archive):
            slide=ElementTree.fromstring(archive.read('ppt/slides/slide1.xml'))
            return [ElementTree.tostring(fill) for props in slide.iterfind('.//{*}rPr')
                    for fill in props if fill.tag.endswith('Fill')]
        fills=protected_fills(source)
        assert len(fills)==2 and fills==protected_fills(output)
    protected=Presentation(root/'protected-edited.pptx').slides[0].shapes.title
    assert protected.text=='Alpen & Täler · Graz' and protected.text_frame.paragraphs[0].runs[0].font.bold
    print('PASS gradient and transparent text fills unchanged after format and text edits')
    for name,expected in [('paragraph-edit',[PP_ALIGN.CENTER,PP_ALIGN.RIGHT,PP_ALIGN.LEFT,None,PP_ALIGN.DISTRIBUTE,PP_ALIGN.JUSTIFY]),
                          ('paragraph-reset',[None,None,None,None,PP_ALIGN.DISTRIBUTE,None])]:
        path=root/(name+'.pptx')
        paragraphs=Presentation(path).slides[0].shapes[0].text_frame.paragraphs
        assert [p.alignment for p in paragraphs]==expected
        assert paragraphs[0].space_after==Pt(12)
        assert [r.text for r in paragraphs[0].runs]==['Alpen',' und Täler']
        assert paragraphs[0].runs[1].font.italic is True
        with ZipFile(root/'paragraph-input.pptx') as source, ZipFile(path) as output:
            part='ppt/slides/slide1.xml'
            assert sorted(source.namelist())==sorted(output.namelist())
            assert {entry for entry in source.namelist() if source.read(entry)!=output.read(entry)}=={part}
            def without_alignment(package):
                tree=ElementTree.fromstring(package.read(part))
                for i,p in enumerate(tree.findall('.//{*}txBody/{*}p')):
                    props=p.find('{*}pPr')
                    if i in (0,1,2,5) and props is not None:
                        assert p[0] is props
                        props.attrib.pop('algn',None)
                        if not props.attrib and not len(props):
                            p.remove(props)
                return ElementTree.tostring(tree)
            assert without_alignment(output)==without_alignment(source)
    print('PASS PPTX paragraph properties, protected field, formatting and unchanged package parts')
    for file,flags in [('styled.pptx',(True,True,True)),('styled-off.pptx',(False,None,False))]:
        styled=Presentation(root/file)
        title=styled.slides[0].shapes.title
        assert title.text=='Alpen & Täler' and geometry(styled.slides[0])==geometry(a)
        font=title.text_frame.paragraphs[0].runs[0].font
        assert (font.bold,font.italic,font.underline)==flags
        assert font.size==(Pt(32) if file=='styled.pptx' else None)
        if file=='styled.pptx':
            assert str(font.color.rgb)=='7D263B'
        else:
            assert font.fill.type is None
        with ZipFile(root/'input.pptx') as source, ZipFile(root/file) as output:
            assert set(source.namelist())==set(output.namelist())
            for entry in source.namelist():
                if entry!='ppt/slides/slide1.xml':
                    assert output.read(entry)==source.read(entry),entry
    print('PASS PPTX character properties, inheritance, geometry and unchanged package parts')
    positioned=Presentation(root/'position.pptx')
    changed=geometry(positioned.slides[0])
    original=geometry(a)
    assert changed[:-1]==original[:-1]
    assert changed[-1]==(1530000,2160000,*original[-1][2:])
    assert positioned.slides[0].shapes.title.text=='Änderung <2026>'
    scaled=geometry(Presentation(root/'scaled.pptx').slides[0])
    assert scaled[-1]==(1530000,2160000,1714500,1238250)
    assert scaled[:-1]==original[:-1]
    aligned=Presentation(root/'aligned.pptx')
    centered=geometry(aligned.slides[0])
    x,y,w,h=centered[-1]
    assert (w,h)==scaled[-1][2:] and centered[:-1]==original[:-1]
    assert 2*x+w==aligned.slide_width and 2*y+h==aligned.slide_height
    with ZipFile(root/'scaled.pptx') as source, ZipFile(root/'aligned.pptx') as output:
        assert set(source.namelist())==set(output.namelist())
        for entry in source.namelist():
            if entry!='ppt/slides/slide1.xml':
                assert source.read(entry)==output.read(entry),entry
    print('PASS centered PPTX picture, unchanged size and unrelated package parts')
    from pptx.enum.shapes import MSO_SHAPE_TYPE
    for filename,x,last in [('textbox.pptx',2,'Grüße'),('textbox-edited.pptx',3,'Grüße aus Wien'),('textbox-removed.pptx',None,None)]:
        page=Presentation(root/filename).slides[0]
        assert geometry(page)[:len(original)]==original and page.shapes.title.text==a.shapes.title.text
        assert len(page.shapes)==len(original)+int(x is not None)
        if x is not None:
            box=page.shapes[-1]
            assert box.shape_type==MSO_SHAPE_TYPE.TEXT_BOX and box.text=='Berg <A> & Tal\v'+last
            assert geometry(page)[-1]==(x*360000,1080000,3600000,1440000)
            runs=box.text_frame.paragraphs[0].runs
            assert len(runs)==2 and all(r.font.bold and r.font.size.pt==18 for r in runs)
        with ZipFile(root/'input.pptx') as source, ZipFile(root/filename) as output:
            assert set(source.namelist())==set(output.namelist())
            for entry in source.namelist():
                if entry!='ppt/slides/slide1.xml':
                    assert source.read(entry)==output.read(entry),entry
    print('PASS PPTX native text boxes, geometry, breaks, style, removal and unchanged related parts')
    from pptx.enum.shapes import MSO_SHAPE
    for filename,count in [('shapes.pptx',3),('shapes-removed.pptx',2)]:
        shaped=Presentation(root/filename).slides[0]
        assert geometry(shaped)[:len(original)]==original
        assert shaped.shapes.title.text==a.shapes.title.text
        added=list(shaped.shapes)[len(original):]
        assert len(added)==count
        assert len({s.shape_id for s in shaped.shapes})==len(shaped.shapes)
        assert [s.auto_shape_type for s in added]==[MSO_SHAPE.RECTANGLE,MSO_SHAPE.OVAL,MSO_SHAPE.ISOSCELES_TRIANGLE][:count]
        assert [str(s.fill.fore_color.rgb) for s in added]==['175AA6','127456','175AA6'][:count]
        assert geometry(shaped)[len(original):]==[(720000,1080000,1828800,1371600),
            (3886200,2914650,914400,685800),(4572000,3429000,1828800,1371600)][:count]
        with ZipFile(root/'input.pptx') as source, ZipFile(root/filename) as output:
            assert set(source.namelist())==set(output.namelist())
            for entry in source.namelist():
                if entry!='ppt/slides/slide1.xml':
                    assert source.read(entry)==output.read(entry),entry
    edited=Presentation(root/'shapes-edited.pptx').slides[0]
    prior=Presentation(root/'shapes.pptx').slides[0]
    sizes=geometry(prior)
    sizes[len(original)]=(720000,1080000,2160000,900000)
    assert geometry(edited)==sizes
    assert [str(s.fill.fore_color.rgb) for s in list(edited.shapes)[len(original):]]==['B54708','127456','175AA6']
    assert [s.shape_id for s in edited.shapes]==[s.shape_id for s in prior.shapes]
    with ZipFile(root/'shapes.pptx') as source, ZipFile(root/'shapes-edited.pptx') as output:
        assert set(source.namelist())==set(output.namelist())
        for entry in source.namelist():
            if entry!='ppt/slides/slide1.xml':
                assert source.read(entry)==output.read(entry),entry
    print('PASS PPTX preset shapes, colors, geometry, removal, unique IDs and unchanged parts')
    assert geometry(Presentation(root/'position-reset.pptx').slides[0])==original
    with ZipFile(root/'copy.pptx') as source, ZipFile(root/'position.pptx') as output:
        for entry in source.namelist():
            if entry!='ppt/slides/slide1.xml':
                assert source.read(entry)==output.read(entry),entry
    print('PASS PPTX object offsets, size, other objects, media and reset')
    moved=Presentation(root/'reordered.pptx')
    assert [s.shapes.title.text for s in moved.slides]==['Übersicht','Änderung <2026>']
    assert geometry(a)==geometry(moved.slides[1])
    with ZipFile(root/'copy.pptx') as source, ZipFile(root/'reordered.pptx') as changed, ZipFile(root/'order-restored.pptx') as restored:
        for entry in source.namelist():
            if entry!='ppt/presentation.xml':
                assert source.read(entry)==changed.read(entry),entry
            assert source.read(entry)==restored.read(entry),entry
    print('PASS slide reordering, geometry, untouched media and exact part restoration')
    adjacent=Presentation(root/'adjacent-copy.pptx').slides
    for frame,size in [(adjacent[0].shapes.title.text_frame,Pt(24)),(adjacent[1].notes_slide.notes_text_frame,None)]:
        assert frame.text=='Neu\vFolge · Ende',repr(frame.text)
        assert [run.text for run in frame.paragraphs[0].runs]==['Neu','Folge',' · Ende']
        assert frame.paragraphs[0].runs[-1].font.italic is True
        sizes=[run.font.size for run in frame.paragraphs[0].runs]
        assert sizes==[size,size,Pt(17.5)],sizes
        runs=frame.paragraphs[0].runs
        assert runs[-1].font.color.theme_color==MSO_THEME_COLOR.ACCENT_2
        if size:
            for run in runs[:2]:
                assert str(run.font.color.rgb)=='144639' and run.font.name=='Carlito'
                assert [child.tag.split('}')[-1] for child in run._r.rPr]==['solidFill','latin']
    with ZipFile(root/'adjacent-runs.pptx') as source, ZipFile(root/'adjacent-copy.pptx') as saved:
        assert sorted(source.namelist())==sorted(saved.namelist())
        assert {name for name in source.namelist() if source.read(name)!=saved.read(name)}=={
            'ppt/slides/slide1.xml','ppt/notesSlides/notesSlide1.xml'}
    print('PASS adjacent runs, line breaks and italic suffix in title and speaker notes')
    original_slides=Presentation(root/'partial.pptx').slides
    for target,indices in [('jump-last',[0,2,3,4,1]),('jump-first',[1,0,2,3,4])]:
        path=root/(target+'.pptx')
        moved_slides=Presentation(path).slides
        assert [s.slide_id for s in moved_slides]==[original_slides[i].slide_id for i in indices]
        for slide,index in zip(moved_slides,indices):
            assert slide.shapes.title.text==original_slides[index].shapes.title.text
            assert slide._element.get('show')==('0' if index==1 else None)
            assert slide.has_notes_slide==original_slides[index].has_notes_slide
            if slide.has_notes_slide:
                assert slide.notes_slide.notes_text_frame.text==original_slides[index].notes_slide.notes_text_frame.text
        with ZipFile(root/'partial.pptx') as source, ZipFile(path) as output:
            assert sorted(source.namelist())==sorted(output.namelist())
            changed={part for part in source.namelist() if source.read(part)!=output.read(part)}
            assert changed=={'ppt/presentation.xml','ppt/slides/slide2.xml','docProps/app.xml'},changed
            props=ElementTree.fromstring(output.read('docProps/app.xml'))
            assert props.findtext('{*}HiddenSlides')=='1'
    print('PASS direct PPTX moves preserve IDs, order, hidden slide, notes, other parts and media')
    with ZipFile(root/'input.pptx') as source,ZipFile(root/'first-notes-reset.pptx') as reset:
        assert set(source.namelist())==set(reset.namelist())
        assert all(source.read(path)==reset.read(path) for path in source.namelist())
        one=Presentation(root/'first-notes-one.pptx')
        assert [s.shapes.title.text for s in one.slides]==['Alpen & Täler','Übersicht']
        assert one.slides[0].has_notes_slide and not one.slides[1].has_notes_slide
        assert one.slides[0].notes_slide.notes_text_frame.text=='Vertraulich <Team> & Gäste\vZweite Zeile'
        for filename,last in [('first-notes','Zweite Zeile'),('first-notes-edited','Korrektur')]:
            restored=Presentation(root/(filename+'.pptx'))
            assert [s.shapes.title.text for s in restored.slides]==['Übersicht','Alpen & Täler']
            assert all(s.has_notes_slide for s in restored.slides)
            assert [s.notes_slide.notes_text_frame.text for s in restored.slides]==[
                'Nur Übersicht','Vertraulich <Team> & Gäste\v'+last]
            with ZipFile(root/(filename+'.pptx')) as output:
                changed={name for name in source.namelist() if source.read(name)!=output.read(name)}
                assert changed=={'[Content_Types].xml','docProps/app.xml','ppt/presentation.xml',
                    'ppt/_rels/presentation.xml.rels','ppt/slides/_rels/slide1.xml.rels',
                    'ppt/slides/_rels/slide2.xml.rels'},changed
                assert ElementTree.fromstring(output.read('docProps/app.xml')).findtext('{*}Notes')=='2'
                master='ppt/notesMasters/notesMaster1.xml'
                assert [node.get('type') for node in ElementTree.fromstring(output.read(master)).findall('.//{*}ph')]==['sldImg','body']
                assert len(output.namelist())==len(source.namelist())+6
    print('PASS first notes master, slide assignments, second edit, metadata, clean reset and unchanged media')
    for name in ['added-notes','cleared-notes']:
        added=name=='added-notes'
        restored=Presentation(root/(name+'.pptx'))
        assert [s.shapes.title.text for s in restored.slides]==['Übersicht','Alpen & Täler','Leer','Geschützt','Zusatz']
        texts=[s.notes_slide.notes_text_frame.text if s.has_notes_slide else None for s in restored.slides]
        assert texts==['Bestehende Notiz','Erster Teil <Ä> &\vZweiter Teil' if added else None,
                       'Vorher leer','Unverändert','Letzte Folie' if added else None],texts
        with ZipFile(root/'partial.pptx') as source, ZipFile(root/(name+'.pptx')) as output:
            changed={'ppt/presentation.xml','ppt/notesSlides/notesSlide2.xml'}
            extra=set()
            if added:
                changed.update(['[Content_Types].xml','docProps/app.xml'])
                for num in (1,5):
                    changed.add(f'ppt/slides/_rels/slide{num}.xml.rels')
                for num in (4,5):
                    extra.update([f'ppt/notesSlides/notesSlide{num}.xml',f'ppt/notesSlides/_rels/notesSlide{num}.xml.rels'])
            assert set(output.namelist())==set(source.namelist())|extra
            for entry in source.namelist():
                if entry not in changed:
                    assert source.read(entry)==output.read(entry),entry
    with ZipFile(root/'full-notes.pptx') as source, ZipFile(root/'full-notes-copy.pptx') as output:
        assert set(source.namelist())==set(output.namelist())
        assert all(source.read(entry)==output.read(entry) for entry in source.namelist())
    print('PASS added notes, locked and cleared pages, full text budget and original slide parts')
    notes_source=Presentation(root/'notes.pptx')
    note_part=str(notes_source.slides[0].notes_slide.part.partname).lstrip('/')
    assert note_part=='ppt/notesSlides/notesSlide2.xml'
    confirmed=Presentation(root/'confirmed-notes.pptx')
    assert confirmed.slides[0].shapes.title.text=='Alpen & Täler'
    assert confirmed.slides[0].notes_slide.notes_text_frame.text=='Erster Vortrag雪\nNur intern'
    notes_copy=Presentation(root/'notes-copy.pptx')
    assert [s.shapes.title.text for s in notes_copy.slides]==['Übersicht','Alpen & Täler']
    assert notes_copy.slides[0].notes_slide.notes_text_frame.text=='Zweiter Vortrag'
    note_frame=notes_copy.slides[1].notes_slide.notes_text_frame
    assert note_frame.text=='Grüße <Team> & Gäste\nNur intern'
    assert note_frame.paragraphs[0].runs[0].font.bold
    with ZipFile(root/'notes.pptx') as source, ZipFile(root/'notes-copy.pptx') as output:
        for entry in source.namelist():
            if entry not in ['ppt/presentation.xml',note_part]:
                assert source.read(entry)==output.read(entry),entry
    print('PASS speaker notes, mismatched part numbers, preserved formatting and exact slide parts')
    for name,title in [('breaks.pptx','Alpen\v\v& Täler'),('breaks-reset.pptx','Wieder einzeilig')]:
        slide=Presentation(root/name).slides[1]
        assert slide.shapes.title.text==title,slide.shapes.title.text
        frame=slide.notes_slide.notes_text_frame
        assert frame.text=='Erste Zeile\vZweite Zeile\nNur intern',frame.text
        assert len(frame.paragraphs[0].runs)==2
        assert all(run.font.bold for run in frame.paragraphs[0].runs)
        with ZipFile(root/'notes-copy.pptx') as source, ZipFile(root/name) as output:
            for entry in source.namelist():
                if entry not in ['ppt/slides/slide1.xml',note_part]:
                    assert source.read(entry)==output.read(entry),entry
    print('PASS PPTX soft breaks, empty line, styled notes and repeated export')
    reconstructed=Presentation(root/'pdf-to-slides.pptx')
    assert len(reconstructed.slides)==2
    for slide,words in zip(reconstructed.slides,[['Alpine','030'],['Zweite','Grüße','aus','Österreich','Budget','50','€']]):
        visible=' '.join(s.text for s in slide.shapes if s.has_text_frame).split()
        assert visible==words,visible
        assert not slide.has_notes_slide or not slide.notes_slide.notes_text_frame.text.strip()
    print('PASS PDF to PPTX editable text, page order, Unicode and no speaker notes')
    public_pages=check_output(['pdftotext','-enc','UTF-8',root/'audience.pdf','-']).decode().split('\f')
    assert [page.strip() for page in public_pages]==['Anfang','Ende','']
    public_html=(root/'audience.html').read_text()
    assert public_html.count('<section ')==2 and public_html.index('Anfang')<public_html.index('Ende')
    private=('Reserve','Nur intern','Geheimer Hinweis','Private Schlussnotiz')
    assert all(value not in public_html for value in private)
    audience=Presentation(root/'audience.pptx')
    assert [s.shapes[0].text for s in audience.slides]==['Anfang','Ende']
    for slide in audience.slides:
        assert slide._element.get('show','1') in ('1','true')
        assert not slide.has_notes_slide or not slide.notes_slide.notes_text_frame.text.strip()
    with ZipFile(root/'audience.pptx') as archive:
        for part in archive.namelist():
            data=archive.read(part)
            assert all(value.encode() not in data for value in private),part
    def check_visibility(filename,titles,hidden,changed):
        deck=Presentation(root/filename)
        assert [s.shapes[0].text for s in deck.slides]==titles
        assert [s._element.get('show','1') in ('0','false') for s in deck.slides]==hidden
        for slide,title in zip(deck.slides,titles,strict=True):
            expected_note='Geheimer Hinweis' if title.startswith('Reserve') else ('Private Schlussnotiz' if title=='Ende' else '')
            assert slide.notes_slide.notes_text_frame.text.strip()==expected_note
        with ZipFile(root/filename) as out, ZipFile(root/'hidden-native.pptx') as source:
            props=ElementTree.fromstring(out.read('docProps/app.xml'))
            assert int(props.findtext('{*}HiddenSlides'))==sum(hidden)
            assert set(out.namelist())==set(source.namelist())
            assert {name for name in out.namelist() if out.read(name)!=source.read(name)}==changed
    titles=['Anfang','Reserve','Ende']
    check_visibility('hidden-native.pptx',titles,[False,True,False],set())
    check_visibility('shown.pptx',titles,[False]*3,{'ppt/slides/slide2.xml','docProps/app.xml'})
    check_visibility('restored-hidden.pptx',titles,[False,True,False],set())
    check_visibility('moved-hidden.pptx',['Reserve neu','Anfang','Ende'],[True,True,False],
                     {'ppt/presentation.xml','ppt/slides/slide1.xml','ppt/slides/slide2.xml','docProps/app.xml'})
    print('PASS audience exports and hidden PPTX slide references, notes and counts')
    generated=Presentation(root/'new.pptx')
    assert len(generated.slides)==2 and generated.slides[0].shapes[0].text=='Alpine 030'
    assert generated.slides[1].notes_slide.notes_text_frame.text.strip()=='Sprechertext'
    assert str(generated.slides[1].background.fill.fore_color.rgb)=='FFFFFF'
    for slide,ink in zip(generated.slides,['FFFFFF','000000']):
        colors=[str(run.font.color.rgb) for shape in slide.shapes for para in shape.text_frame.paragraphs for run in para.runs]
        assert set(colors)=={ink},colors
    png=Image.open(root/'drawing.png').convert('RGBA')
    assert png.size==(1800,1200) and png.getbbox()
    text=check_output(['pdftotext','-enc','UTF-8',root/'slides.pdf','-']).decode().split('\f')
    assert len(text)==3 and text[0].strip()=='Alpine 030' and not text[-1].strip()
    assert text[1].split()==['Zweite','Grüße','aus','Österreich','Budget','50','€'], text[1]
    def render(file,page=1):
        return Image.open(BytesIO(check_output(['pdftoppm','-png','-r','72','-f',str(page),'-singlefile',root/file]))).convert('RGB')
    # Independent checks of actual page order, orientation and extraction.
    for file,expected in [('moved.pdf',[text[1],text[0]]),('extracted.pdf',[text[0]])]:
        output=check_output(['pdftotext','-enc','UTF-8',root/file,'-']).decode().split('\f')
        assert [page.split() for page in output]==[page.split() for page in expected]+[[]], file
    original=render('slides.pdf')
    assert render('moved.pdf')==render('slides.pdf',2)
    assert render('extracted.pdf')==original
    # Font hinting can differ when Poppler rasterizes rotated text.
    from PIL import ImageChops
    rotated=render('moved.pdf',2)
    target=original.rotate(-90,expand=True)
    assert rotated.size==target.size
    def dark_pixels(image):
        return image.convert('L').point(lambda value: 255 if value<128 else 0)
    ink=dark_pixels(target)
    changed=ImageChops.difference(ink,dark_pixels(rotated))
    assert changed.histogram()[255]<0.15*min(ink.histogram()[0],ink.histogram()[255])
    print('PASS PDF page order, rotation and extraction with Poppler')
    # A size match must not move either object or rewrite text and styles.
    with ZipFile(root/'align-input.pptx') as source, ZipFile(root/'size-restored.pptx') as restored:
        assert set(source.namelist())==set(restored.namelist())
        for name in source.namelist():
            assert source.read(name)==restored.read(name),name
        for file,kind,index,w,h in [('size-keys.pptx','sp',3,2880360,1440180),
                                    ('size-grip.pptx','sp',3,3657600,1828800),
                                    ('size-caption.pptx','sp',3,1143000,825500),
                                    ('size-picture.pptx','pic',2,2743200,1981200)]:
            slide=Presentation(root/file).slides[0]
            assert (slide.shapes[index].width,slide.shapes[index].height)==(w,h)
            assert slide.shapes[3].text=='Bergsee'
            with ZipFile(root/file) as copy:
                assert set(source.namelist())==set(copy.namelist())
                for name in source.namelist():
                    if name!='ppt/slides/slide1.xml':
                        assert source.read(name)==copy.read(name),name
                        continue
                    expected=ElementTree.fromstring(source.read(name))
                    node=expected.findall('.//{*}spTree/{*}'+kind)[-1]
                    node.find('./{*}spPr/{*}xfrm/{*}ext').attrib.update(cx=str(w),cy=str(h))
                    assert ElementTree.tostring(expected)==ElementTree.tostring(ElementTree.fromstring(copy.read(name)))
    print('PASS PPTX reference size, only extents changed, full restoration and picture ratio')
    # 0.5 cm equals 180000 EMU. Check the actual edges and centre lines,
    # then compare the entire package except the one expected offset.
    for side in ['before','after','above','below']:
        result=root/f'align-{side}.pptx'
        shapes=Presentation(result).slides[0].shapes
        picture,caption=shapes[2],shapes[3]
        if side in ['before','after']:
            assert caption.left-picture.left-picture.width==180000
            assert 2*caption.top+caption.height==2*picture.top+picture.height
        else:
            upper,lower=(caption,picture) if side=='above' else (picture,caption)
            assert lower.top-upper.top-upper.height==180000
            assert 2*caption.left+caption.width==2*picture.left+picture.width
        moved,kind=(picture,'pic') if side=='before' else (caption,'sp')
        with ZipFile(root/'align-input.pptx') as source, ZipFile(result) as saved:
            assert set(source.namelist())==set(saved.namelist())
            for name in source.namelist():
                if name!='ppt/slides/slide1.xml':
                    assert source.read(name)==saved.read(name),name
                    continue
                expected=ElementTree.fromstring(source.read(name))
                node=expected.findall('.//{*}spTree/{*}'+kind)[-1]
                node.find('./{*}spPr/{*}xfrm/{*}off').attrib.update(x=str(moved.left),y=str(moved.top))
                assert ElementTree.tostring(expected)==ElementTree.tostring(ElementTree.fromstring(saved.read(name)))
    print('PASS PPTX adjacent placement on four sides, exact 5 mm gap and unchanged surrounding content')
    aligned=Presentation(root/'align-object.pptx').slides[0]
    picture,caption=aligned.shapes[2],aligned.shapes[3]
    assert caption.left==picture.left==914400
    assert 2*caption.top+caption.height==2*picture.top+picture.height
    assert caption.text=='Bergsee' and caption.text_frame.paragraphs[0].runs[0].font.bold
    with ZipFile(root/'align-input.pptx') as source, ZipFile(root/'align-object.pptx') as copy, ZipFile(root/'align-restored.pptx') as restored:
        assert set(source.namelist())==set(copy.namelist())==set(restored.namelist())
        for name in source.namelist():
            assert source.read(name)==restored.read(name),name
            if name!='ppt/slides/slide1.xml':
                assert source.read(name)==copy.read(name),name
                continue
            expected=ElementTree.fromstring(source.read(name))
            box=expected.findall('.//{*}spTree/{*}sp')[-1]
            box.find('./{*}spPr/{*}xfrm/{*}off').attrib.update(x='914400',y='1555750')
            assert ElementTree.tostring(expected)==ElementTree.tostring(ElementTree.fromstring(copy.read(name)))
    print('PASS PPTX reference alignment, only caption offsets changed, byte-identical restored parts')
    part='ppt/slides/slide1.xml'
    for fixture,output,ids in [
        ('label-order','layers-reversed',[2,3,5,4]),
        ('label-order','layers-original',[2,3,4,5]),
        ('label-order','layers-inserted',[2,3,4,6,5]),
        ('input','layers-picture',[2,3,5,4])]:
        slide=Presentation(root/(output+'.pptx')).slides[0]
        assert [obj.shape_id for obj in slide.shapes]==ids
        if output=='layers-inserted':
            assert slide.shapes[3].text=='Mitte geändert'
        with ZipFile(root/(fixture+'.pptx')) as source, ZipFile(root/(output+'.pptx')) as copy:
            assert set(source.namelist())==set(copy.namelist())
            for name in source.namelist():
                if name!=part or output=='layers-original':
                    assert source.read(name)==copy.read(name), (output,name)
            def original_objects(archive):
                tree=ElementTree.fromstring(archive.read(part)).find('.//{*}spTree')
                return {int(node.find('.//{*}cNvPr').get('id')):ElementTree.tostring(node)
                        for node in tree if node.tag.endswith(('}sp','}pic'))}
            previous,changed=original_objects(source),original_objects(copy)
            assert all(changed[key]==data for key,data in previous.items()), output
    print('PASS PPTX layer order, exact undo, original objects, pictures and unrelated parts')
    layered=Presentation(root/'label-order.pptx').slides[0]
    boxes=[shape for shape in layered.shapes if shape.shape_type==MSO_SHAPE_TYPE.TEXT_BOX]
    assert [box.text for box in boxes]==['Blaue Fläche','Grün vorne']
    assert [str(box.fill.fore_color.rgb) for box in boxes]==['175AA6','127456']
    assert [(box.left,box.top) for box in boxes]==[(60*12700,470*12700),(250*12700,470*12700)]
    overlap=render('label-order.pdf')
    assert overlap.getpixel((65,475))==(23,90,166)
    assert overlap.getpixel((260,475))==overlap.getpixel((600,475))==(18,116,86)
    print('PASS editable PPTX text field stacking and visible overlap in PDF')
    faceNames=['Regular','Bold','Italic','BoldItalic']
    for name in ['faces.pptx','faces-edited.pptx']:
        slide=Presentation(root/name).slides[0]
        boxes=[shape for shape in slide.shapes if shape.shape_type==MSO_SHAPE_TYPE.TEXT_BOX]
        assert [box.text for box in boxes]==['Grüße '+style for style in faceNames]+(['Nachtrag'] if name=='faces-edited.pptx' else [])
        for box,style in zip(boxes,faceNames):
            face=box.text_frame.paragraphs[0].runs[0].font
            assert face.name=='Liberation Sans' and face.size==Pt(20)
            assert bool(face.bold)==('Bold' in style)
            assert bool(face.italic)==('Italic' in style)
    faceText=check_output(['pdftotext','-enc','UTF-8',root/'faces.pdf','-']).decode()
    assert faceText.strip().splitlines()==['Grüße '+style for style in faceNames]
    fontRows=check_output(['pdffonts',root/'faces.pdf']).decode().splitlines()[2:]
    for style in faceNames:
        prefix='LiberationSans'+('' if style=='Regular' else '-'+style)+'-'
        assert any(row.startswith(prefix) and row.split()[0][len(prefix):].isdigit()
                   and row.split()[-5]=='yes' for row in fontRows),fontRows
    print('PASS native text styles, PPTX re-edit and four embedded PDF fonts')
    widened=Presentation(root/'labels-width.pptx').slides[0]
    fields=[shape for shape in widened.shapes if shape.shape_type==MSO_SHAPE_TYPE.TEXT_BOX]
    assert [box.width for box in fields]==[360*12700,360*12700,370*12700]
    assert fields[-1].left==60*12700 and fields[-1].text=='Nachtrag'
    assert fields[-1].text_frame.paragraphs[0].alignment==PP_ALIGN.RIGHT
    wider=render('labels-width.pdf')
    assert wider.getpixel((428,425))==(18,116,86)
    assert wider.getpixel((431,425))!=(18,116,86)
    assert wider.getpixel((428,475))!=(18,116,86)
    print('PASS resized label width, unchanged left edge and second label in PPTX and PDF')
    copied=Presentation(root/'labels-duplicate.pptx').slides[0]
    boxes=[shape for shape in copied.shapes if shape.shape_type==MSO_SHAPE_TYPE.TEXT_BOX]
    assert [box.text for box in boxes]==['Grüße <Tirol> & Wien','Zweite Zeile','Nachtrag']
    assert len({shape.shape_id for shape in copied.shapes})==len(copied.shapes)
    for box,y in zip(boxes[1:],(470,422)):
        assert (box.left,box.top,box.width,box.height)==tuple(n*12700 for n in (60,y,360,40))
        assert str(box.fill.fore_color.rgb)=='127456'
        assert box.text_frame.paragraphs[0].alignment==PP_ALIGN.RIGHT
    duplicate=render('labels-duplicate.pdf')
    assert all(duplicate.getpixel((65,y))==(18,116,86) for y in (425,475))
    assert duplicate.getpixel((65,466))!=(18,116,86)
    labels=Presentation(root/'labels.pptx')
    assert len(labels.slides)==3
    for i,slide in enumerate(labels.slides):
        boxes=[shape for shape in slide.shapes if shape.shape_type==MSO_SHAPE_TYPE.TEXT_BOX]
        assert [box.text for box in boxes]==(['Zweite Zeile'] if i else ['Grüße <Tirol> & Wien','Zweite Zeile'])
        assert len({shape.shape_id for shape in slide.shapes})==len(slide.shapes)
        assert slide.notes_slide.notes_text_frame.text=='Internes Textfeld'
        if i:
            assert slide.shapes[1].table.cell(1,1).text=='012'
        for box in boxes:
            x,y,color=(60,470,'127456') if box.text=='Zweite Zeile' else (590,10,'175AA6')
            assert (box.left,box.top,box.width,box.height)==tuple(n*12700 for n in (x,y,360,40))
            assert str(box.fill.fore_color.rgb)==color
            frame=box.text_frame
            assert frame.margin_left==frame.margin_right==10*12700
            assert frame.margin_top==frame.margin_bottom==0
            para=frame.paragraphs[0]
            right=box.text=='Zweite Zeile'
            assert para.alignment==(PP_ALIGN.RIGHT if right else PP_ALIGN.LEFT)
            assert para.runs[0].font.name=='DejaVu Sans'
            assert bool(para.runs[0].font.underline)==(not right)
    assert Presentation(root/'labels-edited.pptx').slides[0].shapes[-1].text=='Nachtrag'
    label_text=check_output(['pdftotext','-enc','UTF-8',root/'labels.pdf','-']).decode()
    assert label_text.count('Zweite Zeile')==3 and label_text.count('Grüße <Tirol> & Wien')==1
    assert 'Internes Textfeld' not in label_text
    label_page=render('labels.pdf')
    assert label_page.getpixel((594,14))==(23,90,166)
    # The underline starts at 590+10 pt. The other label ends at 60+360-10.
    assert all(min(label_page.getpixel((x,39)))>200 for x in range(601,821))
    ink=[x for x in range(60,420) for y in range(478,498) if min(label_page.getpixel((x,y)))>200]
    assert 280<=min(ink)<=295 and 405<=max(ink)<=410
    assert all(label_page.getpixel((x,499))==(18,116,86) for x in range(62,418))
    print('PASS native text box geometry, editable PPTX, tables, PDF ink and private notes')
    for file,slide_index,bounds in [('resize-image.pptx',0,(280,200,276,138)),
                                    ('resize-shape.pptx',2,(500,200,276,207))]:
        resized=Presentation(root/file).slides[slide_index]
        assert tuple(round(value*12700) for value in bounds) in geometry(resized),file
    print('PASS direct 75 percent resize preserves top left and proportions in PPTX')
    native_shapes=Presentation(root/'native-shapes.pptx')
    assert len(native_shapes.slides)==3
    shape_text=check_output(['pdftotext','-enc','UTF-8',root/'native-shapes.pdf','-']).decode()
    assert shape_text.count('Text daneben')==3 and 'Private Formnotiz' not in shape_text
    for i,(preset,fill,bounds) in enumerate([
        (MSO_SHAPE.RECTANGLE,'175AA6',(532,192,368,276)),
        (MSO_SHAPE.OVAL,'127456',(106,226.5,276,207)),
        (MSO_SHAPE.ISOSCELES_TRIANGLE,'B54708',(766,10,184,138)),
    ]):
        native_slide=native_shapes.slides[i]
        title,shape,body=native_slide.shapes
        assert title.text=='Flächen' and body.text=='Text daneben'
        assert shape.auto_shape_type==preset and str(shape.fill.fore_color.rgb)==fill
        assert geometry(native_slide)[1]==tuple(round(v*12700) for v in bounds)
        assert 'Private Formnotiz' in native_slide.notes_slide.notes_text_frame.text
        raster=render('native-shapes.pdf',i+1)
        x,y,w,h=bounds
        center=(round(x+w/2),round(y+h/2))
        rgb=tuple(bytes.fromhex(fill))
        assert raster.getpixel(center)==rgb
        assert raster.getpixel((round(x)-4,center[1]))!=rgb
        assert (raster.getpixel((round(x)+4,round(y)+4))==rgb)==(i==0)
    print('PASS native PPTX shapes, private notes and PDF geometry and colors')
    from odf import text as odftext,teletype
    from odf.draw import Image as OdfImage
    expected=['Grüße aus Österreich','Höhe über dem Meer','Ort','Meter','Innsbruck','574 m','Ende März · geprüft']
    from docx.enum.text import WD_ALIGN_PARAGRAPH as Align
    target=['Nord\nSüd\n\nGrüße aus Wien'+' – Sommer im Gebirge'*12,'Nord Süd','NordSüd','Nord\nSüd']
    for name in ['line-styles-copy.docx','line-styles-again.docx']:
        line_table=Document(root/name).tables[0]
        assert [row.cells[0].text for row in line_table.rows]==target
        for index,alignment in enumerate([Align.RIGHT,Align.CENTER,Align.LEFT,Align.RIGHT]):
            p=line_table.cell(index,0).paragraphs[0]
            assert p.alignment==alignment
            first=next(run for run in p.runs if 'Nord' in run.text)
            assert first.font.name=='Arial' and first.font.size.pt==14+index
            if index==0:
                assert all(run.bold for run in p.runs if 'Nord' in run.text or 'Süd' in run.text)
                ending=next(run for run in p.runs if 'Grüße' in run.text)
                assert ending.italic and ending.font.size.pt==12
    line_odt=load(str(root/'line-styles-copy.odt'))
    assert [teletype.extractText(c) for c in line_odt.text.getElementsByType(TableCell)]==target
    print('PASS manual line breaks, DOCX run fonts and alignment and ODT table text')
    letter=Document(root/'layout-brief.docx').sections[0]
    assert (letter.page_width.twips,letter.page_height.twips)==(12240,15840)
    assert (letter.bottom_margin.twips,letter.footer_distance.twips)==(1440,720)
    assert letter.footer.paragraphs[0].text=='Archiv Tirol'
    header_line=letter.header.paragraphs[0]
    assert header_line.text.strip()=='Akten 24'
    assert header_line.runs[0].bold and header_line.runs[0].italic
    assert header_line.runs[0].font.size.pt==12 and str(header_line.runs[0].font.color.rgb)=='173A52'
    assert [n.text.strip() for n in header_line._p.findall('.//{*}instrText')]==['PAGE']
    print('PASS ODT master page selects named Letter layout and footer inset')
    for side in ['left','center','right']:
        stem='number-'+side
        literal='' if side=='center' else 'Archiv PAGE 12'
        for suffix in ['.docx','-again.docx']+(['-cached.docx'] if side=='right' else []):
            numbered_section=Document(root/(stem+suffix)).sections[0]
            assert (numbered_section.bottom_margin.twips,numbered_section.footer_distance.twips)==(1440,720)
            with ZipFile(root/(stem+suffix)) as package:
                footer_xml=ElementTree.fromstring(package.read('word/footer1.xml'))
            assert [n.text.strip() for n in footer_xml.iterfind('.//{*}instrText')]==['PAGE']
            assert ''.join(n.text or '' for n in footer_xml.iterfind('.//{*}t'))==literal
            assert list(footer_xml[-1].find('.//{*}jc').attrib.values())==[side]
        master=load(str(root/(stem+'.odt'))).masterstyles
        assert len(master.getElementsByType(odftext.PageNumber))==1
        with ZipFile(root/(stem+'.odt')) as package:
            styles_xml=ElementTree.fromstring(package.read('styles.xml'))
        footer_xml=styles_xml.find('.//{*}footer')
        assert ''.join(footer_xml.itertext())==literal+'1'
        field_style=next(iter(footer_xml[-1].attrib.values()))
        props=next(s.find('{*}paragraph-properties') for s in styles_xml.findall('.//{*}style') if field_style in s.attrib.values())
        assert {'left':'start','right':'end','center':'center'}[side] in props.attrib.values()
    removed=load(str(root/'number-removed.odt')).masterstyles
    assert not removed.getElementsByType(odftext.PageNumber)
    assert teletype.extractText(removed)=='Archiv PAGE 12'
    print('PASS footer PAGE field, alignment, literal text and removal through DOCX, ODT and DOCX')
    for kind in ['solo','inline','separate']:
        stem='header-'+kind
        literal='' if kind=='solo' else 'Bericht PAGE 12'
        for suffix in ['.docx','-again.docx']:
            path=root/(stem+suffix)
            section=Document(path).sections[0]
            assert (section.top_margin.twips,section.header_distance.twips)==(1440,720)
            with ZipFile(path) as package:
                hdr=ElementTree.fromstring(package.read('word/header1.xml'))
            assert [n.text.strip() for n in hdr.iterfind('.//{*}instrText')]==['PAGE']
            assert ''.join(n.text or '' for n in hdr.iterfind('.//{*}t')).strip()==literal
            assert len(hdr.findall('.//{*}r/{*}tab'))==(2 if kind=='separate' else 0)
            for attr in ['b','i']:
                assert all(n.get('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}val') in ['false','0','off'] for n in hdr.findall('.//{*}'+attr))
        master=load(str(root/(stem+'.odt'))).masterstyles
        assert len(master.getElementsByType(odftext.PageNumber))==1
        with ZipFile(root/(stem+'.odt')) as package:
            hdr=ElementTree.fromstring(package.read('styles.xml')).find('.//{*}header')
        assert ''.join(hdr.itertext())==literal+'1'
        assert len(hdr.findall('.//{*}tab'))==(2 if kind=='separate' else 0)
    removed=load(str(root/'header-removed.odt')).masterstyles
    assert not removed.getElementsByType(odftext.PageNumber)
    assert teletype.extractText(removed)=='Bericht PAGE 12'
    print('PASS centered, inline and tabbed header fields, regular font and removal')
    blank_expected=['Start','','Mitte','\n','Ende','','Nachtrag\n\n']
    blank_doc=Document(root/'placeholders-copy.docx')
    assert [p.text for p in blank_doc.tables[0].cell(0,0).paragraphs]==blank_expected
    blank_cell=load(str(root/'placeholders-copy.odt')).text.getElementsByType(TableCell)[0]
    assert [teletype.extractText(p) for p in blank_cell.getElementsByType(odftext.P)]==blank_expected
    print('PASS empty paragraphs and standalone manual break in DOCX and ODT')
    from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT as VA
    for name in ['vertical-copy.docx','vertical-via-odt.docx']:
        row=Document(root/name).tables[0].rows[0]
        assert [c.vertical_alignment for c in row.cells]==[VA.TOP,VA.CENTER,VA.BOTTOM,VA.CENTER,None]
        assert [c.width.twips for c in row.cells]==[1728]*5
        assert [c.text for c in row.cells]==['Oben\nzwei\ndrei\nvier\nfünf','Mitte','Unten','Ändern','Standard']
    aligned=load(str(root/'vertical-copy.odt'))
    alignments={st.getAttribute('name'):pr.getAttribute('verticalalign')
                for st in aligned.automaticstyles.getElementsByType(Style)
                for pr in st.getElementsByType(TableCellProperties)}
    assert [alignments[c.getAttribute('stylename')] for c in aligned.text.getElementsByType(TableCell)]==[
        'top','middle','bottom','middle',None]
    print('PASS DOCX and ODT table cell alignment and unchanged widths through both exports')
    for name in ['joined-copy.docx','joined-via-odt.docx']:
        table=Document(root/name).tables[0]
        widths=[1440,2160,2880,2520]
        assert [c.width.twips for c in table.columns]==widths
        assert [[c.width.twips for c in r.cells] for r in table.rows]==[[3600,3600,2880,2520],widths,widths]
        assert [[c.text for c in r.cells] for r in table.rows]==[
            ['West','West','Nord','Ost'],['A','B','Nord','Mitte Neu'],['C','D','E','F']]
        assert [c.vertical_alignment for c in table.rows[1].cells]==[VA.CENTER,VA.BOTTOM,VA.BOTTOM,VA.CENTER]
        assert table.cell(0,0)._tc is table.cell(0,1)._tc
        assert table.cell(0,2)._tc is table.cell(1,2)._tc
    print('PASS DOCX mixed spans, text edit and logical column resize including ODT round trip')
    grid=[['Ort','Land','Meter'],['Graz','Steiermark','353'],['Innsbruck','Tirol','574']]
    for name in ['writer-table.docx','writer-table-via-odt.docx']:
        changed=Document(root/name)
        assert [p.text for p in changed.paragraphs if p.text.strip()]==expected[:2]+['Ende März']
        assert len(changed.inline_shapes)==1 and len(changed.tables)==1
        table=changed.tables[0]
        assert [[c.text.strip() for c in r.cells] for r in table.rows]==grid
        assert [col.width.twips for col in table.columns]==[2880]*3
    from odf.table import TableRow
    from odf.style import TableColumnProperties
    changed=load(str(root/'writer-table.odt'))
    rows=changed.text.getElementsByType(TableRow)
    assert [[teletype.extractText(c).strip() for c in r.getElementsByType(TableCell)] for r in rows]==grid
    assert len(changed.text.getElementsByType(OdfImage))==1
    props=changed.automaticstyles.getElementsByType(TableColumnProperties)
    assert [prop.getAttribute('columnwidth') for prop in props]==['5.080cm']*3
    moved_grid=[['Meter','Ort'],['353','Graz'],['574 m','Innsbruck']]
    moved_doc=Document(root/'moved-table.docx')
    moved_table=moved_doc.tables[0]
    assert [[cell.text.strip() for cell in row.cells] for row in moved_table.rows]==moved_grid
    assert [col.width.twips for col in moved_table.columns]==[2880,5760]
    assert moved_table.cell(2,0).paragraphs[0].runs[0].bold
    moved_odt=load(str(root/'moved-table.odt'))
    rows=moved_odt.text.getElementsByType(TableRow)
    assert [[teletype.extractText(c).strip() for c in r.getElementsByType(TableCell)] for r in rows]==moved_grid
    props=moved_odt.automaticstyles.getElementsByType(TableColumnProperties)
    assert [prop.getAttribute('columnwidth') for prop in props]==['5.080cm','10.160cm']
    assert len(moved_doc.inline_shapes)==len(moved_odt.text.getElementsByType(OdfImage))==1
    print('PASS moved Writer rows and columns retain edited text, width, DOCX emphasis and image')
    redone=[['Ort','','Meter'],['','Land',''],['Innsbruck Altstadt','Tirol','574']]
    history=Document(root/'writer-table-redone.docx')
    assert [[cell.text.strip() for cell in row.cells] for row in history.tables[0].rows]==redone
    assert [col.width.twips for col in history.tables[0].columns]==[2880]*3
    history_odt=load(str(root/'writer-table-redone.odt'))
    rows=history_odt.text.getElementsByType(TableRow)
    assert [[teletype.extractText(c).strip() for c in r.getElementsByType(TableCell)] for r in rows]==redone
    assert len(history.inline_shapes)==len(history_odt.text.getElementsByType(OdfImage))==1
    print('PASS Writer restored columns, row edits and later text retained in DOCX and ODT')
    print('PASS Writer 3x3 cell positions, retained width, text and image in DOCX, ODT and DOCX via ODT')
    annotated=Document(root/'comment-copy.docx')
    assert [p.text for p in annotated.paragraphs]==['Im Hochgebirge liegt Schnee.','Bergland','See am See geprüft']
    assert any(r.bold and 'gebirge' in r.text for r in annotated.paragraphs[0].runs)
    assert [c.text for c in annotated.comments]==['Bereich','Punkt','Ursprüngliche Textstelle: See\nDoppelt']
    marks=[]
    for number,p in enumerate(annotated.paragraphs):
        offset=0
        for node in p._p.iter():
            if node.tag.endswith('}t'):
                offset+=len(node.text or '')
            elif node.tag.split('}')[-1] in ('commentRangeStart','commentRangeEnd','commentReference'):
                marks.append((number,offset,node.tag.split('}')[-1],next(iter(node.attrib.values()))))
    assert marks==[(0,0,'commentReference','2'),(0,3,'commentRangeStart','0'),
                   (0,14,'commentRangeEnd','0'),(0,14,'commentReference','0'),
                   (1,4,'commentReference','1')],marks
    def verify_visible(prefix,visible,omitted):
        for ext,part in [('docx','word/document.xml'),('odt','content.xml')]:
            with ZipFile(root/(prefix+'.'+ext)) as archive:
                xml=ElementTree.fromstring(archive.read(part))
                assert visible in ''.join(xml.itertext())
                for name in archive.namelist():
                    if name.endswith('.xml'):
                        data=archive.read(name)
                        assert all(marker not in data for marker in omitted),(prefix,name)
        review_pdf=check_output(['pdftotext',root/(prefix+'.pdf'),'-']).decode()
        assert review_pdf.strip()==visible,review_pdf
    for original in ['odt','docx']:
        verify_visible('review-'+original,'Bergland geprüft',[b'InternerKommentar',b'Verworfen'])
        verify_visible('visible-'+original,'Talblick geprüft',[b'InternDirekt',b'InternVorlage',b'InternAbsatz',b'InternDanach'])
    for picture,expected_fields in [('picture-title-out',('Berg "Ötztal"','Oben & unten\n<Ort>')),('picture-clear',('',''))]:
        with ZipFile(root/(picture+'.docx')) as archive:
            document=ElementTree.fromstring(archive.read('word/document.xml'))
            prop,=document.findall('.//{http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing}docPr')
            assert (prop.get('title',''),prop.get('descr',''))==expected_fields
            assert 'Oben & unten' not in ''.join(document.itertext())
        with ZipFile(root/(picture+'.odt')) as archive:
            document=ElementTree.fromstring(archive.read('content.xml'))
            frame,=document.findall('.//{urn:oasis:names:tc:opendocument:xmlns:drawing:1.0}frame')
            svg='{urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0}'
            assert (frame.findtext(svg+'title',''),frame.findtext(svg+'desc'))==expected_fields
            frame.clear()
            assert 'Oben & unten' not in ''.join(document.itertext())
    print('PASS Writer picture metadata in Word and OpenDocument XML')
    rich=Document(root/'writer-output.docx')
    assert rich.sections[0].header_distance.twips==0
    assert rich.sections[0].footer_distance.twips==815
    print('PASS DOCX distinct header and footer distances after editing and reload')
    assert [p.text for p in rich.paragraphs if p.text.strip()]==expected[:2]+expected[-1:]
    assert len(rich.tables)==1 and len(rich.inline_shapes)==1
    assert [c.text.strip() for row in rich.tables[0].rows for c in row.cells]==expected[2:6]
    assert any(r.bold and 'Höhe' in r.text for r in rich.paragraphs[1].runs)
    assert any(r.italic and 'Meer' in r.text for r in rich.paragraphs[1].runs)
    odt=load(str(root/'writer-output.odt'))
    paragraphs=[teletype.extractText(p) for p in odt.text.getElementsByType(odftext.P)]
    assert [p.strip() for p in paragraphs if p.strip()]==expected,paragraphs
    assert len(odt.text.getElementsByType(TableCell))==4
    assert len(odt.text.getElementsByType(OdfImage))==1
    props=odt.automaticstyles.getElementsByType(TextProperties)
    assert any(p.getAttribute('fontweight')=='bold' for p in props)
    assert any(p.getAttribute('fontstyle')=='italic' for p in props)
    for ext,folder in [('docx','word/media/'),('odt','Pictures/')]:
        with ZipFile(root/('writer-output.'+ext)) as archive:
            part,=[name for name in archive.namelist() if name.startswith(folder) and name.endswith('.png')]
            picture=Image.open(BytesIO(archive.read(part))).convert('RGB')
            assert picture.size==(90,65) and picture.getpixel((40,30))==(0,0,128)
    extracted=check_output(['pdftotext','-layout','-enc','UTF-8',root/'writer-output.pdf','-']).decode()
    with ZipFile(root/'writer-output.odt') as source:
        master=ElementTree.fromstring(source.read('styles.xml')).find('.//{*}master-page')
        assert ''.join(master.find('{*}header').itertext())=='Kopfzeile Tirol'
        assert ''.join(master.find('{*}footer').itertext())=='Fußzeile Tirol'
    for copy in [rich,Document(root/'writer-via-odt.docx')]:
        section=copy.sections[0]
        assert (section.header_distance.twips,section.footer_distance.twips)==(0,815)
        assert [x.twips for x in (section.top_margin,section.bottom_margin,section.left_margin,section.right_margin)]==[1440,1440,1800,1800]
        assert copy.sections[0].header.paragraphs[0].text=='Kopfzeile Tirol'
        assert copy.sections[0].footer.paragraphs[0].text=='Fußzeile Tirol'
    assert extracted.split()==' '.join(['Kopfzeile Tirol',*expected,'Fußzeile Tirol']).split(),extracted
    page_image=render('writer-output.pdf')
    from PIL import ImageChops
    ink=ImageChops.difference(page_image,Image.new('RGB',page_image.size,'white')).getbbox()
    assert ink and 0<=ink[1]<=5 and 39<=page_image.height-ink[3]<=46,ink
    print('PASS Writer header and footer text, rendered distances of 0 and 815 twips')
    colors=page_image.getcolors(page_image.width*page_image.height)
    assert sum(count for count,(r,g,b) in colors if r<20 and g<20 and 105<b<150)>1500
    print('PASS Writer text, emphasis, table edits and image in DOCX/ODT, searchable PDF and rendered image')
    from pptx.enum.shapes import MSO_SHAPE_TYPE
    import re
    repaired=load(str(root/'repaired-writer.odt'))
    assert not repaired.text.getElementsByType(OdfImage)
    assert len(repaired.text.getElementsByType(TableCell))==4
    lines=[teletype.extractText(p).strip() for p in repaired.text.getElementsByType(odftext.P)]
    assert [line for line in lines if line]==expected[:5]+['574','Ende März'],lines
    print('PASS repaired ODT retains text and all table cells after image removal')
    long_doc=Document(root/'volume-copy.docx')
    assert long_doc.sections[0].header_distance.twips==720
    assert long_doc.sections[0].footer_distance.twips==720
    with ZipFile(root/'volume-copy.docx') as source:
        word_xml=ElementTree.fromstring(source.read('word/document.xml'))
        word_ns='{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
        spacing=word_xml.findall('.//'+word_ns+'spacing')
        assert sum(item.get(word_ns+'line')=='276' for item in spacing)>=600
        settings=word_xml.findall('.//'+word_ns+'tblCellMar')
        assert len(settings)==6
        for margin in settings:
            assert {side.tag.split('}')[-1]:side.get(word_ns+'w') for side in margin}=={
                'top':'0','right':'108','bottom':'0','left':'108'}
    with ZipFile(root/'volume-copy.odt') as source:
        odt_xml=ElementTree.fromstring(source.read('content.xml'))
        fo='{urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0}'
        lines=[item.get(fo+'line-height') for item in odt_xml.findall('.//{*}paragraph-properties') if item.get(fo+'line-height')]
        assert lines and all(line.endswith('%') and abs(float(line[:-1])-115)<0.001 for line in lines)
        properties=odt_xml.findall('.//{*}table-cell-properties')
        assert properties and all([node.get(fo+'padding-'+k) for k in ('top','right','bottom','left')]==
            ['0pt','5.4pt','0pt','5.4pt'] for node in properties)
    with ZipFile(root/'writer-via-odt.docx') as source:
        margin=ElementTree.fromstring(source.read('word/document.xml')).find('.//'+word_ns+'tblCellMar')
        assert {side.tag.split('}')[-1]:side.get(word_ns+'w') for side in margin}=={
            'top':'0','right':'108','bottom':'0','left':'108'}
    print('PASS Word table padding from default style in DOCX, ODT and reimported ODT')
    long_odt=load(str(root/'volume-copy.odt'))
    assert len(long_doc.tables)==len(long_doc.inline_shapes)==6
    assert len(long_odt.text.getElementsByType(Table))==len(long_odt.text.getElementsByType(OdfImage))==6
    searchable=check_output(['pdftotext','-layout','-enc','UTF-8',root/'volume-copy.pdf','-']).decode()
    assert searchable.count('Innsbruck')==6 and searchable.count('\f')>10
    # Inspect rendered pixels independently of the invisible search layer.
    from PIL import ImageChops
    for page in [1,2,4]:
        raster=render('volume-copy.pdf',page)
        ink=ImageChops.difference(raster,Image.new('RGB',raster.size,'white')).getbbox()
        assert ink and ink[1]>=long_doc.sections[0].top_margin.pt-1,(page,ink)
    print('PASS visible Writer text respects top margin after automatic page breaks')
    for body in ['\n'.join(p.text for p in long_doc.paragraphs),
                 '\n'.join(teletype.extractText(p) for p in long_odt.text.getElementsByType(odftext.P)),searchable]:
        assert [int(n) for n in re.findall(r'Absatz\s+(\d{4})',body)]==list(range(1,601))
        assert body.count('Österreich')==600 and body.strip().endswith('Schlussprüfung.')
    print('PASS 600 ordered markers and last edit in DOCX, ODT and PDF, pages',searchable.count('\f'))
    from base64 import b64decode
    md=(root/'picture-notes.md').read_text()
    prefix,encoded=md.strip().rsplit('](data:image/png;base64,',1)
    assert 'See am Berg' in prefix and encoded.endswith(')')
    with Image.open(BytesIO(b64decode(encoded[:-1],validate=True))) as image:
        assert image.format=='PNG' and image.size==(480,240)
        assert image.convert('RGB').getpixel((240,120))==(0,0,128)
    print('PASS Notes Markdown contains local PNG of expected dimensions and color')
    tables=Presentation(root/'table.pptx')
    assert len(tables.slides)==1
    tab_slide=tables.slides[0]
    tab,=[shape for shape in tab_slide.shapes if shape.has_table]
    assert tab.left>0 and tab.top>0 and tab.left+tab.width<=tables.slide_width and tab.top+tab.height<=tables.slide_height
    assert [[cell.text for cell in row.cells] for row in tab.table.rows]==[['Ort','Gäste'],['Graz','012'],['<A>','17']]
    assert tab_slide.notes_slide.notes_text_frame.text=='Interne Tabelle'
    for name in ['table.pptx','table-textbox.pptx']:
        with ZipFile(root/name) as archive:
            xml=ElementTree.fromstring(archive.read('ppt/slides/slide1.xml'))
            ids=[n.get('id') for n in xml.findall('.//{*}cNvPr')]
            assert len(ids)==len(set(ids)),ids
    reopened=Presentation(root/'table-textbox.pptx').slides[0]
    assert reopened.shapes[-1].shape_type==MSO_SHAPE_TYPE.TEXT_BOX and reopened.shapes[-1].text=='Rückfrage'
    assert reopened.notes_slide.notes_text_frame.text=='Interne Tabelle'
    assert reopened.shapes[1].table.cell(1,1).text=='012'
    visible=check_output(['pdftotext','-layout','-enc','UTF-8',root/'table.pdf','-']).decode().split()
    assert visible==['Reiseziele','Ort','Gäste','Graz','012','<A>','17'],visible
    print('PASS native PPTX table cells, notes, bounds and visible PDF contents')
    deck=Presentation(root/'picture.pptx')
    slide_pic=deck.slides[0]
    photo,=[s for s in slide_pic.shapes if s.shape_type==MSO_SHAPE_TYPE.PICTURE]
    assert [photo.left.pt,photo.top.pt,photo.width.pt,photo.height.pt]==[532,238,368,184]
    assert photo.image.size==(480,240) and photo.image.ext=='png'
    assert photo.element.nvPicPr.cNvPr.get('descr')=='Der Berg "Blau" & See'
    assert slide_pic.notes_slide.notes_text_frame.text=='Geheime Bildnotiz'
    body,=[s for s in slide_pic.shapes if s.has_text_frame and s.text=='Blick vom Berg']
    assert body.left+body.width<photo.left
    visible=check_output(['pdftotext','-enc','UTF-8',root/'picture.pdf','-']).decode().split()
    assert visible==['Panorama','Blick','vom','Berg'],visible
    raster=render('picture.pdf')
    from PIL import ImageChops
    channels=raster.split()
    mask=ImageChops.multiply(channels[0].point(lambda x:255 if x<5 else 0),channels[2].point(lambda x:255 if abs(x-128)<5 else 0))
    assert all(abs(a-b)<=2 for a,b in zip(mask.getbbox(),(532,238,900,422))),mask.getbbox()
    print('PASS Slides picture geometry, aspect ratio, notes and alt text in PPTX and rendered PDF')
    moved=Presentation(root/'picture-left.pptx').slides[0]
    photo,=[s for s in moved.shapes if s.shape_type==MSO_SHAPE_TYPE.PICTURE]
    body,=[s for s in moved.shapes if s.has_text_frame and s.text=='Blick vom Berg']
    assert [photo.left.pt,photo.top.pt,photo.width.pt,photo.height.pt]==[152,284,184,92]
    assert photo.left+photo.width<body.left
    assert photo.image.size==(480,240) and photo.element.nvPicPr.cNvPr.get('descr')=='Der Berg "Blau" & See'
    left=render('picture-left.pdf')
    channels=left.split()
    mask=ImageChops.multiply(channels[0].point(lambda x:255 if x<5 else 0),channels[2].point(lambda x:255 if abs(x-128)<5 else 0))
    assert all(abs(a-b)<=2 for a,b in zip(mask.getbbox(),(152,284,336,376))),mask.getbbox()
    bounds=ElementTree.fromstring(check_output(['pdftotext','-bbox',root/'picture-left.pdf','-']))
    words=bounds.findall('.//{*}word')
    assert [word.text for word in words]==visible
    assert min(float(word.get('xMin')) for word in words[1:])>=455
    print('PASS scaled left picture and separate right text in PPTX and rendered PDF')
    free=Presentation(root/'picture-free.pptx').slides[0]
    image,=[s for s in free.shapes if s.shape_type==MSO_SHAPE_TYPE.PICTURE]
    assert [image.left.pt,image.top.pt,image.width.pt,image.height.pt]==[10,438,184,92]
    assert image.image.blob==photo.image.blob
    assert image.element.nvPicPr.cNvPr.get('descr')=='Der Berg "Blau" & See'
    assert free.notes_slide.notes_text_frame.text=='Geheime Bildnotiz'
    assert check_output(['pdftotext','-enc','UTF-8',root/'picture-free.pdf','-']).decode().split()==visible
    channels=render('picture-free.pdf').split()
    mask=ImageChops.multiply(channels[0].point(lambda x:255 if x<5 else 0),channels[2].point(lambda x:255 if abs(x-128)<5 else 0))
    assert all(abs(a-b)<=2 for a,b in zip(mask.getbbox(),(10,438,194,530))),mask.getbbox()
    print('PASS freely placed Slides picture in PPTX and rendered PDF')
    slide=render('slides.pdf')
    assert slide.size==(960,540) and slide.getpixel((1,1))!=(255,255,255)
    assert slide.crop((40,20,900,150)).convert('L').getextrema()[1]==255
    bright=render('slides.pdf',2)
    assert bright.getpixel((1,1))==(255,255,255)
    for region in [(40,20,900,150),(40,160,900,500)]:
        assert bright.crop(region).convert('L').getextrema()[0]==0
    print('PASS contrasting title and body colors in PPTX and rendered PDF')
    drawing=render('drawing.pdf')
    assert drawing.size==(900,600)
    from PIL import ImageChops
    bounds=ImageChops.difference(drawing,Image.new('RGB',drawing.size,'white')).getbbox()
    assert bounds and all(abs(2*x-y)<6 for x,y in zip(bounds,png.getbbox())),(bounds,png.getbbox())
    for kind in ['bars','line']:
        graph=ElementTree.parse(root/f'chart-{kind}.svg').getroot()
        assert graph.find('{*}desc').text=='Nord & Ost -5, <Bild> 0, Süd 10'
        assert all(el.tag.split('}')[-1] in {'svg','title','desc','line','text','rect','circle','polyline'} for el in graph.iter())
        if kind=='bars':
            _,negative,zero,positive=graph.findall('{*}rect')
            assert float(zero.get('width'))==0
            assert float(negative.get('x'))<float(positive.get('x'))
            assert abs(float(positive.get('width'))-2*float(negative.get('width')))<0.01
        else:
            points=[float(el.get('cy')) for el in graph.findall('{*}circle')]
            assert len(points)==3 and points[0]>points[1]>points[2]
            assert abs(2*(points[0]-points[1])-(points[1]-points[2]))<0.01
    print('PASS Calc standalone SVG labels, zero axis, negative bars and line proportions')
    caption=ElementTree.parse(root/'caption.svg').getroot()
    assert [item.tag.split('}')[-1] for item in caption]==['text','polyline','rect']
    assert caption[0].text=='Grüße <B>' and not list(caption[0])
    assert (caption[0].get('x'),caption[0].get('y'),caption[0].get('font-size'))==('200','100','32')
    with Image.open(root/'caption.png') as raster:
        assert raster.size==(1800,1200)
        bounds=raster.convert('RGBA').getchannel('A').crop((400,100,1100,245)).getbbox()
        assert bounds and bounds[2]-bounds[0]>160 and bounds[3]-bounds[1]>24,bounds
    print('PASS Draw caption XML escaping, order, coordinates and rendered pixels')
    edited=ElementTree.parse(root/'edited-draw.svg').getroot()
    assert [item.tag.split('}')[-1] for item in edited]==['text','polyline','rect']
    assert [edited[2].get(k) for k in ('x','y','width','height','stroke-width','stroke-dasharray','fill')]==[
        '500','300','120','90','5','0 10','#16a34a']
    with Image.open(root/'edited-draw.png') as raster:
        assert raster.convert('RGBA').getpixel((1120,690))==(22,163,74,255)
    print('PASS Draw edited object geometry, contour and rendered fill')
    dragged=ElementTree.parse(root/'dragged.svg').getroot()
    assert [item.tag for item in dragged]==[item.tag for item in edited]
    assert all(item.get('transform') is None and item.get('class') is None for item in dragged)
    assert dragged[2].attrib==dict(edited[2].attrib,x='10',y='1')
    with Image.open(root/'dragged.png') as raster:
        rgba=raster.convert('RGBA')
        assert rgba.getpixel((140,92))==(22,163,74,255)
        assert rgba.getpixel((1120,690))[3]==0
    moved_pdf=render('dragged.pdf')
    assert moved_pdf.getpixel((70,46))==(22,163,74)
    assert moved_pdf.getpixel((560,345))==(255,255,255)
    for file in ['roundtrip.svg','reopened.svg','primitives-copy.svg']:
        source='primitives.svg' if file=='primitives-copy.svg' else 'dragged.svg'
        original=ElementTree.parse(root/source).getroot()
        actual=ElementTree.parse(root/file).getroot()
        if file=='reopened.svg':
            original[2].set('y','11')
        assert original.attrib==actual.attrib
        assert [(n.tag,n.attrib,n.text) for n in actual]==[(n.tag,n.attrib,n.text) for n in original],file
    print('PASS editable Draw SVG import, geometries, strokes, captions and committed changes')
    print('PASS Draw drag SVG geometry, committed position in PDF and PNG and clean former position')
    layers=ElementTree.parse(root/'layers.svg').getroot()
    assert [item.tag.split('}')[-1] for item in layers]==['polyline','rect']
    assert all(item.get('class') is None for item in layers)
    print('PASS Draw exported stacking order without selection highlights')
    snapshot=load_workbook(root/'selection.xlsx')
    assert snapshot.sheetnames==['Auswahl']
    selected=snapshot.active
    assert list(selected.values)==[('Ort & Land','Gäste'),('<Wien>',-5),('Graz',10)]
    assert list(selected.tables)==['Daten']
    structured=selected.tables['Daten']
    assert structured.ref==structured.autoFilter.ref=='A1:B3'
    assert [c.name for c in structured.tableColumns]==['Ort & Land','Gäste']
    assert structured.tableStyleInfo.showRowStripes and selected['B3'].data_type=='n'
    with ZipFile(root/'selection.xlsx') as source:
        assert all(b'Nicht exportieren' not in source.read(name) for name in source.namelist())
    print('PASS selected XLSX table range, filters, typed values and no unrelated cells')
    vector=ElementTree.parse(root/'drawing.svg').getroot()
    rect,=vector.findall('{*}rect')
    assert rect.get('fill')=='#fef3c7' and rect.get('stroke-dasharray')=='12 8'
    x,y,w,h=[int(rect.get(key)) for key in ('x','y','width','height')]
    for raster,scale in [(drawing,1),(png,2)]:
        center=raster.getpixel(((x+w//2)*scale,(y+h//2)*scale))
        assert all(abs(a-b)<=3 for a,b in zip(center,(254,243,199))),center
        # The top edge includes both blue ink and gaps.
        values=[raster.getpixel((i*scale,(y+1)*scale))[0] for i in range(x+4,x+w-4)]
        assert min(values)<65 and max(values)>225,(min(values),max(values))
    print('PASS SVG geometry, dashed stroke and fill in PNG and rendered PDF')
    print('PASS PDF slide text, order, hidden notes, background and drawing bounds')
    print('PASS XLSX formulas, slide geometry, media, notes, PNG')
else:
    raise ValueError(argv[1])
