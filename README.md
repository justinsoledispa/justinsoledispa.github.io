# Portafolio académico — Justin Soledispa

Sitio personal para explorar mi formación en Ingeniería en Computación y los proyectos desarrollados por materia. Combina páginas HTML convencionales con una navegación espacial opcional, gráficos SVG y animaciones vinculadas al scroll.

## Sitio

[justinsoledispa.github.io](https://justinsoledispa.github.io/)

## Contenido

- **Inicio:** presentación, acerca de mí, trayectoria académica, proyectos destacados y stack técnico.
- **Materias y proyectos:** páginas con descripciones, conceptos, tecnologías, recursos y repositorios.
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

## Publicación

GitHub Pages publica los archivos estáticos del repositorio; no hay un directorio `dist` que generar. Los enlaces y recursos usan rutas relativas para las páginas de materias y rutas del sitio para la navegación principal.

## Estructura

```text
index.html, proyectos.html, logros.html
<periodo>-<materia>/index.html     fichas académicas y proyectos
css/                               estilos por sección y motion design
js/                                navegación, SVG, animaciones, buscador y filtro
img/                               ilustraciones, capturas (.webp) y portada para redes (og-cover.jpg)
tools/                             check_site.py (verificación) y bump_version.py (caché)
404.html, sitemap.xml, robots.txt  página de error y archivos para buscadores
vendor/three/                      módulo Three.js local y licencia
```

**Justin Soledispa** · Universidad de Especialidades Espíritu Santo (UEES)
