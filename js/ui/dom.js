/**
 * Ayudas para construir la interfaz con el DOM.
 * El texto siempre entra como nodo de texto (nunca como HTML), así lo que escribe el usuario
 * (nombres de cuerda, ciudades, notas) no puede inyectar marcado.
 */

const PROPIEDADES = new Set(['value', 'checked', 'indeterminate']);

function aplicar(el, props) {
    for (const [clave, valor] of Object.entries(props ?? {})) {
        if (valor == null || valor === false) continue;
        if (clave === 'class') {
            el.className = valor;
        } else if (clave === 'dataset') {
            Object.assign(el.dataset, valor);
        } else if (clave === 'style' && typeof valor === 'object') {
            for (const [k, v] of Object.entries(valor)) {
                if (k.startsWith('--')) el.style.setProperty(k, v);
                else el.style[k] = v;
            }
        } else if (clave.startsWith('on') && typeof valor === 'function') {
            el.addEventListener(clave.slice(2).toLowerCase(), valor);
        } else if (PROPIEDADES.has(clave)) {
            el[clave] = valor;
        } else if (valor === true) {
            el.setAttribute(clave, '');
        } else {
            el.setAttribute(clave, valor);
        }
    }
}

export function agregar(el, hijos) {
    for (const hijo of hijos) {
        if (hijo == null || hijo === false || hijo === true) continue;
        if (Array.isArray(hijo)) agregar(el, hijo);
        else if (hijo instanceof Node) el.appendChild(hijo);
        else el.appendChild(document.createTextNode(String(hijo)));
    }
    return el;
}

export function h(etiqueta, props = {}, ...hijos) {
    const el = document.createElement(etiqueta);
    aplicar(el, props);
    return agregar(el, hijos);
}

export function vaciar(el) {
    el.replaceChildren();
    return el;
}

let contadorId = 0;
/** Identificador único para enlazar etiquetas con sus campos. */
export function nuevoId(prefijo = 'id') {
    contadorId += 1;
    return `${prefijo}-${contadorId}`;
}

/** Color de identidad de una cuerda, listo para usarse como `style: { '--c': ... }`. */
export const colorCuerda = (slot) => `var(--cuerda-${slot})`;

/** Descarga un texto como archivo. */
export function descargar(nombre, contenido, tipo = 'text/plain') {
    const url = URL.createObjectURL(new Blob([contenido], { type: `${tipo};charset=utf-8` }));
    const a = h('a', { href: url, download: nombre });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Ejecuta `fn` como mucho una vez por fotograma. */
export function porFotograma(fn) {
    let pendiente = false;
    return (...args) => {
        if (pendiente) return;
        pendiente = true;
        requestAnimationFrame(() => { pendiente = false; fn(...args); });
    };
}

/** Retrasa `fn` hasta que pasen `ms` sin nuevas llamadas. */
export function retrasar(fn, ms = 160) {
    let t = 0;
    return (...args) => {
        clearTimeout(t);
        t = setTimeout(() => fn(...args), ms);
    };
}
