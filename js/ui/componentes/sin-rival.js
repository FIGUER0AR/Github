import { h } from '../dom.js';
import { icono } from '../iconos.js';
import { abrirDialogo } from '../dialogo.js';
import { MOTIVOS_SIN_RIVAL } from '../etiquetas.js';
import { ErrorDeCampo } from '../../models/Errores.js';
import { formatearDiferencia, formatearPeso } from '../../utils/Formatter.js';
import { alerta, boton, pastilla, punto } from './comunes.js';

/**
 * Las aves que no consiguieron rival, cada una con la razón y su ave más cercana.
 * Si hay otra ave sin rival a 2 oz o menos, se puede cruzar por acuerdo de los representantes.
 */
export function crearSinRival({ slotDe, alCruzar }) {
    const lista = h('ul', { class: 'sin-rival' });

    function tarjeta(d) {
        const { ave, masCercana, candidatasAcuerdo } = d;
        return h('li', { class: 'sr', style: { '--c': `var(--cuerda-${slotDe(ave.cuerda)})` } },
            h('div', { class: 'sr-cabecera' },
                punto(slotDe(ave.cuerda)),
                h('span', { class: 'sr-nombre' }, ave.cuerda),
                h('span', { class: 'sr-peso' }, formatearPeso(ave.pesoTotalOnzas))),
            h('p', { class: 'sr-meta' }, `${ave.tipo} · Jaula ${ave.jaula} · Frente ${ave.frente}`),
            h('div', { class: 'sr-motivo' }, pastilla(MOTIVOS_SIN_RIVAL[d.codigo], { tipo: 'neutra' })),
            h('p', { class: 'sr-razon' }, d.texto),
            masCercana && h('p', { class: 'sr-cercana' },
                'Más cercana: ', h('b', {}, masCercana.ave.cuerda), ` · J${masCercana.ave.jaula} · ${formatearPeso(masCercana.ave.pesoTotalOnzas)} · ${formatearDiferencia(masCercana.diferencia)}`),
            candidatasAcuerdo.length > 0
                && boton(`Cruzar por acuerdo (${candidatasAcuerdo.length})`, { icono: 'acuerdo', onclick: () => alCruzar(d) }));
    }

    return {
        el: lista,
        actualizar(detalle) {
            lista.replaceChildren(...detalle.map(tarjeta));
        },
    };
}

/** Diálogo para elegir con qué ave se cruza por acuerdo y dejar la constancia para el juez. */
export function dialogoAcuerdo({ g, avisos, slotDe }, d) {
    const { ave, candidatasAcuerdo } = d;
    let elegida = null;
    const error = h('div', { class: 'dialogo-error' });
    const nota = h('textarea', { rows: 2, maxlength: 200, placeholder: 'Quiénes lo acordaron, por ejemplo', 'aria-label': 'Constancia para el juez (opcional)' });

    const situacion = ({ ave: otra, directa = true, cambios = 0 }) => [
        otra.tipo !== ave.tipo && otra.tipo,
        directa ? 'También sin rival' : `Ya pelea · se reacomoda${cambios === 1 ? ' 1 pelea' : `n ${cambios} peleas`}`,
    ].filter(Boolean).join(' · ');

    const opciones = candidatasAcuerdo.map((c, i) => h('label', { class: 'opcion', style: { '--c': `var(--cuerda-${slotDe(c.ave.cuerda)})` } },
        h('input', { type: 'radio', name: 'rival', value: c.ave.id, checked: i === 0, onchange: () => { elegida = c.ave; } }),
        h('span', { class: 'opcion-cuerpo' },
            h('span', { class: 'opcion-titulo' }, punto(slotDe(c.ave.cuerda)), c.ave.cuerda),
            h('span', { class: 'opcion-detalle' }, `${formatearPeso(c.ave.pesoTotalOnzas)} · Jaula ${c.ave.jaula} · Frente ${c.ave.frente}`),
            h('span', { class: 'opcion-detalle' }, situacion(c))),
        h('span', { class: 'opcion-dif' }, formatearDiferencia(c.diferencia))));
    elegida = candidatasAcuerdo[0]?.ave ?? null;

    const cuerpo = [
        h('p', { class: 'dialogo-resumen' }, h('b', {}, ave.cuerda), ` · ${formatearPeso(ave.pesoTotalOnzas)} · Jaula ${ave.jaula} (${ave.tipo.toLowerCase()})`),
        h('fieldset', { class: 'opciones' }, h('legend', {}, 'Cruzar con'), opciones),
        h('label', { class: 'campo' }, h('span', { class: 'campo-etiqueta' }, 'Constancia para el juez (opcional)'), nota),
        error,
    ];

    return abrirDialogo({
        titulo: 'Cruzar por acuerdo',
        descripcion: `Hasta ${d.limiteAcuerdo} oz de diferencia, si los representantes de ambas cuerdas lo aceptan. Si el rival ya tiene pelea, el panel reacomoda la cartelera sin perder ninguna. El acuerdo se informa al juez para su constancia.`,
        cuerpo,
        acciones: [
            { etiqueta: 'Cancelar', valor: false },
            {
                etiqueta: 'Cruzar por acuerdo',
                variante: 'primario',
                alHacer: (cerrar) => {
                    error.replaceChildren();
                    try {
                        const antes = g.casado.peleas.length;
                        g.acordarCruce(ave.id, elegida.id, nota.value);
                        const suma = g.casado.peleas.length - antes;
                        avisos.ok(`Cruce por acuerdo: ${ave.cuerda} con ${elegida.cuerda}.${suma > 0 ? ` La cartelera suma ${suma === 1 ? 'una pelea' : `${suma} peleas`}.` : ''}`, {
                            accion: { etiqueta: 'Anular', alHacer: () => g.anularAcuerdo(ave.id, elegida.id) },
                        });
                        cerrar(true);
                    } catch (e) {
                        if (!(e instanceof ErrorDeCampo)) throw e;
                        error.replaceChildren(alerta(e.message));
                    }
                },
            },
        ],
    });
}
