"""Genera una página por proyecto a partir de su README en GitHub.

Uso (desde la raíz del repositorio, con las dependencias de tools/requirements.txt):
    py tools/build_projects.py            descarga los README y genera las páginas
    py tools/build_projects.py --offline  usa solo la caché local (tools/.cache)

Fuente de verdad: los <article class="... tarjeta-proyecto"> de cada página de
materia. De ahí se leen título, miniatura, tecnologías, aporte y repositorio.

Contenido editable a mano: content/proyectos/<id>.md (nunca se sobrescribe).
    ---
    resumen: Texto para la cabecera y la meta description
    aporte: Sobrescribe "Mi aporte"
    carpeta: nombre corto de la carpeta/URL (por defecto, el id de la tarjeta)
    ocultar_secciones: [Licencia, Autores]
    usar_readme: false
    ---
    Markdown opcional que reemplaza al README.

Genera <periodo>-<materia>/<id>/index.html, agrega el botón "Ver proyecto" en
las tarjetas, actualiza enlaces del inicio y reescribe sitemap.xml.
"""
from __future__ import annotations

import argparse
import html
import json
import os
import re
import sys
import unicodedata
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import urljoin, urlsplit

try:
    import markdown
    import nh3
except ImportError:  # pragma: no cover - mensaje para quien lo ejecuta
    raise SystemExit('Faltan dependencias: py -m pip install -r tools/requirements.txt')

ROOT = Path(os.path.abspath(__file__)).parents[1]
CACHE = ROOT / 'tools' / '.cache' / 'readmes'
CONTENT = ROOT / 'content' / 'proyectos'
BASE = 'https://justinsoledispa.github.io/'
AUTHOR = 'Justin Soledispa'
LINKEDIN = 'https://www.linkedin.com/in/justin-soledispa-due%C3%B1as-391962336/'

# Secciones del README que sobran en un portafolio (se comparan sin tildes ni mayúsculas).
SECCIONES_EXCLUIDAS = [
    'instalacion', 'installation', 'setup', 'requisitos', 'prerrequisitos', 'como ejecutar',
    'getting started', 'uso local', 'ejecucion', 'arranque', 'desarrollo local',
    'variables de entorno', 'usuarios demo', 'estructura del repositorio', 'estructura del proyecto',
    'verificacion obligatoria', 'clonar el repositorio', 'contributing', 'code of conduct',
    'security vulnerabilities', 'license', 'licencia',
]
BADGE = re.compile(r'shields\.io|badge\.svg|/workflows/|badgen\.net|img\.shields', re.I)

warnings: list[str] = []


def warn(message: str) -> None:
    warnings.append(message)
    print(f'  ! {message}')


def plain(value: str) -> str:
    value = unicodedata.normalize('NFD', value)
    return ''.join(c for c in value if unicodedata.category(c) != 'Mn').lower()


def strip_tags(value: str) -> str:
    return html.unescape(re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', value))).strip()


def slugify(value: str) -> str:
    return re.sub(r'[^a-z0-9]+', '-', plain(value)).strip('-') or 'seccion'


def esc(value: str) -> str:
    return html.escape(value, quote=True)


# ---------------------------------------------------------------------------
# Lectura del sitio
# ---------------------------------------------------------------------------

def read(path: Path) -> str:
    return path.read_text(encoding='utf-8')


def write(path: Path, text: str) -> bool:
    if path.exists() and read(path) == text:
        return False
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding='utf-8', newline='')
    return True


def site_version() -> str:
    match = re.search(r'\?v=([A-Za-z0-9]+)', read(ROOT / 'index.html'))
    return match.group(1) if match else '1'


def subjects() -> list[dict]:
    """Materias en el orden de proyectos.html (cronológico)."""
    source = read(ROOT / 'proyectos.html')
    result = []
    for card in re.findall(r'<article class="tarjeta-materia"[^>]*>.*?</article>', source, re.S):
        folder = re.search(r'href="(20[^"/]+)/index\.html"', card).group(1)
        result.append({
            'folder': folder,
            'name': strip_tags(re.search(r'<h3>(.*?)</h3>', card, re.S).group(1)),
            'period': strip_tags(re.search(r'<span class="semestre">(.*?)</span>', card, re.S).group(1)),
        })
    return result


def projects_of(subject: dict) -> list[dict]:
    page = ROOT / subject['folder'] / 'index.html'
    source = read(page)
    found = []
    for match in re.finditer(r'<article id="([^"]+)"([^>]*class="[^"]*tarjeta-proyecto[^"]*"[^>]*)>(.*?)</article>', source, re.S):
        id_, body = match.group(1), match.group(3)
        img = re.search(r'<img[^>]*class="thumbnail-proyecto"[^>]*>', body)
        attr = lambda tag, name: (re.search(rf'\s{name}="([^"]*)"', tag) or [None, ''])[1] if tag else ''
        details = [(strip_tags(h), p.strip()) for h, p in re.findall(r'<div>\s*<h4>(.*?)</h4>\s*<p>(.*?)</p>\s*</div>', body, re.S)]
        repo = re.search(r'href="(https://github\.com/[^"/]+/[^"/#?]+)"', body)
        aporte = next((p for h, p in details if 'aporte' in plain(h) or 'contribucion' in plain(h)), '')
        found.append({
            'id': id_,
            'slug': front_matter(CONTENT / f'{id_}.md')[0].get('carpeta') or id_,
            'subject': subject,
            'title': strip_tags(re.search(r'<h3[^>]*>(.*?)</h3>', body, re.S).group(1)),
            'status': strip_tags((re.search(r'<span class="badge[^"]*">(.*?)</span>', body, re.S) or [None, ''])[1]),
            'status_class': (re.search(r'<span class="(badge[^"]*)">', body) or [None, 'badge'])[1],
            'image': attr(img.group(0) if img else None, 'src').removeprefix('../'),
            'image_alt': attr(img.group(0) if img else None, 'alt'),
            'image_w': attr(img.group(0) if img else None, 'width'),
            'image_h': attr(img.group(0) if img else None, 'height'),
            'details': [(h, p) for h, p in details if p != aporte],
            'aporte': aporte,
            'techs': [strip_tags(t) for t in re.findall(r'<li>(.*?)</li>', (re.search(r'<ul class="lista-tecnologias[^"]*">(.*?)</ul>', body, re.S) or [None, ''])[1], re.S)],
            'repo': repo.group(1) if repo else '',
        })
    return found


