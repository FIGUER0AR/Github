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

// Dos aves pueden pelear si son del mismo tipo, de cuerdas distintas y de peso parecido.
export function sePuedenCasar(a, b) {
    return a !== b &&
        a.tipo === b.tipo &&
        !mismaCuerda(a, b) &&
        diferenciaOnzas(a, b) <= TOLERANCIA_ONZAS;
}

// Con el acuerdo de los representantes se acepta una diferencia mayor (hasta ACUERDO_MAX_ONZAS).
// `entreTipos`: el evento permite cruzar pollo con gallo por acuerdo (desactivado por defecto).
export function sePuedenCasarPorAcuerdo(a, b, { entreTipos = false } = {}) {
    return a !== b &&
        (entreTipos || a.tipo === b.tipo) &&
        !mismaCuerda(a, b) &&
        diferenciaOnzas(a, b) <= ACUERDO_MAX_ONZAS;
}
