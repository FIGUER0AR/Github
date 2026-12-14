import { h, nuevoId } from '../dom.js';
import { icono } from '../iconos.js';
import { abrirDialogo, confirmar } from '../dialogo.js';
import { ORIGEN, REGLAS } from '../etiquetas.js';
import { alerta, boton, cabecera } from '../componentes/comunes.js';
import { descargarCopia, importarAvesCSV, importarCopia } from './reportes.js';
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
        entreTipos.checked = e.acuerdoEntreTipos === true;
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
    const idEntreTipos = nuevoId('ajuste-entre-tipos');
    const entreTipos = h('input', {
        id: idEntreTipos, type: 'checkbox', role: 'switch', class: 'interruptor', 'aria-describedby': `${idEntreTipos}-ayuda`,
        onchange: async () => {
            const activar = entreTipos.checked;
            const mixtos = g.acuerdos.filter((a) => {
                const x = g.registros.find((r) => r.id === a.a); const y = g.registros.find((r) => r.id === a.b);
                return x && y && x.tipo !== y.tipo;
            }).length;
            if (!activar && mixtos > 0) {
                const ok = await confirmar({
                    titulo: 'Dejar de cruzar pollo con gallo',
                    mensaje: `Se anularán ${pluralizar(mixtos, 'cruce por acuerdo', 'cruces por acuerdo')} entre pollo y gallo, y esas aves vuelven al casado normal.`,
                    confirmar: 'Anular y desactivar',
                    peligro: true,
                });
                if (!ok) { entreTipos.checked = true; return; }
            }
            g.configurarEvento({ acuerdoEntreTipos: activar });
            avisos.ok(activar ? 'Se permite cruzar pollo con gallo por acuerdo.' : 'Ya no se cruza pollo con gallo por acuerdo.');
        },
    });
    const opcionEntreTipos = h('div', { class: 'regla regla-opcion' },
        h('div', { class: 'regla-opcion-texto' },
            h('label', { class: 'regla-titulo', for: idEntreTipos }, 'Cruzar pollo con gallo por acuerdo',
                h('span', { class: 'origen club', title: ORIGEN.club.ayuda }, ORIGEN.club.etiqueta)),
            h('p', { class: 'regla-texto', id: `${idEntreTipos}-ayuda` },
                'Apagado por defecto. Si el club lo admite, un pollo sin rival puede cruzarse con un gallo hasta 2 onzas de diferencia, con el acuerdo de ambos representantes. El casado automático sigue siendo del mismo tipo.')),
        entreTipos);

    // cuerdas aliadas: grupos de cuerdas que no se cruzan entre sí
    const listaAliadas = h('ul', { class: 'aliadas' });
    const sugerencias = h('div', { class: 'aliadas-sugerencias' });
    const unirConY = (l) => (l.length <= 1 ? l.join('') : `${l.slice(0, -1).join(', ')} y ${l[l.length - 1]}`);

    function guardarAliadas(grupos, mensaje) {
        g.configurarEvento({ cuerdasAliadas: grupos });
        const ultimo = g.movimientos.items[0];
        const efecto = ultimo?.peleas && ultimo.peleas[0] !== ultimo.peleas[1]
            ? ` La cartelera pasa de ${ultimo.peleas[0]} a ${pluralizar(ultimo.peleas[1], 'pelea')}.` : '';
        avisos.ok(`${mensaje}${efecto}`);
    }

    function dialogoGrupo() {
        const cuerdas = [...g.cuerdas].sort((x, y) => x.nombre.localeCompare(y.nombre, 'es'));
        const error = h('div', { class: 'dialogo-error' });
        const enGrupo = new Set(g.evento.cuerdasAliadas.flat());
        const casillas = cuerdas.map((c) => h('label', { class: 'casilla' },
            h('input', { type: 'checkbox', value: c.clave }), h('span', {}, c.nombre),
            enGrupo.has(c.clave) && h('span', { class: 'casilla-nota' }, 'ya en un grupo')));
        return abrirDialogo({
            titulo: 'Agregar cuerdas aliadas',
            descripcion: 'Las cuerdas que elijas no se cruzarán entre sí, ni en el casado automático ni por acuerdo. Si eliges una que ya está en un grupo, los dos grupos se unen.',
            cuerpo: [h('fieldset', { class: 'casillas' }, h('legend', { class: 'sr-solo' }, 'Cuerdas del grupo'), casillas), error],
            acciones: [
                { etiqueta: 'Cancelar', valor: false },
                {
                    etiqueta: 'Agregar grupo',
                    variante: 'primario',
                    alHacer: (cerrar) => {
                        const elegidas = casillas.map((c) => c.querySelector('input')).filter((i) => i.checked).map((i) => i.value);
                        if (elegidas.length < 2) {
                            error.replaceChildren(alerta('Elige al menos dos cuerdas.'));
                            return;
                        }
                        const nombres = cuerdas.filter((c) => elegidas.includes(c.clave)).map((c) => c.nombre);
                        guardarAliadas([...g.evento.cuerdasAliadas, elegidas], `Cuerdas aliadas: ${unirConY(nombres)}.`);
                        cerrar(true);
                    },
                },
            ],
            ancho: 520,
        });
    }

    function pintarAliadas() {
        const grupos = g.gruposAliados();
        listaAliadas.replaceChildren(...grupos.map((nombres, i) => h('li', { class: 'aliada' },
            h('span', { class: 'aliada-nombres' }, unirConY(nombres)),
            boton('Quitar', {
                variante: 'texto',
                'aria-label': `Quitar el grupo ${unirConY(nombres)}`,
                onclick: () => guardarAliadas(g.evento.cuerdasAliadas.filter((_, j) => j !== i), `Ya no son aliadas: ${unirConY(nombres)}.`),
            }))));
        listaAliadas.hidden = grupos.length === 0;
        const propuestas = g.sugerirCuerdasAliadas();
        sugerencias.replaceChildren(...(propuestas.length === 0 ? [] : [
            h('p', { class: 'aliadas-titulo' }, `Sugeridas por el nombre (${propuestas.length})`),
            h('ul', { class: 'aliadas' }, propuestas.map((nombres) => h('li', { class: 'aliada sugerida' },
                h('span', { class: 'aliada-nombres' }, unirConY(nombres)),
                boton('Agregar', {
                    variante: 'texto',
                    'aria-label': `Agregar el grupo ${unirConY(nombres)}`,
                    onclick: () => guardarAliadas([...g.evento.cuerdasAliadas, nombres], `Cuerdas aliadas: ${unirConY(nombres)}.`),
                })))),
            propuestas.length > 1 && boton(`Agregar las ${propuestas.length}`, {
                variante: 'pequeno',
                onclick: () => guardarAliadas([...g.evento.cuerdasAliadas, ...propuestas], `${pluralizar(propuestas.length, 'grupo')} de cuerdas aliadas agregados.`),
            }),
        ]));
        botonGrupo.disabled = g.cuerdas.length < 2;
    }

    const botonGrupo = boton('Agregar grupo', { variante: 'pequeno', icono: 'mas', onclick: dialogoGrupo });
    const opcionAliadas = h('div', { class: 'regla regla-aliadas' },
        h('p', { class: 'regla-titulo' }, 'Cuerdas aliadas',
            h('span', { class: 'origen club', title: ORIGEN.club.ayuda }, ORIGEN.club.etiqueta)),
        h('p', { class: 'regla-texto' },
            'Cuerdas que no se cruzan entre sí, por ejemplo un comodín y la cuerda de la que sale. Sin grupos, la regla no aplica. Al agregar un grupo se anulan los cruces por acuerdo entre esas cuerdas.'),
        listaAliadas, sugerencias, h('div', { class: 'aliadas-acciones' }, botonGrupo));

    const panelReglas = h('section', { class: 'panel ajuste', 'aria-label': 'Reglas del casado' },
        h('div', { class: 'ajuste-info' }, h('h2', {}, 'Reglas del casado'),
            h('p', {}, 'Así se decide quién pelea con quién. Las marcadas como regla del club hay que confirmarlas con el club antes de un evento real.')),
        h('div', { class: 'ajuste-cuerpo' }, h('div', { class: 'reglas' }, REGLAS.map((r) => h('div', { class: 'regla' },
            h('p', { class: 'regla-titulo' }, r.titulo, h('span', { class: `origen ${r.origen}`, title: ORIGEN[r.origen].ayuda }, ORIGEN[r.origen].etiqueta)),
            h('p', { class: 'regla-texto' }, r.texto))), opcionEntreTipos, opcionAliadas)));

    // ------------------------------------------------------------ datos
    const importar = importarCopia({ g, avisos });
    const importarCSV = importarAvesCSV({ g, avisos });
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
            accion('Importar aves (CSV)', 'Agrega aves desde una hoja de cálculo: una fila por ave con Cuerda, Frente, Ciudad, Color, Peso (3-10), Jaula y Tipo. Placa, Anillo y Marca son opcionales.', 'Elegir CSV', 'subir', importarCSV.abrir),
            accion('Importar copia', 'Reemplaza los datos actuales por los de un archivo de copia.', 'Elegir archivo', 'subir', importar.abrir)),
            importar.entrada, importarCSV.entrada));

    const panelPeligro = h('section', { class: 'panel ajuste zona-peligro', 'aria-label': 'Reiniciar el panel' },
        h('div', { class: 'ajuste-info' }, h('h2', {}, 'Reiniciar'),
            h('p', {}, 'Vuelve al panel vacío, como la primera vez.')),
        h('div', { class: 'ajuste-cuerpo' }, h('div', { class: 'accion-dato' },
            h('div', {}, h('b', {}, 'Borrar todos los datos'), h('p', {}, 'Aves, cruces por acuerdo, historial y datos del evento.')),
            boton('Reiniciar el panel', { variante: 'peligro pequeno', icono: 'papelera', onclick: reiniciar }))));

    rellenar();
    pintarAliadas();
    const el = h('div', { class: 'vista vista-ajustes' }, encabezado, h('div', { class: 'ajustes' }, panelEvento, panelReglas, panelDatos, panelPeligro));
    return {
        el,
        refrescar(cambio) {
            if (cambio.tipo === 'datos') rellenar();
            else entreTipos.checked = g.evento.acuerdoEntreTipos === true;
            pintarAliadas();
        },
        destruir() { clearTimeout(temporizador); },
    };
}
