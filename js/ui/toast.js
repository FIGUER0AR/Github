import { h } from './dom.js';
import { icono } from './iconos.js';

/**
 * Avisos breves. `role="status"` (o "alert" si es un error) los anuncia a lectores de pantalla.
 * Un aviso puede traer una acción, como "Deshacer", que sigue disponible mientras el aviso está a la vista.
 */
export function crearAvisos() {
    const caja = h('div', { class: 'avisos', role: 'region', 'aria-label': 'Avisos' });
    document.body.appendChild(caja);

    function quitar(el) {
        if (!el.isConnected) return;
        el.classList.add('sale');
        const fin = () => el.remove();
        el.addEventListener('animationend', fin, { once: true });
        setTimeout(fin, 400);
    }

    /**
     * @param {string} texto
     * @param {{tipo?: 'ok'|'error'|'info', accion?: {etiqueta: string, alHacer: Function}, duracion?: number}} opciones
     */
    function mostrar(texto, { tipo = 'ok', accion = null, duracion } = {}) {
        const ms = duracion ?? (tipo === 'error' ? 9000 : accion ? 8000 : 4500);
        const nombreIcono = tipo === 'error' ? 'aviso' : tipo === 'info' ? 'info' : 'ok';
        const aviso = h('div', { class: `aviso aviso-${tipo}`, role: tipo === 'error' ? 'alert' : 'status' },
            icono(nombreIcono, { clase: 'aviso-icono' }),
            h('p', { class: 'aviso-texto' }, texto),
            accion && h('button', {
                type: 'button',
                class: 'aviso-accion',
                onclick: () => { quitar(aviso); accion.alHacer(); },
            }, accion.etiqueta),
            h('button', { type: 'button', class: 'aviso-cerrar', 'aria-label': 'Cerrar aviso', onclick: () => quitar(aviso) }, icono('cerrar', { tam: 14 })),
        );
        caja.appendChild(aviso);
        // como máximo tres a la vista: los más viejos salen (los que ya están saliendo no cuentan,
        // porque siguen en el DOM hasta que termina su animación)
        const vigentes = [...caja.children].filter((e) => !e.classList.contains('sale'));
        vigentes.slice(0, Math.max(0, vigentes.length - 3)).forEach(quitar);
        if (ms > 0) setTimeout(() => quitar(aviso), ms);
        return aviso;
    }

    return {
        ok: (texto, opciones) => mostrar(texto, { ...opciones, tipo: 'ok' }),
        error: (texto, opciones) => mostrar(texto, { ...opciones, tipo: 'error' }),
        info: (texto, opciones) => mostrar(texto, { ...opciones, tipo: 'info' }),
    };
}