def front_matter(path: Path) -> tuple[dict, str]:
    if not path.exists():
        return {}, ''
    text = read(path)
    meta: dict = {}
    match = re.match(r'---\n(.*?)\n---\n?(.*)', text, re.S)
    if not match:
        return {}, text
    for line in match.group(1).splitlines():
        if ':' not in line:
            continue
        key, value = (part.strip() for part in line.split(':', 1))
        if value.startswith('[') and value.endswith(']'):
            meta[key] = [item.strip().strip('"\'') for item in value[1:-1].split(',') if item.strip()]
        elif value.lower() in ('true', 'false'):
            meta[key] = value.lower() == 'true'
        else:
            meta[key] = value.strip('"\'')
    return meta, match.group(2).strip()


# ---------------------------------------------------------------------------
# README: descarga, caché y limpieza
# ---------------------------------------------------------------------------

def github(url: str, raw: bool = False) -> bytes:
    headers = {'User-Agent': 'portfolio-build-script', 'Accept': 'application/vnd.github.raw' if raw else 'application/vnd.github+json'}
    if os.environ.get('GITHUB_TOKEN'):
        headers['Authorization'] = f"Bearer {os.environ['GITHUB_TOKEN']}"
    with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=20) as response:
        return response.read()


def fetch_readme(repo_url: str, offline: bool) -> tuple[str, dict] | None:
    owner, name = urlsplit(repo_url).path.strip('/').split('/')[:2]
    key = f'{owner}__{name}'
    text_path, meta_path = CACHE / f'{key}.md', CACHE / f'{key}.json'
    if not offline:
        try:
            info = json.loads(github(f'https://api.github.com/repos/{owner}/{name}'))
            readme = github(f'https://api.github.com/repos/{info["full_name"]}/readme', raw=True).decode('utf-8')
            meta = {'full_name': info['full_name'], 'branch': info['default_branch']}
            CACHE.mkdir(parents=True, exist_ok=True)
            # Se guarda con el nombre pedido y con el actual (repos renombrados).
            for cache_key in {key, info['full_name'].replace('/', '__')}:
                write(CACHE / f'{cache_key}.md', readme)
                write(CACHE / f'{cache_key}.json', json.dumps(meta, indent=2) + '\n')
        except (urllib.error.URLError, KeyError, ValueError) as error:
            warn(f'No se pudo descargar el README de {owner}/{name} ({error}); se usa la caché si existe.')
    if text_path.exists() and meta_path.exists():
        return read(text_path), json.loads(read(meta_path))
    return None


def repair_fences(lines: list[str]) -> list[str]:
    """Cierra bloques de código que el README dejó abiertos.

    Si dentro de un bloque aparece un separador '---' seguido de un título
    Markdown, el bloque se olvidó de cerrar: se cierra antes del separador."""
    out, fence = [], None
    for index, line in enumerate(lines):
        if fence and line.strip() == '---':
            following = next((l for l in lines[index + 1:] if l.strip()), '')
            if re.match(r'#{1,6}\s', following):
                out.append(fence)
                fence = None
        marker = re.match(r'\s*(`{3,}|~{3,})(.*)$', line)
        if marker:
            if fence is None:
                fence = marker.group(1)
            elif marker.group(1).startswith(fence) and not marker.group(2).strip():
                fence = None
        out.append(line)
    if fence:
        out.append(fence)
    return out


def split_sections(lines: list[str]) -> list[tuple[int, str, list[str]]]:
    """Divide en (nivel, título, líneas), ignorando '#' dentro de bloques de código."""
    sections, fence = [(0, '', [])], None
    for line in lines:
        marker = re.match(r'\s*(`{3,}|~{3,})(.*)$', line)
        if marker:
            if fence is None:
                fence = marker.group(1)
            elif marker.group(1).startswith(fence) and not marker.group(2).strip():
                fence = None
            sections[-1][2].append(line)
            continue
        heading = None if fence else re.match(r'(#{1,6})\s+(.*?)\s*#*\s*$', line)
        if heading:
            sections.append((len(heading.group(1)), heading.group(2), [line]))
        else:
            sections[-1][2].append(line)
    return sections


def clean_markdown(text: str, title: str, hidden: list[str]) -> tuple[str, list[str]]:
    removed = []
    lines = text.replace('\r\n', '\n').split('\n')
    # Cabecera decorativa: bloques <p align>, logos y badges antes del primer contenido.
    while lines and (not lines[0].strip() or BADGE.search(lines[0]) or re.match(r'\s*</?p[\s>]|\s*<a [^>]*>\s*<img', lines[0])):
        lines.pop(0)
    lines = [line for line in lines if not (BADGE.search(line) and re.fullmatch(r'\s*(\[?!\[[^\]]*\]\([^)]*\)\]?(\([^)]*\))?\s*|<a[^>]*>\s*<img[^>]*>\s*</a>\s*)+', line))]

    sections = split_sections(repair_fences(lines))
    excluded = [plain(item) for item in [*SECCIONES_EXCLUIDAS, *hidden]]
    kept, skip_level = [], None
    first_heading = True
    for level, heading, body in sections:
        name = plain(re.sub(r'^[^\w¿¡]+', '', heading))
        if skip_level is not None and level > skip_level:
            continue
        skip_level = None
        if level and first_heading and level == 1:
            first_heading = False
            kept.append((0, '', body[1:]))  # el título lo pone la página
            continue
        first_heading = first_heading and not level
        if level and (name == plain(title) or plain(title) in name and len(name) < len(plain(title)) + 12):
            kept.append((0, '', body[1:]))
            continue
        if level and any(name == item or name.startswith(item + ' ') or name.startswith(item) for item in excluded):
            removed.append(re.sub(r'^[^\w¿¡]+', '', heading).strip())
            skip_level = level
            continue
        kept.append((level, heading, body))

    levels = [level for level, _, _ in kept if level]
    shift = 3 - min(levels) if levels else 0  # la documentación vive bajo un h2 de la página
    out = []
    for level, heading, body in kept:
        if level:
            clean_title = re.sub(r'^[^\w¿¡`]+', '', heading).strip()
            out.append('#' * min(6, level + shift) + ' ' + clean_title)
            out.extend(body[1:])
        else:
            out.extend(body)
    return '\n'.join(out).strip() + '\n', removed


