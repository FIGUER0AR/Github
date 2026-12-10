import { h } from './dom.js';
import { icono } from './iconos.js';

let abierto = null;

export function cerrarMenu() {
    if (!abierto) return;
    const { menu, boton, oyentes } = abierto;
    abierto = null;
    oyentes.forEach(([objetivo, tipo, fn, op]) => objetivo.removeEventListener(tipo, fn, op));
    menu.remove();
    boton.setAttribute('aria-expanded', 'false');
}

/**
 * Menú de acciones junto a un botón (el de "más opciones" de cada fila).
 * Flechas para moverse, Enter para elegir, Escape para cerrar y devolver el foco.
 * @param {HTMLElement} boton
 * @param {({etiqueta: string, icono?: string, alHacer: Function, peligro?: boolean, desactivado?: boolean}|{separador: true})[]} items
 */
export function abrirMenu(boton, items) {
    if (abierto && abierto.boton === boton) { cerrarMenu(); return; }
    cerrarMenu();

    const entradas = items.filter((i) => !i.separador);
    const menu = h('div', { class: 'menu', role: 'menu' },
        items.map((i) => (i.separador
            ? h('div', { class: 'menu-separador', role: 'separator' })
            : h('button', {
                type: 'button',
                role: 'menuitem',
                class: `menu-item${i.peligro ? ' peligro' : ''}`,
                disabled: i.desactivado,
                onclick: () => { cerrarMenu(); boton.focus(); i.alHacer(); },
            }, i.icono && icono(i.icono), h('span', {}, i.etiqueta)))),
    );
    document.body.appendChild(menu);
    boton.setAttribute('aria-expanded', 'true');

    // posición: bajo el botón, alineado a su borde derecho; si no cabe, hacia arriba
    const r = boton.getBoundingClientRect();
    const ancho = menu.offsetWidth;
    const alto = menu.offsetHeight;
    const izquierda = Math.max(8, Math.min(window.innerWidth - ancho - 8, r.right - ancho));
    const cabeAbajo = r.bottom + 6 + alto <= window.innerHeight - 8;
    menu.style.left = `${izquierda}px`;
    menu.style.top = `${cabeAbajo ? r.bottom + 6 : Math.max(8, r.top - alto - 6)}px`;

    const botones = [...menu.querySelectorAll('button:not(:disabled)')];
    botones[0]?.focus();

    const alTeclado = (e) => {
        if (e.key === 'Escape') { e.preventDefault(); cerrarMenu(); boton.focus(); return; }
        if (e.key === 'Tab') { cerrarMenu(); return; }
        const i = botones.indexOf(document.activeElement);
        if (e.key === 'ArrowDown') { e.preventDefault(); botones[(i + 1) % botones.length]?.focus(); }
        if (e.key === 'ArrowUp') { e.preventDefault(); botones[(i - 1 + botones.length) % botones.length]?.focus(); }
        if (e.key === 'Home') { e.preventDefault(); botones[0]?.focus(); }
        if (e.key === 'End') { e.preventDefault(); botones.at(-1)?.focus(); }
    };
    const fuera = (e) => { if (!menu.contains(e.target) && !boton.contains(e.target)) cerrarMenu(); };
    const oyentes = [
        [document, 'keydown', alTeclado, false],
        [document, 'pointerdown', fuera, true],
        [window, 'resize', cerrarMenu, false],
        [window, 'scroll', cerrarMenu, true],
    ];
    oyentes.forEach(([objetivo, tipo, fn, op]) => objetivo.addEventListener(tipo, fn, op));
    abierto = { menu, boton, oyentes };
    return entradas.length;
}
