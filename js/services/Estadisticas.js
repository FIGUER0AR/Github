import { MAX_AVES_POR_FRENTE, TOLERANCIA_ONZAS } from './Reglas.js';
import { explicarSinRival } from './Casado.js';
import { normalizarClave, pluralizar } from '../utils/Formatter.js';

/**
 * Cifras del panel. Todo son funciones puras: reciben aves y casado y devuelven datos,
 * así los totales de las tarjetas, las gráficas y los reportes salen siempre de la misma cuenta.
 */

export function resumenGeneral(registros, casado, jaulasTotales) {
    const aptas = registros.filter(g => g.apta);
    const peleas = casado.emparejamientos.length;
    const pesos = aptas.map(g => g.pesoTotalOnzas);
    const cuenta = (lista, tipo) => lista.filter(g => g.tipo === tipo).length;
    return {
        aves: registros.length,
        aptas: aptas.length,
        noAptas: registros.length - aptas.length,
        gallos: cuenta(registros, 'Gallo'),
        pollos: cuenta(registros, 'Pollo'),
        cuerdas: new Set(registros.map(g => g.claveCuerda)).size,
        frentes: new Set(registros.map(g => `${g.claveCuerda}#${g.frente}`)).size,
        ciudades: new Set(registros.map(g => normalizarClave(g.ciudad))).size,
        pesoPromedio: pesos.length ? pesos.reduce((s, p) => s + p, 0) / pesos.length : null,
        pesoMin: pesos.length ? Math.min(...pesos) : null,
        pesoMax: pesos.length ? Math.max(...pesos) : null,
        peleas,
        porAcuerdo: casado.peleas.filter(p => p.porAcuerdo).length,
        enPelea: peleas * 2,
        cobertura: aptas.length ? (peleas * 2) / aptas.length : null,
        sinRival: casado.sinRival.length,
        sinRivalGallos: cuenta(casado.sinRival, 'Gallo'),
        sinRivalPollos: cuenta(casado.sinRival, 'Pollo'),
        jaulasOcupadas: registros.length,
        jaulasTotales,
        jaulasLibres: Math.max(0, jaulasTotales - registros.length),
    };
}

/** Una fila por cuerda, de la que más aves tiene a la que menos. */
export function porCuerda(registros, casado) {
    const enPelea = new Set(casado.emparejamientos.flat());
    const mapa = new Map();
    for (const g of registros) {
        let c = mapa.get(g.claveCuerda);
        if (!c) {
            c = {
                clave: g.claveCuerda, cuerda: g.cuerda, total: 0, aptas: 0, noAptas: 0, gallos: 0, pollos: 0,
                enPelea: 0, sinRival: 0, frentes: new Map(), pesoTotal: 0,
            };
            mapa.set(g.claveCuerda, c);
        }
        c.total += 1;
        if (g.tipo === 'Gallo') c.gallos += 1; else c.pollos += 1;
        c.frentes.set(g.frente, (c.frentes.get(g.frente) ?? 0) + 1);
        if (g.apta) {
            c.aptas += 1;
            c.pesoTotal += g.pesoTotalOnzas;
            if (enPelea.has(g)) c.enPelea += 1; else c.sinRival += 1;
        } else {
            c.noAptas += 1;
        }
    }
    return [...mapa.values()]
        .map(c => ({ ...c, pesoPromedio: c.aptas ? c.pesoTotal / c.aptas : null }))
        .sort((a, b) => b.total - a.total || a.cuerda.localeCompare(b.cuerda, 'es'));
}

/**
 * Aves aptas por peso, en intervalos iguales (1, 2, 4, 8 o 16 oz según el rango), separando las que
 * tienen pelea de las que quedaron sin rival. Con el intervalo de 1 oz se ve exactamente por qué
 * sobra un ave: nadie más cae dentro de su tolerancia.
 */
export function histogramaPeso(aptas, casado, { maxBarras = 36 } = {}) {
    if (aptas.length === 0) return { ancho: 1, bins: [] };
    const pesos = aptas.map(g => g.pesoTotalOnzas);
    const min = Math.min(...pesos);
    const max = Math.max(...pesos);
    let ancho = 1;
    for (const w of [1, 2, 4, 8, 16]) {
        ancho = w;
        if (Math.floor(max / w) - Math.floor(min / w) + 1 <= maxBarras) break;
    }
    const desde = Math.floor(min / ancho) * ancho;
    const hasta = Math.floor(max / ancho) * ancho;
    const bins = [];
    for (let d = desde; d <= hasta; d += ancho) {
        bins.push({ desde: d, hasta: d + ancho - 1, total: 0, casadas: 0, sinRival: 0 });
    }
    const enPelea = new Set(casado.emparejamientos.flat());
    for (const g of aptas) {
        const bin = bins[Math.floor((g.pesoTotalOnzas - desde) / ancho)];
        bin.total += 1;
        if (enPelea.has(g)) bin.casadas += 1; else bin.sinRival += 1;
    }
    return { ancho, bins };
}

