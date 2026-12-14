import { Gallo } from '../models/Gallo.js';
import { ErrorDeCampo, ErrorDeRegla } from '../models/Errores.js';
import { calcularCasado, clavePelea, compararCasados } from './Casado.js';
import { avesDesdeCSV } from './ImportarCSV.js';
import { Movimientos } from './Movimientos.js';
import {
    ACUERDO_MAX_ONZAS, JAULAS_POR_DEFECTO, MAX_AVES_POR_FRENTE, MENSAJE_INSCRIPCION_CERRADA,
    mapaAliadas, mensajeFrenteLleno, mensajeJaulaOcupada, sePuedenCasarPorAcuerdo, sonAliadas,
} from './Reglas.js';
import { sanearGrupos, sugerirGruposAliados } from './Aliadas.js';
import { crearAvesDeEjemplo } from './Demo.js';
import { semillaNueva } from '../utils/Aleatorio.js';
import { formatearDiferencia, formatearPeso, normalizarClave, pluralizar } from '../utils/Formatter.js';

export const VERSION_ESTADO = 1;
export const CLAVE_ALMACEN = '3f.panel.v1';
export const SLOTS_CUERDA = 8; // colores de identidad de cuerda; las siguientes comparten el color neutro (slot 0)

function hoyISO() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; // fecha ISO local (AAAA-MM-DD); taste-skill-ignore
}

function fechaISOValida(iso) {
    if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
    const [a, m, d] = iso.split('-').map(Number);
    const f = new Date(a, m - 1, d);
    return f.getFullYear() === a && f.getMonth() === m - 1 && f.getDate() === d;
}

/** ["A", "B", "C"] → "A, B y C". */
function unirConY(lista) {
    return lista.length <= 1 ? lista.join('') : `${lista.slice(0, -1).join(', ')} y ${lista[lista.length - 1]}`;
}

export function eventoPorDefecto() {
    return {
        nombre: 'Evento de práctica',
        fecha: hoyISO(),
        lugar: 'Villa del Rosario, Norte de Santander',
        autorizacion: '',            // número del acto que autoriza el evento (vacío = modo práctica)
        fase: 'inscripcion',         // 'inscripcion' (abierta) | 'cerrada'
        cerradaEn: null,
        jaulasDisponibles: JAULAS_POR_DEFECTO,
        modoOrden: 'peso',           // 'peso' | 'boleo'
        semillaBoleo: null,
        acuerdoEntreTipos: false,    // permitir cruzar pollo con gallo por acuerdo (regla del club por confirmar)
        cuerdasAliadas: [],          // grupos de claves de cuerda que no se cruzan entre sí (vacío = la regla no aplica)
    };
}

// Lo que se acepta de una copia o del almacenamiento: nunca se rompe por un campo malo, usa el valor por defecto.
function sanearEvento(e) {
    const base = eventoPorDefecto();
    const dato = e && typeof e === 'object' ? e : {};
    const texto = (v, max, vacio) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : vacio);
    const cerrada = dato.fase === 'cerrada';
    return {
        nombre: texto(dato.nombre, 80, base.nombre),
        fecha: fechaISOValida(dato.fecha) ? dato.fecha : base.fecha,
        lugar: typeof dato.lugar === 'string' ? dato.lugar.trim().slice(0, 120) : base.lugar,
        autorizacion: typeof dato.autorizacion === 'string' ? dato.autorizacion.trim().slice(0, 60) : '',
        fase: cerrada ? 'cerrada' : 'inscripcion',
        cerradaEn: cerrada && Number.isFinite(dato.cerradaEn) ? dato.cerradaEn : null,
        jaulasDisponibles: Number.isInteger(dato.jaulasDisponibles) && dato.jaulasDisponibles >= 1 && dato.jaulasDisponibles <= 999
            ? dato.jaulasDisponibles : base.jaulasDisponibles,
        modoOrden: dato.modoOrden === 'boleo' ? 'boleo' : 'peso',
        semillaBoleo: Number.isInteger(dato.semillaBoleo) ? dato.semillaBoleo : null,
        acuerdoEntreTipos: dato.acuerdoEntreTipos === true,
        cuerdasAliadas: sanearGrupos(dato.cuerdasAliadas),
    };
}

const resumenAve = (g) => ({
    id: g.id, cuerda: g.cuerda, frente: g.frente, jaula: g.jaula, tipo: g.tipo,
    ciudad: g.ciudad, color: g.color, pesoTotalOnzas: g.pesoTotalOnzas,
});

const ETIQUETAS_CAMPO = {
    cuerda: 'Cuerda', frente: 'Frente', ciudad: 'Ciudad', color: 'Color', jaula: 'Jaula', tipo: 'Tipo', peso: 'Peso',
    placa: 'Placa', anillo: 'Anillo', marca: 'Marca',
};
const sinDato = (v) => (v === '' ? 'sin dato' : v);

export class Gallera {
    constructor() {
        if (Gallera.instance) {
            return Gallera.instance; // Singleton
        }
        this.registros = [];
        this.evento = eventoPorDefecto();
        this.cuerdas = [];                // { clave, nombre, slot }: el color de una cuerda la sigue siempre
        this.acuerdos = [];               // cruces concertados: { a, b, nota, creadoEn }
        this.movimientos = new Movimientos();
        this.casadoActual = null;
        this.reloj = () => Date.now();
        this._version = 0;
        this._versionCasado = -1;
        this._oyentes = new Set();
        this._almacen = null;
        Gallera.instance = this;
    }

