import { normalizarClave } from '../utils/Formatter.js';

/**
 * Cuerdas aliadas: grupos de cuerdas que no se cruzan entre sí. Funciones puras (sin estado).
 *
 * Los grupos se guardan como listas de claves de cuerda (`normalizarClave` del nombre).
 */

const MAX_GRUPOS = 60;

/**
 * Limpia los grupos que llegan de la interfaz o de una copia: acepta nombres o claves, quita repetidos,
 * une los grupos que comparten una cuerda y descarta los que quedan con menos de dos cuerdas.
 * @param {unknown} grupos
 * @returns {string[][]}
 */
export function sanearGrupos(grupos) {
    if (!Array.isArray(grupos)) return [];
    const listas = grupos
        .filter(Array.isArray)
        .map((g) => [...new Set(g.filter((c) => typeof c === 'string').map(normalizarClave).filter(Boolean))]);
    // unir los grupos que comparten alguna cuerda (unión de conjuntos)
    const unidos = [];
    for (const lista of listas) {
        const conjunto = new Set(lista);
        for (let i = unidos.length - 1; i >= 0; i--) {
            if ([...unidos[i]].some((c) => conjunto.has(c))) {
                for (const c of unidos[i]) conjunto.add(c);
                unidos.splice(i, 1);
            }
        }
        unidos.push(conjunto);
    }
    return unidos.filter((g) => g.size >= 2).slice(0, MAX_GRUPOS).map((g) => [...g].sort());
}

// Palabras que no bastan para relacionar dos cuerdas: artículos, títulos y lugares frecuentes.
const COMUNES = new Set(['la', 'el', 'los', 'las', 'de', 'del', 'y', 'san', 'santa', 'club', 'gallera', 'criadero',
    'finca', 'hacienda', 'rancho', 'victoria', 'oficial', 'comodin', 'team', 'equipo']);
// Palabras que se ignoran al comparar: "COMODIN 3F" y "D&J OFICIAL" se comparan como "3F" y "D&J".
const ACCESORIAS = new Set(['comodin', 'comodines', 'oficial']);

/** "EL PEÑON 3/F" → ["el", "penon", "3f"]: sin tildes, sin barras ni guiones dentro de las palabras. */
function palabras(nombre) {
    return normalizarClave(nombre).replace(/[/\-.]/g, '').split(/[^a-z0-9&ñ]+/).filter(Boolean);
}

/** ¿`parte` aparece seguida dentro de `todo`? */
function contiene(todo, parte) {
    if (!parte.length || parte.length > todo.length) return false;
    for (let i = 0; i + parte.length <= todo.length; i++) {
        if (parte.every((p, j) => todo[i + j] === p)) return true;
    }
    return false;
}

/** Lo que distingue a una cuerda: su nombre sin "comodín" ni "oficial", siempre que no sea una palabra común. */
function nucleo(nombre) {
    const n = palabras(nombre).filter((p) => !ACCESORIAS.has(p));
    if (n.length === 0) return [];
    if (n.length === 1 && (COMUNES.has(n[0]) || n[0].length < 2)) return [];
    return n;
}

/**
 * Propone grupos de cuerdas aliadas por el nombre: un comodín y la cuerda que nombra ("COMODIN DUBAI" y
 * "DUBAI VICTORIA") y una cuerda cuyo nombre contiene entero el de otra ("NIÑO PALO BLANCO" y "PALO BLANCO").
 * Son solo sugerencias: el club decide cuáles aplica.
 * @param {string[]} nombres  nombres de las cuerdas inscritas
 * @returns {string[][]} grupos de nombres, cada uno ordenado alfabéticamente
 */
export function sugerirGruposAliados(nombres) {
    const unicos = [...new Map(nombres.map((n) => [normalizarClave(n), n.trim()])).values()].filter(Boolean);
    const padre = unicos.map((_, i) => i);
    const raiz = (i) => (padre[i] === i ? i : (padre[i] = raiz(padre[i])));
    const datos = unicos.map((n) => ({ todas: palabras(n), nucleo: nucleo(n) }));
    for (let i = 0; i < unicos.length; i++) {
        for (let j = 0; j < unicos.length; j++) {
            if (i === j) continue;
            if (contiene(datos[j].todas, datos[i].nucleo) || contiene(datos[j].nucleo, datos[i].nucleo)) {
                padre[raiz(i)] = raiz(j);
            }
        }
    }
    const grupos = new Map();
    unicos.forEach((n, i) => {
        const r = raiz(i);
        if (!grupos.has(r)) grupos.set(r, []);
        grupos.get(r).push(n);
    });
    return [...grupos.values()]
        .filter((g) => g.length >= 2)
        .map((g) => g.sort((a, b) => a.localeCompare(b, 'es')))
        .sort((a, b) => a[0].localeCompare(b[0], 'es'));
}
