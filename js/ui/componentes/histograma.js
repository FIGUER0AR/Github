import { h } from '../dom.js';
import { formatearPeso, pluralizar } from '../../utils/Formatter.js';

const NS = 'http://www.w3.org/2000/svg';
const ALTO = 204;
const MARGEN = { izq: 30, der: 4, arriba: 10, abajo: 28 };
const SEPARACION = 2;   // espacio entre las dos partes de una barra
const MIN_ENTRE_ETIQUETAS = 74;

const svg = (tag, attrs = {}, padre) => {
    const el = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) if (v != null) el.setAttribute(k, v);
    padre?.appendChild(el);
    return el;
};

/** Marcas redondas para el eje vertical (enteros): la última queda por encima del mayor valor. */
function marcas(max) {
    const paso = [1, 2, 5, 10, 20, 50].find((p) => max / p <= 4) ?? 100;
    const tope = Math.ceil((max + 0.0001) / paso) * paso;
    const lista = [];
    for (let v = 0; v <= tope; v += paso) lista.push(v);
    return lista;
}

const etiquetaPeso = (oz) => (oz % 16 === 0 ? `${oz / 16} lb` : `${Math.floor(oz / 16)} lb ${oz % 16}`);

/**
 * Aves aptas por peso, apiladas en "con rival" y "sin rival".
 * Con intervalos de 1 oz se ve exactamente por qué sobra un ave: nadie más cae dentro de su tolerancia.
 */