    // ------------------------------------------------------------------ eventos

    suscribir(fn) {
        this._oyentes.add(fn);
        return () => this._oyentes.delete(fn);
    }

    _emitir(detalle) {
        for (const fn of [...this._oyentes]) {
            try {
                fn(detalle);
            } catch (error) {
                console.error(error);
            }
        }
    }

    _cambio(tipo, detalle = {}) {
        this._version += 1;
        if (this._enLote) {
            this._loteSucio = true;   // se avisa una sola vez al terminar el lote
            return;
        }
        this._emitir({ tipo, ...detalle });
    }

    /** Agrupa muchos cambios (cargar ejemplo, importar) en un solo aviso a la interfaz y un solo guardado. */
    enLote(fn) {
        const anterior = this._enLote;
        this._enLote = true;
        try {
            return fn();
        } finally {
            this._enLote = anterior;
            if (!anterior && this._loteSucio) {
                this._loteSucio = false;
                this._emitir({ tipo: 'datos' });
            }
        }
    }

    // ------------------------------------------------------------------ consulta

    obtenerListado() {
        return this.registros;
    }

    buscar(id) {
        const gallo = this.registros.find(g => g.id === id);
        if (!gallo) throw new ErrorDeRegla('El ave ya no existe.', null, 'no-existe');
        return gallo;
    }

    aptas() {
        return this.registros.filter(g => g.apta);
    }

    get inscripcionAbierta() {
        return this.evento.fase !== 'cerrada';
    }

    /** Casado calculado y guardado en memoria hasta que cambie algo (para pintar la interfaz). */
    get casado() {
        if (this._versionCasado !== this._version || !this.casadoActual) {
            this.casadoAutomatico();
            this._versionCasado = this._version;
        }
        return this.casadoActual;
    }

    rivalDe(gallo) {
        const pelea = this.casado.peleas.find(p => p.a === gallo || p.b === gallo);
        return pelea ? (pelea.a === gallo ? pelea.b : pelea.a) : null;
    }

    _opcionesCasado() {
        return {
            acuerdos: this.acuerdos,
            modoOrden: this.evento.modoOrden,
            semilla: this.evento.semillaBoleo ?? 1,
            entreTipos: this.evento.acuerdoEntreTipos,
            aliadas: mapaAliadas(this.evento.cuerdasAliadas),
        };
    }

    /** Los grupos de cuerdas aliadas con los nombres de las cuerdas (la clave, si la cuerda ya no existe). */
    gruposAliados() {
        const nombres = new Map(this.cuerdas.map(c => [c.clave, c.nombre]));
        for (const g of this.registros) if (!nombres.has(g.claveCuerda)) nombres.set(g.claveCuerda, g.cuerda);
        return this.evento.cuerdasAliadas.map(grupo => grupo.map(clave => nombres.get(clave) ?? clave));
    }

    /**
     * Grupos de cuerdas aliadas que se pueden proponer por el nombre (comodines y cuerdas cuyo nombre contiene
     * el de otra), sin los que ya están definidos.
     */
    sugerirCuerdasAliadas() {
        const nombres = [...new Set(this.registros.map(g => g.cuerda))];
        const actuales = new Set(this.evento.cuerdasAliadas.map(g => g.join('|')));
        return sugerirGruposAliados(nombres)
            .filter(grupo => !actuales.has(sanearGrupos([grupo])[0]?.join('|')))
            .filter(grupo => {
                // si todas sus cuerdas ya están en un mismo grupo, no hay nada que sugerir
                const mapa = mapaAliadas(this.evento.cuerdasAliadas);
                const ids = grupo.map(n => mapa.get(normalizarClave(n)));
                return !(ids[0] !== undefined && ids.every(x => x === ids[0]));
            });
    }

    /** Las opciones con que se calcula el casado (para buscar cruces por acuerdo desde la interfaz). */
    opcionesCasado() {
        return this._opcionesCasado();
    }

    _pares() {
        return calcularCasado(this.aptas(), this._opcionesCasado());
    }

    /**
     * Casa el mayor número posible de peleas. Se numeran de la más liviana a la más pesada
     * (o por boleo si se sorteó); las aves que no consiguen rival se devuelven en `sinRival`.
     * Las aves no aptas no entran. Los cruces por acuerdo se respetan primero.
     */
    casadoAutomatico() {
        this.registros.forEach(g => { g.orden = null; });
        const { pares, sinRival } = this._pares();

        pares.forEach(p => {
            p.a.orden = p.orden;
            p.b.orden = p.orden;
        });

        this.casadoActual = {
            emparejamientos: pares.map(p => [p.a, p.b]),
            sinRival,
            peleas: pares,
        };
        this._versionCasado = this._version;
        return this.casadoActual;
    }

    jaulasTotales() {
        const mayor = this.registros.reduce((m, g) => Math.max(m, g.jaula), 0);
        return Math.max(this.evento.jaulasDisponibles, mayor);
    }

    slotDeCuerda(nombre) {
        const clave = normalizarClave(nombre);
        return this.cuerdas.find(c => c.clave === clave)?.slot ?? 0;
    }

    // ------------------------------------------------------------------ reglas de inscripción

    _nombreCanonico(nombre) {
        if (typeof nombre !== 'string') return nombre;
        const existente = this.cuerdas.find(c => c.clave === normalizarClave(nombre));
        return existente ? existente.nombre : nombre;
    }

