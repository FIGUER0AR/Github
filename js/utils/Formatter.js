export function formatearPeso(onzas) {
    return `${Math.floor(onzas / 16)} lb ${onzas % 16} oz`;
}

// Escapa los caracteres especiales de HTML para poder usar texto del usuario con innerHTML.
export function escaparHTML(valor) {
    return String(valor)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

/**
 * Clave para comparar nombres sin que importen mayúsculas, tildes ni espacios sobrantes:
 * "Los  Cedros" y "los cedros" son la misma cuerda.
 */
export function normalizarClave(texto) {
    return String(texto ?? '')
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();
}

export function pluralizar(n, singular, plural = `${singular}s`) {
    return `${n} ${n === 1 ? singular : plural}`;
}

/** Diferencia de peso entre dos rivales, en palabras: "igual peso" o "dif. 1 oz". */
export function formatearDiferencia(onzas) {
    return onzas === 0 ? 'igual peso' : `dif. ${onzas} oz`;
}

const FORMATO_HORA = new Intl.DateTimeFormat('es-CO', { hour: '2-digit', minute: '2-digit', hour12: false });
const FORMATO_FECHA = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', year: 'numeric' });
const FORMATO_FECHA_LARGA = new Intl.DateTimeFormat('es-CO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

export function formatearHora(ts) {
    return FORMATO_HORA.format(new Date(ts));
}

export function formatearFecha(ts) {
    return FORMATO_FECHA.format(new Date(ts)).replace(/\./g, '');
}

export function formatearFechaLarga(ts) {
    return FORMATO_FECHA_LARGA.format(new Date(ts));
}

/** "2026-12-10" -> marca de tiempo local a mediodía (evita saltos de día por zona horaria). */
export function fechaISOaTs(iso) {
    const [a, m, d] = String(iso).split('-').map(Number);
    return new Date(a, (m || 1) - 1, d || 1, 12).getTime();
}

function mismoDia(a, b) {
    const x = new Date(a), y = new Date(b);
    return x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate();
}

/** "Hoy", "Ayer" o la fecha corta. */
export function etiquetaDia(ts, ahora = Date.now()) {
    if (mismoDia(ts, ahora)) return 'Hoy';
    if (mismoDia(ts, ahora - 86400000)) return 'Ayer';
    return formatearFecha(ts);
}

/** "ahora", "hace 5 min", "hace 3 h" o la fecha. */
export function tiempoRelativo(ts, ahora = Date.now()) {
    const s = Math.max(0, Math.round((ahora - ts) / 1000));
    if (s < 45) return 'ahora';
    const min = Math.round(s / 60);
    if (min < 60) return `hace ${min} min`;
    const h = Math.round(min / 60);
    if (h < 24) return `hace ${h} h`;
    return formatearFecha(ts);
}
