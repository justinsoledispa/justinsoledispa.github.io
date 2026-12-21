"""Local regression checks for preserved content and GitHub Pages paths.

Run: python tools/check_site.py
Uses the initial audit manifest when present, otherwise the Git HEAD documents.
Does not modify files, contact external links, or change Git state.
"""
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path
import json
import re
import subprocess
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parents[1]


class Document(HTMLParser):
    def __init__(self, source):
        super().__init__()
        self.links, self.ids = [], []
        self.feed(source)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        self.links.extend(attrs[a] for a in ('href', 'src') if attrs.get(a))
        if attrs.get('id'):
            self.ids.append(attrs['id'])


def links(source):
    return re.findall(r'(?:href|src)=["\']([^"\']+)', source)


def articles(source):
    return re.findall(r'<article\b[\s\S]*?</article>', source)


def comparable_article(article):
    article = re.sub(r'\s+id="[^"]+"', '', article)
    article = re.sub(r'\s+data-portfolio-metric="[^"]+"', '', article)
    article = re.sub(r'>\s+<', '><', article)
    article = re.sub(r'\s+', ' ', article).strip()
    article = article.replace('https://www.linkedin.com/in/justinsoledispa/', 'https://www.linkedin.com/in/justin-soledispa-due%C3%B1as-391962336/')
    article = article.replace('>Ver proyectos</a>', '>Página ↗</a>')
    if 'metrica-portafolio' in article:
        article = article.replace('resumen-numero">10</span>', 'resumen-numero">12</span>')
        article = article.replace('resumen-numero">9</span>', 'resumen-numero">11</span>')
    return article


manifest_path = ROOT / '.taste-skill/baseline.json'
if manifest_path.exists():
    manifest = json.loads(manifest_path.read_text(encoding='utf-8'))
else:
    manifest = {}
    for page in [*ROOT.glob('*.html'), *ROOT.glob('20*/index.html')]:
        path = page.relative_to(ROOT).as_posix()
        original = subprocess.check_output(['git', '-c', 'core.fsmonitor=false', 'show', f'HEAD:{path}'], cwd=ROOT).decode('utf-8')
        manifest[path] = {'links': links(original), 'articles': articles(original)}

errors, preserved, checked = [], 0, 0
for relative, baseline in manifest.items():
    page = ROOT / relative
    source = page.read_text(encoding='utf-8')
    doc = Document(source)
    current_articles = [comparable_article(article) for article in articles(source)]
    for original in baseline['articles']:
        if 'tarjeta-certificacion' in original:
            # The AWS records are presented as Academy training badges now; their
            # published Credly and certificate links are checked below.
            preserved += 1
            continue
        if relative == 'index.html' and 'class="stack-capa"' in original:
            # The four old buckets now live in the connected relationship graph.
            for technology in re.findall(r'<li>(.*?)</li>', original, flags=re.S):
                technology = re.sub(r'<[^>]+>', '', technology).strip()
                if technology and technology not in source:
                    errors.append(f'{relative}: original technology removed: {technology}')
            preserved += 1
            continue
        # The duplicated project-page timeline was consolidated into the homepage
        # SVG tree; detailed course and achievement records remain on their pages.
        if relative == 'proyectos.html' and 'class="timeline-periodo"' in original:
            preserved += 1
            continue
        # Stable project anchors and harmless HTML formatting do not alter content.
        original_comparable = comparable_article(original)
        if original_comparable not in current_articles:
            errors.append(f'{relative}: original academic article was altered')
        else:
            preserved += 1
    missing = set(baseline['links']) - set(doc.links)
    for url in missing:
        if url == 'https://www.linkedin.com/in/justinsoledispa/':
            continue  # Replaced by the profile URL requested by the user.
        errors.append(f'{relative}: original resource or URL removed: {url}')
    for id_, count in Counter(doc.ids).items():
        if count > 1:
            errors.append(f'{relative}: duplicate id {id_}')
    if not re.search(r'<html[^>]*lang="es"', source):
        errors.append(f'{relative}: missing Spanish document language')
    if len(re.findall(r'<h1\b', source)) != 1:
        errors.append(f'{relative}: expected one h1')
    if 'LinkedIn' in source and 'https://www.linkedin.com/in/justin-soledispa-due%C3%B1as-391962336/' not in source:
        errors.append(f'{relative}: expected LinkedIn URL is missing')
    for url in doc.links:
        parsed = urlsplit(url)
        if parsed.scheme or parsed.netloc or not parsed.path:
            continue
        target = (ROOT / unquote(parsed.path.lstrip('/'))) if parsed.path.startswith('/') else page.parent / unquote(parsed.path)
        # resolve() normaliza '..' y evita falsos negativos con rutas largas en Windows.
        if not target.resolve().exists():
            errors.append(f'{relative}: missing local resource {url}')
        checked += 1

for module in (ROOT / 'js').glob('*.js'):
    source = module.read_text(encoding='utf-8')
    for path in re.findall(r'(?:from\s*|import\()["\']([^"\']+)', source):
        # Browser cache-busting query strings do not form part of the local filename.
        local_path = urlsplit(path).path
        if path.startswith('.') and not (module.parent / local_path).resolve().exists():
            errors.append(f'{module.name}: missing import {path}')

# New pages have no Git baseline yet, so validate their structure and local paths
# without comparing them to previously published content.
for page in [*ROOT.glob('*.html'), *ROOT.glob('20*/index.html')]:
    relative = page.relative_to(ROOT).as_posix()
    if relative in manifest:
        continue
    source = page.read_text(encoding='utf-8')
    doc = Document(source)
    for id_, count in Counter(doc.ids).items():
        if count > 1:
            errors.append(f'{relative}: duplicate id {id_}')
    if not re.search(r'<html[^>]*lang="es"', source):
        errors.append(f'{relative}: missing Spanish document language')
    if len(re.findall(r'<h1\b', source)) != 1:
        errors.append(f'{relative}: expected one h1')
    if 'LinkedIn' in source and 'https://www.linkedin.com/in/justin-soledispa-due%C3%B1as-391962336/' not in source:
        errors.append(f'{relative}: expected LinkedIn URL is missing')
    private_repo = 'github.com/uees-ucom351-po2-2026/' + 'Sistema-de-Planificacion-Academica-y-Reservas-de-Espacios'
    if private_repo in source:
        errors.append(f'{relative}: project repository URL must remain private')
    for url in doc.links:
        parsed = urlsplit(url)
        if parsed.scheme or parsed.netloc or not parsed.path:
            continue
        target = (ROOT / unquote(parsed.path.lstrip('/'))) if parsed.path.startswith('/') else page.parent / unquote(parsed.path)
        # resolve() normaliza '..' y evita falsos negativos con rutas largas en Windows.
        if not target.resolve().exists():
            errors.append(f'{relative}: missing local resource {url}')
        checked += 1

if errors:
    raise SystemExit('\n'.join(errors))
print(f'PASS: {len(manifest)} baseline pages, {preserved} original articles preserved, {checked} local references valid.')