    _asegurarCuerda(nombre) {
        const clave = normalizarClave(nombre);
        if (this.cuerdas.some(c => c.clave === clave)) return;
        // Si ya no quedan colores, se liberan los de cuerdas sin aves.
        const vivas = new Set(this.registros.map(g => g.claveCuerda));
        if (this.cuerdas.filter(c => c.slot > 0).length >= SLOTS_CUERDA) {
            this.cuerdas = this.cuerdas.filter(c => vivas.has(c.clave));
        }
        const usados = new Set(this.cuerdas.map(c => c.slot));
        let slot = 0;
        for (let s = 1; s <= SLOTS_CUERDA; s++) {
            if (!usados.has(s)) { slot = s; break; }
        }
        this.cuerdas.push({ clave, nombre: nombre.trim(), slot });
    }

    // Jaula única y máximo de aves por (cuerda, frente). `ignorarId`: el ave que se está editando.
    _validarUnicidad(gallo, ignorarId = null) {
        const otros = this.registros.filter(g => g.id !== ignorarId);
        if (otros.some(g => g.jaula === gallo.jaula)) {
            throw new ErrorDeRegla(mensajeJaulaOcupada(gallo.jaula), 'jaula', 'jaula-ocupada');
        }
        const enFrente = otros.filter(g => g.claveCuerda === gallo.claveCuerda && g.frente === gallo.frente);
        if (enFrente.length >= MAX_AVES_POR_FRENTE) {
            throw new ErrorDeRegla(mensajeFrenteLleno(gallo.frente, gallo.cuerda), 'frente', 'frente-lleno');
        }
    }

    // ------------------------------------------------------------------ inscripciones

    registrarGallo(datos, { restaurar = false, silencioso = false } = {}) {
        if (!this.inscripcionAbierta && !restaurar) {
            throw new ErrorDeRegla(MENSAJE_INSCRIPCION_CERRADA, null, 'cerrada');
        }
        const gallo = new Gallo({
            creadoEn: this.reloj(),
            ...datos,
            cuerda: this._nombreCanonico(datos?.cuerda),
        });
        this._validarUnicidad(gallo);

        const antes = silencioso ? null : this._pares();
        this.registros.push(gallo);
        this._asegurarCuerda(gallo.cuerda);

        if (!silencioso) {
            const despues = this._pares();
            const pelea = despues.pares.find(p => p.a === gallo || p.b === gallo);
            const rival = pelea ? (pelea.a === gallo ? pelea.b : pelea.a) : null;
            this.movimientos.registrar({
                tipo: 'inscripcion',
                titulo: restaurar ? 'Ave restaurada' : 'Ave inscrita',
                detalle: gallo.apta
                    ? (rival
                        ? `Casa con ${rival.cuerda} (${formatearPeso(rival.pesoTotalOnzas)}, ${formatearDiferencia(pelea.diferencia)}).`
                        : 'Queda sin rival por ahora.')
                    : 'No apta: no entra al casado.',
                ave: resumenAve(gallo),
                rival: rival ? resumenAve(rival) : null,
                peleas: [antes.pares.length, despues.pares.length],
                sinRival: [antes.sinRival.length, despues.sinRival.length],
            }, this.reloj());
            this._cambio('inscripcion', { id: gallo.id, restaurar });
        }
        return gallo;
    }

    editarGallo(id, cambios) {
        const gallo = this.buscar(id);
        const antesDatos = gallo.datos();
        const nuevos = { ...antesDatos, ...cambios };
        nuevos.cuerda = this._nombreCanonico(nuevos.cuerda);

        // Se valida todo antes de tocar el ave: o cambia completa o no cambia nada.
        const candidato = new Gallo({ ...nuevos, id: gallo.id, estado: gallo.estado, motivo: gallo.motivo, creadoEn: gallo.creadoEn });
        this._validarUnicidad(candidato, gallo.id);

        const antes = this._pares();
        const pesoAntes = gallo.pesoTotalOnzas;
        gallo.actualizar(nuevos);
        this._asegurarCuerda(gallo.cuerda);

        const lineas = [];
        for (const campo of ['cuerda', 'frente', 'ciudad', 'color', 'jaula', 'tipo', 'placa', 'anillo', 'marca']) {
            if (antesDatos[campo] !== gallo[campo]) {
                lineas.push(`${ETIQUETAS_CAMPO[campo]}: ${sinDato(antesDatos[campo])} a ${sinDato(gallo[campo])}`);
            }
        }
        if (pesoAntes !== gallo.pesoTotalOnzas) {
            lineas.push(`Peso: ${formatearPeso(pesoAntes)} a ${formatearPeso(gallo.pesoTotalOnzas)}`);
        }
        if (lineas.length === 0) return gallo;

        this._anularAcuerdosInvalidos(gallo);
        const despues = this._pares();
        this.movimientos.registrar({
            tipo: 'edicion',
            titulo: 'Ave editada',
            detalle: `${lineas.join(' · ')}.`,
            ave: resumenAve(gallo),
            peleas: [antes.pares.length, despues.pares.length],
            sinRival: [antes.sinRival.length, despues.sinRival.length],
        }, this.reloj());
        this._cambio('edicion', { id: gallo.id });
        return gallo;
    }

