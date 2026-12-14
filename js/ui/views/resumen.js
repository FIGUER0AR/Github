import { h } from '../dom.js';
import { icono } from '../iconos.js';
import { MOTIVOS_SIN_RIVAL } from '../etiquetas.js';
import { cabecera, boton, panel, pastilla, punto, vacio } from '../componentes/comunes.js';
import { crearKpis } from '../componentes/kpis.js';
import { crearHistograma } from '../componentes/histograma.js';
import { crearListaCuerdas } from '../componentes/lista-cuerdas.js';
import { crearMapaJaulas } from '../componentes/mapa-jaulas.js';
import { crearEtapas } from '../componentes/etapas.js';
import { crearFeed } from '../componentes/feed.js';
import {
    analizarSinRival, fraseHallazgo, histogramaPeso, mapaJaulas, porCuerda, resumenGeneral,
} from '../../services/Estadisticas.js';
import { formatearPeso, pluralizar } from '../../utils/Formatter.js';

const SIN_RIVAL_VISIBLES = 4;

/**
 * Resumen: ¿cuántas peleas salen y quién queda sin rival?
 * Todo se calcula con las mismas funciones que usan Emparejamientos y los reportes, así las cifras coinciden.
 */
export function crearResumen({ g, router, avisos }) {
    const slotDe = (nombre) => g.slotDeCuerda(nombre);
    const kpis = crearKpis();
    const histo = crearHistograma();
    const cuerdas = crearListaCuerdas({ slotDe });
    const mapa = crearMapaJaulas({ slotDe });
    const etapas = crearEtapas();
    const feed = crearFeed({ slotDe, limite: 6 });

    const encabezado = cabecera({ titulo: 'Resumen', texto: '' });
    const frase = encabezado.querySelector('.vista-texto');
    const acciones = h('div', { class: 'vista-acciones' });
    encabezado.appendChild(acciones);

    const metaHisto = h('span', { class: 'panel-meta' });
    const metaCuerdas = h('span', { class: 'panel-meta' });
    const metaJaulas = h('span', { class: 'panel-meta' });
    const metaSinRival = h('span', { class: 'panel-meta' });
    const listaSinRival = h('ul', { class: 'sr-resumen' });
    const enlaceSinRival = h('a', { class: 'enlace-flecha enlace-pie', href: '#/emparejamientos' }, 'Ver razones y cruzar por acuerdo');

    // Una sola rejilla: las tarjetas que comparten fila terminan a la misma altura.
    const cuerpo = h('div', { class: 'resumen-cuerpo' },
        kpis.el,
        h('div', { class: 'resumen-rejilla' },
            h('section', { class: 'panel area-histo', 'aria-label': 'Aves por peso' },
                h('header', { class: 'panel-cabecera' }, h('h2', {}, 'Aves por peso'), metaHisto),
                histo.el),
            panel({ titulo: 'Etapa del evento', clase: 'area-etapa panel-etapa' }, etapas.el),
            h('section', { class: 'panel area-cuerdas', 'aria-label': 'Cuerdas' },
                h('header', { class: 'panel-cabecera' }, h('h2', {}, 'Cuerdas'), metaCuerdas),
                cuerdas.el),
            h('section', { class: 'panel area-jaulas', 'aria-label': 'Mapa de jaulas' },
                h('header', { class: 'panel-cabecera' }, h('h2', {}, 'Jaulas'), metaJaulas),
                mapa.el),
            h('section', { class: 'panel area-sinrival', 'aria-label': 'Aves sin rival' },
                h('header', { class: 'panel-cabecera' }, h('h2', {}, 'Sin rival'), metaSinRival),
                listaSinRival, enlaceSinRival),
            panel({
                titulo: 'Movimientos recientes',
                clase: 'area-mov',
                acciones: h('a', { class: 'enlace-flecha', href: '#/movimientos' }, 'Ver todos'),
            }, feed.el)));

    const sinDatos = vacio({
        titulo: 'Aún no hay aves inscritas',
        texto: 'Inscribe la primera ave para ver las peleas casadas, las aves sin rival y el mapa de jaulas. También puedes cargar datos inventados para practicar.',
        acciones: [
            boton('Inscribir la primera ave', { variante: 'primario', icono: 'mas', onclick: () => router.ir('inscripciones', { nueva: '1' }) }),
            boton('Cargar datos de ejemplo', { icono: 'datos', onclick: () => { g.cargarEjemplo(); avisos.ok(`Se cargaron ${pluralizar(g.registros.length, 'ave')} de ejemplo.`); } }),
        ],
    });
    sinDatos.classList.add('vacio-grande');

    // Para quien abre el panel por primera vez: el recorrido completo, con las palabras del oficio.
    const paso = (nombre, titulo, texto) => h('li', { class: 'paso' }, icono(nombre, { tam: 20 }),
        h('div', {}, h('p', { class: 'paso-titulo' }, titulo), h('p', { class: 'paso-texto' }, texto)));
    const pasos = h('section', { class: 'panel primeros-pasos', 'aria-label': 'Cómo funciona' },
        h('header', { class: 'panel-cabecera' }, h('h2', {}, 'Cómo funciona')),
        h('ol', { class: 'pasos' },
            paso('inscripciones', 'Inscribir (cazar)', 'Cada ave entra con su cuerda, frente, ciudad, color, peso y jaula. Si algo no cuadra, el panel lo dice al momento.'),
            paso('emparejamientos', 'Casar (cruzar)', 'El panel propone quién pelea con quién: mismo tipo, cuerdas distintas y hasta 1 onza de diferencia. Las que sobran quedan sin rival.'),
            paso('imprimir', 'Cerrar e imprimir', 'Al cerrar la inscripción la cartelera queda oficial; se sortean los turnos si hace falta y se imprime con espacio para las firmas.')));

    const el = h('div', { class: 'vista vista-resumen' }, encabezado, sinDatos, pasos, cuerpo);

    function pintar() {
        const casado = g.casado;
        const aptas = g.aptas();
        const resumen = resumenGeneral(g.registros, casado, g.jaulasTotales());
        const { porCodigo, detalle: sinRival } = analizarSinRival(casado, aptas, g.opcionesCasado(), { reacomodo: false });
        const hayAves = g.registros.length > 0;

        el.classList.toggle('sin-datos', !hayAves);
        frase.textContent = fraseHallazgo(resumen, porCodigo);
        acciones.replaceChildren(g.inscripcionAbierta
            ? boton('Inscribir ave', { variante: 'primario', icono: 'mas', onclick: () => router.ir('inscripciones', { nueva: '1' }) })
            : boton('Ver cartelera', { variante: 'primario', icono: 'emparejamientos', onclick: () => router.ir('emparejamientos') }));

        kpis.actualizar(resumen);
        const histograma = histogramaPeso(aptas, casado);
        histo.actualizar(histograma);
        metaHisto.textContent = histograma.bins.length ? `Cada barra: ${histograma.ancho} oz` : '';
        const filas = porCuerda(g.registros, casado);
        cuerdas.actualizar(filas);
        metaCuerdas.textContent = pluralizar(filas.length, 'cuerda');
        mapa.actualizar(mapaJaulas(g.registros, g.jaulasTotales()), new Set(casado.sinRival));
        metaJaulas.textContent = `${resumen.jaulasOcupadas} de ${resumen.jaulasTotales}`;
        metaSinRival.textContent = sinRival.length ? pluralizar(sinRival.length, 'ave') : '';
        listaSinRival.replaceChildren(...(sinRival.length === 0
            ? [h('li', { class: 'sr-resumen-vacio' }, aptas.length ? 'Todas las aves aptas tienen rival.' : 'Sin aves aptas todavía.')]
            : sinRival.slice(0, SIN_RIVAL_VISIBLES).map((d) => h('li', { class: 'sr-fila' },
                punto(slotDe(d.ave.cuerda)),
                h('div', { class: 'sr-fila-texto' },
                    h('span', { class: 'sr-fila-nombre' }, d.ave.cuerda),
                    h('span', { class: 'sr-fila-meta' }, `${d.ave.tipo} · J${d.ave.jaula} · ${formatearPeso(d.ave.pesoTotalOnzas)}`)),
                pastilla(MOTIVOS_SIN_RIVAL[d.codigo], { tipo: 'neutra' })))));
        enlaceSinRival.textContent = sinRival.length > SIN_RIVAL_VISIBLES
            ? `Ver las ${sinRival.length} en Emparejamientos`
            : 'Ver razones y cruzar por acuerdo';
        enlaceSinRival.hidden = sinRival.length === 0;
        etapas.actualizar(g, resumen);
        feed.actualizar(g.movimientos.items);
    }

    pintar();
    return { el, refrescar: pintar, destruir() {} };
}
