import { h, retrasar } from '../dom.js';
import { icono } from '../iconos.js';
import { abrirMenu } from '../menu.js';
import { abrirDialogo, confirmar } from '../dialogo.js';
import { destacar, sinMovimiento } from '../animar.js';
import { MOTIVOS_SIN_RIVAL } from '../etiquetas.js';
import { boton, botonIcono, cabecera, pastilla, punto, vacio } from '../componentes/comunes.js';
import { crearPestanas } from '../componentes/pestanas.js';
import { crearFormulario } from '../componentes/formulario-ave.js';
import { analizarSinRival } from '../../services/Estadisticas.js';
import { formatearPeso, normalizarClave, pluralizar } from '../../utils/Formatter.js';
import { importarAvesCSV } from './reportes.js';

const ORDENES = {
    jaula: (a, b) => a.jaula - b.jaula,
    cuerda: (a, b) => a.cuerda.localeCompare(b.cuerda, 'es') || a.frente - b.frente || a.jaula - b.jaula,
    peso: (a, b) => a.pesoTotalOnzas - b.pesoTotalOnzas || a.jaula - b.jaula,
    recientes: (a, b) => b.creadoEn - a.creadoEn,
};
const PESTANAS = [
    { clave: 'todas', etiqueta: 'Todas', filtro: () => true },
    { clave: 'gallos', etiqueta: 'Gallos', filtro: (a) => a.tipo === 'Gallo' },
    { clave: 'pollos', etiqueta: 'Pollos', filtro: (a) => a.tipo === 'Pollo' },
    { clave: 'noaptas', etiqueta: 'No aptas', filtro: (a) => !a.apta },
];
const MOTIVOS = ['Peso fuera de rango', 'Lesión', 'Enfermedad', 'Sin vacunas', 'No se presentó'];

/** Tipo y color; si el ave trae placa o marca, van en la segunda línea y el color sube a la primera. */
function celdaAve(a) {
    const partes = [a.placa && `Placa ${a.placa}`, a.marca && `Marca ${a.marca}`].filter(Boolean);
    if (partes.length === 0) {
        return h('div', { class: 'c-ave', role: 'cell' }, h('span', { class: 'c-linea' }, a.tipo), h('span', { class: 'c-sub' }, a.color));
    }
    // placa y marca nunca se parten: si no caben juntas, la marca baja a otra línea
    const sub = partes.flatMap((t, i) => [i > 0 && ' · ', h('span', { class: 'sin-corte' }, t)]);
    return h('div', { class: 'c-ave', role: 'cell' },
        h('span', { class: 'c-linea' }, `${a.tipo} · ${a.color}`), h('span', { class: 'c-sub c-ident' }, sub));
}

const textoDe = (a) => normalizarClave(`${a.cuerda} ${a.ciudad} ${a.color} ${a.tipo} frente ${a.frente} jaula ${a.jaula} j${a.jaula} ${a.jaula}${a.placa ? ` placa ${a.placa}` : ''}`);

/**
 * Inscripciones: ¿qué aves hay y qué falta por registrar?
 * La tabla se filtra por tipo, cuerda y texto; el formulario vive en el costado (o en un diálogo en pantallas pequeñas).
 */