    /** Elimina el ave y devuelve sus datos para poder restaurarla (deshacer). */
    eliminarGallo(id) {
        const gallo = this.buscar(id);
        const copia = gallo.toJSON();
        const antes = this._pares();
        this.registros.splice(this.registros.indexOf(gallo), 1);
        this._anularAcuerdosDe(gallo, 'Ave eliminada');
        const despues = this._pares();
        this.movimientos.registrar({
            tipo: 'eliminacion',
            titulo: 'Ave eliminada',
            detalle: `La cartelera pasa de ${pluralizar(antes.pares.length, 'pelea')} a ${despues.pares.length}.`,
            ave: resumenAve(gallo),
            restaurable: copia,
            peleas: [antes.pares.length, despues.pares.length],
            sinRival: [antes.sinRival.length, despues.sinRival.length],
        }, this.reloj());
        this._cambio('eliminacion', { id });
        return copia;
    }

    restaurarGallo(copia) {
        return this.registrarGallo(copia, { restaurar: true });
    }

    marcarNoApta(id, motivo = '') {
        const gallo = this.buscar(id);
        const antes = this._pares();
        gallo.estado = 'noApta';
        gallo.motivo = String(motivo ?? '').trim().slice(0, 120);
        this._anularAcuerdosDe(gallo, 'Ave marcada no apta');
        const despues = this._pares();
        this.movimientos.registrar({
            tipo: 'estado',
            titulo: 'Marcada no apta',
            detalle: `${gallo.motivo || 'Sin motivo indicado'}. La cartelera pasa de ${pluralizar(antes.pares.length, 'pelea')} a ${despues.pares.length}.`,
            ave: resumenAve(gallo),
            peleas: [antes.pares.length, despues.pares.length],
            sinRival: [antes.sinRival.length, despues.sinRival.length],
        }, this.reloj());
        this._cambio('estado', { id });
        return gallo;
    }

    marcarApta(id) {
        const gallo = this.buscar(id);
        const antes = this._pares();
        gallo.estado = 'apta';
        gallo.motivo = '';
        const despues = this._pares();
        this.movimientos.registrar({
            tipo: 'estado',
            titulo: 'Marcada apta',
            detalle: `Vuelve al casado. La cartelera pasa de ${pluralizar(antes.pares.length, 'pelea')} a ${despues.pares.length}.`,
            ave: resumenAve(gallo),
            peleas: [antes.pares.length, despues.pares.length],
            sinRival: [antes.sinRival.length, despues.sinRival.length],
        }, this.reloj());
        this._cambio('estado', { id });
        return gallo;
    }

    // ------------------------------------------------------------------ cruces por acuerdo

    /**
     * Cruza por acuerdo de los representantes dos aves (Acuerdo 009 de 2005, art. 4: igualdad de peso,
     * 1 oz o 2 oz de diferencia). Al menos una debe estar sin rival. Si la otra ya tiene pelea, el cruce
     * solo se acepta si la cartelera gana una pelea: el casado se reacomoda y nadie más queda por fuera.
     */
    acordarCruce(idA, idB, nota = '') {
        const a = this.buscar(idA);
        const b = this.buscar(idB);
        if (!a.apta || !b.apta) {
            throw new ErrorDeRegla('Solo se pueden cruzar aves aptas.', null, 'acuerdo');
        }
        const entreTipos = this.evento.acuerdoEntreTipos;
        const aliadas = mapaAliadas(this.evento.cuerdasAliadas);
        if (sonAliadas(a, b, aliadas)) {
            throw new ErrorDeRegla(`${a.cuerda} y ${b.cuerda} son cuerdas aliadas: no se cruzan entre sí.`, null, 'acuerdo');
        }
        if (!sePuedenCasarPorAcuerdo(a, b, { entreTipos, aliadas })) {
            throw new ErrorDeRegla(
                `Para cruzar por acuerdo deben ser ${entreTipos ? '' : 'del mismo tipo, '}de cuerdas distintas y con hasta ${ACUERDO_MAX_ONZAS} oz de diferencia.`,
                null, 'acuerdo');
        }
        if (this.acuerdos.some(x => [x.a, x.b].includes(a.id) || [x.a, x.b].includes(b.id))) {
            throw new ErrorDeRegla('Una de las dos aves ya tiene un cruce por acuerdo.', null, 'acuerdo');
        }
        const { sinRival } = this.casado;
        if (!sinRival.includes(a) && !sinRival.includes(b)) {
            throw new ErrorDeRegla('Para cruzar por acuerdo, al menos una de las dos aves debe estar sin rival.', null, 'acuerdo');
        }
        const antes = this._pares();
        const propuestos = [...this.acuerdos, { a: a.id, b: b.id }];
        const prueba = calcularCasado(this.aptas(), { ...this._opcionesCasado(), acuerdos: propuestos });
        if (prueba.pares.length <= antes.pares.length) {
            throw new ErrorDeRegla('Ese cruce no suma peleas: dejaría a otra ave sin rival.', null, 'acuerdo');
        }
        this.acuerdos.push({ a: a.id, b: b.id, nota: String(nota ?? '').trim().slice(0, 200), creadoEn: this.reloj() });
        const despues = this._pares();
        const nuevas = new Set(despues.pares.map(p => clavePelea(p.a, p.b)));
        const reacomodadas = antes.pares.filter(p => !nuevas.has(clavePelea(p.a, p.b))).length;
        const tipos = a.tipo === b.tipo ? '' : ` ${a.tipo} con ${b.tipo.toLowerCase()}.`;
        this.movimientos.registrar({
            tipo: 'acuerdo',
            titulo: 'Cruce por acuerdo',
            detalle: `${a.cuerda} (${formatearPeso(a.pesoTotalOnzas)}) con ${b.cuerda} (${formatearPeso(b.pesoTotalOnzas)}): ${formatearDiferencia(Math.abs(a.pesoTotalOnzas - b.pesoTotalOnzas))}.${tipos}`
                + (reacomodadas ? ` Se reacomodaron ${pluralizar(reacomodadas, 'pelea')} sin perder ninguna.` : ''),
            ave: resumenAve(a),
            rival: resumenAve(b),
            peleas: [antes.pares.length, despues.pares.length],
            sinRival: [antes.sinRival.length, despues.sinRival.length],
        }, this.reloj());
        this._cambio('acuerdo', { a: a.id, b: b.id });
    }

