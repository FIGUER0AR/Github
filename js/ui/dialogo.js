import { h } from './dom.js';
import { icono } from './iconos.js';

/**
 * Diálogo modal sobre <dialog>: el navegador se encarga del foco atrapado, de Escape y de la capa de fondo.
 * Devuelve una promesa que se resuelve con el valor del botón pulsado, o `null` si se cerró sin elegir;
 * la promesa trae además `cerrar(valor)` para cerrarlo desde fuera.
 *
 * @param {object} cfg
 * @param {string} cfg.titulo
 * @param {string} [cfg.descripcion]
 * @param {Node|Node[]} [cfg.cuerpo]
 * @param {{etiqueta: string, valor?: any, variante?: 'primario'|'peligro'|'secundario', alHacer?: (cerrar: Function) => void}[]} [cfg.acciones]
 * @param {boolean} [cfg.enfocarCancelar]
 */
export function abrirDialogo({ titulo, descripcion = '', cuerpo = null, acciones = [], ancho = 460, enfocarCancelar = false, clase = '' }) {
    let cerrarDialogo = () => {};
    const promesa = new Promise((resolver) => {
        const dialogo = h('dialog', { class: `dialogo ${clase}`.trim(), style: { '--ancho': `${ancho}px` }, 'aria-labelledby': 'dialogo-titulo' });
        let valor = null;
        const cerrar = (v = null) => { valor = v; dialogo.close(); };
        cerrarDialogo = cerrar;

        const botones = acciones.map((a) => h('button', {
            type: 'button',
            class: `boton ${a.variante === 'primario' ? 'primario' : a.variante === 'peligro' ? 'peligro' : ''}`.trim(),
            onclick: () => (a.alHacer ? a.alHacer(cerrar) : cerrar(a.valor ?? a.etiqueta)),
        }, a.etiqueta));

        dialogo.append(
            h('header', { class: 'dialogo-cabecera' },
                h('h2', { id: 'dialogo-titulo' }, titulo),
                h('button', { type: 'button', class: 'icono-boton', 'aria-label': 'Cerrar', onclick: () => cerrar(null) }, icono('cerrar')),
            ),
            descripcion && h('p', { class: 'dialogo-descripcion' }, descripcion),
            cuerpo && h('div', { class: 'dialogo-cuerpo' }, cuerpo),
            botones.length > 0 && h('footer', { class: 'dialogo-pie' }, botones),
        );

        dialogo.addEventListener('close', () => { dialogo.remove(); resolver(valor); });
        // clic en la capa de fondo: se cierra sin elegir
        dialogo.addEventListener('pointerdown', (e) => { if (e.target === dialogo) cerrar(null); });
        document.body.appendChild(dialogo);
        dialogo.showModal();
        if (enfocarCancelar) botones[0]?.focus();
    });
    promesa.cerrar = (v) => cerrarDialogo(v);
    return promesa;
}

/** Confirmación sí/no. Con `peligro` el botón de confirmar es rojo y el foco empieza en "Cancelar". */
export function confirmar({ titulo, mensaje, confirmar: etiqueta = 'Confirmar', cancelar = 'Cancelar', peligro = false, cuerpo = null }) {
    return abrirDialogo({
        titulo,
        descripcion: mensaje,
        cuerpo,
        enfocarCancelar: peligro,
        acciones: [
            { etiqueta: cancelar, valor: false },
            { etiqueta, valor: true, variante: peligro ? 'peligro' : 'primario' },
        ],
    }).then((v) => v === true);
}
