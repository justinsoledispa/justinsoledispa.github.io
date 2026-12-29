# Portafolio académico — Justin Soledispa

Sitio personal para explorar mi formación en Ingeniería en Computación y los proyectos desarrollados por materia. Combina páginas HTML convencionales con una navegación espacial opcional, gráficos SVG y animaciones vinculadas al scroll.

## Sitio

[justinsoledispa.github.io](https://justinsoledispa.github.io/)

## Contenido

- **Inicio:** presentación, acerca de mí, trayectoria académica, proyectos destacados y stack técnico.
- **Materias y proyectos:** páginas con descripciones, conceptos, tecnologías, recursos y repositorios.
- **Página por proyecto:** cada proyecto tiene su propia página (`<materia>/<proyecto>/`), con resumen, stack y la documentación de su README.
- **Logros:** formación AWS Academy y participación en SpaceHACK 2026.
- **Contacto:** GitHub, LinkedIn, CV y correo (con botón para copiarlo).
- **Buscador:** `Ctrl+K` (o `/`) abre un buscador de materias, proyectos y tecnologías.
- **Proyectos por tecnología:** en `proyectos.html`, filtro que muestra qué proyectos usan cada tecnología (`proyectos.html?tech=Docker`).

Las materias están ordenadas por periodo: Base de Datos I (2025-2); Base de Datos II y Estructura de Datos (2026-0); Lenguajes de Programación, Sistemas Distribuidos y Análisis de Algoritmos (2026-1); Procesamiento Masivo de Datos y Desarrollo de Aplicaciones Web (2026-2).

## Tecnologías

- HTML, CSS y JavaScript con módulos ES.
- SVG para la ilustración isométrica, el árbol académico y los diagramas.
- Three.js 0.170.0 (build minificado), alojado en `vendor/`, para la galería espacial.
- View Transitions API entre páginas y animaciones ligadas al scroll con CSS (`animation-timeline`), con degradación limpia en navegadores sin soporte.
- GitHub Pages para servir el sitio estático.

## Ejecución local

No se requiere instalación de dependencias ni paso de compilación. En PowerShell, desde la carpeta del repositorio:

```powershell
py -m http.server 4174 --bind 127.0.0.1
```

Abre `http://127.0.0.1:4174/`. El servidor HTTP permite cargar los módulos JavaScript y los recursos locales.

Para revisar rutas locales, módulos y conservación del contenido académico:

```powershell
py tools/check_site.py
```

Después de cambiar CSS o JS, actualiza la versión de caché (`?v=`) en todas las páginas a la vez:

```powershell
py tools/bump_version.py
```

## Páginas de proyecto

Se generan con `tools/build_projects.py` a partir de las tarjetas de cada materia y del README de cada repositorio. El HTML generado se commitea, igual que el resto del sitio. Las dependencias son solo para el generador:

```powershell
py -m venv .venv
.venv\Scripts\python -m pip install -r tools/requirements.txt
.venv\Scripts\python tools/build_projects.py
```

- `--offline` regenera sin red, con la caché de `tools/.cache/` (no se versiona).
- Para personalizar un proyecto, crea `content/proyectos/<id-de-la-tarjeta>.md`. En el encabezado acepta `resumen`, `aporte`, `carpeta` (nombre corto de la URL) y `ocultar_secciones`; el cuerpo, si existe, reemplaza al README. Laravel Prolog RPG y MeshTask usan este archivo porque su README no describe el proyecto.
- El script quita badges, el título y las secciones de instalación o estructura del repositorio, convierte las rutas relativas de imágenes en enlaces al repositorio y sanitiza el HTML.
- Si agregas un proyecto a una materia, vuelve a ejecutar el script: crea la página, agrega el botón "Ver proyecto" en la tarjeta y actualiza `sitemap.xml`.

## CV

`cv-justin-soledispa.pdf` se genera con `tools/build_cv.py` a partir de `content/cv.yml`, con las mismas dependencias:

```powershell
.venv\Scripts\python tools/build_cv.py
```

- Los proyectos, aportes y logros del CV salen del portafolio: si cambian allí, actualiza también `content/cv.yml`.
- El script falla si el CV pasa de una página. Usa Segoe UI y Consolas si están instaladas; si no, Helvetica y Courier.

## Publicación

GitHub Pages publica los archivos estáticos del repositorio; no hay un directorio `dist` que generar. Los enlaces y recursos usan rutas relativas para las páginas de materias y rutas del sitio para la navegación principal.

## Estructura

```text
index.html, proyectos.html, logros.html
<periodo>-<materia>/index.html     fichas académicas y proyectos
css/                               estilos por sección y motion design
js/                                navegación, SVG, animaciones, buscador y filtro
img/                               ilustraciones, capturas (.webp) y portada para redes (og-cover.jpg)
<periodo>-<materia>/<proyecto>/     páginas de proyecto generadas
content/proyectos/                 textos propios que sobrescriben el README
content/cv.yml                     contenido del CV
tools/                             check_site.py, bump_version.py, build_projects.py y build_cv.py
404.html, sitemap.xml, robots.txt  página de error y archivos para buscadores
vendor/three/                      módulo Three.js local y licencia
```

**Justin Soledispa** · Universidad de Especialidades Espíritu Santo (UEES)