ALLOWED_TAGS = {
    'a', 'abbr', 'b', 'blockquote', 'br', 'code', 'dd', 'del', 'details', 'div', 'dl', 'dt', 'em',
    'h3', 'h4', 'h5', 'h6', 'hr', 'i', 'img', 'kbd', 'li', 'ol', 'p', 'pre', 'span', 'strong', 'sub',
    'summary', 'sup', 'table', 'tbody', 'td', 'tfoot', 'th', 'thead', 'tr', 'ul',
}
ALLOWED_ATTRS = {
    'a': {'href', 'title'}, 'img': {'src', 'alt', 'width', 'height', 'title'},
    'td': {'colspan', 'rowspan', 'align'}, 'th': {'colspan', 'rowspan', 'align'},
    'code': {'class'}, 'h3': {'id'}, 'h4': {'id'}, 'h5': {'id'}, 'h6': {'id'},
}


MERMAID_EDGE = re.compile(r'^([A-Za-z_]\w*)(?:\[([^\]]*)\])?\s*-->\s*(?:\|([^|]*)\|\s*)?([A-Za-z_]\w*)(?:\[([^\]]*)\])?;?$')
MERMAID_NODE = re.compile(r'^([A-Za-z_]\w*)\[([^\]]*)\];?$')


def wrap_label(label: str, width: int = 19) -> list[str]:
    lines, line = [], ''
    for word in label.split():
        if line and len(line) + 1 + len(word) > width:
            lines.append(line)
            line = word
        else:
            line = f'{line} {word}'.strip()
    return [*lines, line] if line else lines or ['']


def mermaid_svg(source: str) -> str | None:
    """Dibuja un flowchart Mermaid sencillo (nodos con [texto] y flechas -->) como SVG estático.

    Si el diagrama usa algo que este dibujo no soporta, devuelve None y se deja el bloque de código.
    """
    lines = [l.strip() for l in source.strip().splitlines() if l.strip() and not l.strip().startswith('%%')]
    head = re.match(r'^(?:flowchart|graph)\s+(LR|RL|TD|TB|BT)$', lines[0]) if lines else None
    if not head:
        return None
    horizontal = head.group(1) in ('LR', 'RL')
    labels, order, edges = {}, [], []

    def node(id_: str, label: str | None) -> None:
        if id_ not in labels:
            order.append(id_)
            labels[id_] = id_
        if label:
            labels[id_] = label.strip().strip('"')

    for line in lines[1:]:
        edge, single = MERMAID_EDGE.match(line), MERMAID_NODE.match(line)
        if edge:
            node(edge.group(1), edge.group(2))
            node(edge.group(4), edge.group(5))
            edges.append((edge.group(1), edge.group(4), (edge.group(3) or '').strip()))
        elif single:
            node(single.group(1), single.group(2))
        else:
            return None
    if not edges:
        return None

    # Capa de cada nodo = camino más largo desde un nodo inicial (el diagrama no debe tener ciclos).
    layer = {id_: 0 for id_ in order}
    for _ in range(len(order)):
        changed = False
        for a, b, _label in edges:
            if layer[b] < layer[a] + 1:
                layer[b], changed = layer[a] + 1, True
        if not changed:
            break
    else:
        return None
    columns: dict[int, list[str]] = {}
    for id_ in order:
        columns.setdefault(layer[id_], []).append(id_)
    if horizontal and len(columns) > 4:
        horizontal = False  # con más de 4 niveles, en horizontal el texto quedaría ilegible en la columna de lectura

    node_w, line_h, pad, gap_main, gap_cross = 150, 15, 12, 46, 18
    wrapped = {id_: wrap_label(labels[id_]) for id_ in order}
    height = {id_: len(wrapped[id_]) * line_h + pad * 2 for id_ in order}
    span = {c: sum(height[i] for i in ids) + gap_cross * (len(ids) - 1) for c, ids in columns.items()}
    cross_total = max(span.values()) if horizontal else 0
    box = {}
    for c, ids in sorted(columns.items()):
        if horizontal:
            y = (cross_total - span[c]) / 2
            for id_ in ids:
                box[id_] = (c * (node_w + gap_main), y, node_w, height[id_])
                y += height[id_] + gap_cross
        else:
            row_h = max(height[i] for i in ids)
            x = 0
            for id_ in ids:
                box[id_] = (x, 0, node_w, row_h)
                x += node_w + gap_cross
    if not horizontal:  # filas centradas y apiladas
        widths = {c: len(ids) * node_w + gap_cross * (len(ids) - 1) for c, ids in columns.items()}
        total_w, y = max(widths.values()), 0
        for c, ids in sorted(columns.items()):
            row_h = max(height[i] for i in ids)
            offset = (total_w - widths[c]) / 2
            for id_ in ids:
                x, _y, w, _h = box[id_]
                box[id_] = (x + offset, y, w, row_h)
            y += row_h + gap_main
    width = max(x + w for x, y, w, h in box.values())
    total_h = max(y + h for x, y, w, h in box.values())
    sources = {a for a, _b, _l in edges}

    parts = []
    for a, b, label in edges:
        ax, ay, aw, ah = box[a]
        bx, by, bw, bh = box[b]
        if horizontal:
            x1, y1, x2, y2 = ax + aw, ay + ah / 2, bx - 6, by + bh / 2
            mid = (x1 + x2) / 2
            d = f'M{x1:.0f} {y1:.0f} C{mid:.0f} {y1:.0f} {mid:.0f} {y2:.0f} {x2:.0f} {y2:.0f}'
        else:
            x1, y1, x2, y2 = ax + aw / 2, ay + ah, bx + bw / 2, by - 6
            mid = (y1 + y2) / 2
            d = f'M{x1:.0f} {y1:.0f} C{x1:.0f} {mid:.0f} {x2:.0f} {mid:.0f} {x2:.0f} {y2:.0f}'
        parts.append(f'<path class="diagrama-flecha" d="{d}" marker-end="url(#diagrama-punta)"/>')
        if label:
            parts.append(f'<text class="diagrama-etiqueta" x="{(x1 + x2) / 2:.0f}" y="{(y1 + y2) / 2 - 6:.0f}" text-anchor="middle">{esc(label)}</text>')
    for id_ in order:
        x, y, w, h = box[id_]
        kind = 'diagrama-nodo diagrama-nodo-final' if id_ not in sources else 'diagrama-nodo'
        text_y = y + h / 2 - (len(wrapped[id_]) - 1) * line_h / 2 + 4
        spans = ''.join(f'<tspan x="{x + w / 2:.0f}" y="{text_y + i * line_h:.0f}">{esc(t)}</tspan>' for i, t in enumerate(wrapped[id_]))
        parts.append(f'<g class="{kind}"><rect x="{x:.0f}" y="{y:.0f}" width="{w}" height="{h:.0f}"/><text text-anchor="middle">{spans}</text></g>')

    description = '; '.join(f'{labels[a]} → {labels[b]}' + (f' ({label})' if label else '') for a, b, label in edges)
    w_box, h_box = width + 2, total_h + 2
    return (f'<figure class="readme-diagrama" style="--diagrama-ancho: {w_box:.0f}px">'
            f'<svg viewBox="-1 -1 {w_box:.0f} {h_box:.0f}" role="img" aria-labelledby="diagrama-titulo diagrama-desc">'
            f'<title id="diagrama-titulo">Diagrama de flujo</title><desc id="diagrama-desc">{esc(description)}</desc>'
            '<defs><marker id="diagrama-punta" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse">'
            '<path d="M0 0 L8 4 L0 8 z"/></marker></defs>'
            + ''.join(parts) +
            '</svg><figcaption>Diagrama generado a partir del bloque Mermaid del README.</figcaption></figure>')


