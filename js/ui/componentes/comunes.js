import { h } from '../dom.js';
import { icono } from '../iconos.js';

/** Punto de color de una cuerda. El color nunca va solo: siempre al lado del nombre. */
export const punto = (slot, clase = '') =>
    h('span', { class: `punto ${clase}`.trim(), style: { '--c': `var(--cuerda-${slot})` }, 'aria-hidden': 'true' });

/** Etiqueta de estado: color + ícono + palabra. tipo: pos | neg | warn | neutra */
export function pastilla(texto, { tipo = 'neutra', icono: nombre = null, titulo = '' } = {}) {
    return h('span', { class: `pastilla ${tipo}`, title: titulo || null },
        nombre && icono(nombre, { tam: 12 }), texto);
}

export function boton(etiqueta, { variante = '', icono: nombre = null, onclick = null, type = 'button', ...resto } = {}) {
    return h('button', { type, class: `boton ${variante}`.trim(), onclick, ...resto }, nombre && icono(nombre), etiqueta);
}

export function botonIcono(nombreIcono, etiqueta, onclick, extra = {}) {
    return h('button', { type: 'button', class: 'icono-boton', 'aria-label': etiqueta, title: etiqueta, onclick, ...extra }, icono(nombreIcono));
}

/** Título de pantalla con su frase de hallazgo y las acciones principales. */
export function cabecera({ titulo, texto = '', acciones = [] }) {
    return h('header', { class: 'vista-cabecera' },
        h('div', { class: 'vista-titulo' },
            h('h1', {}, titulo),
            h('p', { class: 'vista-texto' }, texto)),
        acciones.length > 0 && h('div', { class: 'vista-acciones' }, acciones));
}

export function panel({ titulo, meta = null, clase = '', acciones = null, id = null }, ...contenido) {
    return h('section', { class: `panel ${clase}`.trim(), id, 'aria-label': titulo },
        (titulo || meta) && h('header', { class: 'panel-cabecera' },
            h('h2', {}, titulo),
            meta && h('span', { class: 'panel-meta' }, meta),
            acciones),
        contenido);
}

/** Estado vacío: dice qué falta y qué hacer, sin ilustraciones. */
export function vacio({ titulo, texto = '', acciones = [], compacto = false }) {
    return h('div', { class: `vacio${compacto ? ' compacto' : ''}` },
        h('p', { class: 'vacio-titulo' }, titulo),
        texto && h('p', { class: 'vacio-texto' }, texto),
        acciones.length > 0 && h('div', { class: 'vacio-acciones' }, acciones));
}

/** Avisos en línea dentro de un formulario o panel. */
export function alerta(texto, { tipo = 'warn', id = null } = {}) {
    return h('div', { class: `alerta alerta-${tipo}`, role: tipo === 'info' ? 'status' : 'alert', id },
        icono(tipo === 'info' ? 'info' : 'aviso', { tam: 16 }), h('p', {}, texto));
}

/** Cuatro puntos por frente: llenos hasta las aves inscritas. */
export function puntosFrente(n, maximo = 4) {
    return h('span', { class: 'frente-puntos', role: 'img', 'aria-label': `${n} de ${maximo} aves` },
        Array.from({ length: maximo }, (_, i) => h('i', { class: i < n ? 'lleno' : '' })));
}
