import { descargar, h } from '../dom.js';
import { icono } from '../iconos.js';
import { abrirDialogo, confirmar } from '../dialogo.js';
import { MOTIVOS_SIN_RIVAL } from '../etiquetas.js';
import { boton, cabecera, panel } from '../componentes/comunes.js';
import { csvAves, csvCartelera } from '../../services/Exportar.js';
import { analizarSinRival, distribucionDiferencias, resumenGeneral } from '../../services/Estadisticas.js';
import { ACUERDO_MAX_ONZAS, TOLERANCIA_ONZAS } from '../../services/Reglas.js';
import { formatearDiferencia, formatearFecha, formatearFechaLarga, fechaISOaTs, formatearHora, formatearPeso, pluralizar } from '../../utils/Formatter.js';

const sufijoFecha = () => new Date().toISOString().slice(0, 10);

/** Lee un archivo JSON elegido por la persona y devuelve su contenido. */
export function leerArchivoJSON(archivo) {
    return new Promise((resolver, rechazar) => {
        const lector = new FileReader();
        lector.onload = () => {
            try { resolver(JSON.parse(String(lector.result))); } catch { rechazar(new Error('El archivo no es un JSON válido.')); }
        };
        lector.onerror = () => rechazar(new Error('No se pudo leer el archivo.'));
        lector.readAsText(archivo);
    });
}

/** Lee un archivo de texto (CSV) elegido por la persona. */
export function leerArchivoTexto(archivo) {
    return new Promise((resolver, rechazar) => {
        const lector = new FileReader();
        lector.onload = () => resolver(String(lector.result));
        lector.onerror = () => rechazar(new Error('No se pudo leer el archivo.'));
        lector.readAsText(archivo, 'utf-8');
    });
}

const MAX_ERRORES_VISIBLES = 40;

/**
 * Botón y diálogo para inscribir aves desde un CSV (una fila por ave). Se agregan a las que ya hay; si una sola
 * fila tiene un problema no se importa nada y el diálogo lista cada fila con su motivo, para corregir el archivo.
 */
export function importarAvesCSV({ g, avisos }) {
    const entrada = h('input', { type: 'file', accept: '.csv,text/csv,text/plain', hidden: true, 'aria-label': 'Elegir archivo CSV de aves' });
    entrada.addEventListener('change', async () => {
        const archivo = entrada.files?.[0];
        entrada.value = '';
        if (!archivo) return;
        try {
            const texto = await leerArchivoTexto(archivo);
            const r = g.importarAves(texto, { nombreArchivo: archivo.name });
            const [antes, despues] = r.peleas;
            avisos.ok(`${pluralizar(r.importadas, 'ave importada', 'aves importadas')}${r.cuerdas ? ` (${pluralizar(r.cuerdas, 'cuerda nueva', 'cuerdas nuevas')})` : ''}. La cartelera pasa de ${antes} a ${pluralizar(despues, 'pelea')}.`);
        } catch (e) {
            if (e?.codigo === 'importacion' && Array.isArray(e.errores)) { dialogoErroresImportacion(archivo.name, e.errores); return; }
            avisos.error(e.message);
        }
    });
    return { entrada, abrir: () => entrada.click() };
}

function dialogoErroresImportacion(nombre, errores) {
    const visibles = errores.slice(0, MAX_ERRORES_VISIBLES);
    const resto = errores.length - visibles.length;
    return abrirDialogo({
        titulo: 'No se importó ninguna ave',
        descripcion: `${nombre} tiene ${pluralizar(errores.length, 'problema', 'problemas')}. Corrige el archivo y vuelve a importarlo: o entran todas las aves o ninguna.`,
        cuerpo: [
            h('ul', { class: 'errores-importacion' }, visibles.map(({ fila, mensaje }) => h('li', {},
                h('b', {}, fila ? `Fila ${fila}` : 'Archivo'), h('span', {}, mensaje)))),
            resto > 0 && h('p', { class: 'dialogo-nota' }, `Y ${pluralizar(resto, 'problema más', 'problemas más')}.`),
        ],
        acciones: [{ etiqueta: 'Entendido', variante: 'primario', valor: true }],
        ancho: 560,
    });
}

