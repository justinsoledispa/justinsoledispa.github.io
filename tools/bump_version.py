"""Actualiza la versión de caché (?v=...) de todos los CSS y JS del sitio.

Uso: py tools/bump_version.py            -> usa la fecha y hora actuales
     py tools/bump_version.py 20270115   -> usa el valor indicado

GitHub Pages guarda en caché los recursos; cambiar ?v= obliga al navegador a
descargar la versión nueva. Todas las páginas y módulos usan el mismo valor,
así un módulo nunca se carga dos veces con versiones distintas.
"""
from datetime import datetime
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
version = sys.argv[1] if len(sys.argv) > 1 else datetime.now().strftime('%Y%m%d%H%M')
if not re.fullmatch(r'[A-Za-z0-9]+', version):
    raise SystemExit('La versión solo puede tener letras y números.')

pattern = re.compile(r'\?v=[A-Za-z0-9]+')
changed = 0
for path in [*ROOT.glob('*.html'), *ROOT.glob('20*/index.html'), *ROOT.glob('20*/*/index.html'), *ROOT.glob('js/*.js'), *ROOT.glob('css/*.css'), ROOT / 'style.css']:
    source = path.read_text(encoding='utf-8')
    updated = pattern.sub(f'?v={version}', source)
    if updated != source:
        path.write_text(updated, encoding='utf-8', newline='')
        changed += 1
print(f'Versión {version} aplicada en {changed} archivos.')
