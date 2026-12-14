import { emparejamientoMaximo } from '../utils/Emparejamiento.js';
import { generador, barajar } from '../utils/Aleatorio.js';
import {
    ACUERDO_MAX_ONZAS, TOLERANCIA_ONZAS,
    diferenciaOnzas, mismaCuerda, noSeCruzan, sePuedenCasar, sePuedenCasarPorAcuerdo,
} from './Reglas.js';

/**
 * Casado puro: no toca las aves ni el estado de nadie.
 *
 * @param {Gallo[]} aves                 solo aves aptas
 * @param {object}  opciones
 * @param {{a:string,b:string}[]} opciones.acuerdos  cruces concertados (ids); se respetan primero
 * @param {'peso'|'boleo'} opciones.modoOrden        'peso': de la más liviana a la más pesada; 'boleo': sorteo
 * @param {number}  opciones.semilla     semilla del sorteo (mismo resultado en pantalla y en el reporte)
 * @param {boolean} opciones.entreTipos  el evento permite cruzar pollo con gallo por acuerdo
 * @param {Map<string,number>} opciones.aliadas  cuerdas aliadas que no se cruzan (ver mapaAliadas)
 * @returns {{ pares: {a,b,orden,diferencia,porAcuerdo}[], sinRival: Gallo[], invalidos: object[] }}
 */
export function calcularCasado(aves, { acuerdos = [], modoOrden = 'peso', semilla = 1, entreTipos = false, aliadas = null } = {}) {
    // De menor a mayor peso (a igual peso se respeta el orden de registro).
    const ordenadas = [...aves].sort((a, b) => a.pesoTotalOnzas - b.pesoTotalOnzas);
    const posicion = new Map(ordenadas.map((g, i) => [g, i]));
    const porId = new Map(ordenadas.map(g => [g.id, g]));
    const orientar = (x, y) => (posicion.get(x) <= posicion.get(y) ? [x, y] : [y, x]);

    // 1) Cruces por acuerdo de los representantes: se fijan antes del casado automático.
    const usadas = new Set();
    const fijas = [];
    const invalidos = [];
    for (const acuerdo of acuerdos) {
        const a = porId.get(acuerdo.a);
        const b = porId.get(acuerdo.b);
        if (!a || !b || usadas.has(a) || usadas.has(b) || !sePuedenCasarPorAcuerdo(a, b, { entreTipos, aliadas })) {
            invalidos.push(acuerdo);
            continue;
        }
        usadas.add(a);
        usadas.add(b);
        fijas.push(orientar(a, b));
    }

    // 2) Casado automático del resto: el mayor número posible de peleas.
    const libres = ordenadas.filter(g => !usadas.has(g));

    // vecinos[i] = índices de las aves con las que libres[i] puede pelear.
    const vecinos = libres.map(() => []);
    for (let i = 0; i < libres.length; i++) {
        for (let j = i + 1; j < libres.length; j++) {
            // Ordenadas por peso: si ésta ya pesa demasiado, las siguientes también.
            if (libres[j].pesoTotalOnzas - libres[i].pesoTotalOnzas > TOLERANCIA_ONZAS) break;

            if (sePuedenCasar(libres[i], libres[j], { aliadas })) {
                vecinos[i].push(j);
                vecinos[j].push(i);
            }
        }
    }

    // Se parte de las parejas de igual peso (Acuerdo 009, art. 4 num. 1.4: igual peso, luego 1 oz).
    const pareja = emparejamientoMaximo(vecinos, {
        preferida: (i, j) => libres[i].pesoTotalOnzas === libres[j].pesoTotalOnzas,
    });
    const automaticas = [];
    const sinRival = [];
    libres.forEach((g1, i) => {
        const j = pareja[i];
        if (j === -1) sinRival.push(g1);
        else if (i < j) automaticas.push([g1, libres[j]]);
    });

    // 3) Orden de las peleas: por peso (la más liviana primero) o por boleo (sorteo).
    let pares = [
        ...fijas.map(([a, b]) => ({ a, b, porAcuerdo: true })),
        ...automaticas.map(([a, b]) => ({ a, b, porAcuerdo: false })),
    ].sort((p, q) => posicion.get(p.a) - posicion.get(q.a));

    if (modoOrden === 'boleo') {
        pares = barajar(pares, generador(semilla));
    }
    pares.forEach((p, i) => {
        p.orden = i + 1;
        p.diferencia = diferenciaOnzas(p.a, p.b);
    });

    return { pares, sinRival, invalidos };
}

/**
 * Por qué un ave se quedó sin rival, con el rival más cercano y quién podría cruzarla por acuerdo.
 *   codigo: 'unica'        no hay otra ave de su tipo
 *           'misma-cuerda' las demás de su tipo son de su misma cuerda (o de cuerdas aliadas)
 *           'peso'         hay rivales de su tipo y otra cuerda, pero a más de 1 oz
 *           'impar'        tiene rivales a ±1 oz, pero todos quedaron casados con otras aves
 */