    anularAcuerdo(idA, idB) {
        const indice = this.acuerdos.findIndex(x => (x.a === idA && x.b === idB) || (x.a === idB && x.b === idA));
        if (indice === -1) return;
        const [acuerdo] = this.acuerdos.splice(indice, 1);
        const a = this.registros.find(g => g.id === acuerdo.a);
        const b = this.registros.find(g => g.id === acuerdo.b);
        this.movimientos.registrar({
            tipo: 'acuerdo',
            titulo: 'Acuerdo anulado',
            detalle: a && b ? `${a.cuerda} y ${b.cuerda} vuelven a la lista de sin rival.` : 'Un cruce por acuerdo dejó de aplicar.',
            ave: a ? resumenAve(a) : null,
            rival: b ? resumenAve(b) : null,
        }, this.reloj());
        this._cambio('acuerdo', { a: acuerdo.a, b: acuerdo.b });
    }

    _anularAcuerdosDe(gallo, motivo) {
        const afectados = this.acuerdos.filter(x => x.a === gallo.id || x.b === gallo.id);
        if (!afectados.length) return;
        this.acuerdos = this.acuerdos.filter(x => !afectados.includes(x));
        for (const x of afectados) {
            const otroId = x.a === gallo.id ? x.b : x.a;
            const otro = this.registros.find(g => g.id === otroId);
            this.movimientos.registrar({
                tipo: 'acuerdo',
                titulo: 'Acuerdo anulado',
                detalle: `${motivo}: el cruce por acuerdo con ${otro ? otro.cuerda : 'otra ave'} dejó de aplicar.`,
                ave: resumenAve(gallo),
                rival: otro ? resumenAve(otro) : null,
            }, this.reloj());
        }
    }

    _anularAcuerdosInvalidos(gallo) {
        const afectados = this.acuerdos.filter(x => x.a === gallo.id || x.b === gallo.id);
        for (const x of afectados) {
            const a = this.registros.find(g => g.id === x.a);
            const b = this.registros.find(g => g.id === x.b);
            if (!a || !b || !a.apta || !b.apta || !sePuedenCasarPorAcuerdo(a, b, this._opcionesCasado())) {
                this._anularAcuerdosDe(gallo, 'Ave editada');
                return;
            }
        }
    }

    // ------------------------------------------------------------------ fase y orden

    cerrarInscripcion() {
        if (this.aptas().length < 2) {
            throw new ErrorDeRegla('Se necesitan al menos 2 aves aptas para cerrar la inscripción y casar.', null, 'pocas-aves');
        }
        if (this.inscripcionAbierta) {
            this.evento.fase = 'cerrada';
            this.evento.cerradaEn = this.reloj();
            this._version += 1;
            const r = this.casadoAutomatico();
            this.movimientos.registrar({
                tipo: 'fase',
                titulo: 'Inscripción cerrada',
                detalle: `${pluralizar(r.emparejamientos.length, 'pelea casada', 'peleas casadas')} y ${pluralizar(r.sinRival.length, 'ave sin rival', 'aves sin rival')}.`,
                peleas: [r.emparejamientos.length, r.emparejamientos.length],
            }, this.reloj());
            this._cambio('fase');
        }
        return this.casado;
    }

    reabrirInscripcion() {
        if (this.inscripcionAbierta) return;
        this.evento.fase = 'inscripcion';
        this.evento.cerradaEn = null;
        // El boleo se hace sobre un casado cerrado: si se reabre, los turnos vuelven al orden por peso.
        this.evento.modoOrden = 'peso';
        this.evento.semillaBoleo = null;
        this.movimientos.registrar({
            tipo: 'fase',
            titulo: 'Inscripción reabierta',
            detalle: 'La cartelera vuelve a ser provisional y los turnos, al orden por peso.',
        }, this.reloj());
        this._cambio('fase');
    }

    /** Boleo: sortea los turnos de las peleas ya casadas (Acuerdo 009 de 2005, art. 2 num. 8 y art. 3 num. 2). */
    sortearTurnos(semilla = semillaNueva()) {
        this.evento.modoOrden = 'boleo';
        this.evento.semillaBoleo = semilla >>> 0;
        this.movimientos.registrar({
            tipo: 'orden',
            titulo: 'Turnos sorteados',
            detalle: 'Las peleas se ordenaron por boleo (sorteo).',
        }, this.reloj());
        this._cambio('orden');
    }

    ordenarPorPeso() {
        if (this.evento.modoOrden === 'peso') return;
        this.evento.modoOrden = 'peso';
        this.movimientos.registrar({
            tipo: 'orden',
            titulo: 'Orden por peso',
            detalle: 'Las peleas se numeran de la más liviana a la más pesada.',
        }, this.reloj());
        this._cambio('orden');
    }

    registrarImpresion() {
        const { emparejamientos, sinRival } = this.casado;
        this.movimientos.registrar({
            tipo: 'impresion',
            titulo: 'Cartelera impresa',
            detalle: `${pluralizar(emparejamientos.length, 'pelea')} y ${pluralizar(sinRival.length, 'ave sin rival', 'aves sin rival')}.`,
        }, this.reloj());
        this._cambio('impresion');
    }