SIZE_CACHE = Path(__file__).resolve().parent / '.cache' / 'image-sizes.json'
_sizes: dict | None = None


def parse_image_size(data: bytes) -> tuple[int, int] | None:
    """Ancho y alto leídos de la cabecera de un PNG, JPEG, GIF o WebP."""
    import struct
    if data[:8] == b'\x89PNG\r\n\x1a\n' and len(data) >= 24:
        return struct.unpack('>II', data[16:24])
    if data[:6] in (b'GIF87a', b'GIF89a'):
        return struct.unpack('<HH', data[6:10])
    if data[:4] == b'RIFF' and data[8:12] == b'WEBP':
        kind = data[12:16]
        if kind == b'VP8 ':
            w, h = struct.unpack('<HH', data[26:30]); return w & 0x3FFF, h & 0x3FFF
        if kind == b'VP8L':
            b = data[21:25]; return 1 + (((b[1] & 0x3F) << 8) | b[0]), 1 + (((b[3] & 0xF) << 10) | (b[2] << 2) | ((b[1] & 0xC0) >> 6))
        if kind == b'VP8X':
            return 1 + int.from_bytes(data[24:27], 'little'), 1 + int.from_bytes(data[27:30], 'little')
    if data[:2] == b'\xff\xd8':
        i = 2
        while i + 9 < len(data):
            if data[i] != 0xFF:
                i += 1; continue
            marker = data[i + 1]
            if marker in (0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF):
                h, w = struct.unpack('>HH', data[i + 5:i + 9]); return w, h
            i += 2 + struct.unpack('>H', data[i + 2:i + 4])[0]
    return None


def image_size(url: str) -> tuple[int, int] | None:
    """Tamaño de una imagen remota, guardado en caché para no descargarla en cada ejecución."""
    global _sizes
    if _sizes is None:
        _sizes = json.loads(SIZE_CACHE.read_text(encoding='utf-8')) if SIZE_CACHE.exists() else {}
    if url in _sizes:
        return tuple(_sizes[url]) if _sizes[url] else None
    if ARGS.offline or not url.startswith('https://'):
        return None
    size = None
    for limit in (65535, 1048575):  # algunos JPEG guardan metadatos largos antes del tamaño
        try:
            request = urllib.request.Request(url, headers={'Range': f'bytes=0-{limit}', 'User-Agent': 'portfolio-build'})
            with urllib.request.urlopen(request, timeout=20) as response:
                size = parse_image_size(response.read(limit + 1))
        except OSError:
            break
        if size:
            break
    _sizes[url] = list(size) if size else None
    SIZE_CACHE.parent.mkdir(parents=True, exist_ok=True)
    SIZE_CACHE.write_text(json.dumps(_sizes, indent=1, sort_keys=True), encoding='utf-8')
    return size


