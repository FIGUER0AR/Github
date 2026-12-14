import { ErrorDeCampo } from '../models/Errores.js';
import { normalizarClave } from '../utils/Formatter.js';

/**
 * Importar aves desde una planilla (CSV de Excel, del programa del club o del propio panel).
 * Todo son funciones puras: leen texto y devuelven datos de inscripción o errores por fila;
 * las reglas (jaula única, aves por frente, inscripción abierta) las aplica la Gallera.
 */

/** Columnas que entiende el panel y los nombres con que pueden venir en la planilla. */
const ALIAS = {
    cuerda: ['cuerda', 'criadero', 'gallera'],
    frente: ['frente', 'fr', 'fr.'],
    ciudad: ['ciudad', 'procedencia'],
    color: ['color', 'plumaje'],
    peso: ['peso'],
    libras: ['libras', 'lb', 'lbs'],
    onzas: ['onzas', 'oz'],
    jaula: ['jaula', 'jaula n', 'n jaula'],
    tipo: ['tipo', 'clase'],
    placa: ['placa'],
    anillo: ['anillo'],
    marca: ['marca'],
    estado: ['estado'],
    motivo: ['motivo'],
};
const OBLIGATORIAS = ['cuerda', 'frente', 'ciudad', 'color', 'jaula', 'tipo'];
const NOMBRE_COLUMNA = {
    cuerda: 'Cuerda', frente: 'Frente', ciudad: 'Ciudad', color: 'Color', jaula: 'Jaula', tipo: 'Tipo', peso: 'Peso',
};

/** Separa una línea CSV respetando comillas ("a, b" es una sola celda y "" es una comilla). */
function partirLinea(linea, separador) {
    const celdas = [];
    let actual = '';
    let entreComillas = false;
    for (let i = 0; i < linea.length; i++) {
        const c = linea[i];
        if (entreComillas) {
            if (c === '"' && linea[i + 1] === '"') { actual += '"'; i += 1; } else if (c === '"') entreComillas = false;
            else actual += c;
        } else if (c === '"') entreComillas = true;
        else if (c === separador) { celdas.push(actual); actual = ''; } else actual += c;
    }
    celdas.push(actual);
    return celdas;
}

