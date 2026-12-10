import { formatearPeso } from '../utils/Formatter.js';

const TIPOS = ['Gallo', 'Pollo'];
const MAX_ONZAS = 15; // una libra tiene 16 onzas

function validarTexto(mensaje, valor) {
    const limpio = typeof valor === 'string' ? valor.trim() : '';
    if (!limpio) {
        throw new Error(mensaje);
    }
    return limpio;
}

function validarEntero(sujeto, valor, min, max = Infinity) {
    if (!Number.isInteger(valor) || valor < min || valor > max) {
        const rango = max === Infinity ? `mayor o igual a ${min}` : `entre ${min} y ${max}`;
        throw new Error(`${sujeto} ser un número entero ${rango}.`);
    }
    return valor;
}

export class Gallo {
    constructor({ cuerda, frente, ciudad, color, libras, onzas, jaula, tipo }) {
        this.cuerda = validarTexto('La cuerda es obligatoria.', cuerda);
        this.frente = validarEntero('El frente debe', frente, 1);
        this.ciudad = validarTexto('La ciudad es obligatoria.', ciudad);
        this.color = validarTexto('El color es obligatorio.', color);
        this.pesoTotalOnzas = (validarEntero('Las libras deben', libras, 0) * 16)
            + validarEntero('Las onzas deben', onzas, 0, MAX_ONZAS);
        if (this.pesoTotalOnzas === 0) {
            throw new Error('El peso debe ser mayor que 0.');
        }
        this.jaula = validarEntero('La jaula debe', jaula, 1);
        if (!TIPOS.includes(tipo)) {
            throw new Error(`El tipo debe ser ${TIPOS.join(' o ')}.`);
        }
        this.tipo = tipo;
        this.orden = null;  // Se asigna durante el casado automático
    }

    getPesoFormateado() {
        return formatearPeso(this.pesoTotalOnzas);
    }
}
