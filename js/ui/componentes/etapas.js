import { h } from '../dom.js';
import { icono } from '../iconos.js';
import { formatearFecha, formatearHora, pluralizar } from '../../utils/Formatter.js';

/**
 * El recorrido del evento en cuatro pasos: inscripción, casado, turnos y cartelera impresa.
 * Cada paso dice en qué estado está (hecho, en curso o por hacer) con ícono y texto.
 */
export function crearEtapas() {
    const lista = h('ol', { class: 'etapas' });
    return {
        el: lista,
        actualizar(g, resumen) {
            const cerrada = !g.inscripcionAbierta;
            const impresiones = g.movimientos.items.filter((m) => m.tipo === 'impresion' && (!g.evento.cerradaEn || m.ts >= g.evento.cerradaEn)).length;
            const pasos = [
                {
                    titulo: 'Inscripción',
                    estado: cerrada ? 'hecho' : 'actual',
                    texto: cerrada
                        ? `Cerrada el ${formatearFecha(g.evento.cerradaEn)}, ${formatearHora(g.evento.cerradaEn)}`
                        : `Abierta: ${pluralizar(resumen.aves, 'ave')} inscritas`,
                },
                {
                    titulo: 'Casado',
                    estado: cerrada ? 'hecho' : 'pendiente',
                    texto: cerrada
                        ? `Oficial: ${pluralizar(resumen.peleas, 'pelea')}, ${pluralizar(resumen.sinRival, 'ave sin rival', 'aves sin rival')}`
                        : `Provisional: ${pluralizar(resumen.peleas, 'pelea')} por ahora`,
                },
                {
                    titulo: 'Turnos',
                    estado: !cerrada ? 'pendiente' : g.evento.modoOrden === 'boleo' ? 'hecho' : 'actual',
                    texto: !cerrada
                        ? 'Se ordenan al cerrar la inscripción'
                        : g.evento.modoOrden === 'boleo' ? 'Sorteados por boleo' : 'Por peso; se pueden sortear',
                },
                {
                    titulo: 'Cartelera impresa',
                    estado: impresiones > 0 ? 'hecho' : cerrada ? 'actual' : 'pendiente',
                    texto: impresiones > 0 ? `${pluralizar(impresiones, 'impresión', 'impresiones')}` : 'Aún no se imprime',
                },
            ];
            lista.replaceChildren(...pasos.map((p) => h('li', { class: `etapa ${p.estado}`, 'aria-current': p.estado === 'actual' ? 'step' : null },
                h('span', { class: 'etapa-marca', 'aria-hidden': 'true' }, p.estado === 'hecho' ? icono('ok', { tam: 12 }) : null),
                h('div', { class: 'etapa-texto' },
                    h('p', { class: 'etapa-titulo' }, p.titulo, h('span', { class: 'sr-solo' }, p.estado === 'hecho' ? ' (hecho)' : p.estado === 'actual' ? ' (en curso)' : ' (pendiente)')),
                    h('p', { class: 'etapa-detalle' }, p.texto)))));
        },
    };
}