def table_to_gallery(table: str) -> str | None:
    """Una tabla de README que solo ordena capturas pasa a ser una galería de figuras con leyenda.

    Filas de imágenes y filas de texto se aceptan; el texto describe las capturas de la fila anterior.
    Cualquier otra forma de tabla se deja como estaba.
    """
    cell = r'<(t[hd])[^>]*>(.*?)</\1>'
    headers = [strip_tags(c).strip() for _t, c in re.findall(cell, (re.search(r'<thead>(.*?)</thead>', table, re.S) or [None, ''])[1], re.S)]
    rows = [[c.strip() for _t, c in re.findall(cell, row, re.S)] for row in re.findall(r'<tr>(.*?)</tr>', (re.search(r'<tbody>(.*?)</tbody>', table, re.S) or [None, ''])[1], re.S)]
    only_image = lambda c: re.fullmatch(r'(?:<a [^>]*>)?\s*<img [^>]*>\s*(?:</a>)?', c) is not None
    if not rows or not any(all(only_image(c) for c in r if c) and any(r) for r in rows):
        return None
    figures, last_row = [], []
    for r_index, row in enumerate(rows):
        if any('<img' in c for c in row):
            if not all(only_image(c) or not c for c in row):
                return None
            last_row = []
            for col, c in enumerate(row):
                if not c:
                    continue
                alt = html.unescape((re.search(r'alt="([^"]*)"', c) or [None, ''])[1])
                title = headers[col] if col < len(headers) and headers[col] and not any(f['col'] == col for f in figures) else alt
                figure = {'col': col, 'img': re.sub(r'</?a[^>]*>', '', c), 'title': title, 'text': ''}
                figures.append(figure)
                last_row.append(figure)
        else:
            if not last_row:
                return None
            for col, c in enumerate(row):
                target = next((f for f in last_row if f['col'] == col), None)
                if c and target:
                    target['text'] = c
                elif c:
                    return None
    out = []
    for f in figures:
        caption = (f'<strong>{esc(f["title"])}</strong>' if f['title'] else '') + (f' {f["text"]}' if f['text'] else '')
        out.append(f'<figure>{f["img"]}' + (f'<figcaption>{caption.strip()}</figcaption>' if caption else '') + '</figure>')
    return f'<div class="readme-galeria{" readme-galeria-unica" if len(out) == 1 else ""}">' + ''.join(out) + '</div>'


def render_readme(text: str, meta: dict) -> tuple[str, list[tuple[str, str]]]:
    body = markdown.markdown(text, extensions=['tables', 'fenced_code', 'sane_lists'], output_format='html')
    body = re.sub(r'<h([12])\b', r'<h3', body)
    body = re.sub(r'</h([12])>', r'</h3>', body)
    raw_base = f"https://raw.githubusercontent.com/{meta['full_name']}/{meta['branch']}/"
    blob_base = f"https://github.com/{meta['full_name']}/blob/{meta['branch']}/"

    def absolute(match: re.Match) -> str:
        attr, quote, url = match.group(1), match.group(2), html.unescape(match.group(3))
        if re.match(r'[a-z][a-z0-9+.-]*:|//|#', url, re.I):
            return match.group(0)
        base = raw_base if attr == 'src' else blob_base
        return f'{attr}={quote}{esc(urljoin(base, url.lstrip("./") if url.startswith("./") else url))}{quote}'

    body = re.sub(r'\b(src|href)=(["\'])(.*?)\2', absolute, body)
    body = nh3.clean(body, tags=ALLOWED_TAGS, attributes=ALLOWED_ATTRS, link_rel=None,
                     url_schemes={'http', 'https', 'mailto'})

    def diagram(match: re.Match) -> str:
        # El SVG se arma después de limpiar el HTML: sus textos salen escapados con esc().
        return mermaid_svg(html.unescape(match.group(1))) or match.group(0)

    body = re.sub(r'<pre><code class="language-mermaid">(.*?)</code></pre>', diagram, body, flags=re.S)

    toc, used = [], {'inicio', 'resumen', 'documentacion', 'contenido'}

    def heading_id(match: re.Match) -> str:
        level, inner = match.group(1), match.group(2)
        base = 'doc-' + slugify(strip_tags(inner))
        id_, n = base, 2
        while id_ in used:
            id_, n = f'{base}-{n}', n + 1
        used.add(id_)
        if level == '3' and len(strip_tags(inner)) <= 60:  # un párrafo usado como título no entra al índice
            toc.append((id_, strip_tags(inner)))
        return f'<h{level} id="{id_}">{inner}</h{level}>'

    body = re.sub(r'<h([3-6])(?: id="[^"]*")?>(.*?)</h\1>', heading_id, body, flags=re.S)
    body = re.sub(r'<a href="(https?://[^"]+)"', r'<a href="\1" target="_blank" rel="noopener noreferrer"', body)

    def image(match: re.Match) -> str:
        tag = re.sub(r'\s(width|height)="(?!\d+")[^"]*"', '', match.group(0))
        src = html.unescape((re.search(r'src="([^"]*)"', tag) or [None, ''])[1])
        size = image_size(src) if 'width=' not in tag else None
        if size:  # con ancho y alto el navegador reserva el espacio y la página no salta al cargar
            tag = tag[:-1].rstrip('/ ') + f' width="{size[0]}" height="{size[1]}">'
        return tag[:-1].rstrip('/ ') + ' loading="lazy" decoding="async">'

    body = re.sub(r'<img\b[^>]*>', image, body)
    body = re.sub(r'<table>', '<div class="readme-tabla"><table>', body).replace('</table>', '</table></div>')
    body = re.sub(r'<div class="readme-tabla"><table>.*?</table></div>', lambda m: table_to_gallery(m.group(0)) or m.group(0), body, flags=re.S)
    return body, toc


# ---------------------------------------------------------------------------
# Plantilla
# ---------------------------------------------------------------------------

