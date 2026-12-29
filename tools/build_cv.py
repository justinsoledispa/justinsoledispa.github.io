"""Genera cv-justin-soledispa.pdf a partir de content/cv.yml.

Uso:  python tools/build_cv.py [--salida ruta.pdf]
Requiere: pip install -r tools/requirements.txt   (reportlab, pyyaml)

Usa Segoe UI y Consolas si están instaladas (Windows); si no, Helvetica y Courier,
que vienen con cualquier lector de PDF. El texto queda seleccionable para los ATS.
"""
from __future__ import annotations

import argparse
from html import escape
from pathlib import Path

import yaml
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (HRFlowable, KeepTogether, Paragraph, SimpleDocTemplate,
                                Spacer, Table, TableStyle)

ROOT = Path(__file__).resolve().parent.parent
CONTENT = ROOT / 'content' / 'cv.yml'
OUTPUT = ROOT / 'cv-justin-soledispa.pdf'

VIOLET = colors.HexColor('#6d28d9')
INK = colors.HexColor('#1f2430')
MUTED = colors.HexColor('#5b6170')
RULE = colors.HexColor('#d9dbe3')


def register_fonts() -> tuple[str, str, str, str]:
    """Devuelve (normal, negrita, cursiva, mono)."""
    windows = Path('C:/Windows/Fonts')
    faces = {'CV': 'segoeui.ttf', 'CV-Bold': 'segoeuib.ttf', 'CV-Italic': 'segoeuii.ttf',
             'CV-Mono': 'consola.ttf'}
    if all((windows / f).exists() for f in faces.values()):
        for name, file in faces.items():
            pdfmetrics.registerFont(TTFont(name, str(windows / file)))
        pdfmetrics.registerFontFamily('CV', normal='CV', bold='CV-Bold', italic='CV-Italic',
                                      boldItalic='CV-Bold')
        return 'CV', 'CV-Bold', 'CV-Italic', 'CV-Mono'
    return 'Helvetica', 'Helvetica-Bold', 'Helvetica-Oblique', 'Courier'


def build(data: dict, output: Path) -> int:
    regular, bold, italic, mono = register_fonts()
    def style(name: str, **kw) -> ParagraphStyle:
        base = dict(fontName=regular, fontSize=9.2, leading=12.2, textColor=INK)
        return ParagraphStyle(name, **{**base, **kw})
    s = {
        'name': style('name', fontName=bold, fontSize=21, leading=25, alignment=TA_CENTER),
        'title': style('title', fontName=bold, fontSize=11, leading=14, alignment=TA_CENTER,
                       textColor=VIOLET),
        'contact': style('contact', fontSize=8.8, alignment=TA_CENTER, textColor=MUTED),
        'h2': style('h2', fontName=bold, fontSize=11.5, leading=14, textColor=VIOLET,
                    spaceBefore=7, spaceAfter=1),
        'body': style('body'),
        'muted': style('muted', textColor=MUTED),
        'strong': style('strong', fontName=bold),
        'right': style('right', fontName=mono, fontSize=8.2, leading=11, alignment=TA_RIGHT,
                       textColor=MUTED),
        'tech': style('tech', fontName=mono, fontSize=7.8, leading=10.5, textColor=VIOLET),
        'bullet': style('bullet', leftIndent=9, bulletIndent=0, spaceAfter=1.5),
        'label': style('label', fontName=bold),
    }
    link = lambda text, url: f'<a href="{escape(url)}">{escape(text)}</a>'
    width = A4[0] - 32 * mm

    def heading(text: str) -> list:
        return [Paragraph(text.upper(), s['h2']),
                HRFlowable(width='100%', thickness=0.6, color=RULE, spaceBefore=0, spaceAfter=4)]

    def table(rows: list, widths: list, gap: float = 3) -> Table:
        t = Table(rows, colWidths=widths, hAlign='LEFT')
        t.setStyle(TableStyle([('VALIGN', (0, 0), (-1, -1), 'TOP'),
                               ('LEFTPADDING', (0, 0), (-1, -1), 0),
                               ('RIGHTPADDING', (0, 0), (-1, -1), 0),
                               ('TOPPADDING', (0, 0), (-1, -1), 0),
                               ('BOTTOMPADDING', (0, 0), (-1, -1), gap)]))
        return t

    story: list = [
        Paragraph(escape(data['nombre']), s['name']),
        Paragraph(escape(data['titulo']), s['title']),
        Spacer(1, 2),
        Paragraph('  ·  '.join(link(c['texto'], c['url']) for c in data['contacto']), s['contact']),
        HRFlowable(width='100%', thickness=1.1, color=VIOLET, spaceBefore=5, spaceAfter=6),
        Paragraph(escape(' '.join(data['perfil'].split())), s['body']),
    ]

    story += heading('Educación')
    story.append(table([[
        [Paragraph(escape(e['institucion']), s['strong']), Paragraph(escape(e['programa']), s['muted'])],
        Paragraph(f"{escape(e['fechas'])}<br/><font color='{VIOLET.hexval().replace('0x', '#')}'>"
                  f"{escape(e['nota'])}</font>", s['right']),
    ] for e in data['educacion']], [width - 34 * mm, 34 * mm]))

    story += heading('Proyectos')
    for p in data['proyectos']:
        story.append(KeepTogether([
            Paragraph(f"<b>{link(p['nombre'], p['url'])}</b>"
                      f"<font color='#5b6170'>  ·  {escape(p['contexto'])}</font>", s['body']),
            Paragraph(escape(' '.join(p['descripcion'].split())), s['body']),
            Paragraph(f"<b>Mi aporte:</b> {escape(' '.join(p['aporte'].split()))}", s['body']),
            Paragraph(escape(p['tecnologias']), s['tech']),
            Spacer(1, 4),
        ]))

    story += heading('Reconocimientos y formación')
    for r in data['reconocimientos']:
        text = escape(' '.join(r['texto'].split()))
        if r.get('url'):
            text = f'<a href="{escape(r["url"])}">{text}</a>'
        story.append(Paragraph(text, s['bullet'], bulletText='•'))

    story += heading('Habilidades e idiomas')
    skills = [[Paragraph(escape(k), s['label']), Paragraph(escape(v), s['body'])]
              for k, v in data['habilidades'].items()]
    skills.append([Paragraph('Materias', s['label']),
                   Paragraph(escape(' · '.join(data['materias'])), s['body'])])
    story.append(table(skills, [27 * mm, width - 27 * mm], gap=2))

    pages = []

    def footer(canvas, doc):
        pages.append(doc.page)
        canvas.saveState()
        canvas.setFont(regular, 7.5)
        canvas.setFillColor(MUTED)
        canvas.drawRightString(A4[0] - 16 * mm, 10 * mm, 'justinsoledispa.github.io')
        canvas.restoreState()

    doc = SimpleDocTemplate(str(output), pagesize=A4, leftMargin=16 * mm, rightMargin=16 * mm,
                            topMargin=13 * mm, bottomMargin=15 * mm,
                            title=f"CV - {data['nombre']}", author=data['nombre'],
                            subject=data['titulo'], creator='tools/build_cv.py')
    doc.build(story, onFirstPage=footer, onLaterPages=footer)
    return len(pages)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('--salida', type=Path, default=OUTPUT)
    args = parser.parse_args()
    data = yaml.safe_load(CONTENT.read_text(encoding='utf-8'))
    pages = build(data, args.salida)
    print(f'{args.salida.name}: {pages} página(s)')
    if pages > 1:
        raise SystemExit('El CV debe caber en una página: recorta content/cv.yml.')


if __name__ == '__main__':
    main()
