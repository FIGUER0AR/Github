import { h } from './dom.js';
import { icono, marca } from './iconos.js';
import { formatearFecha, formatearHora, fechaISOaTs } from '../utils/Formatter.js';
import { refrescarTiempos } from './componentes/feed.js';

const NAVEGACION = [
    {
        grupo: 'Evento',
        items: [
            { ruta: 'resumen', etiqueta: 'Resumen', icono: 'resumen' },
            { ruta: 'inscripciones', etiqueta: 'Inscripciones', icono: 'inscripciones' },
            { ruta: 'emparejamientos', etiqueta: 'Emparejamientos', icono: 'emparejamientos' },
        ],
    },
    {
        grupo: 'Seguimiento',
        items: [
            { ruta: 'movimientos', etiqueta: 'Movimientos', icono: 'movimientos' },
            { ruta: 'reportes', etiqueta: 'Reportes', icono: 'reportes' },
        ],
    },
];
const AJUSTES = { ruta: 'ajustes', etiqueta: 'Ajustes', icono: 'ajustes' };

export const TITULOS = {
    resumen: 'Resumen', inscripciones: 'Inscripciones', emparejamientos: 'Emparejamientos',
    movimientos: 'Movimientos', reportes: 'Reportes', ajustes: 'Ajustes',
};

/**
 * Carcasa del panel: barra lateral con la navegación, barra superior con el evento, su etapa y la hora,
 * y el contenedor donde se monta cada pantalla. En pantallas medianas y pequeñas la barra lateral se
 * vuelve un menú que se abre con el botón de la barra superior.
 */
export function crearShell({ g, router, guardado = true }) {
    const enlace = ({ ruta, etiqueta, icono: i }) =>
        h('a', { class: 'nav-item', href: `#/${ruta}`, dataset: { ruta } }, icono(i), etiqueta);

    const lateral = h('aside', { class: 'lateral', id: 'lateral', 'aria-label': 'Navegación principal' },
        h('a', { class: 'marca', href: '#/resumen', 'aria-label': 'Club Gallístico 3F, ir al resumen' },
            marca(),
            h('span', { class: 'marca-texto' }, h('span', { class: 'marca-nombre' }, 'Club Gallístico 3F'), h('span', { class: 'marca-sub' }, 'Panel de inscripciones'))),
        h('nav', { 'aria-label': 'Secciones' },
            NAVEGACION.map((bloque) => h('div', {},
                h('p', { class: 'nav-grupo' }, bloque.grupo),
                bloque.items.map(enlace)))),
        h('div', { class: 'nav-pie' },
            enlace(AJUSTES),
            h('p', { class: 'nota-guardado' }, guardado ? 'Los datos se guardan solo en este navegador.' : 'Este navegador no permite guardar: los datos se pierden al cerrar.')));

    const nombre = h('p', { class: 'evento-nombre' });
    const meta = h('p', { class: 'evento-meta' });
    const faseChip = h('span', { class: 'chip fase', title: '' });
    const modoChip = h('span', { class: 'chip modo' });
    const reloj = h('time', { class: 'reloj' });
    const entradaBusqueda = h('input', {
        type: 'search', name: 'buscar', placeholder: 'Buscar ave, cuerda o jaula', autocomplete: 'off', 'aria-label': 'Buscar en todas las inscripciones', 'aria-keyshortcuts': '/',
    });
    const buscador = h('form', {
        class: 'buscador-global', role: 'search',
        onsubmit: (e) => {
            e.preventDefault();
            const q = entradaBusqueda.value.trim();
            router.ir('inscripciones', q ? { q } : {});
            entradaBusqueda.blur();
        },
    }, icono('buscar'), entradaBusqueda, h('kbd', { 'aria-hidden': 'true' }, '/'));

    const velo = h('div', { class: 'velo', onclick: () => cerrarMenu() });
    const botonMenu = h('button', {
        type: 'button', class: 'icono-boton boton-menu', 'aria-label': 'Abrir el menú', 'aria-controls': 'lateral', 'aria-expanded': 'false',
        onclick: () => (el.classList.contains('menu-abierto') ? cerrarMenu() : abrirMenu()),
    }, icono('menu', { tam: 20 }));

    const topbar = h('header', { class: 'topbar' },
        botonMenu,
        h('div', { class: 'evento' }, nombre, meta),
        h('div', { class: 'chips' }, faseChip, modoChip),
        h('span', { class: 'topbar-relleno' }),
        buscador,
        reloj);

    const contenido = h('main', { class: 'contenido', id: 'contenido', tabindex: '-1' });
    const el = h('div', { class: 'app' },
        h('a', { class: 'saltar', href: '#contenido', onclick: (e) => { e.preventDefault(); contenido.focus(); } }, 'Saltar al contenido'),
        lateral, velo, h('div', { class: 'principal' }, topbar, contenido));

    function abrirMenu() {
        el.classList.add('menu-abierto');
        botonMenu.setAttribute('aria-expanded', 'true');
        lateral.querySelector('.nav-item')?.focus();
    }
    function cerrarMenu() {
        el.classList.remove('menu-abierto');
        botonMenu.setAttribute('aria-expanded', 'false');
    }
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && el.classList.contains('menu-abierto')) { cerrarMenu(); botonMenu.focus(); }
        const escribiendo = /^(input|textarea|select)$/i.test(document.activeElement?.tagName ?? '') || document.activeElement?.isContentEditable;
        if (e.key === '/' && !escribiendo && !e.ctrlKey && !e.metaKey && getComputedStyle(buscador).display !== 'none') {
            e.preventDefault();
            entradaBusqueda.focus();
        }
    });

    function pintarReloj() {
        const ahora = Date.now();
        reloj.textContent = formatearHora(ahora);
        reloj.setAttribute('datetime', new Date(ahora).toISOString());
    }
    pintarReloj();
    setInterval(() => { pintarReloj(); refrescarTiempos(); }, 30000);

    return {
        el,
        contenedor: contenido,
        /** Pone al día el nombre del evento, su etapa y el modo. */
        actualizar() {
            const e = g.evento;
            nombre.textContent = e.nombre;
            meta.textContent = [formatearFecha(fechaISOaTs(e.fecha)), e.lugar].filter(Boolean).join(' · ');
            const abierta = g.inscripcionAbierta;
            faseChip.className = `chip fase ${abierta ? 'abierta' : 'cerrada'}`;
            faseChip.replaceChildren(
                abierta ? h('span', { class: 'latido', 'aria-hidden': 'true' }) : icono('candado', { tam: 13 }),
                abierta ? 'Inscripción abierta' : 'Inscripción cerrada');
            faseChip.title = abierta ? 'Se pueden inscribir aves; la cartelera es provisional.' : 'No se admiten más aves; la cartelera es oficial.';
            const autorizado = Boolean(e.autorizacion);
            modoChip.className = 'chip modo';
            modoChip.replaceChildren(icono(autorizado ? 'ok' : 'info', { tam: 13 }), autorizado ? `Autorización ${e.autorizacion}` : 'Modo práctica');
            modoChip.title = autorizado ? 'Evento con número de autorización.' : 'Sin número de autorización: el reporte sale marcado como práctica.';
        },
        marcarRuta(ruta, titulo) {
            lateral.querySelectorAll('.nav-item').forEach((a) => {
                if (a.dataset.ruta === ruta) a.setAttribute('aria-current', 'page');
                else a.removeAttribute('aria-current');
            });
            document.title = `${titulo} · Panel 3F`;
            cerrarMenu();
        },
        cerrarMenu,
    };
}
