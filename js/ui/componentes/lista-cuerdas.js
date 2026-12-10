import { h } from '../dom.js';
import { icono } from '../iconos.js';
import { pluralizar } from '../../utils/Formatter.js';
import { puntosFrente } from './comunes.js';

/**
 * Una fila por cuerda: su color de identidad, cuántas aves tiene, cuántas pelean y cuántas quedan
 * sin rival, y sus frentes con cuatro puntos cada uno (la regla de las 4 aves por frente, a la vista).
 * Las filas se reutilizan entre actualizaciones para que las barras se muevan en lugar de saltar.
 */
export function crearListaCuerdas({ slotDe }) {
    const lista = h('ol', { class: 'cuerdas' });
    const filas = new Map();

    function crearFila() {
        const nombre = h('span', { class: 'cuerda-nombre' });
        const total = h('span', { class: 'cuerda-total' });
        const enPelea = h('span', { class: 'barra-pelea' });
        const sinRival = h('span', { class: 'barra-sin' });
        const noAptas = h('span', { class: 'barra-no' });
        const meta = h('span', { class: 'cuerda-meta-texto' });
        const frentes = h('span', { class: 'cuerda-frentes' });
        const el = h('li', { class: 'cuerda' },
            h('div', { class: 'cuerda-cabecera' }, h('span', { class: 'punto' }), nombre, total),
            h('div', { class: 'cuerda-barra', 'aria-hidden': 'true' }, enPelea, sinRival, noAptas),
            h('div', { class: 'cuerda-pie' }, meta, frentes));
        return { el, nombre, total, enPelea, sinRival, noAptas, meta, frentes };
    }

    return {
        el: lista,
        actualizar(cuerdas) {
            const mayor = Math.max(1, ...cuerdas.map((c) => c.total));
            const vistas = new Set();
            cuerdas.forEach((c) => {
                vistas.add(c.clave);
                let fila = filas.get(c.clave);
                if (!fila) {
                    fila = crearFila();
                    filas.set(c.clave, fila);
                }
                fila.el.style.setProperty('--c', `var(--cuerda-${slotDe(c.cuerda)})`);
                fila.nombre.textContent = c.cuerda;
                fila.total.textContent = pluralizar(c.total, 'ave');
                const ancho = (n) => `${(n / mayor) * 100}%`;
                fila.enPelea.style.width = ancho(c.enPelea);
                fila.sinRival.style.width = ancho(c.sinRival);
                fila.noAptas.style.width = ancho(c.noAptas);

                const partes = [`${c.enPelea} en pelea`];
                fila.meta.replaceChildren(
                    ...partes,
                    ...(c.sinRival > 0 ? [' · ', h('span', { class: 'texto-aviso' }, icono('aviso', { tam: 12 }), `${c.sinRival} sin rival`)] : []),
                    ...(c.noAptas > 0 ? [' · ', `${c.noAptas} no ${c.noAptas === 1 ? 'apta' : 'aptas'}`] : []),
                );
                fila.frentes.replaceChildren(...[...c.frentes.entries()].sort((a, b) => a[0] - b[0]).map(([f, n]) =>
                    h('span', { class: 'frente-grupo', title: `Frente ${f}: ${n} de 4 aves` }, h('span', { class: 'frente-numero' }, `F${f}`), puntosFrente(n))));
                lista.appendChild(fila.el); // reubica según el orden actual
            });
            for (const [clave, fila] of filas) {
                if (!vistas.has(clave)) { fila.el.remove(); filas.delete(clave); }
            }
        },
    };
}