export function explicarSinRival(ave, aptas, sinRival, { casado = null, opciones = {} } = {}) {
    const aliadas = opciones.aliadas ?? null;
    const otras = aptas.filter(o => o !== ave && o.tipo === ave.tipo);
    const rivales = otras.filter(o => !noSeCruzan(o, ave, aliadas));
    const cercano = (lista) => lista
        .map(o => ({ ave: o, diferencia: diferenciaOnzas(o, ave) }))
        .sort((x, y) => x.diferencia - y.diferencia || x.ave.jaula - y.ave.jaula);
    const masCercanas = cercano(rivales);
    const masCercana = masCercanas[0] ?? null;
    const dentro = masCercanas.filter(c => c.diferencia <= TOLERANCIA_ONZAS);
    // Con el casado a mano se buscan también cruces que reacomodan la cartelera sin perder peleas.
    const candidatasAcuerdo = casado
        ? candidatasDeAcuerdo(ave, aptas, casado, opciones)
        : cercano(sinRival.filter(o => o !== ave && sePuedenCasarPorAcuerdo(ave, o, opciones)))
            .map(c => ({ ...c, directa: true, cambios: 0, mismoTipo: c.ave.tipo === ave.tipo }));

    let codigo;
    let texto;
    if (otras.length === 0) {
        codigo = 'unica';
        texto = `Es la única ${ave.tipo.toLowerCase()} inscrita y aún no tiene con quién cruzarse.`;
    } else if (rivales.length === 0) {
        codigo = 'misma-cuerda';
        texto = otras.some(o => !mismaCuerda(o, ave))
            ? `Las demás aves de su tipo son de su cuerda (${ave.cuerda}) o de cuerdas aliadas, que no se cruzan entre sí.`
            : `Las demás aves de su tipo son de su misma cuerda (${ave.cuerda}).`;
    } else if (dentro.length === 0) {
        codigo = 'peso';
        // ¿Hay aves a ±1 oz que no sirven solo por ser de su propia cuerda o de una aliada?
        const cerca = otras.filter(o => diferenciaOnzas(o, ave) <= TOLERANCIA_ONZAS);
        const conAliadas = cerca.some(o => !mismaCuerda(o, ave));
        texto = cerca.length && conAliadas
            ? `Las aves a ±${TOLERANCIA_ONZAS} oz de su peso son de su propia cuerda o de cuerdas aliadas, que no se cruzan entre sí.`
            : cerca.length
            ? `Las aves a ±${TOLERANCIA_ONZAS} oz de su peso son de su propia cuerda, y una cuerda no cruza sus aves entre sí.`
            : `Ningún ${ave.tipo.toLowerCase()} de otra cuerda está a ±${TOLERANCIA_ONZAS} oz de su peso.`;
    } else {
        codigo = 'impar';
        texto = dentro.length === 1
            ? 'Su único rival posible a ±1 oz ya quedó casado con otra ave.'
            : `Tiene ${dentro.length} rivales posibles a ±1 oz, pero todos quedaron casados con otras aves.`;
    }
    return { codigo, texto, masCercana, candidatasAcuerdo, limiteAcuerdo: ACUERDO_MAX_ONZAS };
}

/**
 * Con quién puede cruzarse por acuerdo un ave sin rival sin que la cartelera pierda peleas.
 *  - Otra ave sin rival: el cruce suma una pelea y no mueve ninguna otra (`directa`).
 *  - Un ave que ya tiene pelea: solo si, fijado el cruce, el casado automático vuelve a casar a
 *    todas las demás; es decir, la cartelera gana una pelea. `cambios` cuenta las peleas que se
 *    deshacen para reacomodarse.
 * Es lo que hicieron a mano los organizadores en una cartelera real de un evento anterior: movieron
 * peleas para dejar sin rival a dos pollos que sí podían cruzarse a 2 oz.
 *
 * @param {Gallo} ave        un ave sin rival
 * @param {Gallo[]} aptas
 * @param {{peleas?:object[], pares?:object[], sinRival:Gallo[]}} casado  el casado actual
 * @param {object} opciones  las mismas de calcularCasado (acuerdos, entreTipos...)
 */
export function candidatasDeAcuerdo(ave, aptas, casado, opciones = {}) {
    const { acuerdos = [], entreTipos = false, aliadas = null } = opciones;
    const pares = casado.peleas ?? casado.pares;
    const enAcuerdo = new Set(acuerdos.flatMap(x => [x.a, x.b]));
    if (enAcuerdo.has(ave.id) || !casado.sinRival.includes(ave)) return [];
    const actuales = new Set(pares.map(p => clavePelea(p.a, p.b)));
    const lista = [];
    for (const otra of aptas) {
        if (otra === ave || enAcuerdo.has(otra.id) || !sePuedenCasarPorAcuerdo(ave, otra, { entreTipos, aliadas })) continue;
        const base = { ave: otra, diferencia: diferenciaOnzas(ave, otra), mismoTipo: otra.tipo === ave.tipo };
        if (casado.sinRival.includes(otra)) {
            lista.push({ ...base, directa: true, cambios: 0 });
            continue;
        }
        const prueba = calcularCasado(aptas, { ...opciones, acuerdos: [...acuerdos, { a: ave.id, b: otra.id }] });
        if (prueba.pares.length <= pares.length) continue;
        const nuevas = new Set(prueba.pares.map(p => clavePelea(p.a, p.b)));
        lista.push({ ...base, directa: false, cambios: [...actuales].filter(k => !nuevas.has(k)).length });
    }
    return lista.sort((x, y) => (y.directa - x.directa) || (y.mismoTipo - x.mismoTipo)
        || x.diferencia - y.diferencia || x.cambios - y.cambios || x.ave.jaula - y.ave.jaula);
}

/** Clave estable de una pelea (no depende de qué ave va primero). */
export const clavePelea = (a, b) => (a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`);

/**
 * Compara dos casados: qué peleas son nuevas y cuántas desaparecieron.
 * `antes` y `despues` son listas de pares [a, b].
 */
export function compararCasados(antes, despues) {
    const previas = new Set((antes ?? []).map(([a, b]) => clavePelea(a, b)));
    const actuales = new Set(despues.map(([a, b]) => clavePelea(a, b)));
    const nuevas = new Set([...actuales].filter(k => !previas.has(k)));
    const quitadas = [...previas].filter(k => !actuales.has(k)).length;
    return { nuevas, quitadas, iguales: actuales.size - nuevas.size };
}
