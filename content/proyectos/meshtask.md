---
resumen: Frontend en React de un gestor de tareas distribuido, empaquetado con Docker y Nginx y desplegado en Kubernetes, que se conecta a un backend en otra máquina mediante Tailscale.
---
<!-- Redactado a partir del README, del informe técnico y de los manifiestos del repositorio. -->

## Qué hace

MeshTask es una aplicación de gestión de tareas. Este repositorio es el **frontend**, una parte del sistema distribuido del equipo:

- CRUD completo de **tareas** (pendiente, en progreso, completada) y de **categorías**.
- Búsqueda por título o descripción, filtros por estado, prioridad y categoría, y orden por fecha límite.
- Barra de estadísticas rápidas, notificaciones (toasts) y diálogos de confirmación.
- Diseño oscuro y responsive basado en tokens CSS, con barra lateral que pasa a cajón en móvil.

## Arquitectura

- **React 19 + Vite**, con componentes por dominio: `layout`, `tasks`, `categories`, `filters`, `feedback` y `ui`.
- **Capa de servicios** (`taskService`, `categoryService`) que decide a dónde enviar cada operación:
  - **Modo mock**: datos en `localStorage` con latencia de red simulada, para trabajar sin backend.
  - **Modo real**: peticiones HTTP con `fetch` al backend del equipo.
- **Colores de categoría** asignados en el frontend de forma determinista a partir del nombre (hash), sin guardarlos en la base de datos.

## Configuración en tiempo de ejecución

La URL de la API no se fija al compilar. Al arrancar el contenedor, un script de entrada de Nginx genera `config.js` con `window.__APP_CONFIG__` a partir de las variables `API_URL` y `USE_MOCKS`. Así, **la misma imagen** sirve para desarrollo local, Docker o Kubernetes. Si no hay configuración, se usa como respaldo la de Vite (`VITE_API_URL`).

## Contrato con el backend

| Recurso | Endpoints |
| :--- | :--- |
| Tareas | `GET /tasks`, `GET /tasks/{id}`, `POST /tasks`, `PUT /tasks/{id}`, `DELETE /tasks/{id}` |
| Categorías | `GET /categories`, `POST /categories`, `PUT /categories/{id}`, `DELETE /categories/{id}` |

Una tarea tiene título, descripción, estado, prioridad, fecha límite y categoría. En las lecturas, la categoría llega como objeto anidado `{ _id, nombre }`; al crear o editar, se envía como `categoria_id`. Los identificadores (`_id`) se tratan como valores opacos, sin asumir si son números o cadenas.

## Contenedores y despliegue

- **Docker multi-stage**: compila con Node y sirve los archivos estáticos con **Nginx Alpine**.
- **Kubernetes**:
  - un **ConfigMap** (`frontend-config`) inyecta `API_URL` y `USE_MOCKS` como variables de entorno;
  - un **Deployment** de una réplica con la imagen `meshtask-frontend:v1`, con recursos acotados (solicita 50m CPU / 64 Mi y limita a 250m CPU / 256 Mi);
  - un **Service** expone el puerto 80.
- **Red distribuida**: el frontend llega al backend, desplegado en otra máquina, a través de **Tailscale** y un NodePort de Kubernetes.

## Mi aporte

Desarrollé el frontend completo y su despliegue: interfaz, capa de servicios con modo mock, configuración en runtime, imagen Docker y manifiestos de Kubernetes.