export function crearHistograma() {
    const lienzo = h('div', { class: 'histo-lienzo' });
    const leyenda = h('ul', { class: 'leyenda' },
        h('li', {}, h('span', { class: 'muestra', style: { '--c': 'var(--accent)' } }), 'Con rival'),
        h('li', {}, h('span', { class: 'muestra', style: { '--c': 'var(--warn)' } }), 'Sin rival'));
    const info = h('div', { class: 'histo-info', role: 'tooltip' });
    const tabla = h('details', { class: 'detalle' }, h('summary', {}, 'Ver como tabla'), h('div', { class: 'detalle-cuerpo' }));
    const el = h('div', { class: 'histo' }, leyenda, h('div', { class: 'histo-caja' }, lienzo, info), tabla);

    let datos = { ancho: 1, bins: [] };
    let previo = new Map();
    let animarEntrada = true;
    let dibujado = false;

    function dibujar() {
        const { ancho, bins } = datos;
        lienzo.replaceChildren();
        if (bins.length === 0) { dibujado = true; return; }
        if (!lienzo.clientWidth) return;   // aún no está en pantalla: lo dibuja el observador al medirlo
        const entrada = animarEntrada;
        animarEntrada = false;
        dibujado = true;
        const W = Math.max(280, lienzo.clientWidth);
        const maxTotal = Math.max(...bins.map((b) => b.total), 1);
        const ys = marcas(maxTotal);
        const tope = ys.at(-1);
        const x0 = MARGEN.izq;
        const x1 = W - MARGEN.der;
        const yBase = ALTO - MARGEN.abajo;
        const yAlto = yBase - MARGEN.arriba;
        const banda = (x1 - x0) / bins.length;
        const anchoBarra = Math.max(3, Math.min(34, banda * 0.76));
        const y = (v) => yBase - (v / tope) * yAlto;

        const s = svg('svg', { viewBox: `0 0 ${W} ${ALTO}`, width: '100%', height: ALTO, role: 'img', class: 'histo-svg' }, lienzo);
        const conRival = bins.reduce((n, b) => n + b.casadas, 0);
        const sinRival = bins.reduce((n, b) => n + b.sinRival, 0);
        s.setAttribute('aria-label', `Aves aptas por peso, de ${formatearPeso(bins[0].desde)} a ${formatearPeso(bins.at(-1).hasta)}: ${conRival} con rival y ${sinRival} sin rival.`);

        // líneas guía y marcas del eje vertical
        for (const v of ys) {
            svg('line', { x1: x0, x2: x1, y1: y(v), y2: y(v), class: v === 0 ? 'histo-base' : 'histo-guia' }, s);
            const t = svg('text', { x: x0 - 8, y: y(v) + 4, 'text-anchor': 'end', class: 'histo-marca' }, s);
            t.textContent = v;
        }

        // etiquetas del eje horizontal: cada paso de peso redondo que quepa
        let paso = ancho;
        for (const p of [1, 2, 4, 8, 16, 32]) {
            paso = Math.max(p, ancho);
            if (p >= ancho && (paso / ancho) * banda >= MIN_ENTRE_ETIQUETAS) break;
        }
        let ultimaX = -Infinity;
        bins.forEach((b, i) => {
            if (b.desde % paso !== 0) return;
            const cx = x0 + banda * i + banda / 2;
            if (cx - ultimaX < MIN_ENTRE_ETIQUETAS * 0.85) return;
            ultimaX = cx;
            const t = svg('text', { x: Math.min(W - 18, Math.max(x0 + 8, cx)), y: ALTO - 8, 'text-anchor': 'middle', class: 'histo-marca' }, s);
            t.textContent = etiquetaPeso(b.desde);
            svg('line', { x1: cx, x2: cx, y1: yBase, y2: yBase + 4, class: 'histo-base' }, s);
        });

        // barras: con rival abajo, sin rival arriba
        bins.forEach((b, i) => {
            const cx = x0 + banda * i + banda / 2;
            const xb = cx - anchoBarra / 2;
            const cambio = !entrada && (previo.get(b.desde)?.total !== b.total || previo.get(b.desde)?.sinRival !== b.sinRival);
            const crece = entrada || cambio;
            const retraso = entrada ? Math.min(i * 14, 420) : 0;
            const grupo = svg('g', { class: crece ? 'barra crece' : 'barra', style: `animation-delay:${retraso}ms` }, s);
            if (b.casadas > 0) {
                svg('rect', { x: xb, y: y(b.casadas), width: anchoBarra, height: y(0) - y(b.casadas), class: 'barra-casada', rx: 2 }, grupo);
            }
            if (b.sinRival > 0) {
                const base = y(b.casadas) - (b.casadas > 0 ? SEPARACION : 0);
                svg('rect', { x: xb, y: base - (y(0) - y(b.sinRival)), width: anchoBarra, height: y(0) - y(b.sinRival), class: 'barra-sin', rx: 2 }, grupo);
            }
        });

        // zona de lectura por intervalo (para el cursor)
        bins.forEach((b, i) => {
            const zona = svg('rect', { x: x0 + banda * i, y: MARGEN.arriba, width: banda, height: yAlto + 2, fill: 'transparent' }, s);
            const mostrar = () => {
                if (b.total === 0) { info.style.opacity = 0; return; }
                const rango = b.desde === b.hasta ? formatearPeso(b.desde) : `${formatearPeso(b.desde)} a ${formatearPeso(b.hasta)}`;
                info.replaceChildren(...[
                    h('b', {}, rango),
                    h('span', {}, `${pluralizar(b.total, 'ave')}`),
                    b.casadas > 0 && h('span', { class: 'info-casada' }, `${b.casadas} con rival`),
                    b.sinRival > 0 && h('span', { class: 'info-sin' }, `${b.sinRival} sin rival`),
                ].filter(Boolean));
                const caja = lienzo.getBoundingClientRect();
                const px = ((x0 + banda * i + banda / 2) / W) * caja.width;
                const izquierda = Math.max(0, Math.min(caja.width - info.offsetWidth, px - info.offsetWidth / 2));
                info.style.left = `${izquierda}px`;
                info.style.opacity = 1;
            };
            zona.addEventListener('pointerenter', mostrar);
            zona.addEventListener('pointermove', mostrar);
            zona.addEventListener('pointerleave', () => { info.style.opacity = 0; });
        });
        previo = new Map(bins.map((b) => [b.desde, b]));
    }

    function tablaDatos() {
        const cuerpo = tabla.querySelector('.detalle-cuerpo');
        const filas = datos.bins.filter((b) => b.total > 0);
        cuerpo.replaceChildren(h('table', { class: 'tabla-simple' },
            h('thead', {}, h('tr', {}, ['Peso', 'Aves', 'Con rival', 'Sin rival'].map((t, i) => h('th', { scope: 'col', class: i ? 'n' : '' }, t)))),
            h('tbody', {}, filas.map((b) => h('tr', {},
                h('th', { scope: 'row' }, b.desde === b.hasta ? formatearPeso(b.desde) : `${formatearPeso(b.desde)} a ${formatearPeso(b.hasta)}`),
                h('td', { class: 'n' }, b.total), h('td', { class: 'n' }, b.casadas), h('td', { class: 'n' }, b.sinRival))))));
    }

    if ('ResizeObserver' in window) {
        let ancho = 0;
        new ResizeObserver(() => {
            const w = lienzo.clientWidth;
            if (Math.abs(w - ancho) > 4) { ancho = w; dibujar(); }
        }).observe(lienzo);
    }

    return {
        el,
        actualizar(histograma) {
            const firma = (d) => JSON.stringify(d.bins.map((b) => [b.desde, b.casadas, b.sinRival]));
            if (dibujado && firma(histograma) === firma(datos) && histograma.ancho === datos.ancho) return;
            datos = histograma;
            el.classList.toggle('vacio-datos', histograma.bins.length === 0);
            dibujar();
            tablaDatos();
        },
    };
}
