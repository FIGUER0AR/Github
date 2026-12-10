import { h, nuevoId } from '../dom.js';
import { icono } from '../iconos.js';
import { confirmar } from '../dialogo.js';
import { ORIGEN, REGLAS } from '../etiquetas.js';
import { alerta, boton, cabecera } from '../componentes/comunes.js';
import { descargarCopia, importarCopia } from './reportes.js';
import { ErrorDeCampo } from '../../models/Errores.js';
import { pluralizar } from '../../utils/Formatter.js';

/**
 * Ajustes: el evento (nombre, fecha, lugar, autorización, jaulas), las reglas que se aplican al casar
 * y lo que se hace con los datos (ejemplo, copia, reinicio). Cada bloque se guarda por separado.
 */
export function crearAjustes({ g, avisos }) {
    const encabezado = cabecera({ titulo: 'Ajustes', texto: 'Datos del evento, reglas del casado y manejo de los datos.' });

    // ------------------------------------------------------------ evento
    const campos = {};
    const campo = (nombre, etiqueta, atributos, ayuda = '') => {
        const id = nuevoId(`ajuste-${nombre}`);
        const ayudaId = ayuda ? `${id}-ayuda` : null;
        const input = h('input', { id, name: nombre, autocomplete: 'off', 'aria-describedby': ayudaId, ...atributos });
        campos[nombre] = input;
        return h('div', { class: `campo${atributos.ancho ? ' ancho' : ''}` },
            h('label', { for: id, class: 'campo-etiqueta' }, etiqueta), input,
            ayuda && h('p', { class: 'campo-ayuda', id: ayudaId }, ayuda));
    };

    const alertasEvento = h('div', {});
    const estadoGuardado = h('span', { class: 'estado', role: 'status' });
    let temporizador = 0;

    function rellenar() {
        const e = g.evento;
        campos.nombre.value = e.nombre;
        campos.fecha.value = e.fecha;
        campos.lugar.value = e.lugar;
        campos.autorizacion.value = e.autorizacion;
        campos.jaulasDisponibles.value = String(e.jaulasDisponibles);
    }

    function guardarEvento(ev) {
        ev.preventDefault();
        alertasEvento.replaceChildren();
        Object.values(campos).forEach((c) => c.removeAttribute('aria-invalid'));
        try {
            g.configurarEvento({
                nombre: campos.nombre.value,
                fecha: campos.fecha.value,
                lugar: campos.lugar.value,
                autorizacion: campos.autorizacion.value,
                jaulasDisponibles: campos.jaulasDisponibles.value.trim() === '' ? NaN : Number(campos.jaulasDisponibles.value),
            });
            rellenar();
            estadoGuardado.replaceChildren(icono('ok', { tam: 14 }), 'Guardado');
            clearTimeout(temporizador);
            temporizador = setTimeout(() => estadoGuardado.replaceChildren(), 4000);
        } catch (e) {
            if (!(e instanceof ErrorDeCampo)) throw e;
            alertasEvento.replaceChildren(alerta(e.message));
            const c = campos[e.campo];
            if (c) { c.setAttribute('aria-invalid', 'true'); c.focus(); }
        }
    }

    const panelEvento = h('section', { class: 'panel ajuste', 'aria-label': 'Evento' },
        h('div', { class: 'ajuste-info' }, h('h2', {}, 'Evento'),
            h('p', {}, 'Lo que sale en la barra superior y en el encabezado del reporte.')),
        h('form', { class: 'ajuste-cuerpo', onsubmit: guardarEvento, novalidate: true },
            h('div', { class: 'ajuste-campos' },
                campo('nombre', 'Nombre del evento', { maxlength: 80, required: true }),
                campo('fecha', 'Fecha', { type: 'date', required: true }),
                campo('lugar', 'Lugar', { maxlength: 120 }),
                campo('autorizacion', 'Número de autorización', { maxlength: 60, placeholder: 'Sin número = modo práctica' },
                    'Número del acto de la autoridad que autoriza el evento. Si queda vacío, el panel trabaja en modo práctica y el reporte lo indica.'),
                campo('jaulasDisponibles', 'Jaulas disponibles', { type: 'number', min: 1, max: 999, step: 1, inputmode: 'numeric', required: true },
                    'Cuántas casillas tiene el mapa de jaulas.')),
            alertasEvento,
            h('div', { class: 'ajuste-pie' }, boton('Guardar', { variante: 'primario', type: 'submit' }), estadoGuardado)));
    // los campos largos ocupan toda la fila
    campos.autorizacion.closest('.campo').classList.add('ancho');
    campos.lugar.closest('.campo').classList.add('ancho');
    campos.nombre.closest('.campo').classList.add('ancho');

    // ------------------------------------------------------------ reglas
    const panelReglas = h('section', { class: 'panel ajuste', 'aria-label': 'Reglas del casado' },
        h('div', { class: 'ajuste-info' }, h('h2', {}, 'Reglas del casado'),
            h('p', {}, 'Así se decide quién pelea con quién. Las marcadas como regla del club hay que confirmarlas con el club antes de un evento real.')),
        h('div', { class: 'ajuste-cuerpo' }, h('div', { class: 'reglas' }, REGLAS.map((r) => h('div', { class: 'regla' },
            h('p', { class: 'regla-titulo' }, r.titulo, h('span', { class: `origen ${r.origen}`, title: ORIGEN[r.origen].ayuda }, ORIGEN[r.origen].etiqueta)),
            h('p', { class: 'regla-texto' }, r.texto))))));

    // ------------------------------------------------------------ datos
    const importar = importarCopia({ g, avisos });
    const accion = (titulo, texto, etiqueta, iconoNombre, onclick, variante = 'pequeno') => h('div', { class: 'accion-dato' },
        h('div', {}, h('b', {}, titulo), h('p', {}, texto)),
        boton(etiqueta, { icono: iconoNombre, onclick, variante }));

    async function cargarEjemplo() {
        if (g.registros.length > 0) {
            const ok = await confirmar({
                titulo: 'Cargar datos de ejemplo',
                mensaje: `Se reemplazarán las ${pluralizar(g.registros.length, 'ave')} actuales por datos inventados para practicar. Descarga antes una copia si quieres conservarlas.`,
                confirmar: 'Reemplazar con ejemplo',
                peligro: true,
            });
            if (!ok) return;
        }
        g.cargarEjemplo();
        avisos.ok(`Datos de ejemplo cargados: ${pluralizar(g.registros.length, 'ave')} de ${pluralizar(g.cuerdas.length, 'cuerda')}.`);
    }

    async function reiniciar() {
        const ok = await confirmar({
            titulo: 'Reiniciar el panel',
            mensaje: `Se borrarán ${pluralizar(g.registros.length, 'ave')}, los cruces por acuerdo, el historial y los datos del evento. No se puede deshacer.`,
            confirmar: 'Borrar todo',
            peligro: true,
        });
        if (!ok) return;
        g.reiniciar();
        rellenar();
        avisos.ok('El panel quedó vacío.');
    }

    const panelDatos = h('section', { class: 'panel ajuste', 'aria-label': 'Datos' },
        h('div', { class: 'ajuste-info' }, h('h2', {}, 'Datos'),
            h('p', {}, 'Todo se guarda en este navegador. Descarga una copia para llevarlo a otro equipo o por seguridad.')),
        h('div', { class: 'ajuste-cuerpo' }, h('div', { class: 'acciones-datos' },
            accion('Datos de ejemplo', 'Aves inventadas de 8 cuerdas, con casos de aves sin rival para practicar.', 'Cargar ejemplo', 'datos', cargarEjemplo),
            accion('Copia de seguridad', 'Descarga un archivo JSON con todo el panel.', 'Descargar copia', 'descargar', () => descargarCopia(g)),
            accion('Importar copia', 'Reemplaza los datos actuales por los de un archivo de copia.', 'Elegir archivo', 'subir', importar.abrir)),
            importar.entrada));

    const panelPeligro = h('section', { class: 'panel ajuste zona-peligro', 'aria-label': 'Reiniciar el panel' },
        h('div', { class: 'ajuste-info' }, h('h2', {}, 'Reiniciar'),
            h('p', {}, 'Vuelve al panel vacío, como la primera vez.')),
        h('div', { class: 'ajuste-cuerpo' }, h('div', { class: 'accion-dato' },
            h('div', {}, h('b', {}, 'Borrar todos los datos'), h('p', {}, 'Aves, cruces por acuerdo, historial y datos del evento.')),
            boton('Reiniciar el panel', { variante: 'peligro pequeno', icono: 'papelera', onclick: reiniciar }))));

    rellenar();
    const el = h('div', { class: 'vista vista-ajustes' }, encabezado, h('div', { class: 'ajustes' }, panelEvento, panelReglas, panelDatos, panelPeligro));
    return {
        el,
        refrescar(cambio) { if (cambio.tipo === 'datos') rellenar(); },
        destruir() { clearTimeout(temporizador); },
    };
}
