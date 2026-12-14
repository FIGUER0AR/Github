import { h, nuevoId } from '../dom.js';
import { icono } from '../iconos.js';
import { ErrorDeCampo } from '../../models/Errores.js';
import { MAX_AVES_POR_FRENTE, MENSAJE_CAMPOS_OBLIGATORIOS } from '../../services/Reglas.js';
import { siguienteJaulaLibre } from '../../services/Estadisticas.js';
import { formatearDiferencia, formatearPeso, normalizarClave } from '../../utils/Formatter.js';
import { alerta, boton, puntosFrente } from './comunes.js';

const COLORES_COMUNES = ['Giro', 'Colorado', 'Canelo', 'Pinto', 'Negro', 'Blanco', 'Cenizo', 'Jabao', 'Pava'];
const CAMPOS = ['cuerda', 'frente', 'ciudad', 'color', 'libras', 'onzas', 'jaula', 'tipo'];
const OPCIONALES = ['placa', 'anillo', 'marca']; // identificación de la planilla del club

const unicos = (lista) => {
    const vistos = new Map();
    for (const t of lista) if (t && !vistos.has(normalizarClave(t))) vistos.set(normalizarClave(t), t);
    return [...vistos.values()].sort((a, b) => a.localeCompare(b, 'es'));
};

/**
 * Formulario de inscripción y de edición. Valida mientras se escribe (peso, jaula libre, aves en el frente)
 * con las mismas reglas del servicio; al enviar, la última palabra la tiene el servicio y sus mensajes salen tal cual.
 *
 * @param {{g: object, avisos: object}} ctx
 * @param {{ave?: object|null, alTerminar?: Function, alCancelar?: Function|null}} opciones
 */
