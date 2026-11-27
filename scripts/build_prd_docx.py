"""Build the Word copy of the PRD from its Markdown source."""
from pathlib import Path
import re

from docx import Document
from docx.shared import Cm, Pt, RGBColor
from docx.oxml.ns import qn

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'PRD – Escola SP Conecta.md'
TARGET = ROOT / 'PRD – Escola SP Conecta.docx'


def add_formatted(paragraph, value):
    parts = re.split(r'(\*\*[^*]+\*\*)', value)
    for part in parts:
        if part.startswith('**') and part.endswith('**'):
            paragraph.add_run(part[2:-2]).bold = True
        elif part:
            paragraph.add_run(part)


document = Document()
section = document.sections[0]
section.top_margin = Cm(2)
section.bottom_margin = Cm(1.8)
section.left_margin = Cm(2.25)
section.right_margin = Cm(2.25)

normal = document.styles['Normal']
normal.font.name = 'Arial'
normal.font.size = Pt(10)
normal.font.color.rgb = RGBColor(20, 33, 42)
normal.paragraph_format.space_after = Pt(6)

for name, size, after in [('Title', 19, 14), ('Heading 2', 13, 7)]:
    style = document.styles[name]
    style.font.name = 'Arial'
    style.font.size = Pt(size)
    style.font.bold = True
    style.font.color.rgb = RGBColor(0, 0, 0)
    style.paragraph_format.space_before = Pt(12 if name == 'Heading 2' else 0)
    style.paragraph_format.space_after = Pt(after)
    style.paragraph_format.keep_with_next = True
    if name == 'Title' and style.element.pPr is not None:
        for border in style.element.pPr.findall(qn('w:pBdr')):
            style.element.pPr.remove(border)

for raw in SOURCE.read_text(encoding='utf-8').splitlines():
    line = raw.strip()
    if not line:
        continue
    if line.startswith('# '):
        add_formatted(document.add_paragraph(style='Title'), line[2:])
    elif line.startswith('## '):
        add_formatted(document.add_paragraph(style='Heading 2'), line[3:])
    elif line.startswith('- '):
        add_formatted(document.add_paragraph(style='List Bullet'), line[2:])
    elif re.match(r'^\d+\. ', line):
        add_formatted(document.add_paragraph(style='List Number'), re.sub(r'^\d+\. ', '', line))
    else:
        add_formatted(document.add_paragraph(), line)

document.save(TARGET)
print(TARGET)
