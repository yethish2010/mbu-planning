from pathlib import Path
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.section import WD_SECTION
from docx.oxml import OxmlElement
from docx.oxml.ns import qn

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'output' / 'user-manual'
OUT.mkdir(parents=True, exist_ok=True)
SOURCE = ROOT / 'USER_MANUAL.md'
DOCX = OUT / 'MBU_SmartCampus_AI_User_Manual_Illustrated.docx'

# These are captured application screens maintained in the project. They are placed
# next to the sections users need them for; missing optional images are skipped.
FIGURES = {
    '2. Sign in and basic navigation': [
        ('ss_full.png', 'Application workspace and primary navigation.'),
    ],
    '7. Academic structure, people, and catalogs': [
        ('Sample Faculty View.jpeg', 'Faculty profile view.'),
        ('tmp-user-mgmt-verify.png', 'User Management workspace.'),
        ('outputs/application-role-catalog/application-role-catalog.png', 'Application Role Catalog.'),
        ('outputs/application-role-catalog/permission-guide.png', 'Role and permission reference.'),
    ],
    '8. Academic operations': [
        ('ss_timetable_with_data.png', 'Timetable view with populated schedule data.'),
        ('ss_combined_check.png', 'Academic schedule and availability context.'),
    ],
    '9. Room booking and additional-room workflow': [
        ('tmp-bookings-debug.png', 'Room booking and request workflow screen.'),
    ],
    '10. Planning, analytics, and reports': [
        ('tmp-report-debug.png', 'Utilization reporting workspace.'),
    ],
}

def set_cell_shading(cell, fill):
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement('w:shd')
    shd.set(qn('w:fill'), fill)
    tc_pr.append(shd)

def add_page_number(paragraph):
    paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = paragraph.add_run('Page ')
    fld = OxmlElement('w:fldSimple')
    fld.set(qn('w:instr'), 'PAGE')
    paragraph._p.append(fld)

def add_figure(doc, rel, caption, number):
    image = ROOT / rel
    if not image.exists():
        return number
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.add_run().add_picture(str(image), width=Inches(6.35))
    cap = doc.add_paragraph()
    cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = cap.add_run(f'Figure {number}. {caption}')
    run.italic = True
    run.font.size = Pt(9)
    return number + 1

def add_table(doc, rows):
    table = doc.add_table(rows=0, cols=len(rows[0]))
    table.style = 'Table Grid'
    for r, row in enumerate(rows):
        cells = table.add_row().cells
        for c, value in enumerate(row):
            cells[c].text = value.strip()
            for paragraph in cells[c].paragraphs:
                for run in paragraph.runs:
                    run.font.name = 'Times New Roman'
                    run.font.size = Pt(9.5)
            if r == 0:
                set_cell_shading(cells[c], '1F4E78')
                for run in cells[c].paragraphs[0].runs:
                    run.font.color.rgb = RGBColor(255, 255, 255)
                    run.bold = True
    doc.add_paragraph()

def add_markdown_text(doc):
    lines = SOURCE.read_text(encoding='utf-8').splitlines()
    i = 0
    fig_no = 1
    while i < len(lines):
        line = lines[i].rstrip()
        if not line or line == '---':
            i += 1
            continue
        if line.startswith('|') and i + 1 < len(lines) and lines[i + 1].startswith('| ---'):
            rows = []
            while i < len(lines) and lines[i].startswith('|'):
                if not lines[i].startswith('| ---'):
                    rows.append([x.strip() for x in lines[i].strip('|').split('|')])
                i += 1
            add_table(doc, rows)
            continue
        if line.startswith('# '):
            p = doc.add_paragraph(style='Title')
            p.add_run(line[2:])
        elif line.startswith('## '):
            heading = line[3:]
            p = doc.add_paragraph(style='Heading 1')
            p.add_run(heading)
            for rel, caption in FIGURES.get(heading, []):
                fig_no = add_figure(doc, rel, caption, fig_no)
        elif line.startswith('### '):
            p = doc.add_paragraph(style='Heading 2')
            p.add_run(line[4:])
        elif line.startswith('- '):
            p = doc.add_paragraph(style='List Bullet')
            p.add_run(line[2:])
        elif len(line) > 2 and line[0].isdigit() and '. ' in line[:5]:
            p = doc.add_paragraph(style='List Number')
            p.add_run(line.split('. ', 1)[1])
        else:
            p = doc.add_paragraph()
            p.add_run(line)
        i += 1

doc = Document()
section = doc.sections[0]
section.top_margin = Inches(0.72)
section.bottom_margin = Inches(0.7)
section.left_margin = Inches(0.78)
section.right_margin = Inches(0.78)

styles = doc.styles
for style_name in ['Normal', 'Title', 'Heading 1', 'Heading 2', 'List Bullet', 'List Number']:
    style = styles[style_name]
    style.font.name = 'Times New Roman'
    style._element.rPr.rFonts.set(qn('w:eastAsia'), 'Times New Roman')
styles['Normal'].font.size = Pt(10.5)
styles['Normal'].paragraph_format.space_after = Pt(5)
styles['Normal'].paragraph_format.line_spacing = 1.08
styles['Title'].font.size = Pt(20)
styles['Title'].font.color.rgb = RGBColor(31, 78, 120)
styles['Heading 1'].font.size = Pt(15)
styles['Heading 1'].font.color.rgb = RGBColor(31, 78, 120)
styles['Heading 2'].font.size = Pt(12)
styles['Heading 2'].font.color.rgb = RGBColor(47, 84, 150)

header = section.header.paragraphs[0]
header.text = 'MBU SmartCampus AI | Illustrated User Manual'
header.alignment = WD_ALIGN_PARAGRAPH.RIGHT
for run in header.runs:
    run.font.name = 'Times New Roman'
    run.font.size = Pt(8.5)
    run.font.color.rgb = RGBColor(89, 89, 89)
add_page_number(section.footer.paragraphs[0])

cover = doc.add_paragraph()
cover.alignment = WD_ALIGN_PARAGRAPH.CENTER
cover.space_after = Pt(16)
r = cover.add_run('MBU SmartCampus AI')
r.bold = True
r.font.name = 'Times New Roman'
r.font.size = Pt(24)
r.font.color.rgb = RGBColor(31, 78, 120)
subtitle = doc.add_paragraph()
subtitle.alignment = WD_ALIGN_PARAGRAPH.CENTER
rr = subtitle.add_run('Illustrated User Manual')
rr.font.name = 'Times New Roman'
rr.font.size = Pt(17)
rr.bold = True
doc.add_paragraph('This manual explains how authorized users navigate and operate the campus-planning application. Module visibility and actions vary by assigned role.', style='Subtitle').alignment = WD_ALIGN_PARAGRAPH.CENTER
doc.add_paragraph('\n')
add_figure(doc, 'ss_full.png', 'MBU SmartCampus AI application workspace.', 1)
doc.add_page_break()

p = doc.add_paragraph(style='Heading 1')
p.add_run('How to use this manual')
doc.add_paragraph('Follow the setup order before creating dependent records. Screens shown in this guide are representative application captures; your visible menu may differ according to your role and assigned access.')
doc.add_paragraph('For booking decisions, always verify current availability in the application before assigning or approving a room.')
doc.add_page_break()
add_markdown_text(doc)

doc.save(DOCX)
print(DOCX)
