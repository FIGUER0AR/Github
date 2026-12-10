import { h } from '../dom.js';
import { destacar } from '../animar.js';
import { formatearPeso } from '../../utils/Formatter.js';

/**
 * Una casilla por jaula, pintada con el color de la cuerda del ave que la ocupa.
 * Un punto ámbar marca las aves sin rival; la casilla vacía queda apagada y la no apta, solo con borde.
 */
export function crearMapaJaulas({ slotDe }) {
    const rejilla = h('div', { class: 'jaulas', role: 'img' });
    const leyenda = h('ul', { class: 'leyenda' },
        h('li', {}, h('span', { class: 'muestra-jaula libre' }), 'Libre'),
        h('li', {}, h('span', { class: 'muestra-jaula', style: { '--c': 'var(--cuerda-0)' } }), 'Ocupada (color = cuerda)'),
        h('li', {}, h('span', { class: 'muestra-jaula sin-rival', style: { '--c': 'var(--cuerda-0)' } }), 'Sin rival'),
        h('li', {}, h('span', { class: 'muestra-jaula no-apta', style: { '--c': 'var(--cuerda-0)' } }), 'No apta'));
    const el = h('div', { class: 'mapa' }, rejilla, leyenda);
    let celdas = [];
    let ocupadasAntes = null;

    return {
        el,
        /** @param {{numero:number, ave:object|null}[]} mapa  @param {Set<object>} sinRival */
        actualizar(mapa, sinRival) {
            if (celdas.length !== mapa.length) {
                celdas = mapa.map((c) => h('div', { class: 'jaula' }, String(c.numero)));
                rejilla.replaceChildren(...celdas);
            }
            const ocupadas = new Set(mapa.filter((c) => c.ave).map((c) => c.numero));
            mapa.forEach(({ numero, ave }, i) => {
                const celda = celdas[i];
                const clases = ['jaula'];
                let titulo = `Jaula ${numero}: libre`;
                if (ave) {
                    clases.push('ocupada');
                    if (!ave.apta) clases.push('no-apta');
                    else if (sinRival.has(ave)) clases.push('sin-rival');
                    celda.style.setProperty('--c', `var(--cuerda-${slotDe(ave.cuerda)})`);
                    titulo = `Jaula ${numero}: ${ave.cuerda}, frente ${ave.frente}, ${ave.tipo.toLowerCase()} de ${formatearPeso(ave.pesoTotalOnzas)}`
                        + (!ave.apta ? ', no apta' : sinRival.has(ave) ? ', sin rival' : '');
                } else {
                    celda.style.removeProperty('--c');
                }
                const nueva = ave && ocupadasAntes && !ocupadasAntes.has(numero);
                celda.className = clases.join(' ');
                celda.title = titulo;
                if (nueva) destacar(celda, 'llega');
            });
            ocupadasAntes = ocupadas;
            const ocupadasN = ocupadas.size;
            rejilla.setAttribute('aria-label', `Mapa de ${mapa.length} jaulas: ${ocupadasN} ocupadas y ${mapa.length - ocupadasN} libres.`);
        },
    };
}