/** Aves por frente de cada cuerda (la regla de las 4 aves por frente, a la vista). */
export function ocupacionFrentes(registros) {
    const cuerdas = new Map();
    let maxFrente = 0;
    for (const g of registros) {
        let c = cuerdas.get(g.claveCuerda);
        if (!c) {
            c = { clave: g.claveCuerda, cuerda: g.cuerda, frentes: new Map() };
            cuerdas.set(g.claveCuerda, c);
        }
        c.frentes.set(g.frente, (c.frentes.get(g.frente) ?? 0) + 1);
        maxFrente = Math.max(maxFrente, g.frente);
    }
    return { cuerdas: [...cuerdas.values()], maxFrente, maximo: MAX_AVES_POR_FRENTE };
}

/** Una casilla por jaula, con su ave o vacía. */
export function mapaJaulas(registros, total) {
    const porJaula = new Map(registros.map(g => [g.jaula, g]));
    return Array.from({ length: total }, (_, i) => ({ numero: i + 1, ave: porJaula.get(i + 1) ?? null }));
}

export function siguienteJaulaLibre(registros) {
    const usadas = new Set(registros.map(g => g.jaula));
    let n = 1;
    while (usadas.has(n)) n += 1;
    return n;
}

/** Cuántas peleas salen con igual peso, con 1 oz de diferencia o por acuerdo (2 oz). */
export function distribucionDiferencias(peleas) {
    const d = { iguales: 0, unaOnza: 0, acuerdo: 0 };
    for (const p of peleas) {
        if (p.porAcuerdo) d.acuerdo += 1;
        else if (p.diferencia === 0) d.iguales += 1;
        else d.unaOnza += 1;
    }
    return d;
}

/**
 * Cada ave sin rival con su explicación, y el total por motivo. Con `opciones` (las del casado)
 * también busca cruces por acuerdo que reacomodan la cartelera; sin ellas, solo entre aves sin rival.
 */
export function analizarSinRival(casado, aptas, opciones = null, { reacomodo = true } = {}) {
    // reacomodo: buscar también rivales que ya pelean (más lento); sin él se respetan las mismas reglas
    const extra = opciones ? { casado: reacomodo ? casado : null, opciones } : {};
    const detalle = casado.sinRival.map(ave => ({ ave, ...explicarSinRival(ave, aptas, casado.sinRival, extra) }));
    const porCodigo = { unica: 0, 'misma-cuerda': 0, peso: 0, impar: 0 };
    for (const d of detalle) porCodigo[d.codigo] += 1;
    return { detalle, porCodigo };
}

/** La frase que resume la situación: el hallazgo que la pantalla pone bajo el título. */
export function fraseHallazgo(resumen, porCodigo) {
    if (resumen.aves === 0) return 'Aún no hay aves inscritas.';
    if (resumen.aptas === 0) return 'Ninguna de las aves inscritas está apta para el casado.';
    if (resumen.peleas === 0) {
        return `Con ${pluralizar(resumen.aptas, 'ave apta')} todavía no se puede casar ninguna pelea.`;
    }
    const peleas = pluralizar(resumen.peleas, 'pelea casada', 'peleas casadas');
    if (resumen.sinRival === 0) return `${peleas}: todas las aves aptas tienen rival.`;

    const partes = [];
    if (porCodigo.peso) partes.push(`${porCodigo.peso} por peso (nadie a ±${TOLERANCIA_ONZAS} oz)`);
    if (porCodigo.impar) partes.push(`${porCodigo.impar} por quedar impar${porCodigo.impar === 1 ? '' : 'es'} en su grupo`);
    const sinPareja = porCodigo.unica + porCodigo['misma-cuerda'];
    if (sinPareja) partes.push(`${sinPareja} sin otra ave de su tipo en otra cuerda`);
    const quedan = resumen.sinRival === 1 ? 'ave queda' : 'aves quedan';
    return `${peleas}. ${resumen.sinRival} ${quedan} sin rival: ${partes.join(', ')}.`;
}