export function crearInscripciones({ g, router, avisos, ui, params }) {
    const estado = ui.inscripciones;
    if (params.q != null) Object.assign(estado, { texto: params.q, pestana: 'todas', cuerda: '', limite: 100 });
    const slotDe = (nombre) => g.slotDeCuerda(nombre);
    const ancho = window.matchMedia('(min-width: 1100px)');

    let editando = null;          // ave que se está editando
    let formulario = null;        // formulario del costado
    let formularioDe = undefined; // ave para la que se armó
    let enDialogo = null;         // { formulario, dialogo }

    // ------------------------------------------------------------ estructura

    const encabezado = cabecera({ titulo: 'Inscripciones', texto: '' });
    const texto = encabezado.querySelector('.vista-texto');
    const botonNueva = boton('Inscribir ave', { variante: 'primario', icono: 'mas', onclick: () => abrirFormulario() });
    botonNueva.classList.add('solo-compacto');
    const importar = importarAvesCSV({ g, avisos });
    const botonImportar = boton('Importar CSV', {
        icono: 'subir',
        onclick: () => (g.inscripcionAbierta ? importar.abrir() : avisos.info('La inscripción está cerrada. Reábrela para importar aves.')), title: 'Inscribir varias aves desde un archivo CSV (una fila por ave)' });
    encabezado.appendChild(h('div', { class: 'vista-acciones' }, botonImportar, botonNueva, importar.entrada));

    const pestanas = crearPestanas({
        items: PESTANAS, activa: estado.pestana, etiqueta: 'Filtrar por tipo de ave', panelId: 'tabla-aves',
        alCambiar: (clave) => { estado.pestana = clave; estado.limite = 100; pintarTabla(); },
    });
    const buscar = h('input', {
        type: 'search', placeholder: 'Buscar cuerda, placa o jaula', value: estado.texto, autocomplete: 'off',
        'aria-label': 'Buscar aves por cuerda, ciudad, color o número de jaula',
        oninput: retrasar(() => { estado.texto = buscar.value; estado.limite = 100; pintarTabla(); }, 120),
    });
    const selCuerda = h('select', { 'aria-label': 'Filtrar por cuerda', onchange: () => { estado.cuerda = selCuerda.value; estado.limite = 100; pintarTabla(); } });
    const selOrden = h('select', { 'aria-label': 'Ordenar las aves', onchange: () => { estado.orden = selOrden.value; pintarTabla(); } },
        [['jaula', 'Por jaula'], ['cuerda', 'Por cuerda'], ['peso', 'Por peso'], ['recientes', 'Más recientes']].map(([v, t]) => h('option', { value: v, selected: estado.orden === v }, t)));

    const cuerpoTabla = h('div', { class: 'cuerpo', role: 'rowgroup' });
    const pie = h('div', { class: 'tabla-pie' });
    const tabla = h('div', { class: 'tabla-aves', id: 'tabla-aves', role: 'table', 'aria-label': 'Aves inscritas' },
        h('div', { class: 'cab', role: 'row' },
            ['Jaula', 'Cuerda', 'Ave', 'Peso', 'Estado'].map((t) => h('span', { role: 'columnheader' }, t)),
            h('span', { role: 'columnheader' }, h('span', { class: 'sr-solo' }, 'Acciones'))),
        cuerpoTabla);
    const vacioTabla = h('div', { class: 'tabla-vacio' });

    const panelTabla = h('section', { class: 'panel', 'aria-label': 'Aves inscritas' },
        h('div', { class: 'barra-herramientas' },
            pestanas.el,
            h('div', { class: 'filtros' },
                h('div', { class: 'buscador' }, icono('buscar'), buscar), selCuerda, selOrden)),
        tabla, vacioTabla, pie);

    const tituloRail = h('h2', {}, 'Inscribir ave');
    const cuerpoRail = h('div', { class: 'rail-cuerpo' });
    const rail = h('aside', { class: 'rail', 'aria-label': 'Inscripción' },
        h('section', { class: 'panel panel-formulario' },
            h('header', { class: 'panel-cabecera' }, tituloRail), cuerpoRail));

    const el = h('div', { class: 'vista vista-inscripciones' }, encabezado, h('div', { class: 'rejilla-rail' }, h('div', { class: 'columna' }, panelTabla), rail));

    // ------------------------------------------------------------ tabla

    /** Para cada ave: en qué pelea está, con quién, y si quedó sin rival, por qué. Se calcula una vez por pintada. */
    function contextoDelCasado() {
        const orden = new Map();
        const rival = new Map();
        for (const p of g.casado.peleas) {
            orden.set(p.a, p.orden); orden.set(p.b, p.orden);
            rival.set(p.a, p.b); rival.set(p.b, p.a);
        }
        const motivo = new Map(analizarSinRival(g.casado, g.aptas(), g.opcionesCasado(), { reacomodo: false }).detalle.map((d) => [d.ave, d.codigo]));
        return { orden, rival, motivo };
    }

    function pastillaEstado(a, ctx) {
        if (!a.apta) return pastilla('No apta', { tipo: 'neutra', icono: 'no_apta' });
        const n = ctx.orden.get(a);
        return n ? pastilla(`Pelea ${n}`, { tipo: 'pos', icono: 'ok' }) : pastilla('Sin rival', { tipo: 'warn', icono: 'aviso' });
    }

    /** La segunda línea del estado: contra quién pelea, por qué no tiene rival o por qué no es apta. */
    function detalleEstado(a, ctx) {
        if (!a.apta) return a.motivo || '';
        const rival = ctx.rival.get(a);
        if (rival) return `con ${rival.cuerda} · J${rival.jaula}`;
        return MOTIVOS_SIN_RIVAL[ctx.motivo.get(a)] ?? '';
    }

    function itemsMenu(a) {
        return [
            { etiqueta: 'Editar', icono: 'editar', alHacer: () => abrirFormulario(a) },
            a.apta
                ? { etiqueta: 'Marcar no apta', icono: 'no_apta', alHacer: () => marcarNoApta(a) }
                : { etiqueta: 'Marcar apta', icono: 'ok', alHacer: () => marcarApta(a) },
            { separador: true },
            { etiqueta: 'Eliminar', icono: 'papelera', peligro: true, alHacer: () => eliminar(a) },
        ];
    }

    function fila(a, ctx) {
        const sub = detalleEstado(a, ctx);
        const kebab = botonIcono('mas_opciones', `Acciones de la jaula ${a.jaula}, ${a.cuerda}`, () => abrirMenu(kebab, itemsMenu(a)), { 'aria-haspopup': 'menu', 'aria-expanded': 'false' });
        return h('div', { class: `fila${editando === a ? ' editando' : ''}`, role: 'row', dataset: { id: a.id } },
            h('div', { class: 'c-jaula', role: 'cell' }, h('span', { class: 'sr-solo' }, 'Jaula '), String(a.jaula)),
            h('div', { class: 'c-cuerda', role: 'cell' }, punto(slotDe(a.cuerda)),
                h('div', {}, h('span', { class: 'c-linea' }, a.cuerda), h('span', { class: 'c-sub' }, `Frente ${a.frente} · ${a.ciudad}`))),
            celdaAve(a),
            h('div', { class: 'c-peso', role: 'cell' }, h('span', { class: 'c-linea' }, formatearPeso(a.pesoTotalOnzas)), h('span', { class: 'c-sub' }, `${a.pesoTotalOnzas} oz`)),
            h('div', { class: 'c-estado', role: 'cell' }, pastillaEstado(a, ctx),
                sub && h('span', { class: 'c-sub', title: sub }, sub)),
            h('div', { class: 'c-acciones', role: 'cell' }, kebab));
    }

    function pintarTabla() {
        const q = normalizarClave(estado.texto);
        if (estado.cuerda && !g.cuerdas.some((c) => c.clave === estado.cuerda)) estado.cuerda = '';
        const base = g.registros.filter((a) => (!q || textoDe(a).includes(q)) && (!estado.cuerda || a.claveCuerda === estado.cuerda));
        const conteos = Object.fromEntries(PESTANAS.map((p) => [p.clave, base.filter(p.filtro).length]));
        pestanas.contar(conteos);
        pestanas.marcar(estado.pestana);

        const filtro = PESTANAS.find((p) => p.clave === estado.pestana)?.filtro ?? (() => true);
        const lista = base.filter(filtro).sort(ORDENES[estado.orden] ?? ORDENES.jaula);
        const visibles = lista.slice(0, estado.limite);
        const ctx = contextoDelCasado();
        cuerpoTabla.replaceChildren(...visibles.map((a) => fila(a, ctx)));

        // opciones de cuerda
        selCuerda.replaceChildren(h('option', { value: '' }, 'Todas las cuerdas'),
            ...[...g.cuerdas].sort((x, y) => x.nombre.localeCompare(y.nombre, 'es')).map((c) => h('option', { value: c.clave, selected: c.clave === estado.cuerda }, c.nombre)));

        // vacíos y pie
        const hayFiltro = Boolean(q || estado.cuerda || estado.pestana !== 'todas');
        tabla.hidden = visibles.length === 0;
        if (g.registros.length === 0) {
            vacioTabla.replaceChildren(vacio({
                titulo: 'Aún no hay aves inscritas',
                texto: 'Usa el formulario para inscribir la primera ave, o carga datos inventados para practicar.',
                acciones: [boton('Cargar datos de ejemplo', { icono: 'datos', onclick: () => { g.cargarEjemplo(); avisos.ok(`Se cargaron ${pluralizar(g.registros.length, 'ave')} de ejemplo.`); } })],
                compacto: true,
            }));
        } else if (visibles.length === 0) {
            vacioTabla.replaceChildren(vacio({
                titulo: 'Ninguna ave coincide',
                texto: hayFiltro ? 'Prueba con otra búsqueda o quita los filtros.' : '',
                acciones: hayFiltro ? [boton('Quitar filtros', { onclick: () => { Object.assign(estado, { texto: '', cuerda: '', pestana: 'todas' }); buscar.value = ''; pintarTabla(); } })] : [],
                compacto: true,
            }));
        } else {
            vacioTabla.replaceChildren();
        }
        pie.replaceChildren(...(lista.length > visibles.length
            ? [boton(`Mostrar ${Math.min(100, lista.length - visibles.length)} más (${visibles.length} de ${lista.length})`, { onclick: () => { estado.limite += 100; pintarTabla(); } })]
            : []));

        const cuerdas = new Set(g.registros.map((a) => a.claveCuerda)).size;
        texto.textContent = g.registros.length === 0
            ? 'Aún no hay aves inscritas.'
            : `${pluralizar(g.registros.length, 'ave')} de ${pluralizar(cuerdas, 'cuerda')} · ${g.registros.length} de ${g.jaulasTotales()} jaulas ocupadas`;
    }

    // ------------------------------------------------------------ formulario

    function avisoCerrada() {
        return h('div', { class: 'aviso-cerrada' },
            h('p', {}, 'La inscripción está cerrada y la cartelera es oficial. Para inscribir más aves hay que reabrirla; la cartelera volverá a ser provisional.'),
            boton('Reabrir inscripción', { icono: 'candado_abierto', onclick: reabrir }));
    }

    function pintarRail() {
        tituloRail.textContent = editando ? `Editar ave · jaula ${editando.jaula}` : 'Inscribir ave';
        if (!g.inscripcionAbierta && !editando) {
            formulario = null;
            formularioDe = undefined;
            cuerpoRail.replaceChildren(avisoCerrada());
            return;
        }
        if (!formulario || formularioDe !== editando) {
            formularioDe = editando;
            formulario = crearFormulario({ g, avisos }, {
                ave: editando,
                alTerminar: () => { editando = null; pintarRail(); pintarTabla(); },
                alCancelar: editando ? () => { editando = null; pintarRail(); pintarTabla(); } : null,
            });
            cuerpoRail.replaceChildren(formulario.el);
        }
    }

    function abrirFormulario(ave = null) {
        if (ave == null && !g.inscripcionAbierta) {
            avisos.info('La inscripción está cerrada. Reábrela para inscribir más aves.');
            return;
        }
        editando = ave;
        if (ancho.matches) {
            pintarRail();
            pintarTabla();
            formulario?.enfocar();
            return;
        }
        let dlg;
        const f = crearFormulario({ g, avisos }, {
            ave,
            alTerminar: () => dlg.cerrar(true),
            alCancelar: () => dlg.cerrar(null),
        });
        dlg = abrirDialogo({ titulo: ave ? `Editar ave · jaula ${ave.jaula}` : 'Inscribir ave', cuerpo: f.el, ancho: 480, clase: 'dialogo-formulario' });
        enDialogo = { f };
        dlg.then(() => { enDialogo = null; editando = null; pintarTabla(); });
        requestAnimationFrame(() => f.enfocar());
    }

    // ------------------------------------------------------------ acciones sobre una ave

    function eliminar(a) {
        const antes = g.casado.peleas.length;
        const copia = g.eliminarGallo(a.id);
        if (editando === a) { editando = null; pintarRail(); }
        const despues = g.casado.peleas.length;
        avisos.ok(`Ave eliminada: ${a.cuerda}, jaula ${a.jaula}.${antes !== despues ? ` La cartelera pasa de ${antes} a ${despues} peleas.` : ''}`, {
            accion: {
                etiqueta: 'Deshacer',
                alHacer: () => {
                    try {
                        g.restaurarGallo(copia);
                        avisos.ok('Ave restaurada.');
                    } catch (e) {
                        avisos.error(e.message);
                    }
                },
            },
        });
    }

    async function marcarNoApta(a) {
        const motivo = h('input', { type: 'text', maxlength: 120, list: 'motivos-no-apta', placeholder: 'Motivo (opcional)', 'aria-label': 'Motivo', autocomplete: 'off' });
        const ok = await abrirDialogo({
            titulo: 'Marcar como no apta',
            descripcion: `${a.cuerda}, jaula ${a.jaula}. Un ave no apta sale del casado; si tenía rival, se vuelve a casar.`,
            cuerpo: [h('label', { class: 'campo' }, h('span', { class: 'campo-etiqueta' }, 'Motivo'), motivo), h('datalist', { id: 'motivos-no-apta' }, MOTIVOS.map((m) => h('option', { value: m })))],
            acciones: [{ etiqueta: 'Cancelar', valor: false }, { etiqueta: 'Marcar no apta', valor: true, variante: 'primario' }],
        });
        if (ok !== true) return;
        const antes = g.casado.peleas.length;
        g.marcarNoApta(a.id, motivo.value);
        const despues = g.casado.peleas.length;
        avisos.ok(`${a.cuerda}, jaula ${a.jaula}: no apta.${antes !== despues ? ` La cartelera pasa de ${antes} a ${despues} peleas.` : ''}`, {
            accion: { etiqueta: 'Deshacer', alHacer: () => g.marcarApta(a.id) },
        });
    }

    function marcarApta(a) {
        g.marcarApta(a.id);
        avisos.ok(`${a.cuerda}, jaula ${a.jaula}: vuelve al casado.`);
    }

    async function reabrir() {
        const ok = await confirmar({
            titulo: 'Reabrir la inscripción',
            mensaje: 'La cartelera vuelve a ser provisional y los turnos, al orden por peso.',
            confirmar: 'Reabrir',
        });
        if (ok) { g.reabrirInscripcion(); avisos.ok('Inscripción reabierta.'); }
    }

    // ------------------------------------------------------------ arranque y actualización

    pintarRail();
    pintarTabla();
    if (params.nueva) requestAnimationFrame(() => abrirFormulario());

    return {
        el,
        refrescar(cambio) {
            if (editando && !g.registros.includes(editando)) { editando = null; }
            pintarTabla();
            if (cambio.tipo === 'fase' || cambio.tipo === 'datos') { formulario = null; }
            pintarRail();
            formulario?.actualizar();
            enDialogo?.f.actualizar();
            if (cambio.id && ['inscripcion', 'edicion', 'estado'].includes(cambio.tipo)) {
                const fila = cuerpoTabla.querySelector(`[data-id="${CSS.escape(cambio.id)}"]`);
                if (fila) {
                    destacar(fila, 'llega');
                    fila.scrollIntoView({ block: 'nearest', behavior: sinMovimiento() ? 'auto' : 'smooth' });
                }
            }
        },
        destruir() { enDialogo = null; },
    };
}