NAV = '''  <nav class="navbar" aria-label="Navegación principal">
    <a class="navbar-logo" href="../../index.html">Justin Soledispa</a>
    <button class="navbar-toggle" type="button" aria-controls="navbar-menu" aria-expanded="false" aria-label="Abrir menú de navegación"><span class="navbar-toggle-icon" aria-hidden="true"></span></button>
    <div class="navbar-links" id="navbar-menu">
      <a href="../../index.html">Inicio</a><a class="activo" href="../../proyectos.html" aria-current="page">Proyectos</a><a href="../../logros.html">Logros</a><a href="../../index.html#contacto">Contacto</a>
      <a href="https://github.com/justinsoledispa" target="_blank" rel="noopener noreferrer">GitHub</a><a href="''' + LINKEDIN + '''" target="_blank" rel="noopener noreferrer">LinkedIn</a>
    </div>
  </nav>'''


def tech_key(name: str) -> str:
    """'PostgreSQL 16' y 'PostgreSQL' cuentan como la misma tecnología."""
    return re.sub(r'\s+\d[\w.]*$', '', name.strip()).lower()


def context_nav(project: dict, all_projects: list[dict]) -> str:
    """Bloque final: materia, proyectos hermanos, proyectos con tecnologías en común y repositorio."""
    subject = project['subject']
    link = lambda other: f"../../{other['subject']['folder']}/{other['slug']}/index.html"
    groups = [f'''<div class="contexto-grupo"><h3>Materia</h3><a class="contexto-enlace" href="../index.html#{esc(project['id'])}">← {esc(subject['name'])}</a><p>Periodo {esc(subject['period'])}: conceptos, tecnologías y el resto de su archivo.</p></div>''']
    siblings = [o for o in all_projects if o['subject'] is subject and o is not project]
    if siblings:
        items = ''.join(f'<li><a class="contexto-enlace" href="{link(o)}">{esc(o["title"])}</a></li>' for o in siblings)
        groups.append(f'<div class="contexto-grupo"><h3>Misma materia</h3><ul>{items}</ul></div>')
    own = {tech_key(t): t for t in project['techs']}
    related = []
    for other in all_projects:
        if other is project or other['subject'] is subject:
            continue
        shared = [own[k] for k in dict.fromkeys(tech_key(t) for t in other['techs']) if k in own]
        if shared:
            related.append((len(shared), other, shared))
    related.sort(key=lambda r: -r[0])
    if related:
        items = ''.join(f'<li><a class="contexto-enlace" href="{link(o)}">{esc(o["title"])}</a><span>{esc(", ".join(shared))}</span></li>'
                        for _n, o, shared in related[:3])
        groups.append(f'<div class="contexto-grupo"><h3>Comparten tecnología</h3><ul>{items}</ul></div>')
    if project['repo']:
        repo_name = urlsplit(project['repo']).path.strip('/')
        code = (f'<a class="contexto-enlace contexto-externo" href="{esc(project["repo"])}" target="_blank" rel="noopener noreferrer">'
                f'Repositorio en GitHub ↗<span class="visually-hidden"> (se abre en otra pestaña)</span></a><p>{esc(repo_name)}</p>')
    else:
        code = '<p>El repositorio del curso es privado y no se publica.</p>'
    groups.append(f'<div class="contexto-grupo"><h3>Código</h3>{code}</div>')
    return ('<section class="seccion-info seccion-amplia proyecto-contexto" aria-labelledby="titulo-contexto">\n'
            '      <div class="encabezado-seccion"><span class="etiqueta-seccion" data-num="04">CONTINUAR</span><h2 id="titulo-contexto">Seguir explorando</h2></div>\n'
            '      <div class="contexto-grid">\n        ' + '\n        '.join(groups) + '\n      </div>\n    </section>')