    // ------------------------------------------------------------------ evento

    configurarEvento(parcial) {
        const actual = this.evento;
        const siguiente = { ...actual };
        const cambios = [];

        if ('nombre' in parcial) {
            const v = String(parcial.nombre ?? '').trim();
            if (!v) throw new ErrorDeRegla('El nombre del evento es obligatorio.', 'nombre', 'evento');
            if (v.length > 80) throw new ErrorDeRegla('El nombre del evento admite hasta 80 caracteres.', 'nombre', 'evento');
            if (v !== actual.nombre) { siguiente.nombre = v; cambios.push('nombre'); }
        }
        if ('fecha' in parcial) {
            if (!fechaISOValida(parcial.fecha)) throw new ErrorDeRegla('La fecha del evento no es válida.', 'fecha', 'evento');
            if (parcial.fecha !== actual.fecha) { siguiente.fecha = parcial.fecha; cambios.push('fecha'); }
        }
        if ('lugar' in parcial) {
            const v = String(parcial.lugar ?? '').trim();
            if (v.length > 120) throw new ErrorDeRegla('El lugar admite hasta 120 caracteres.', 'lugar', 'evento');
            if (v !== actual.lugar) { siguiente.lugar = v; cambios.push('lugar'); }
        }
        if ('autorizacion' in parcial) {
            const v = String(parcial.autorizacion ?? '').trim();
            if (v.length > 60) throw new ErrorDeRegla('El número de autorización admite hasta 60 caracteres.', 'autorizacion', 'evento');
            if (v !== actual.autorizacion) { siguiente.autorizacion = v; cambios.push('número de autorización'); }
        }
        if ('jaulasDisponibles' in parcial) {
            const v = parcial.jaulasDisponibles;
            const mayor = this.registros.reduce((m, g) => Math.max(m, g.jaula), 0);
            if (!Number.isInteger(v) || v < 1 || v > 999) {
                throw new ErrorDeRegla('Las jaulas disponibles deben ser un número entero entre 1 y 999.', 'jaulasDisponibles', 'evento');
            }
            if (v < mayor) {
                throw new ErrorDeRegla(`Hay aves en la jaula ${mayor}: no se pueden dejar menos de ${mayor} jaulas.`, 'jaulasDisponibles', 'evento');
            }
            if (v !== actual.jaulasDisponibles) { siguiente.jaulasDisponibles = v; cambios.push('jaulas disponibles'); }
        }

        if ('acuerdoEntreTipos' in parcial) {
            const v = parcial.acuerdoEntreTipos === true;
            if (v !== actual.acuerdoEntreTipos) {
                siguiente.acuerdoEntreTipos = v;
                cambios.push(v ? 'se permite cruzar pollo con gallo por acuerdo' : 'ya no se cruza pollo con gallo por acuerdo');
            }
        }

        let cambiaCasado = false;
        if ('cuerdasAliadas' in parcial) {
            const v = sanearGrupos(parcial.cuerdasAliadas);
            if (JSON.stringify(v) !== JSON.stringify(actual.cuerdasAliadas)) {
                siguiente.cuerdasAliadas = v;
                cambiaCasado = true;
                const nombres = new Map(this.cuerdas.map(c => [c.clave, c.nombre]));
                const grupo = (g) => unirConY(g.map(c => nombres.get(c) ?? c));
                cambios.push(v.length ? `cuerdas aliadas (${v.map(grupo).join('; ')})` : 'ya no hay cuerdas aliadas');
            }
        }
        if (siguiente.acuerdoEntreTipos !== actual.acuerdoEntreTipos) cambiaCasado = true;

        if (cambios.length === 0) return this.evento;
        const antes = cambiaCasado ? this._pares() : null;
        this.evento = siguiente;
        if (!siguiente.acuerdoEntreTipos) {
            // Los cruces pollo–gallo que ya estaban dejan de aplicar.
            for (const x of [...this.acuerdos]) {
                const a = this.registros.find(g => g.id === x.a);
                const b = this.registros.find(g => g.id === x.b);
                if (a && b && a.tipo !== b.tipo) this._anularAcuerdosDe(a, 'Cruce pollo–gallo desactivado');
            }
        }
        if (siguiente.cuerdasAliadas.length) {
            // Los cruces entre cuerdas que ahora son aliadas dejan de aplicar.
            const aliadas = mapaAliadas(siguiente.cuerdasAliadas);
            for (const x of [...this.acuerdos]) {
                const a = this.registros.find(g => g.id === x.a);
                const b = this.registros.find(g => g.id === x.b);
                if (a && b && sonAliadas(a, b, aliadas)) this._anularAcuerdosDe(a, 'Cuerdas aliadas');
            }
        }
        const despues = cambiaCasado ? this._pares() : null;
        this.movimientos.registrar({
            tipo: 'evento',
            titulo: 'Evento actualizado',
            detalle: `Cambió: ${cambios.join(', ')}.`,
            ...(cambiaCasado ? {
                peleas: [antes.pares.length, despues.pares.length],
                sinRival: [antes.sinRival.length, despues.sinRival.length],
            } : {}),
        }, this.reloj());
        this._cambio('evento');
        return this.evento;
    }

    // ------------------------------------------------------------------ datos: copia, ejemplo, reinicio

