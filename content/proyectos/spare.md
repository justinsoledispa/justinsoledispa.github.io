---
fuente: Documentación redactada a partir de la página de la materia. El repositorio del curso es privado, por eso no se enlaza.
---
<!-- Solo usa información publicada en 2026-2-desarrollo-de-aplicaciones-web/index.html. No agregar métricas ni capturas sin fuente. -->

## Qué es

SPARE centraliza la planificación de la oferta académica, el armado de horarios, las reservas de espacios y la generación de reportes de la UEES. El proyecto integró **cinco grupos de trabajo** en una plataforma común.

## Módulos

Gestión académica, planificación de cursos, horarios, reservas, aprobaciones y reportería.

## Conceptos aplicados

- **Planificación de oferta:** organización de cursos, paralelos y docentes a partir de mallas académicas y períodos.
- **Modelado de horarios:** configuración de jornadas y bloques de duración variable, con validación de cruces y bloqueos.
- **Reservas y aprobaciones:** solicitudes de espacios sujetas a reglas de disponibilidad, recursos y estados de aprobación.
- **Reportería institucional:** reportes de ocupación, carga docente, cursos, materias compartidas y reservas, exportables en PDF.

## Arquitectura

| Capa | Tecnologías |
| :--- | :--- |
| Aplicación web | Angular 21 · TypeScript 5 · Tailwind 4 |
| Servicios y datos | Cinco APIs NestJS 11 integradas mediante un gateway · PostgreSQL 16 compartido con esquemas separados por servicio · JWT |
| Despliegue local | Docker Compose · Nginx |

## Datos y reportes

El proyecto incorpora los horarios públicos de la UEES de 2026 y genera reportes y horarios exportables en PDF, además de exportaciones SIAC.
