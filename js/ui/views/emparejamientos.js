import { h } from '../dom.js';
import { icono } from '../iconos.js';
import { confirmar } from '../dialogo.js';
import { ORIGEN, REGLAS } from '../etiquetas.js';
import { boton, cabecera, panel, vacio } from '../componentes/comunes.js';
import { crearCartelera } from '../componentes/cartelera.js';
import { crearSinRival, dialogoAcuerdo } from '../componentes/sin-rival.js';
import { analizarSinRival, distribucionDiferencias } from '../../services/Estadisticas.js';
import { compararCasados } from '../../services/Casado.js';
import { ErrorDeCampo } from '../../models/Errores.js';
import { formatearFecha, formatearHora, pluralizar } from '../../utils/Formatter.js';

/**
 * Emparejamientos: ¿con quién pelea cada ave y quién se queda sin rival?
 * La cartelera es provisional mientras la inscripción esté abierta y oficial cuando se cierra;
 * recién ahí se pueden sortear los turnos (boleo).
 */
export function crearEmparejamientos({ g, router, avisos }) {
    const slotDe = (nombre) => g.slotDeCuerda(nombre);
    const cartelera = crearCartelera({ slotDe, alAnular: (p) => g.anularAcuerdo(p.a.id, p.b.id) });
    const sinRival = crearSinRival({ slotDe, alCruzar: (d) => dialogoAcuerdo({ g, avisos, slotDe }, d) });
    let anteriores = null; // peleas de la vez anterior, para resaltar las nuevas

    // ------------------------------------------------------------ cabecera y controles

    const encabezado = cabecera({ titulo: 'Emparejamientos', texto: '' });
    const frase = encabezado.querySelector('.vista-texto');
    const acciones = h('div', { class: 'vista-acciones' });
    encabezado.appendChild(acciones);

    const botonPeso = h('button', { type: 'button', 'aria-pressed': 'true', onclick: () => { if (g.evento.modoOrden !== 'peso') g.ordenarPorPeso(); } }, 'Por peso');
    const botonBoleo = h('button', { type: 'button', 'aria-pressed': 'false', onclick: () => { if (g.evento.modoOrden !== 'boleo') g.sortearTurnos(); } }, icono('boleo', { tam: 14 }), 'Boleo');
    const orden = h('div', { class: 'orden-control' },
        h('span', { class: 'campo-etiqueta', id: 'etiqueta-turnos' }, 'Turnos'),
        h('div', { class: 'segmentado auto', role: 'group', 'aria-labelledby': 'etiqueta-turnos' }, botonPeso, botonBoleo));
    const botonResortear = boton('Sortear de nuevo', { icono: 'boleo', onclick: () => { g.sortearTurnos(); avisos.ok('Turnos sorteados de nuevo.'); } });
    const botonCerrar = boton('Cerrar inscripción y casar', { variante: 'primario', icono: 'candado', onclick: cerrarInscripcion });
    const botonImprimir = boton('Imprimir cartelera', { variante: 'primario', icono: 'imprimir', onclick: () => router.ir('reportes') });

    const bannerTexto = h('p', {});
    const bannerAccion = h('div', { class: 'banner-accion' });
    const banner = h('div', { class: 'banner' }, icono('info', { tam: 18 }), bannerTexto, bannerAccion);

    // ------------------------------------------------------------ cuerpo

    const metaCartelera = h('span', { class: 'panel-meta' });
    const resumenChips = h('ul', { class: 'resumen-chips leyenda' });
    const vacioCartelera = h('div', { class: 'vacio-cartelera' });
    const cabCartelera = h('div', { class: 'cartelera-cab', 'aria-hidden': 'true' },
        h('span', {}, 'Pelea'), h('span', {}, 'Cuerda'), h('span', {}, 'Diferencia de peso'), h('span', {}, 'Cuerda'), h('span', {}));
    const panelCartelera = h('section', { class: 'panel', 'aria-label': 'Cartelera' },
        h('header', { class: 'panel-cabecera' }, h('h2', {}, 'Cartelera'), metaCartelera),
        resumenChips, cabCartelera, cartelera.el, vacioCartelera);

    const metaSinRival = h('span', { class: 'panel-meta' });
    const listaSinRival = h('div', {});
    const panelSinRival = h('section', { class: 'panel', 'aria-label': 'Sin rival' },
        h('header', { class: 'panel-cabecera' }, h('h2', {}, 'Sin rival'), metaSinRival), listaSinRival);

    const reglas = h('div', { class: 'reglas' }, REGLAS.map((r) => h('div', { class: 'regla' },
        h('p', { class: 'regla-titulo' }, r.titulo, h('span', { class: `origen ${r.origen}`, title: ORIGEN[r.origen].ayuda }, ORIGEN[r.origen].etiqueta)),
        h('p', { class: 'regla-texto' }, r.texto))));

    const el = h('div', { class: 'vista vista-emparejamientos' },
        encabezado, banner,
        h('div', { class: 'rejilla-rail' },
            h('div', { class: 'columna' }, panelCartelera),
            h('aside', { class: 'rail' }, panelSinRival, panel({ titulo: 'Reglas del casado' }, reglas))));

    // ------------------------------------------------------------ acciones

    async function cerrarInscripcion() {
        const { emparejamientos, sinRival: sobran } = g.casado;
        const ok = await confirmar({
            titulo: 'Cerrar la inscripción y casar',
            mensaje: `Quedarán ${pluralizar(emparejamientos.length, 'pelea casada', 'peleas casadas')} y ${pluralizar(sobran.length, 'ave sin rival', 'aves sin rival')}. No se podrán inscribir más aves hasta reabrir.`,
            confirmar: 'Cerrar y casar',
        });
        if (!ok) return;
        try {
            const r = g.cerrarInscripcion();
            avisos.ok(`Inscripción cerrada: ${pluralizar(r.emparejamientos.length, 'pelea casada', 'peleas casadas')}.`);
        } catch (e) {
            if (!(e instanceof ErrorDeCampo)) throw e;
            avisos.error(e.message);
        }
    }

    async function reabrir() {
        const ok = await confirmar({
            titulo: 'Reabrir la inscripción',
            mensaje: 'La cartelera vuelve a ser provisional y los turnos, al orden por peso.',
            confirmar: 'Reabrir',
        });
        if (ok) { g.reabrirInscripcion(); avisos.ok('Inscripción reabierta.'); }
    }

    // ------------------------------------------------------------ pintar

    function pintar(cambio = {}) {
        const casado = g.casado;
        const abierta = g.inscripcionAbierta;
        const peleas = casado.peleas;
        const aptas = g.aptas();
        const { detalle } = analizarSinRival(casado, aptas, g.opcionesCasado());

        frase.textContent = peleas.length === 0
            ? 'Todavía no hay peleas casadas.'
            : `${pluralizar(peleas.length, 'pelea casada', 'peleas casadas')} y ${pluralizar(detalle.length, 'ave sin rival', 'aves sin rival')}.`;

        // etapa
        banner.className = `banner ${abierta ? 'provisional' : 'oficial'}`;
        banner.querySelector('svg').replaceWith(icono(abierta ? 'info' : 'candado', { tam: 18 }));
        bannerTexto.replaceChildren(...(abierta
            ? [h('b', {}, 'Cartelera provisional. '), 'Se recalcula con cada inscripción. Al cerrar la inscripción queda oficial y se pueden sortear los turnos.']
            : [h('b', {}, 'Cartelera oficial. '), `Inscripción cerrada el ${formatearFecha(g.evento.cerradaEn)}, ${formatearHora(g.evento.cerradaEn)}. Si se edita o elimina un ave, el casado se recalcula.`]));
        bannerAccion.replaceChildren(...(abierta ? [] : [boton('Reabrir inscripción', { icono: 'candado_abierto', onclick: reabrir })]));

        // controles
        const boleo = g.evento.modoOrden === 'boleo';
        botonPeso.setAttribute('aria-pressed', String(!boleo));
        botonBoleo.setAttribute('aria-pressed', String(boleo));
        for (const b of [botonPeso, botonBoleo]) {
            b.disabled = abierta;
            b.title = abierta ? 'Los turnos se sortean después de cerrar la inscripción.' : '';
        }
        acciones.replaceChildren(
            ...(!abierta && boleo ? [botonResortear] : []),
            orden,
            abierta ? botonCerrar : botonImprimir);

        // cartelera
        const primera = anteriores === null;
        const { nuevas } = compararCasados(anteriores, casado.emparejamientos);
        anteriores = casado.emparejamientos;
        cartelera.actualizar(peleas, primera ? new Set() : nuevas, { escalonar: cambio.tipo === 'orden' });
        panelCartelera.classList.toggle('con-acuerdos', peleas.some((p) => p.porAcuerdo));
        const d = distribucionDiferencias(peleas);
        const marca = (n) => h('span', { class: `medidor n${n}`, 'aria-hidden': 'true' }, h('i'), h('i'), h('i'));
        resumenChips.replaceChildren(
            h('li', {}, marca(0), `${d.iguales} igual peso`),
            h('li', {}, marca(1), `${d.unaOnza} dif. 1 oz`),
            h('li', {}, marca(2), `${d.acuerdo} por acuerdo`));
        resumenChips.hidden = peleas.length === 0;
        cabCartelera.hidden = peleas.length === 0;
        metaCartelera.textContent = `${abierta ? 'Provisional' : 'Oficial'} · ${g.evento.modoOrden === 'boleo' ? 'turnos por boleo' : 'por peso'}`;
        vacioCartelera.replaceChildren(...(peleas.length === 0
            ? [vacio({
                titulo: g.registros.length === 0 ? 'Aún no hay aves inscritas' : 'Todavía no hay peleas casadas',
                texto: 'Dos aves pueden pelear si son del mismo tipo, de cuerdas distintas y su peso difiere hasta 1 onza.',
                acciones: abierta ? [boton('Inscribir ave', { variante: 'primario', icono: 'mas', onclick: () => router.ir('inscripciones', { nueva: '1' }) })] : [],
                compacto: true,
            })]
            : []));

        // sin rival
        sinRival.actualizar(detalle);
        metaSinRival.textContent = detalle.length ? pluralizar(detalle.length, 'ave', 'aves') : '';
        listaSinRival.replaceChildren(detalle.length
            ? sinRival.el
            : vacio({
                titulo: aptas.length ? 'Todas las aves aptas tienen rival' : 'Sin aves aptas',
                texto: aptas.length ? 'Nadie queda por fuera de la cartelera.' : 'Inscribe aves para empezar a casar.',
                compacto: true,
            }));
    }

    pintar();
    return { el, refrescar: pintar, destruir() {} };
}
