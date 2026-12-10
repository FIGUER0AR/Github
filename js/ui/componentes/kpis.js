import { h } from '../dom.js';
import { icono } from '../iconos.js';
import { contar } from '../animar.js';
import { pluralizar } from '../../utils/Formatter.js';

/**
 * Franja de cifras del evento: un contenedor dividido, sin tarjetas sueltas ni íconos decorativos.
 * Cada celda es un enlace a la pantalla donde se trabaja esa cifra.
 */
const CELDAS = [
    { clave: 'peleas', etiqueta: 'Peleas casadas', ruta: 'emparejamientos', lider: true },
    { clave: 'aves', etiqueta: 'Aves inscritas', ruta: 'inscripciones' },
    { clave: 'sinRival', etiqueta: 'Sin rival', ruta: 'emparejamientos' },
    { clave: 'cuerdas', etiqueta: 'Cuerdas', ruta: 'inscripciones' },
    { clave: 'jaulas', etiqueta: 'Jaulas ocupadas', ruta: 'inscripciones' },
];

export function crearKpis() {
    const partes = {};
    const el = h('div', { class: 'kpis' }, CELDAS.map((c) => {
        const valor = h('span', { class: 'kpi-numero' }, '0');
        const total = h('span', { class: 'kpi-total' });
        const sub = h('p', { class: 'kpi-sub' });
        const celda = h('a', { class: `kpi${c.lider ? ' kpi-lider' : ''}`, href: `#/${c.ruta}` },
            h('p', { class: 'kpi-etiqueta' }, c.etiqueta, icono('derecha', { tam: 12, clase: 'kpi-flecha' })),
            h('p', { class: 'kpi-valor' }, valor, total),
            sub);
        partes[c.clave] = { celda, valor, total, sub };
        return celda;
    }));

    function actualizar(r) {
        contar(partes.peleas.valor, r.peleas);
        partes.peleas.sub.textContent = r.peleas === 0
            ? 'ninguna todavía'
            : r.porAcuerdo ? `${pluralizar(r.porAcuerdo, 'por acuerdo', 'por acuerdo')}` : 'todas por peso';

        contar(partes.aves.valor, r.aves);
        partes.aves.sub.textContent = `${pluralizar(r.gallos, 'gallo')} · ${pluralizar(r.pollos, 'pollo')}`;

        contar(partes.sinRival.valor, r.sinRival);
        if (r.sinRival > 0) partes.sinRival.celda.dataset.estado = 'aviso';
        else delete partes.sinRival.celda.dataset.estado;
        partes.sinRival.sub.replaceChildren(
            ...(r.sinRival > 0
                ? [icono('aviso', { tam: 12, clase: 'kpi-aviso' }), `${pluralizar(r.sinRivalGallos, 'gallo')} · ${pluralizar(r.sinRivalPollos, 'pollo')}`]
                : [r.aptas > 0 ? 'todas tienen rival' : 'sin aves aptas']));

        contar(partes.cuerdas.valor, r.cuerdas);
        partes.cuerdas.sub.textContent = pluralizar(r.frentes, 'frente');

        contar(partes.jaulas.valor, r.jaulasOcupadas);
        partes.jaulas.total.textContent = ` / ${r.jaulasTotales}`;
        partes.jaulas.sub.textContent = pluralizar(r.jaulasLibres, 'libre');
    }

    return { el, actualizar };
}