    exportarEstado() {
        return {
            version: VERSION_ESTADO,
            guardadoEn: this.reloj(),
            evento: { ...this.evento },
            registros: this.registros.map(g => g.toJSON()),
            cuerdas: this.cuerdas.map(c => ({ ...c })),
            acuerdos: this.acuerdos.map(a => ({ ...a })),
            movimientos: this.movimientos.toJSON(),
        };
    }

    /**
     * Inscribe de una vez las aves de una planilla CSV. O entran todas o no entra ninguna:
     * cada fila pasa por las mismas reglas que el formulario (campos, jaula única, aves por frente).
     * @returns {{ importadas: number, cuerdas: number, peleas: [number, number] }}
     * @throws {ErrorDeRegla} con `errores`: [{ fila, mensaje }] (código 'importacion')
     */
    importarAves(texto, { nombreArchivo = '' } = {}) {
        if (!this.inscripcionAbierta) {
            throw new ErrorDeRegla(MENSAJE_INSCRIPCION_CERRADA, null, 'cerrada');
        }
        const leido = avesDesdeCSV(texto);
        const errores = [...leido.errores];
        const nuevas = [];
        const ocupadas = new Map(this.registros.map(g => [g.jaula, 'otra ave ya inscrita']));
        const porFrente = new Map();
        for (const g of this.registros) {
            const clave = `${g.claveCuerda}#${g.frente}`;
            porFrente.set(clave, (porFrente.get(clave) ?? 0) + 1);
        }
        const nombres = new Map(this.cuerdas.map(c => [c.clave, c.nombre]));
        const marca = this.reloj();
        leido.aves.forEach(({ fila, datos }, i) => {
            try {
                const canonico = nombres.get(normalizarClave(datos.cuerda)) ?? datos.cuerda;
                const gallo = new Gallo({ ...datos, cuerda: canonico, creadoEn: marca + i });
                if (ocupadas.has(gallo.jaula)) {
                    const otra = ocupadas.get(gallo.jaula);
                    throw new ErrorDeRegla(`${mensajeJaulaOcupada(gallo.jaula)} (${typeof otra === 'number' ? `fila ${otra}` : otra})`, 'jaula', 'jaula-ocupada');
                }
                const clave = `${gallo.claveCuerda}#${gallo.frente}`;
                if ((porFrente.get(clave) ?? 0) >= MAX_AVES_POR_FRENTE) {
                    throw new ErrorDeRegla(mensajeFrenteLleno(gallo.frente, gallo.cuerda), 'frente', 'frente-lleno');
                }
                ocupadas.set(gallo.jaula, fila);
                porFrente.set(clave, (porFrente.get(clave) ?? 0) + 1);
                if (!nombres.has(gallo.claveCuerda)) nombres.set(gallo.claveCuerda, gallo.cuerda);
                nuevas.push(gallo);
            } catch (error) {
                if (!(error instanceof ErrorDeCampo)) throw error;
                errores.push({ fila, mensaje: error.message });
            }
        });
        if (errores.length) {
            errores.sort((x, y) => (x.fila ?? 0) - (y.fila ?? 0));
            const primero = errores[0];
            const error = new ErrorDeRegla(
                `${primero.fila ? `Fila ${primero.fila}: ` : ''}${primero.mensaje}${errores.length > 1 ? ` (y ${errores.length - 1} más)` : ''}`,
                null, 'importacion');
            error.errores = errores;
            throw error;
        }

        const antes = this._pares();
        const jaulasAntes = this.evento.jaulasDisponibles;
        const cuerdasAntes = new Set(this.registros.map(g => g.claveCuerda));
        this.registros.push(...nuevas);
        for (const g of nuevas) this._asegurarCuerda(g.cuerda);
        const mayor = nuevas.reduce((m, g) => Math.max(m, g.jaula), 0);
        if (mayor > this.evento.jaulasDisponibles) this.evento = { ...this.evento, jaulasDisponibles: Math.min(999, mayor) };
        const despues = this._pares();
        const cuerdasNuevas = new Set(nuevas.map(g => g.claveCuerda).filter(c => !cuerdasAntes.has(c))).size;
        const partes = [
            `${pluralizar(nuevas.length, 'ave')} de ${pluralizar(new Set(nuevas.map(g => g.claveCuerda)).size, 'cuerda')}${nombreArchivo ? ` desde ${nombreArchivo}` : ''}.`,
            `La cartelera pasa de ${pluralizar(antes.pares.length, 'pelea')} a ${despues.pares.length}.`,
        ];
        if (this.evento.jaulasDisponibles !== jaulasAntes) partes.push(`Jaulas disponibles: ${jaulasAntes} a ${this.evento.jaulasDisponibles}.`);
        this.movimientos.registrar({
            tipo: 'datos',
            titulo: 'Aves importadas',
            detalle: partes.join(' '),
            peleas: [antes.pares.length, despues.pares.length],
            sinRival: [antes.sinRival.length, despues.sinRival.length],
        }, this.reloj());
        this._cambio('datos');
        return { importadas: nuevas.length, cuerdas: cuerdasNuevas, peleas: [antes.pares.length, despues.pares.length] };
    }

