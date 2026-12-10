import { h } from '../dom.js';

/**
 * Pestañas que filtran una misma lista, cada una con su conteo.
 * Flechas izquierda/derecha cambian de pestaña; solo la activa entra en el orden de tabulación.
 */
export function crearPestanas({ items, activa, alCambiar, etiqueta, panelId = null }) {
    const botones = new Map();
    const el = h('div', { class: 'pestanas', role: 'tablist', 'aria-label': etiqueta });

    function marcar(clave, { enfocar = false } = {}) {
        for (const [k, b] of botones) {
            const esta = k === clave;
            b.setAttribute('aria-selected', String(esta));
            b.tabIndex = esta ? 0 : -1;
            if (esta && enfocar) b.focus();
        }
    }

    for (const it of items) {
        const cuenta = h('span', { class: 'pestana-cuenta' }, '0');
        const b = h('button', {
            type: 'button', role: 'tab', class: 'pestana', 'aria-controls': panelId,
            onclick: () => { marcar(it.clave); alCambiar(it.clave); },
            onkeydown: (e) => {
                const claves = items.map((i) => i.clave);
                const i = claves.indexOf(it.clave);
                const siguiente = e.key === 'ArrowRight' ? claves[(i + 1) % claves.length]
                    : e.key === 'ArrowLeft' ? claves[(i - 1 + claves.length) % claves.length]
                        : e.key === 'Home' ? claves[0] : e.key === 'End' ? claves.at(-1) : null;
                if (siguiente) { e.preventDefault(); marcar(siguiente, { enfocar: true }); alCambiar(siguiente); }
            },
        }, it.etiqueta, cuenta);
        b._cuenta = cuenta;
        botones.set(it.clave, b);
        el.appendChild(b);
    }
    marcar(activa);

    return {
        el,
        marcar,
        contar(conteos) {
            for (const [k, b] of botones) b._cuenta.textContent = String(conteos[k] ?? 0);
        },
    };
}