export function crearFormulario({ g, avisos }, { ave = null, alTerminar = () => {}, alCancelar = null } = {}) {
    const editando = Boolean(ave);
    const inicial = ave ? ave.datos() : { cuerda: '', frente: '', ciudad: '', color: '', libras: '', onzas: '', jaula: '', tipo: 'Gallo', placa: '', anillo: '', marca: '' };
    const idListas = nuevoId('listas');

    const entradas = {};
    const campo = (nombre, etiqueta, atributos = {}, { ancho = false } = {}) => {
        const id = nuevoId(`campo-${nombre}`);
        const input = h('input', { id, name: nombre, autocomplete: 'off', value: String(inicial[nombre] ?? ''), ...atributos });
        entradas[nombre] = input;
        return h('div', { class: `campo${ancho ? ' ancho' : ''}` },
            h('label', { for: id, class: 'campo-etiqueta' }, etiqueta), input);
    };

    const listaCuerdas = h('datalist', { id: `${idListas}-cuerdas` });
    const listaCiudades = h('datalist', { id: `${idListas}-ciudades` });
    const listaColores = h('datalist', { id: `${idListas}-colores` });

    const tipoSeleccionado = () => form.querySelector('input[name="tipo"]:checked')?.value ?? 'Gallo';
    const tipo = h('fieldset', { class: 'campo' },
        h('legend', { class: 'campo-etiqueta' }, 'Tipo'),
        h('div', { class: 'segmentado', role: 'radiogroup' }, ['Gallo', 'Pollo'].map((t) => h('label', {},
            h('input', { type: 'radio', name: 'tipo', value: t, checked: inicial.tipo === t, oninput: () => revisar() }),
            h('span', {}, t)))));

    const alertas = h('div', { class: 'form-alertas' });
    const pistaPeso = h('li', { class: 'pista' });
    const pistaJaula = h('li', { class: 'pista' });
    const pistaFrente = h('li', { class: 'pista' });

    // Placa, anillo y marca: opcionales, plegados para no alargar la inscripción.
    const identificacion = h('details', { class: 'identificacion', open: OPCIONALES.some((c) => inicial[c]) },
        h('summary', {}, 'Placa, anillo y marca (opcional)'),
        h('div', { class: 'campos' },
            campo('placa', 'Placa', { maxlength: 20 }),
            campo('anillo', 'Anillo', { maxlength: 20 }),
            campo('marca', 'Marca', { maxlength: 20, inputmode: 'numeric' })));

    const botonSiguiente = h('button', { type: 'button', class: 'boton texto pequeno', onclick: () => {
        entradas.jaula.value = String(siguienteJaulaLibre(g.registros));
        revisar();
        entradas.jaula.focus();
    } }, 'Usar la siguiente libre');

    const form = h('form', { class: 'formulario', novalidate: true, onsubmit: enviar },
        alertas,
        h('div', { class: 'campos' },
            campo('cuerda', 'Cuerda', { list: `${idListas}-cuerdas`, maxlength: 60, required: true }, { ancho: true }),
            campo('frente', 'Frente', { type: 'number', min: 1, step: 1, inputmode: 'numeric', required: true }),
            campo('jaula', 'Jaula', { type: 'number', min: 1, step: 1, inputmode: 'numeric', required: true }),
            campo('ciudad', 'Ciudad', { list: `${idListas}-ciudades`, maxlength: 60, required: true }, { ancho: true }),
            campo('color', 'Color', { list: `${idListas}-colores`, maxlength: 30, required: true }),
            tipo,
            campo('libras', 'Libras', { type: 'number', min: 0, step: 1, inputmode: 'numeric', required: true }),
            campo('onzas', 'Onzas (0 a 15)', { type: 'number', min: 0, max: 15, step: 1, inputmode: 'numeric', required: true })),
        identificacion,
        h('ul', { class: 'revision', 'aria-label': 'Revisión de lo escrito', 'aria-live': 'polite' }, pistaPeso, pistaJaula, pistaFrente),
        botonSiguiente,
        h('div', { class: 'form-acciones' },
            boton(editando ? 'Guardar cambios' : 'Inscribir ave', { variante: 'primario', type: 'submit' }),
            alCancelar && boton('Cancelar', { onclick: alCancelar })),
        listaCuerdas, listaCiudades, listaColores);

    // ------------------------------------------------------------ lectura y revisión

    const numero = (input) => {
        const t = input.value.trim();
        return t === '' ? NaN : Number(t);
    };

    function leer() {
        return {
            cuerda: entradas.cuerda.value.trim(),
            frente: numero(entradas.frente),
            ciudad: entradas.ciudad.value.trim(),
            color: entradas.color.value.trim(),
            libras: numero(entradas.libras),
            onzas: numero(entradas.onzas),
            jaula: numero(entradas.jaula),
            tipo: tipoSeleccionado(),
            placa: entradas.placa.value.trim(),
            anillo: entradas.anillo.value.trim(),
            marca: entradas.marca.value.trim(),
        };
    }

    function pista(el, estado, texto, extra = null) {
        el.className = `pista ${estado}`;
        el.replaceChildren(icono(estado === 'ok' ? 'ok' : estado === 'warn' ? 'aviso' : 'info', { tam: 14 }), h('span', {}, texto), ...(extra ? [extra] : []));
    }

    function revisar() {
        const d = leer();
        // peso
        if (Number.isInteger(d.libras) && Number.isInteger(d.onzas) && d.libras >= 0 && d.onzas >= 0 && d.onzas <= 15 && d.libras * 16 + d.onzas > 0) {
            const total = d.libras * 16 + d.onzas;
            pista(pistaPeso, 'ok', `Peso: ${formatearPeso(total)} (${total} oz)`);
        } else {
            pista(pistaPeso, 'neutra', 'Peso: escribe libras y onzas (0 a 15)');
        }
        // jaula
        if (Number.isInteger(d.jaula) && d.jaula >= 1) {
            const ocupante = g.registros.find((a) => a.jaula === d.jaula && a.id !== ave?.id);
            if (ocupante) pista(pistaJaula, 'warn', `Jaula ${d.jaula}: ocupada por ${ocupante.cuerda}`);
            else pista(pistaJaula, 'ok', `Jaula ${d.jaula}: libre`);
        } else {
            pista(pistaJaula, 'neutra', `Jaula: la siguiente libre es la ${siguienteJaulaLibre(g.registros)}`);
        }
        // frente
        if (d.cuerda && Number.isInteger(d.frente) && d.frente >= 1) {
            const clave = normalizarClave(d.cuerda);
            const ya = g.registros.filter((a) => a.claveCuerda === clave && a.frente === d.frente && a.id !== ave?.id).length;
            const nombre = g.cuerdas.find((c) => c.clave === clave)?.nombre ?? d.cuerda;
            const lleno = ya >= MAX_AVES_POR_FRENTE;
            pista(pistaFrente, lleno ? 'warn' : 'ok',
                lleno ? `Frente ${d.frente} de ${nombre}: completo (${ya} de ${MAX_AVES_POR_FRENTE})` : `Frente ${d.frente} de ${nombre}: ${ya} de ${MAX_AVES_POR_FRENTE} aves`,
                puntosFrente(Math.min(ya, MAX_AVES_POR_FRENTE)));
        } else {
            pista(pistaFrente, 'neutra', `Frente: máximo ${MAX_AVES_POR_FRENTE} aves por cuerda`);
        }
    }

    function actualizarListas() {
        listaCuerdas.replaceChildren(...g.cuerdas.map((c) => h('option', { value: c.nombre })));
        listaCiudades.replaceChildren(...unicos(g.registros.map((a) => a.ciudad)).map((t) => h('option', { value: t })));
        listaColores.replaceChildren(...unicos([...COLORES_COMUNES, ...g.registros.map((a) => a.color)]).map((t) => h('option', { value: t })));
    }

    // ------------------------------------------------------------ errores

    function limpiarErrores() {
        alertas.replaceChildren();
        for (const nombre of [...CAMPOS, ...OPCIONALES]) {
            entradas[nombre]?.removeAttribute('aria-invalid');
            entradas[nombre]?.removeAttribute('aria-describedby');
        }
    }

    function mostrarError(mensaje, campos) {
        limpiarErrores();
        const id = nuevoId('error');
        alertas.replaceChildren(alerta(mensaje, { id }));
        const marcados = (campos ?? []).filter((c) => entradas[c]);
        // el error de frente lleno también señala la cuerda; el de peso, las onzas
        if (marcados.includes('frente') && entradas.cuerda) marcados.push('cuerda');
        if (marcados.some((c) => OPCIONALES.includes(c))) identificacion.open = true;
        for (const c of marcados) {
            entradas[c].setAttribute('aria-invalid', 'true');
            entradas[c].setAttribute('aria-describedby', id);
        }
        entradas[marcados[0]]?.focus();
    }

    // ------------------------------------------------------------ envío

    function enviar(e) {
        e.preventDefault();
        limpiarErrores();
        const d = leer();
        const faltan = CAMPOS.filter((c) => (typeof d[c] === 'number' ? Number.isNaN(d[c]) : !d[c]));
        if (faltan.length > 0) {
            mostrarError(MENSAJE_CAMPOS_OBLIGATORIOS, faltan);
            return;
        }
        try {
            if (editando) {
                g.editarGallo(ave.id, d);
                avisos.ok(`Cambios guardados: ${d.cuerda}, jaula ${d.jaula}.`);
                alTerminar({ editada: true });
                return;
            }
            const nueva = g.registrarGallo(d);
            const rival = g.rivalDe(nueva);
            avisos.ok(`${nueva.tipo} inscrito: ${nueva.cuerda}, jaula ${nueva.jaula}. ${rival
                ? `Casa con ${rival.cuerda} (${formatearDiferencia(Math.abs(nueva.pesoTotalOnzas - rival.pesoTotalOnzas))}).`
                : 'Queda sin rival por ahora.'}`);
            reiniciar(nueva);
            alTerminar({ ave: nueva });
        } catch (error) {
            if (!(error instanceof ErrorDeCampo)) throw error;
            const campos = error.campo ? [error.campo] : [];
            if (error.campo === 'libras') campos.push('onzas');
            mostrarError(error.message, campos);
        }
    }

    // Tras inscribir se conservan cuerda, frente y ciudad (lo normal es inscribir varias aves seguidas).
    function reiniciar(nueva) {
        const completo = g.registros.filter((a) => a.claveCuerda === nueva.claveCuerda && a.frente === nueva.frente).length >= MAX_AVES_POR_FRENTE;
        if (completo) entradas.frente.value = String(nueva.frente + 1);
        entradas.color.value = '';
        entradas.libras.value = '';
        entradas.onzas.value = '';
        for (const c of OPCIONALES) entradas[c].value = '';
        entradas.jaula.value = String(siguienteJaulaLibre(g.registros));
        actualizarListas();
        revisar();
        entradas.color.focus();
    }

    for (const nombre of CAMPOS) entradas[nombre]?.addEventListener('input', () => { revisar(); });
    if (!editando) entradas.jaula.value = String(siguienteJaulaLibre(g.registros));
    actualizarListas();
    revisar();

    return {
        el: form,
        enfocar: () => (entradas.cuerda.value ? entradas.color : entradas.cuerda).focus(),
        /** Se llama cuando cambian los datos: actualiza las sugerencias y la revisión. */
        actualizar() {
            actualizarListas();
            revisar();
        },
    };
}