    /** Reemplaza todo por el contenido de una copia. Si algo no es válido no cambia nada. */
    importarEstado(estado, { movimiento = null } = {}) {
        const invalida = (mensaje) => new ErrorDeRegla(mensaje, null, 'datos');
        if (!estado || typeof estado !== 'object' || Array.isArray(estado)) {
            throw invalida('El archivo no es una copia válida del panel.');
        }
        if (estado.version !== VERSION_ESTADO) {
            throw invalida(`La copia es de una versión que este panel no reconoce (${estado.version ?? 'sin versión'}).`);
        }
        if (!Array.isArray(estado.registros)) {
            throw invalida('La copia no trae la lista de aves.');
        }

        const aves = estado.registros.map((d, i) => {
            try {
                return new Gallo(d);
            } catch (error) {
                throw invalida(`Ave ${i + 1} de la copia: ${error.message}`);
            }
        });
        const ids = new Set();
        const jaulas = new Set();
        const porFrente = new Map();
        for (const g of aves) {
            if (ids.has(g.id)) throw invalida('La copia repite una misma ave.');
            ids.add(g.id);
            if (jaulas.has(g.jaula)) throw invalida(mensajeJaulaOcupada(g.jaula));
            jaulas.add(g.jaula);
            const clave = `${g.claveCuerda}#${g.frente}`;
            porFrente.set(clave, (porFrente.get(clave) ?? 0) + 1);
            if (porFrente.get(clave) > MAX_AVES_POR_FRENTE) throw invalida(mensajeFrenteLleno(g.frente, g.cuerda));
        }

        this.registros.splice(0, this.registros.length, ...aves);
        this.evento = sanearEvento(estado.evento);
        this.cuerdas = [];
        const guardadas = Array.isArray(estado.cuerdas) ? estado.cuerdas : [];
        for (const c of guardadas) {
            const clave = normalizarClave(c?.nombre);
            const slot = Number.isInteger(c?.slot) && c.slot >= 0 && c.slot <= SLOTS_CUERDA ? c.slot : 0;
            if (clave && aves.some(g => g.claveCuerda === clave) && !this.cuerdas.some(x => x.clave === clave)
                && (slot === 0 || !this.cuerdas.some(x => x.slot === slot))) {
                this.cuerdas.push({ clave, nombre: String(c.nombre).trim(), slot });
            }
        }
        for (const g of aves) this._asegurarCuerda(g.cuerda);
        const validos = new Set(aves.filter(g => g.apta).map(g => g.id));
        this.acuerdos = (Array.isArray(estado.acuerdos) ? estado.acuerdos : [])
            .filter(x => x && validos.has(x.a) && validos.has(x.b) && x.a !== x.b)
            .map(x => ({ a: x.a, b: x.b, nota: typeof x.nota === 'string' ? x.nota.slice(0, 200) : '', creadoEn: Number.isFinite(x.creadoEn) ? x.creadoEn : this.reloj() }));
        this.movimientos.cargar(estado.movimientos);
        if (movimiento) this.movimientos.registrar(movimiento, this.reloj());
        this._cambio('datos');
    }

    /** Carga un conjunto de aves de ejemplo (como si se hubieran inscrito hace unos minutos). */
    cargarEjemplo({ semilla = 4 } = {}) {
        this.enLote(() => {
            this.reiniciar({ silencioso: true });
            const { aves, evento } = crearAvesDeEjemplo({ semilla });
            const relojReal = this.reloj;
            const fin = relojReal();
            aves.forEach((datos, i) => {
                this.reloj = () => fin - (aves.length - i) * 41000;
                this.registrarGallo(datos);
            });
            this.reloj = relojReal;
            this.evento = { ...this.evento, ...evento };
            this.movimientos.registrar({
                tipo: 'datos',
                titulo: 'Datos de ejemplo cargados',
                detalle: `${pluralizar(aves.length, 'ave')} de ${pluralizar(this.cuerdas.length, 'cuerda')}. Son datos inventados para practicar.`,
            }, this.reloj());
            this._cambio('datos');
        });
    }

    reiniciar({ silencioso = false } = {}) {
        this.registros.splice(0, this.registros.length);
        this.evento = eventoPorDefecto();
        this.cuerdas = [];
        this.acuerdos = [];
        this.movimientos.vaciar();
        this.casadoActual = null;
        if (!silencioso) {
            this.movimientos.registrar({ tipo: 'datos', titulo: 'Datos reiniciados', detalle: 'Se borraron las aves, los cruces y el historial.' }, this.reloj());
        }
        this._cambio('datos');
    }

    // ------------------------------------------------------------------ almacenamiento

    /**
     * Carga lo guardado y, desde entonces, guarda cada cambio.
     * `almacen` tiene la forma de localStorage (getItem/setItem). Devuelve { aviso } si lo guardado estaba dañado.
     */
    conectarAlmacenamiento(almacen, clave = CLAVE_ALMACEN) {
        this._almacen = almacen;
        this._clave = clave;
        let aviso = null;
        let crudo = null;
        try {
            crudo = almacen.getItem(clave);
            if (crudo) this.importarEstado(JSON.parse(crudo));
        } catch (error) {
            aviso = 'Lo que había guardado en este navegador estaba dañado y no se pudo abrir. Se dejó una copia aparte y se empezó vacío.';
            try { if (crudo) almacen.setItem(`${clave}.respaldo`, crudo); } catch { /* sin espacio: se sigue */ }
            this.reiniciar({ silencioso: true });
        }
        this.suscribir((detalle) => {
            if (detalle.tipo !== 'aviso') this._guardar();
        });
        return { aviso };
    }

    _guardar() {
        if (!this._almacen) return;
        try {
            this._almacen.setItem(this._clave, JSON.stringify(this.exportarEstado()));
        } catch (error) {
            this._emitir({ tipo: 'aviso', mensaje: 'No se pudo guardar en este navegador (sin espacio o en modo privado). Descarga una copia para no perder los datos.' });
        }
    }
}