/** Copia de seguridad: descarga el estado completo como JSON. */
export function descargarCopia(g) {
    descargar(`copia-panel-3f-${sufijoFecha()}.json`, JSON.stringify(g.exportarEstado(), null, 2), 'application/json');
}

/** Botón y diálogo para importar una copia: reemplaza todo lo que hay, así que antes se confirma. */
export function importarCopia({ g, avisos }) {
    const entrada = h('input', { type: 'file', accept: 'application/json,.json', hidden: true, 'aria-label': 'Elegir copia de seguridad' });
    entrada.addEventListener('change', async () => {
        const archivo = entrada.files?.[0];
        entrada.value = '';
        if (!archivo) return;
        try {
            const estado = await leerArchivoJSON(archivo);
            const aves = Array.isArray(estado?.registros) ? estado.registros.length : 0;
            const ok = await confirmar({
                titulo: 'Importar copia',
                mensaje: `Se reemplazarán los datos actuales por los de la copia (${pluralizar(aves, 'ave')}). Esta acción no se puede deshacer; descarga antes una copia si quieres conservar lo actual.`,
                confirmar: 'Importar',
                peligro: g.registros.length > 0,
            });
            if (!ok) return;
            g.importarEstado(estado, { movimiento: { tipo: 'datos', titulo: 'Copia importada', detalle: `${pluralizar(aves, 'ave')} desde ${archivo.name}.` } });
            avisos.ok(`Copia importada: ${pluralizar(g.registros.length, 'ave')}.`);
        } catch (e) {
            avisos.error(e.message);
        }
    });
    return { entrada, abrir: () => entrada.click() };
}

/**
 * La hoja del reporte. Es el mismo elemento que se ve en pantalla y el que se imprime, y sale
 * de los mismos cálculos que Emparejamientos, así lo impreso siempre coincide con lo que se ve.
 */