/** Une las líneas físicas que pertenecen a una celda con salto de línea entre comillas. */
function lineasLogicas(texto) {
    const fisicas = texto.split(/\r\n|\n|\r/);
    const logicas = [];
    let pendiente = null;
    fisicas.forEach((l, i) => {
        if (pendiente) {
            pendiente.texto += `\n${l}`;
        } else {
            pendiente = { texto: l, numero: i + 1 };
        }
        const comillas = (pendiente.texto.match(/"/g) ?? []).length;
        if (comillas % 2 === 0) { logicas.push(pendiente); pendiente = null; }
    });
    if (pendiente) logicas.push(pendiente);
    return logicas;
}

/** Excel en español separa con punto y coma; se elige el separador que más aparece en el encabezado. */
function detectarSeparador(encabezado) {
    const cuenta = (s) => partirLinea(encabezado, s).length;
    return [',', ';', '\t'].reduce((mejor, s) => (cuenta(s) > cuenta(mejor) ? s : mejor), ',');
}

/** Quita el apóstrofo con que el panel neutraliza fórmulas al exportar (='3 -> =3). */
const limpiarCelda = (v) => String(v ?? '').trim().replace(/^'(?=[=+\-@])/, '');

/**
 * Lee el CSV: separador, encabezados y filas no vacías con su número de línea (para los mensajes).
 * @returns {{ separador: string, encabezados: string[], filas: {numero:number, celdas:string[]}[] }}
 */
export function leerCSV(texto) {
    const limpio = String(texto ?? '').replace(/^﻿/, '');
    const lineas = lineasLogicas(limpio).filter(l => l.texto.trim() !== '');
    if (lineas.length === 0) return { separador: ',', encabezados: [], filas: [] };
    const separador = detectarSeparador(lineas[0].texto);
    const encabezados = partirLinea(lineas[0].texto, separador).map(limpiarCelda);
    const filas = lineas.slice(1)
        .map(l => ({ numero: l.numero, celdas: partirLinea(l.texto, separador).map(limpiarCelda) }))
        .filter(f => f.celdas.some(c => c !== ''));
    return { separador, encabezados, filas };
}

/**
 * Peso escrito como en la planilla del club: "3-10.0", "3-10", "3 lb 10 oz" o "3lb 10oz".
 * El panel trabaja con onzas enteras: "3-10.5" no se acepta (mejor avisar que redondear un peso).
 */
export function leerPeso(texto) {
    const t = String(texto ?? '').trim().toLowerCase();
    const m = t.match(/^(\d+)\s*(?:-|lb|lbs|libras?)\s*(\d+)(?:[.,](\d+))?\s*(?:oz|onzas?)?$/);
    if (!m) {
        throw new ErrorDeCampo(`El peso «${texto}» no se entiende: escríbelo como 3-10 (libras-onzas) o 3 lb 10 oz.`, 'libras');
    }
    if (m[3] && Number(m[3]) !== 0) {
        throw new ErrorDeCampo(`El peso «${texto}» trae décimas de onza; el panel trabaja con onzas enteras.`, 'libras');
    }
    return { libras: Number(m[1]), onzas: Number(m[2]) };
}

const entero = (v) => (/^\d+$/.test(v) ? Number(v) : (v === '' ? null : NaN));

function tipoDesde(v) {
    const clave = normalizarClave(v);
    if (clave === 'gallo') return 'Gallo';
    if (clave === 'pollo') return 'Pollo';
    return v;
}

/**
 * Convierte el CSV en datos de inscripción. No aplica las reglas de la gallera: solo lee.
 * @returns {{ aves: {fila:number, datos:object}[], errores: {fila:number|null, mensaje:string}[], columnas: string[] }}
 */
export function avesDesdeCSV(texto) {
    const { encabezados, filas } = leerCSV(texto);
    if (encabezados.length === 0) {
        return { aves: [], errores: [{ fila: null, mensaje: 'El archivo está vacío.' }], columnas: [] };
    }
    const indice = {};
    encabezados.forEach((e, i) => {
        const clave = normalizarClave(e);
        for (const [campo, alias] of Object.entries(ALIAS)) {
            if (alias.includes(clave) && !(campo in indice)) indice[campo] = i;
        }
    });
    const faltan = OBLIGATORIAS.filter(c => !(c in indice));
    if (!('peso' in indice) && !('libras' in indice && 'onzas' in indice)) faltan.push('peso');
    if (faltan.length) {
        const nombres = faltan.map(c => NOMBRE_COLUMNA[c]).join(', ');
        return {
            aves: [],
            errores: [{ fila: 1, mensaje: `Faltan columnas: ${nombres}. El encabezado debe nombrar al menos Cuerda, Frente, Ciudad, Color, Peso (o Libras y Onzas), Jaula y Tipo.` }],
            columnas: Object.keys(indice),
        };
    }
    if (filas.length === 0) {
        return { aves: [], errores: [{ fila: null, mensaje: 'El archivo no trae aves debajo del encabezado.' }], columnas: Object.keys(indice) };
    }

    const aves = [];
    const errores = [];
    const celda = (f, campo) => (campo in indice ? f.celdas[indice[campo]] ?? '' : '');
    for (const f of filas) {
        try {
            let peso;
            if ('peso' in indice && celda(f, 'peso') !== '') peso = leerPeso(celda(f, 'peso'));
            else peso = { libras: entero(celda(f, 'libras')), onzas: entero(celda(f, 'onzas')) };
            const noApta = normalizarClave(celda(f, 'estado')) === 'no apta';
            aves.push({
                fila: f.numero,
                datos: {
                    cuerda: celda(f, 'cuerda'),
                    frente: entero(celda(f, 'frente')),
                    ciudad: celda(f, 'ciudad'),
                    color: celda(f, 'color'),
                    libras: peso.libras,
                    onzas: peso.onzas,
                    jaula: entero(celda(f, 'jaula')),
                    tipo: tipoDesde(celda(f, 'tipo')),
                    placa: celda(f, 'placa'),
                    anillo: celda(f, 'anillo'),
                    marca: celda(f, 'marca'),
                    ...(noApta ? { estado: 'noApta', motivo: celda(f, 'motivo') } : {}),
                },
            });
        } catch (error) {
            if (!(error instanceof ErrorDeCampo)) throw error;
            errores.push({ fila: f.numero, mensaje: error.message });
        }
    }
    return { aves, errores, columnas: Object.keys(indice) };
}
