import { formatearPeso, normalizarClave } from '../utils/Formatter.js';
import { ErrorDeCampo } from './Errores.js';

export const TIPOS = ['Gallo', 'Pollo'];
export const ESTADOS = ['apta', 'noApta'];
const MAX_ONZAS = 15; // una libra tiene 16 onzas

function validarTexto(mensaje, valor, campo) {
    const limpio = typeof valor === 'string' ? valor.trim().replace(/\s+/g, ' ') : '';
    if (!limpio) {
        throw new ErrorDeCampo(mensaje, campo);
    }
    return limpio;
}

function validarEntero(sujeto, valor, min, max = Infinity, campo = null) {
    if (!Number.isInteger(valor) || valor < min || valor > max) {
        const rango = max === Infinity ? `mayor o igual a ${min}` : `entre ${min} y ${max}`;
        throw new ErrorDeCampo(`${sujeto} ser un número entero ${rango}.`, campo);
    }
    return valor;
}

// Identificación opcional del ave, tal como la trae la planilla del club: placa, anillo y marca
// (la marca la llevan los pollos). Se guardan como texto para no perder ceros a la izquierda.
export const CAMPOS_IDENTIFICACION = ['placa', 'anillo', 'marca'];
const MAX_IDENTIFICACION = 20;
const NOMBRES_IDENTIFICACION = { placa: 'La placa', anillo: 'El anillo', marca: 'La marca' };

function validarOpcional(valor, campo) {
    if (valor == null) return '';
    const limpio = String(valor).trim().replace(/\s+/g, ' ');
    if (limpio.length > MAX_IDENTIFICACION) {
        throw new ErrorDeCampo(`${NOMBRES_IDENTIFICACION[campo]} admite hasta ${MAX_IDENTIFICACION} caracteres.`, campo);
    }
    return limpio;
}

let contadorIds = 0;
function nuevoId() {
    contadorIds += 1;
    return `g${Date.now().toString(36)}${contadorIds.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export class Gallo {
    constructor({
        cuerda, frente, ciudad, color, libras, onzas, jaula, tipo,
        placa = '', anillo = '', marca = '',
        id, estado = 'apta', motivo = '', creadoEn,
    }) {
        this.cuerda = validarTexto('La cuerda es obligatoria.', cuerda, 'cuerda');
        this.frente = validarEntero('El frente debe', frente, 1, Infinity, 'frente');
        this.ciudad = validarTexto('La ciudad es obligatoria.', ciudad, 'ciudad');
        this.color = validarTexto('El color es obligatorio.', color, 'color');
        this.pesoTotalOnzas = (validarEntero('Las libras deben', libras, 0, Infinity, 'libras') * 16)
            + validarEntero('Las onzas deben', onzas, 0, MAX_ONZAS, 'onzas');
        if (this.pesoTotalOnzas === 0) {
            throw new ErrorDeCampo('El peso debe ser mayor que 0.', 'libras');
        }
        this.jaula = validarEntero('La jaula debe', jaula, 1, Infinity, 'jaula');
        if (!TIPOS.includes(tipo)) {
            throw new ErrorDeCampo(`El tipo debe ser ${TIPOS.join(' o ')}.`, 'tipo');
        }
        this.tipo = tipo;
        this.placa = validarOpcional(placa, 'placa');
        this.anillo = validarOpcional(anillo, 'anillo');
        this.marca = validarOpcional(marca, 'marca');
        if (!ESTADOS.includes(estado)) {
            throw new ErrorDeCampo('El estado debe ser apta o noApta.', 'estado');
        }
        this.estado = estado;
        this.motivo = typeof motivo === 'string' ? motivo.trim().slice(0, 120) : '';
        this.id = typeof id === 'string' && id ? id : nuevoId();
        this.creadoEn = Number.isFinite(creadoEn) ? creadoEn : Date.now();
        this.claveCuerda = normalizarClave(this.cuerda); // para comparar cuerdas sin distinguir mayúsculas ni tildes
        this.orden = null;  // Se asigna durante el casado automático
    }

    get libras() { return Math.floor(this.pesoTotalOnzas / 16); }
    get onzas() { return this.pesoTotalOnzas % 16; }
    get apta() { return this.estado === 'apta'; }

    getPesoFormateado() {
        return formatearPeso(this.pesoTotalOnzas);
    }

    /** Datos de inscripción (lo que el formulario captura). */
    datos() {
        const { cuerda, frente, ciudad, color, libras, onzas, jaula, tipo, placa, anillo, marca } = this;
        return { cuerda, frente, ciudad, color, libras, onzas, jaula, tipo, placa, anillo, marca };
    }

    /** Cambia datos de inscripción validándolos todos antes de tocar el ave (o cambia todo o nada). */
    actualizar(cambios) {
        const candidato = new Gallo({
            ...this.datos(), ...cambios,
            id: this.id, estado: this.estado, motivo: this.motivo, creadoEn: this.creadoEn,
        });
        Object.assign(this, {
            cuerda: candidato.cuerda, frente: candidato.frente, ciudad: candidato.ciudad,
            color: candidato.color, pesoTotalOnzas: candidato.pesoTotalOnzas, jaula: candidato.jaula,
            tipo: candidato.tipo, claveCuerda: candidato.claveCuerda,
            placa: candidato.placa, anillo: candidato.anillo, marca: candidato.marca,
        });
        return this;
    }

    toJSON() {
        return { ...this.datos(), id: this.id, estado: this.estado, motivo: this.motivo, creadoEn: this.creadoEn };
    }
}
