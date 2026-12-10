import { h } from '../dom.js';
import { icono } from '../iconos.js';
import { destacar } from '../animar.js';
import { TIPOS_MOV } from '../etiquetas.js';
import { formatearHora, tiempoRelativo } from '../../utils/Formatter.js';
import { punto } from './comunes.js';

/** "Peleas 18 a 19" con un chevron entre las cifras: lo que ese movimiento hizo a la cartelera. */
export function efecto(m) {
    const chips = [];
    const par = (nombre, [antes, despues], tipoMejora) => {
        if (antes === despues) return;
        const mejora = tipoMejora === 'sube' ? despues > antes : despues < antes;
        chips.push(h('span', { class: `efecto ${mejora ? 'mejora' : 'empeora'}`, title: `${nombre}: de ${antes} a ${despues}` },
            h('span', { class: 'efecto-nombre' }, nombre), h('span', { class: 'efecto-cifras' }, String(antes), icono('derecha', { tam: 10 }), String(despues))));
    };
    if (m.peleas) par('Peleas', m.peleas, 'sube');
    if (m.sinRival) par('Sin rival', m.sinRival, 'baja');
    return chips;
}

/** Vuelve a calcular los "hace 5 min" de los movimientos a la vista. */
export function refrescarTiempos(raiz = document) {
    raiz.querySelectorAll('.feed.compacto .mov-hora[data-ts]').forEach((t) => { t.textContent = tiempoRelativo(Number(t.dataset.ts)); });
}

/** Una fila de movimiento: ícono del tipo, título, ave implicada, detalle, efecto en la cartelera y hora. */
export function filaMovimiento(m, { slotDe, compacto = true, accionPor = null }) {
    const tipo = TIPOS_MOV[m.tipo] ?? TIPOS_MOV.datos;
    const ave = m.ave;
    const accion = accionPor?.(m);
    // El efecto en la cartelera va debajo en la lista compacta y a la derecha en la lista completa.
    const pie = (m.peleas || m.sinRival || accion) && h('div', { class: 'mov-pie' }, efecto(m), accion);
    return h('li', { class: 'mov', dataset: { id: m.id } },
        h('span', { class: 'mov-icono', title: tipo.etiqueta }, icono(tipo.icono, { tam: 16 })),
        h('div', { class: 'mov-cuerpo' },
            h('p', { class: 'mov-titulo' }, m.titulo,
                ave && h('span', { class: 'mov-ave' }, punto(slotDe(ave.cuerda)), `${ave.cuerda} · J${ave.jaula}`)),
            m.detalle && h('p', { class: 'mov-detalle' }, m.detalle),
            compacto && pie),
        !compacto && pie,
        h('time', { class: 'mov-hora', datetime: new Date(m.ts).toISOString(), title: new Date(m.ts).toLocaleString('es-CO'), dataset: { ts: m.ts } },
            compacto ? tiempoRelativo(m.ts) : formatearHora(m.ts)));
}

/**
 * Lista compacta de los últimos movimientos. `slotDe` da el color de identidad de la cuerda.
 * Las filas nuevas entran resaltadas; las que ya estaban no se vuelven a crear.
 */
export function crearFeed({ slotDe, limite = 8 }) {
    const lista = h('ol', { class: 'feed compacto' });
    const filas = new Map();
    let inicial = true;

    return {
        el: lista,
        /** @param {object[]} items movimientos, el más reciente primero */
        actualizar(items) {
            const visibles = limite ? items.slice(0, limite) : items;
            const ids = new Set(visibles.map((m) => m.id));
            for (const [id, el] of filas) {
                if (!ids.has(id)) { el.remove(); filas.delete(id); }
            }
            const nuevos = [];
            for (const m of visibles) {
                let el = filas.get(m.id);
                if (!el) {
                    el = filaMovimiento(m, { slotDe });
                    filas.set(m.id, el);
                    nuevos.push(el);
                }
                lista.appendChild(el);
            }
            if (!inicial) nuevos.forEach((el) => destacar(el, 'llega'));
            inicial = false;
        },
    };
}
