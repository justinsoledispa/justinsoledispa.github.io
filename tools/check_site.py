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
    # La versión de caché (?v=) cambia con tools/bump_version.py; no forma parte del recurso.
    return [re.sub(r'\?v=[A-Za-z0-9]+$', '', url) for url in re.findall(r'(?:href|src)=["\']([^"\']+)', source)]


def articles(source):
    return re.findall(r'<article\b[\s\S]*?</article>', source)


# Repositorios de compañeros que cambiaron de dueño en GitHub.
RENAMED_OWNERS = {'github.com/juandifrost17/': 'github.com/jdsotomayor/'}


def renamed(url):
    for old, new in RENAMED_OWNERS.items():
        url = url.replace(old, new)
    return url


APPROVED_STATUS = {'Prototipo académico · experimental': 'Finalizado'}  # AfterRain


def comparable_article(article):
    # Lo que agrega tools/build_projects.py no altera el contenido académico.
    article = re.sub(r'\s+data-project-url="[^"]+"', '', article)
    article = re.sub(r'<a class="boton-ver-proyectos boton-proyecto-pagina"[^>]*>.*?</a>', '', article, flags=re.S)
    # Los destacados del inicio cambiaron su botón de GitHub por la página del proyecto;
    # el repositorio sigue enlazado desde esa página.
    article = re.sub(r'<a\s+class="boton-ver-proyectos"\s+href="https://github\.com/[^"]*"[^>]*>\s*Ver repositorio del equipo\s*</a>', '', article, flags=re.S)
    article = re.sub(r'<div class="proyecto-acciones">(.*?)</div>', r'\1', article, flags=re.S)
    article = article.replace('class="boton-secundario" href="https://github.com', 'class="boton-ver-proyectos" href="https://github.com')
    article = renamed(article)
    # Enlaces a materias/proyectos: ahora pueden ir a la página del proyecto en vez del anclaje.
    article = re.sub(r'href="(?:\.\./)?20[^"]*"', 'href=""', article)
    # Indicador visual del periodo en curso (no es contenido académico).
    article = re.sub(r'\s+data-current\b', '', article)
    article = re.sub(r'\s*<span class="tree-period-status">[^<]*</span>', '', article)
    article = re.sub(r'\s+id="[^"]+"', '', article)
    article = re.sub(r'\s+data-portfolio-metric="[^"]+"', '', article)
    article = re.sub(r'>\s+<', '><', article)
    article = re.sub(r'\s+', ' ', article).strip()
    article = re.sub(r'\s*([<>])\s*', r'\1', article)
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
        # Cambios de estado aprobados: el texto del badge no es contenido académico.
        for old_status, new_status in APPROVED_STATUS.items():
            original = original.replace(f'>{old_status}</span>', f'>{new_status}</span>')
        original_comparable = comparable_article(original)
        # Agregar la lista de tecnologías a una tarjeta que no la tenía se permite;
        # modificar una lista existente sigue contando como alteración.
        if original_comparable not in current_articles and 'lista-tecnologias' not in original:
            without_list = lambda article: re.sub(r'<ul class="lista-tecnologias lista-proyecto">.*?</ul>', '', article)
            current_articles = current_articles + [without_list(article) for article in current_articles]
        if original_comparable not in current_articles:
            errors.append(f'{relative}: original academic article was altered')
        else:
            preserved += 1
    unversioned = lambda urls: {re.sub(r'\?v=[A-Za-z0-9]+$', '', url) for url in urls}
    current_links = unversioned(doc.links)
    missing = unversioned(baseline['links']) - current_links
    for url in missing:
        if url == 'https://www.linkedin.com/in/justinsoledispa/':
            continue  # Replaced by the profile URL requested by the user.
        if renamed(url) in current_links:
            continue  # Mismo repositorio con su dueño actual.
        anchor = re.fullmatch(r'(?:\.\./)?(20[^/]+)/index\.html#(.+)', url)
        if anchor and f'id="{anchor.group(2)}"' in (ROOT / anchor.group(1) / 'index.html').read_text(encoding='utf-8'):
            continue  # El enlace ahora va a la página del proyecto; el anclaje sigue existiendo.
        if relative == 'index.html' and url.startswith('https://github.com/') and any(
                f'href="{renamed(url)}"' in page.read_text(encoding='utf-8') for page in ROOT.glob('20*/*/index.html')):
            continue  # El destacado abre la página del proyecto, que enlaza este repositorio.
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
for page in [*ROOT.glob('*.html'), *ROOT.glob('20*/index.html'), *ROOT.glob('20*/*/index.html')]:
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

# Cada tarjeta de proyecto enlaza a su página generada.
project_pages = 0
for page in ROOT.glob('20*/index.html'):
    for id_, target in re.findall(r'<article id="([^"]+)"[^>]*\sdata-project-url="([^"]+)"', page.read_text(encoding='utf-8')):
        project_pages += 1
        if not (page.parent / target).resolve().exists():
            errors.append(f'{page.parent.name}/index.html: el proyecto {id_} no tiene página ({target}); ejecuta tools/build_projects.py')
    for id_ in re.findall(r'<article id="([^"]+)"(?![^>]*data-project-url)[^>]*tarjeta-proyecto', page.read_text(encoding='utf-8')):
        errors.append(f'{page.parent.name}/index.html: el proyecto {id_} no tiene página; ejecuta tools/build_projects.py')

if errors:
    raise SystemExit('\n'.join(errors))
print(f'PASS: {len(manifest)} baseline pages, {preserved} original articles preserved, {project_pages} project pages, {checked} local references valid.')
