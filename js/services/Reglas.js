/**
 * Reglas de negocio del casado y la inscripción, en un solo lugar.
 *
 *  - Tolerancia de 1 oz: Acuerdo 009 de 2005 del Consejo Nacional de Juegos de Suerte y Azar, art. 4,
 *    num. 1.1 (con más de 1 oz el representante debe aceptar) y num. 1.4 (orden del casado: igual
 *    peso, 1 oz, 2 oz). El Acuerdo no fija un tope: el de 2 oz del cruce por acuerdo es de este panel.
 *  - Mismo tipo, cuerdas distintas, máximo de aves por frente y jaula única: reglas del club /
 *    del derby (el Acuerdo no las define); confirmarlas con el club antes de usarlas en un evento.
 *  - Cruce de pollo con gallo por acuerdo: no está en el Acuerdo. En una cartelera real de un evento
 *    anterior hubo una pelea así; el panel lo permite solo si el evento lo activa (Ajustes).
 *  - Cuerdas aliadas: grupos de cuerdas que no se cruzan entre sí (un comodín y la cuerda de la que
 *    sale, por ejemplo). Tampoco está en el Acuerdo; en esa misma cartelera ninguna cuerda peleó con
 *    otra de nombre relacionado. No aplica mientras el evento no defina grupos (Ajustes).
 */
export const TOLERANCIA_ONZAS = 1;      // diferencia máxima de peso entre dos rivales
export const ACUERDO_MAX_ONZAS = 2;     // hasta aquí se puede cruzar si los representantes lo conciertan
export const MAX_AVES_POR_FRENTE = 4;   // aves de una misma cuerda en un mismo frente
export const JAULAS_POR_DEFECTO = 60;

export const MENSAJE_CAMPOS_OBLIGATORIOS = 'Todos los campos son obligatorios y numéricos donde corresponde.';
export const mensajeJaulaOcupada = (jaula) => `La jaula número ${jaula} ya está asignada a otro gallo/pollo.`;
export const mensajeFrenteLleno = (frente, cuerda) =>
    `El Frente ${frente} de la cuerda ${cuerda} ya tiene ${MAX_AVES_POR_FRENTE} aves registradas.`;
export const MENSAJE_INSCRIPCION_CERRADA = 'La inscripción está cerrada. Reábrela para inscribir más aves.';

export const mismaCuerda = (a, b) => a.claveCuerda === b.claveCuerda;
export const diferenciaOnzas = (a, b) => Math.abs(a.pesoTotalOnzas - b.pesoTotalOnzas);

/** Grupos de cuerdas aliadas (listas de claves) → Map clave de cuerda → número de grupo. */
export function mapaAliadas(grupos = []) {
    const mapa = new Map();
    grupos.forEach((grupo, i) => grupo.forEach((clave) => mapa.set(clave, i)));
    return mapa;
}

/** ¿Son de cuerdas distintas pero del mismo grupo de aliadas? `aliadas` es el Map de mapaAliadas. */
export function sonAliadas(a, b, aliadas) {
    if (!aliadas || mismaCuerda(a, b)) return false;
    const grupo = aliadas.get(a.claveCuerda);
    return grupo !== undefined && grupo === aliadas.get(b.claveCuerda);
}

/** Dos aves no se cruzan si son de la misma cuerda o de cuerdas aliadas. */
export const noSeCruzan = (a, b, aliadas = null) => mismaCuerda(a, b) || sonAliadas(a, b, aliadas);

// Dos aves pueden pelear si son del mismo tipo, de cuerdas distintas (y no aliadas) y de peso parecido.
export function sePuedenCasar(a, b, { aliadas = null } = {}) {
    return a !== b &&
        a.tipo === b.tipo &&
        !noSeCruzan(a, b, aliadas) &&
        diferenciaOnzas(a, b) <= TOLERANCIA_ONZAS;
}

// Con el acuerdo de los representantes se acepta una diferencia mayor (hasta ACUERDO_MAX_ONZAS).
// `entreTipos`: el evento permite cruzar pollo con gallo por acuerdo (desactivado por defecto).
export function sePuedenCasarPorAcuerdo(a, b, { entreTipos = false, aliadas = null } = {}) {
    return a !== b &&
        (entreTipos || a.tipo === b.tipo) &&
        !noSeCruzan(a, b, aliadas) &&
        diferenciaOnzas(a, b) <= ACUERDO_MAX_ONZAS;
}