export function construirHoja(g) {
    const casado = g.casado;
    const e = g.evento;
    const aptas = g.aptas();
    const resumen = resumenGeneral(g.registros, casado, g.jaulasTotales());
    const { detalle } = analizarSinRival(casado, aptas, g.opcionesCasado(), { reacomodo: false });
    const d = distribucionDiferencias(casado.peleas);
    const ahora = Date.now();
    const oficial = !g.inscripcionAbierta;

    const dato = (titulo, valor) => [h('dt', {}, titulo), h('dd', {}, valor)];
    const identificacion = (ave) => {
        const partes = [ave.placa && `Placa ${ave.placa}`, ave.marca && `Marca ${ave.marca}`].filter(Boolean);
        return partes.length > 0 && h('span', { class: 'hoja-placa' }, partes.flatMap((t, i) => [i > 0 && ' · ', h('span', { class: 'sin-corte' }, t)]));
    };
    const lado = (ave) => [
        h('td', {}, ave.cuerda, identificacion(ave)),
        h('td', { class: 'n' }, String(ave.frente)), h('td', { class: 'n' }, String(ave.jaula)), h('td', { class: 'n' }, formatearPeso(ave.pesoTotalOnzas)),
    ];

    return h('article', { class: 'hoja', 'aria-label': 'Vista previa del reporte de la cartelera' },
        h('header', { class: 'hoja-cab' },
            h('div', {},
                h('p', { class: 'hoja-club' }, 'Club Gallístico 3F · Villa del Rosario'),
                h('h2', { class: 'hoja-titulo' }, 'Cartelera de peleas')),
            h('p', { class: `hoja-etapa ${oficial ? 'oficial' : ''}` }, oficial ? 'Oficial' : 'Provisional')),
        e.autorizacion
            ? null
            : h('p', { class: 'hoja-practica' }, 'Modo práctica: este reporte no tiene valor oficial porque el evento no registra número de autorización.'),
        h('dl', { class: 'hoja-datos' },
            dato('Evento', e.nombre),
            dato('Fecha', formatearFechaLarga(fechaISOaTs(e.fecha))),
            dato('Lugar', e.lugar || 'Sin indicar'),
            dato('Autorización', e.autorizacion || 'Sin número (práctica)'),
            dato('Peso', `Tolerancia de ${TOLERANCIA_ONZAS} oz; hasta ${ACUERDO_MAX_ONZAS} oz por acuerdo${e.acuerdoEntreTipos ? ' (también pollo con gallo)' : ''}`),
            dato('Turnos', e.modoOrden === 'boleo' ? 'Sorteados (boleo)' : 'Por peso, de menor a mayor'),
            dato('Aves aptas', String(resumen.aptas)),
            dato('Peleas', `${casado.peleas.length} (${d.iguales} igual peso, ${d.unaOnza} dif. 1 oz, ${d.acuerdo} por acuerdo)`),
            // las cuerdas aliadas no se cruzan entre sí: el juez lo ve en la hoja
            e.cuerdasAliadas.length > 0 && h('dt', {}, 'Cuerdas aliadas'),
            e.cuerdasAliadas.length > 0 && h('dd', { class: 'ancho' }, g.gruposAliados().map((n) => n.join(' + ')).join(' · '))),
        h('h3', { class: 'hoja-subtitulo' }, 'Peleas casadas'),
        casado.peleas.length === 0
            ? h('p', { class: 'hoja-vacio' }, 'No hay peleas casadas.')
            : h('table', { class: 'hoja-tabla' },
                h('thead', {}, h('tr', {},
                    h('th', { class: 'n', scope: 'col' }, 'Pelea'), h('th', { scope: 'col' }, 'Tipo'),
                    h('th', { scope: 'col' }, 'Cuerda'), h('th', { class: 'n', scope: 'col' }, 'Fr.'), h('th', { class: 'n', scope: 'col' }, 'Jaula'), h('th', { class: 'n', scope: 'col' }, 'Peso'),
                    h('th', { scope: 'col' }, 'Cuerda'), h('th', { class: 'n', scope: 'col' }, 'Fr.'), h('th', { class: 'n', scope: 'col' }, 'Jaula'), h('th', { class: 'n', scope: 'col' }, 'Peso'),
                    h('th', { scope: 'col' }, 'Dif.'))),
                h('tbody', {}, casado.peleas.map((p) => h('tr', {},
                    h('td', { class: 'n orden' }, String(p.orden)), h('td', {}, p.a.tipo === p.b.tipo ? p.a.tipo : `${p.a.tipo} / ${p.b.tipo}`),
                    ...lado(p.a), ...lado(p.b),
                    h('td', {}, formatearDiferencia(p.diferencia).replace('dif. ', ''), p.porAcuerdo ? ' (acuerdo)' : ''))))),
        detalle.length > 0 && h('h3', { class: 'hoja-subtitulo' }, `Aves sin rival (${detalle.length})`),
        detalle.length > 0 && h('table', { class: 'hoja-tabla' },
            h('thead', {}, h('tr', {}, ['Cuerda', 'Fr.', 'Jaula', 'Tipo', 'Peso', 'Motivo'].map((t, i) => h('th', { scope: 'col', class: i === 1 || i === 2 || i === 4 ? 'n' : '' }, t)))),
            h('tbody', {}, detalle.map(({ ave, codigo }) => h('tr', {},
                h('td', {}, ave.cuerda), h('td', { class: 'n' }, String(ave.frente)), h('td', { class: 'n' }, String(ave.jaula)),
                h('td', {}, ave.tipo), h('td', { class: 'n' }, formatearPeso(ave.pesoTotalOnzas)), h('td', {}, MOTIVOS_SIN_RIVAL[codigo]))))),
        resumen.noAptas > 0 && h('p', { class: 'hoja-nota' }, `${pluralizar(resumen.noAptas, 'ave no apta', 'aves no aptas')} (fuera del casado): ${g.registros.filter((a) => !a.apta).map((a) => `${a.cuerda} J${a.jaula}`).join(', ')}.`),
        h('footer', { class: 'hoja-pie' },
            h('div', { class: 'hoja-firmas' },
                ['Juez', 'Delegado del club', 'Representantes de las cuerdas'].map((t) => h('p', { class: 'hoja-firma' }, h('span', {}, t)))),
            h('p', { class: 'hoja-generado' }, `Generado el ${formatearFecha(ahora)}, ${formatearHora(ahora)} · Panel 3F`)));
}

