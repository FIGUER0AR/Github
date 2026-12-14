import { h, retrasar } from '../dom.js';
import { icono } from '../iconos.js';
import { destacar } from '../animar.js';
import { TIPOS_MOV } from '../etiquetas.js';
import { boton, cabecera, vacio } from '../componentes/comunes.js';
import { filaMovimiento } from '../componentes/feed.js';
import { etiquetaDia, formatearFechaLarga, pluralizar } from '../../utils/Formatter.js';

/**
 * Movimientos: ¿qué cambió, cuándo y qué efecto tuvo sobre la cartelera?
 * Cada inscripción, edición, acuerdo, cierre o impresión queda registrado; las aves eliminadas se pueden restaurar.
 */
export function crearMovimientos({ g, avisos, ui }) {
    const estado = ui.movimientos;
    const slotDe = (nombre) => g.slotDeCuerda(nombre);
    let vistos = new Set(g.movimientos.items.map((m) => m.id));

    const encabezado = cabecera({ titulo: 'Movimientos', texto: '' });
    const texto = encabezado.querySelector('.vista-texto');

    const filtros = h('div', { class: 'filtro-tipos', role: 'group', 'aria-label': 'Filtrar por tipo de movimiento' });
    const buscar = h('input', {
        type: 'search', placeholder: 'Buscar cuerda, jaula o texto', value: estado.texto, autocomplete: 'off', 'aria-label': 'Buscar movimientos',
        oninput: retrasar(() => { estado.texto = buscar.value; estado.limite = 60; pintar(); }, 120),
    });
    const lista = h('div', { class: 'dias' });
    const pie = h('div', { class: 'tabla-pie' });
    const panel = h('section', { class: 'panel', 'aria-label': 'Historial de movimientos' },
        h('div', { class: 'barra-herramientas' }, filtros, h('div', { class: 'buscador' }, icono('buscar'), buscar)),
        lista, pie);
    const el = h('div', { class: 'vista vista-movimientos' }, encabezado, panel);

    function restaurar(m) {
        try {
            g.restaurarGallo(m.restaurable);
            avisos.ok(`Ave restaurada: ${m.restaurable.cuerda}, jaula ${m.restaurable.jaula}.`);
        } catch (e) {
            avisos.error(e.message);
        }
    }

    const accionPor = (m) => (m.restaurable && !g.registros.some((a) => a.id === m.restaurable.id)
        ? boton('Restaurar ave', { variante: 'pequeno', icono: 'deshacer', onclick: () => restaurar(m) })
        : null);

    function pintar() {
        const conteos = g.movimientos.contarPorTipo();
        const total = g.movimientos.items.length;
        texto.textContent = total === 0
            ? 'Todavía no hay movimientos.'
            : `${pluralizar(total, 'movimiento')}, del más reciente al más antiguo. Se conservan los últimos ${g.movimientos.limite}.`;

        filtros.replaceChildren(...Object.entries(TIPOS_MOV)
            .filter(([clave]) => conteos[clave] || estado.tipos.includes(clave))
            .map(([clave, t]) => h('button', {
                type: 'button', class: 'filtro', 'aria-pressed': String(estado.tipos.includes(clave)),
                onclick: () => {
                    estado.tipos = estado.tipos.includes(clave) ? estado.tipos.filter((x) => x !== clave) : [...estado.tipos, clave];
                    estado.limite = 60;
                    pintar();
                },
            }, t.etiqueta, h('span', { class: 'cuenta' }, String(conteos[clave] ?? 0)))));

        const items = g.movimientos.listar({ tipos: estado.tipos, texto: estado.texto });
        const visibles = items.slice(0, estado.limite);
        const nuevos = [];

        const grupos = new Map();
        for (const m of visibles) {
            const dia = etiquetaDia(m.ts);
            if (!grupos.has(dia)) grupos.set(dia, []);
            grupos.get(dia).push(m);
        }
        lista.replaceChildren(...(visibles.length === 0
            ? [vacio({
                titulo: total === 0 ? 'Todavía no hay movimientos' : 'Ningún movimiento coincide',
                texto: total === 0
                    ? 'Cada inscripción, edición, acuerdo, cierre de inscripción o impresión queda registrado aquí.'
                    : 'Prueba con otro tipo o con otra búsqueda.',
                compacto: true,
            })]
            : [...grupos.entries()].map(([dia, movs]) => h('section', { class: 'dia', 'aria-label': dia },
                h('h3', { class: 'dia-titulo' }, dia, h('span', {}, `${formatearFechaLarga(movs[0].ts)} · ${pluralizar(movs.length, 'movimiento')}`)),
                h('ol', { class: 'feed' }, movs.map((m) => {
                    const fila = filaMovimiento(m, { slotDe, compacto: false, accionPor });
                    if (!vistos.has(m.id)) nuevos.push(fila);
                    return fila;
                }))))));
        nuevos.forEach((f) => destacar(f, 'llega'));
        vistos = new Set(g.movimientos.items.map((m) => m.id));

        pie.replaceChildren(...(items.length > visibles.length
            ? [boton(`Mostrar más (${visibles.length} de ${items.length})`, { onclick: () => { estado.limite += 60; pintar(); } })]
            : []));
    }

    pintar();
    return { el, refrescar: pintar, destruir() {} };
}
