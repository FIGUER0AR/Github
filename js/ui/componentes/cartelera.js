import { h } from '../dom.js';
import { destacar } from '../animar.js';
import { clavePelea } from '../../services/Casado.js';
import { formatearDiferencia, formatearPeso } from '../../utils/Formatter.js';
import { boton, pastilla } from './comunes.js';

/**
 * La cartelera: una fila por pelea, con las dos aves enfrentadas y, en el centro, el medidor de diferencia
 * de peso (igual peso, 1 oz de tolerancia o 2 oz por acuerdo). El color de cada lado es el de su cuerda.
 */
export function crearCartelera({ slotDe, alAnular = null }) {
    const lista = h('ol', { class: 'cartelera' });

    function lado(ave, posicion) {
        return h('div', { class: `lado lado-${posicion}`, style: { '--c': `var(--cuerda-${slotDe(ave.cuerda)})` } },
            h('span', { class: 'lado-barra', 'aria-hidden': 'true' }),
            h('div', { class: 'lado-texto' },
                h('p', { class: 'lado-nombre' }, ave.cuerda),
                h('p', { class: 'lado-detalle' }, h('b', {}, formatearPeso(ave.pesoTotalOnzas)),
                    h('span', { class: 'lado-sep', 'aria-hidden': 'true' }, ' · '),
                    h('span', { class: 'lado-sitio' }, `Frente ${ave.frente} · Jaula ${ave.jaula}`))));
    }

    function medidor(p) {
        const texto = p.porAcuerdo ? `${formatearDiferencia(p.diferencia)}, por acuerdo` : formatearDiferencia(p.diferencia);
        return h('div', { class: 'pelea-centro' },
            h('span', { class: 'pelea-tipo' }, p.a.tipo === p.b.tipo ? p.a.tipo : `${p.a.tipo} / ${p.b.tipo}`),
            h('span', { class: `medidor n${Math.min(2, p.diferencia)}${p.porAcuerdo ? ' acuerdo' : ''}`, role: 'img', 'aria-label': `Diferencia de peso: ${texto}` }, h('i'), h('i'), h('i')),
            h('span', { class: 'pelea-dif' }, formatearDiferencia(p.diferencia)));
    }

    function fila(p, nueva, indice) {
        const extra = h('div', { class: 'pelea-extra' },
            p.porAcuerdo && pastilla('Acuerdo', { tipo: 'warn', icono: 'acuerdo', titulo: 'Cruce concertado por los representantes y comunicado al juez' }),
            p.porAcuerdo && alAnular && boton('Anular', { variante: 'texto', onclick: () => alAnular(p), 'aria-label': `Anular el acuerdo de la pelea ${p.orden}` }));
        const el = h('li', { class: 'pelea', dataset: { clave: clavePelea(p.a, p.b) }, style: { '--i': Math.min(indice, 24) } },
            h('span', { class: 'pelea-orden' }, h('span', { class: 'sr-solo' }, 'Pelea '), String(p.orden)),
            lado(p.a, 'a'), medidor(p), lado(p.b, 'b'), extra);
        if (nueva) destacar(el, 'llega');
        return el;
    }

    return {
        el: lista,
        /**
         * @param {object[]} peleas
         * @param {Set<string>} nuevas  claves de las peleas que no estaban antes
         * @param {{escalonar?: boolean}} opciones  escalonar: las filas entran una tras otra (al cambiar el orden)
         */
        actualizar(peleas, nuevas = new Set(), { escalonar = false } = {}) {
            lista.classList.toggle('escalona', escalonar);
            lista.replaceChildren(...peleas.map((p, i) => fila(p, nuevas.has(clavePelea(p.a, p.b)), i)));
        },
    };
}
