/* =========================================================
   SCRIPT.JS - PORTAFOLIO GLITCH EDITORIAL
   ========================================================= */

document.addEventListener("DOMContentLoaded", () => {
  activarMenuMovil();
  activarNavbarPorScroll();
});

/* =========================================================
   1. NAVBAR ACTIVA SEGÚN SECCIÓN
   ========================================================= */

function activarNavbarPorScroll() {
  const secciones = document.querySelectorAll("section[id], header[id]");
  const links = Array.from(document.querySelectorAll(".navbar-links a"));

  if (!secciones.length || !links.length) return;

  const rutaActual = normalizarRuta(window.location.pathname);
  const linksConSeccion = links
    .map((link) => {
      const url = new URL(link.getAttribute("href"), window.location.href);
      return { link, url };
    })
    .filter(({ url }) => {
      return normalizarRuta(url.pathname) === rutaActual && url.hash && document.querySelector(url.hash);
    });

  const activarLink = (linkActivo) => {
    links.forEach((link) => {
      link.classList.toggle("activo", link === linkActivo);
      if (link === linkActivo) {
        link.setAttribute("aria-current", "page");
      } else {
        link.removeAttribute("aria-current");
      }
    });
  };

  const activarPaginaActual = () => {
    const linkPagina = links.find((link) => {
      const url = new URL(link.getAttribute("href"), window.location.href);
      const rutaLink = normalizarRuta(url.pathname);

      if (rutaLink === rutaActual && !url.hash) return true;
      return esPaginaDeMateria(rutaActual) && rutaLink.endsWith("/proyectos.html");
    });

    if (linkPagina) activarLink(linkPagina);
  };

  activarPaginaActual();

  if (!linksConSeccion.length) return;

  const observer = new IntersectionObserver(
    (entradas) => {
      entradas.forEach((entrada) => {
        if (entrada.isIntersecting) {
          const id = entrada.target.getAttribute("id");
          const match = linksConSeccion.find(({ url }) => url.hash === `#${id}`);

          if (match) {
            activarLink(match.link);
          } else if (id === "inicio") {
            activarPaginaActual();
          }
        }
      });
    },
    {
      root: null,
      threshold: 0.45,
    }
  );

  secciones.forEach((seccion) => observer.observe(seccion));
}

function normalizarRuta(pathname) {
  const ruta = pathname.replace(/\\/g, "/");
  if (ruta.endsWith("/")) return `${ruta}index.html`;
  return ruta;
}

function esPaginaDeMateria(pathname) {
  return /\/20\d{2}-\d-[^/]+\/index\.html$/.test(pathname);
}

/* =========================================================
   1.1 MENÚ MÓVIL
   ========================================================= */

function activarMenuMovil() {
  const boton = document.querySelector(".navbar-toggle");
  const menu = document.getElementById("navbar-menu");

  if (!boton || !menu) return;

  const cerrarMenu = () => {
    boton.setAttribute("aria-expanded", "false");
    boton.setAttribute("aria-label", "Abrir menú de navegación");
    menu.classList.remove("is-open");
  };

  const alternarMenu = () => {
    const estaAbierto = boton.getAttribute("aria-expanded") === "true";
    boton.setAttribute("aria-expanded", String(!estaAbierto));
    boton.setAttribute("aria-label", estaAbierto ? "Abrir menú de navegación" : "Cerrar menú de navegación");
    menu.classList.toggle("is-open", !estaAbierto);
  };

  boton.addEventListener("click", alternarMenu);

  menu.addEventListener("click", (evento) => {
    if (evento.target.closest("a")) cerrarMenu();
  });

  document.addEventListener("keydown", (evento) => {
    if (evento.key === "Escape") cerrarMenu();
  });

  window.addEventListener("resize", () => {
    if (window.innerWidth > 820) cerrarMenu();
  });
}