def page(project: dict, previous: dict | None, following: dict | None, version: str, all_projects: list[dict]) -> str:
    subject = project['subject']
    folder = subject['folder']
    meta, override = front_matter(CONTENT / f"{project['id']}.md")
    summary = meta.get('resumen') or strip_tags(next((p for h, p in project['details'] if 'solucion' in plain(h)), project['details'][0][1] if project['details'] else project['title']))
    aporte = meta.get('aporte') or project['aporte']
    url = f"{BASE}{folder}/{project['slug']}/"
    image_url = BASE + project['image'] if project['image'] else BASE + 'img/og-cover.jpg'

    readme_html, toc, source_note, removed = '', [], '', []
    if override:
        readme_html, toc = render_readme(clean_markdown(override, project['title'], meta.get('ocultar_secciones', []))[0], {'full_name': 'justinsoledispa/justinsoledispa.github.io', 'branch': 'main'})
        source_note = 'Documentación redactada para este portafolio'
        if project['repo']:
            repo_name = urlsplit(project['repo']).path.strip('/')
            source_note += f' a partir del código de <a href="{esc(project["repo"])}" target="_blank" rel="noopener noreferrer">{esc(repo_name)}</a>'
        source_note += '.'
        if meta.get('fuente'):
            source_note = esc(meta['fuente'])
    elif project['repo'] and meta.get('usar_readme', True):
        fetched = fetch_readme(project['repo'], ARGS.offline)
        if fetched:
            text, repo_meta = fetched
            cleaned, removed = clean_markdown(text, project['title'], meta.get('ocultar_secciones', []))
            readme_html, toc = render_readme(cleaned, repo_meta)
            repo_url = f"https://github.com/{repo_meta['full_name']}"
            source_note = f'Basado en el README de <a href="{esc(repo_url)}" target="_blank" rel="noopener noreferrer">{esc(repo_meta["full_name"])}</a>.'
            if repo_url.lower() != project['repo'].lower():
                RENAMES[project['repo']] = repo_url
                project['repo'] = repo_url
        else:
            warn(f"{project['title']}: sin README disponible; la página usa solo el contenido de la tarjeta.")
    REPORT.append((project['title'], removed, bool(readme_html)))

    # Solo hojas comunes: los CSS de cada materia ajustan su propia página y
    # harían que los proyectos se vean distintos según la materia.
    css = [f'<link rel="stylesheet" href="../../style.css?v={version}">']
    css += [f'<link rel="stylesheet" href="../../css/{name}?v={version}">' for name in ('18-spatial.css', '07-tecnologias.css', '19-motion.css', '21-enhancements.css', '22-proyecto.css')]

    ld = {
        '@context': 'https://schema.org', '@type': 'SoftwareSourceCode', 'name': project['title'], 'description': summary,
        'url': url, 'image': image_url, 'programmingLanguage': project['techs'],
        'author': {'@type': 'Person', 'name': AUTHOR, 'url': BASE},
        'isPartOf': {'@type': 'Course', 'name': subject['name'], 'provider': {'@type': 'CollegeOrUniversity', 'name': 'Universidad de Especialidades Espíritu Santo (UEES)'}},
    }
    if project['repo']:
        ld['codeRepository'] = project['repo']

    details = '\n'.join(
        f'          <article class="concepto-card"><strong class="concepto-nombre">{esc(h)}</strong><p class="concepto-desc">{p}</p></article>'
        for h, p in project['details'])
    techs = ''.join(f'<li><a href="../../proyectos.html?tech={esc(urllib_quote(t))}#por-tecnologia">{esc(t)}</a></li>' for t in project['techs'])
    toc_html = ''
    if len(toc) >= 4:
        toc_html = '<nav class="readme-indice" aria-label="Contenido de la documentación"><p>En esta página</p><ol>' + ''.join(f'<li><a href="#{i}">{esc(t)}</a></li>' for i, t in toc) + '</ol></nav>'
    pager = []
    for kind, other, label in (('prev', previous, '← Proyecto anterior'), ('next', following, 'Siguiente proyecto →')):
        if other:
            href = f"../../{other['subject']['folder']}/{other['slug']}/index.html"
            pager.append(f'<a class="pager-{kind}" href="{href}" rel="{kind}"><span>{label}</span><strong>{esc(other["title"])}</strong></a>')
    repo_button = f'<a class="boton-secundario" href="{esc(project["repo"])}" target="_blank" rel="noopener noreferrer">Repositorio ↗</a>' if project['repo'] else ''
    image_html = (f'<figure class="proyecto-portada"><img class="thumbnail-proyecto" src="../../{esc(project["image"])}" alt="{esc(project["image_alt"])}"'
                  + (f' width="{project["image_w"]}" height="{project["image_h"]}"' if project['image_w'] else '') + '></figure>') if project['image'] else ''
    docs = ''
    if readme_html:
        docs = f'''
    <section id="documentacion" class="seccion-info seccion-amplia" aria-labelledby="titulo-documentacion">
      <div class="encabezado-seccion"><span class="etiqueta-seccion" data-num="03">DOCUMENTACIÓN</span><h2 id="titulo-documentacion">Documentación del proyecto</h2><p class="readme-fuente">{source_note}</p></div>
      <div class="readme-layout">
        {toc_html}
        <article class="readme">
{readme_html}
        </article>
      </div>
    </section>
'''

    title = f"{project['title']} | {AUTHOR}"
    return f'''<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="description" content="{esc(summary)}">
  <title>{esc(title)}</title>
  <link rel="canonical" href="{url}">
  <meta name="theme-color" content="#101018">
  <meta property="og:type" content="article">
  <meta property="og:site_name" content="Portafolio académico | {AUTHOR}">
  <meta property="og:locale" content="es_EC">
  <meta property="og:title" content="{esc(title)}">
  <meta property="og:description" content="{esc(summary)}">
  <meta property="og:url" content="{url}">
  <meta property="og:image" content="{image_url}">
  <meta property="og:image:alt" content="{esc(project['image_alt'] or project['title'])}">
  <script type="application/ld+json">
  {json.dumps(ld, ensure_ascii=False)}
  </script>

  {(chr(10) + '  ').join(css)}
  <link rel="icon" type="image/png" sizes="48x48" href="/favicon.png">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
  <script src="../../js/page-transitions.js?v={version}"></script>
</head>
<body class="pagina-materia pagina-proyecto" data-subject="{esc(subject['name'])}">
  <!-- Generado por tools/build_projects.py: edita content/proyectos/{project['id']}.md, no este archivo. -->
{NAV}

  <header id="inicio" class="hero hero-materia hero-proyecto">
    <div class="hero-layout">
      <div class="hero-contenido">
        <span class="hero-etiqueta" data-num="00">PROYECTO · {esc(subject['period'])}</span>
        <h1>{esc(project['title'])}</h1>
        <p class="hero-subtitulo"><a href="../index.html">{esc(subject['name'])}</a>{f' <span class="{esc(project["status_class"])} proyecto-estado">{esc(project["status"])}</span>' if project['status'] else ''}</p>
        <p class="hero-descripcion">{esc(summary)}</p>
        <div class="hero-acciones">{'<a class="boton-ver-proyectos" href="#documentacion">Ver documentación</a>' if readme_html else '<a class="boton-ver-proyectos" href="#resumen">Ver resumen</a>'}{repo_button}</div>
      </div>
      {image_html}
    </div>
  </header>

  <main>
    <section id="resumen" class="seccion-info seccion-amplia" aria-labelledby="titulo-resumen">
      <div class="encabezado-seccion"><span class="etiqueta-seccion" data-num="01">RESUMEN</span><h2 id="titulo-resumen">El proyecto en breve</h2></div>
      {f'<div class="aporte-proyecto aporte-destacado"><strong>Mi aporte:</strong> {aporte}</div>' if aporte else ''}
      <div class="grid-conceptos proyecto-resumen">
{details}
      </div>
    </section>

    <section id="tecnologias" class="seccion-info seccion-amplia" aria-labelledby="titulo-tecnologias">
      <div class="encabezado-seccion"><span class="etiqueta-seccion" data-num="02">TECNOLOGÍAS</span><h2 id="titulo-tecnologias">Stack</h2><p>Toca una tecnología para ver otros proyectos que la usan.</p></div>
      <ul class="proyecto-techs">{techs}</ul>
    </section>
{docs}
    {context_nav(project, all_projects)}

    <nav class="materia-pager seccion-amplia" aria-label="Recorrido por todos los proyectos">
      {(chr(10) + '      ').join(pager)}
    </nav>
  </main>

  <footer>
    <p>© 2026 {AUTHOR}.</p>
  </footer>
  <script src="../../script.js"></script>
  <script type="module" src="../../js/spatial.js?v={version}"></script>
  <script type="module" src="../../js/enhancements.js?v={version}"></script>
</body>
</html>
'''


