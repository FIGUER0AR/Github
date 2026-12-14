/**
 * Enrutador por hash: "#/inscripciones?q=ana&nueva=1".
 * Cada vista es una fábrica que devuelve { el, refrescar(cambio), destruir() }.
 */

export function leerHash(hash = window.location.hash) {
    const [ruta = '', consulta = ''] = hash.replace(/^#\/?/, '').split('?');
    return { ruta: ruta || 'resumen', params: Object.fromEntries(new URLSearchParams(consulta)) };
}

export function crearRouter({ rutas, contenedor, alCambiar }) {
    let actual = null; // { ruta, params, vista }

    function montar() {
        let { ruta, params } = leerHash();
        if (!rutas[ruta]) {
            ruta = 'resumen';
            params = {};
        }
        if (actual) {
            actual.vista.destruir?.();
            actual = null;
        }
        const vista = rutas[ruta]({ params });
        contenedor.replaceChildren(vista.el);
        actual = { ruta, params, vista };
        alCambiar?.(actual);
        window.scrollTo(0, 0);
    }

    return {
        iniciar() {
            window.addEventListener('hashchange', montar);
            montar();
        },
        /** Navega; si ya está en esa ruta con otros parámetros vuelve a montar la vista. */
        ir(ruta, params = {}) {
            const consulta = new URLSearchParams(params).toString();
            const destino = `#/${ruta}${consulta ? `?${consulta}` : ''}`;
            if (window.location.hash === destino) montar();
            else window.location.hash = destino;
        },
        get actual() { return actual; },
        refrescar(cambio) { actual?.vista.refrescar?.(cambio); },
    };
}
