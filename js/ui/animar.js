/** Movimiento del panel: todo se apaga si la persona pidió menos movimiento. */

export const sinMovimiento = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const salida = (t) => 1 - (1 - t) ** 3;

/** Lleva un número visible desde su valor anterior hasta el nuevo. */
export function contar(el, hasta, { dur = 650, formato = (n) => String(Math.round(n)) } = {}) {
    const desde = Number.isFinite(el._valor) ? el._valor : 0;
    el._valor = hasta;
    cancelAnimationFrame(el._cuadro);
    if (sinMovimiento() || desde === hasta || !document.hasFocus()) {
        el.textContent = formato(hasta);
        return;
    }
    const t0 = performance.now();
    const paso = (ahora) => {
        const t = Math.min(1, (ahora - t0) / dur);
        el.textContent = formato(desde + (hasta - desde) * salida(t));
        if (t < 1) el._cuadro = requestAnimationFrame(paso);
        else el.textContent = formato(hasta);
    };
    el._cuadro = requestAnimationFrame(paso);
}

/** Resalta un elemento recién llegado o cambiado; la clase se quita sola al terminar. */
export function destacar(el, clase = 'llega') {
    if (!el || sinMovimiento()) return;
    el.classList.remove(clase);
    void el.offsetWidth; // reinicia la animación si ya la tenía
    el.classList.add(clase);
    el.addEventListener('animationend', () => el.classList.remove(clase), { once: true });
}