/**
 * Reportes: ¿qué se imprime y qué se lleva?
 * La vista previa es la hoja que se imprime; al lado, las descargas y las comprobaciones previas.
 */
export function crearReportes({ g, avisos }) {
    const encabezado = cabecera({ titulo: 'Reportes', texto: 'La hoja de abajo es la que se imprime: lo que ves aquí es lo que sale en papel.' });
    const contenedorHoja = h('div', { class: 'hoja-contenedor' });
    const comprobaciones = h('ul', { class: 'revision' });
    const importar = importarCopia({ g, avisos });

    const imprimir = () => {
        if (g.casado.peleas.length === 0) {
            avisos.info('Todavía no hay peleas casadas para imprimir.');
            return;
        }
        g.registrarImpresion();
        // el cambio vuelve a pintar la hoja con la misma información antes de imprimir
        requestAnimationFrame(() => window.print());
    };
    const botonImprimir = boton('Imprimir cartelera', { variante: 'primario', icono: 'imprimir', onclick: imprimir });
    encabezado.appendChild(h('div', { class: 'vista-acciones' }, botonImprimir));

    const accion = (titulo, texto, etiqueta, iconoNombre, onclick) => h('div', { class: 'accion-dato' },
        h('div', {}, h('b', {}, titulo), h('p', {}, texto)),
        boton(etiqueta, { icono: iconoNombre, onclick, variante: 'pequeno' }));

    const descargas = panel({ titulo: 'Descargas' },
        h('div', { class: 'acciones-datos' },
            accion('Cartelera (CSV)', 'Peleas casadas para abrir en una hoja de cálculo.', 'Descargar', 'descargar',
                () => descargar(`cartelera-3f-${sufijoFecha()}.csv`, csvCartelera(g.casado), 'text/csv')),
            accion('Aves inscritas (CSV)', 'Todas las aves con su jaula, peso y estado.', 'Descargar', 'descargar',
                () => descargar(`aves-3f-${sufijoFecha()}.csv`, csvAves(g.registros, g.casado), 'text/csv')),
            accion('Copia de seguridad (JSON)', 'Todo el panel: aves, acuerdos y movimientos.', 'Descargar', 'descargar', () => descargarCopia(g)),
            accion('Importar copia', 'Reemplaza los datos actuales por los de un archivo de copia.', 'Elegir archivo', 'subir', importar.abrir)),
        importar.entrada);

    const antes = panel({ titulo: 'Antes de imprimir' }, comprobaciones);
    const el = h('div', { class: 'vista vista-reportes' },
        encabezado,
        h('div', { class: 'rejilla-rail' },
            h('div', { class: 'columna' },
                h('p', { class: 'hoja-ayuda no-imprimir' }, 'La hoja es más ancha que la pantalla: desliza hacia los lados para verla completa.'),
                contenedorHoja),
            h('aside', { class: 'rail no-imprimir' }, descargas, antes)));

    function pista(estadoPista, texto) {
        return h('li', { class: `pista ${estadoPista}` }, icono(estadoPista === 'ok' ? 'ok' : 'aviso', { tam: 14 }), h('span', {}, texto));
    }

    function pintar() {
        contenedorHoja.replaceChildren(construirHoja(g));
        const { sinRival } = g.casado;
        comprobaciones.replaceChildren(
            pista(g.inscripcionAbierta ? 'warn' : 'ok', g.inscripcionAbierta ? 'La inscripción sigue abierta: la cartelera sale como provisional.' : 'Inscripción cerrada: la cartelera sale como oficial.'),
            pista(g.evento.autorizacion ? 'ok' : 'warn', g.evento.autorizacion ? `Autorización registrada: ${g.evento.autorizacion}.` : 'Sin número de autorización: el reporte sale marcado como práctica.'),
            pista(sinRival.length ? 'warn' : 'ok', sinRival.length ? `${pluralizar(sinRival.length, 'ave queda', 'aves quedan')} sin rival y se imprimen aparte.` : 'Todas las aves aptas tienen rival.'));
        botonImprimir.disabled = g.casado.peleas.length === 0;
    }

    pintar();
    return { el, refrescar: pintar, destruir() {} };
}