def urllib_quote(value: str) -> str:
    from urllib.parse import quote
    return quote(value, safe='')


# ---------------------------------------------------------------------------
# Integración con el resto del sitio
# ---------------------------------------------------------------------------

def link_cards(subject: dict, projects: list[dict]) -> None:
    """Agrega 'Ver proyecto →' y data-project-url en las tarjetas de la materia."""
    path = ROOT / subject['folder'] / 'index.html'
    source = original = read(path)
    for project in projects:
        id_, slug = project['id'], project['slug']
        pattern = re.compile(rf'(<article id="{re.escape(id_)}")([^>]*>)(.*?)(</article>)', re.S)
        match = pattern.search(source)
        head, attrs, body, end = match.groups()
        if 'data-project-url=' not in attrs:
            attrs = f' data-project-url="{slug}/index.html"' + attrs
        if 'boton-proyecto-pagina' not in body:
            button = f'<a class="boton-ver-proyectos boton-proyecto-pagina" href="{slug}/index.html">Ver proyecto</a>'
            repo = re.search(r'\s*<a\s+class="boton-ver-proyectos"\s+href="https://github\.com[^>]*>.*?</a>', body, re.S)
            if repo:
                repo_html = re.sub(r'>\s+|\s+</a>', lambda m: '>' if m.group(0).startswith('>') else '</a>', ' '.join(repo.group(0).split())).replace('class="boton-ver-proyectos"', 'class="boton-secundario"', 1)
                body = body[:repo.start()] + f'\n          <div class="proyecto-acciones">\n            {button}\n            {repo_html}\n          </div>\n        ' + body[repo.end():].lstrip()
            else:
                body = body.rstrip() + f'\n          <div class="proyecto-acciones">\n            {button}\n          </div>\n        '
        source = source[:match.start()] + head + attrs + body + end + source[match.end():]
    if write(path, apply_renames(source)) or source != original:
        print(f'  tarjetas: {subject["folder"]}/index.html')


def apply_renames(source: str) -> str:
    for old, new in RENAMES.items():
        source = source.replace(f'href="{old}"', f'href="{new}"')
    return source


def update_site_links(all_projects: list[dict]) -> None:
    """Enlaces del inicio y de proyectos.html: materia/#id -> materia/id/."""
    for name in ('index.html', 'proyectos.html', 'logros.html'):
        path = ROOT / name
        source = read(path)
        for project in all_projects:
            folder, id_ = project['subject']['folder'], project['id']
            source = source.replace(f'href="{folder}/index.html#{id_}"', f'href="{folder}/{project["slug"]}/index.html"')
        if write(path, apply_renames(source)):
            print(f'  enlaces: {name}')


def write_sitemap(all_projects: list[dict], subject_list: list[dict]) -> None:
    urls = [BASE, BASE + 'proyectos.html', BASE + 'logros.html']
    for subject in subject_list:
        urls.append(f"{BASE}{subject['folder']}/")
        urls += [f"{BASE}{subject['folder']}/{p['slug']}/" for p in all_projects if p['subject'] is subject]
    xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
    xml += ''.join(f'  <url><loc>{u}</loc></url>\n' for u in urls) + '</urlset>\n'
    if write(ROOT / 'sitemap.xml', xml):
        print('  sitemap.xml')


RENAMES: dict[str, str] = {}
REPORT: list[tuple[str, list[str], bool]] = []


def main() -> None:
    version = site_version()
    subject_list = subjects()
    all_projects = [project for subject in subject_list for project in projects_of(subject)]
    print(f'{len(all_projects)} proyectos en {len(subject_list)} materias.')
    generated = []
    for index, project in enumerate(all_projects):
        previous = all_projects[index - 1] if index else None
        following = all_projects[index + 1] if index + 1 < len(all_projects) else None
        out = ROOT / project['subject']['folder'] / project['slug'] / 'index.html'
        content = page(project, previous, following, version, all_projects)
        state = 'actualizada' if write(out, content) else 'sin cambios'
        generated.append(out)
        print(f"  {out.relative_to(ROOT).as_posix()} ({state})")
    for subject in subject_list:
        link_cards(subject, [p for p in all_projects if p['subject'] is subject])
    update_site_links(all_projects)
    write_sitemap(all_projects, subject_list)

    print('\nResumen')
    for title, removed, has_readme in REPORT:
        origin = 'README' if has_readme else 'solo tarjeta'
        print(f"  - {title}: {origin}" + (f"; secciones quitadas: {', '.join(removed)}" if removed else ''))
    for old, new in RENAMES.items():
        print(f'  Repositorio renombrado: {old} -> {new}')
    if warnings:
        print(f'\n{len(warnings)} aviso(s); revisa los mensajes con "!".')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('--offline', action='store_true', help='usar solo la caché de README (sin red)')
    ARGS = parser.parse_args()
    sys.stdout.reconfigure(encoding='utf-8')
    main()
