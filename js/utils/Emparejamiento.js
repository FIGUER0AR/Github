/**
 * Emparejamiento de cardinalidad máxima en un grafo cualquiera (algoritmo de Edmonds,
 * "blossom"). Sirve para casar el mayor número posible de peleas: un casado voraz
 * (cada ave con la primera rival libre) puede dejar sin rival aves que sí podían pelear.
 *
 * El resultado tiene siempre el máximo de parejas. `preferida(i, j)` solo decide el punto de
 * partida: primero se forman las parejas preferidas (en el casado, las de igual peso, como pide el
 * Acuerdo 009 de 2005, art. 4 num. 1.4) y después el resto. Los caminos de aumento pueden deshacer
 * alguna, así que la preferencia orienta el resultado pero no lo garantiza.
 *
 * @param {number[][]} vecinos  vecinos[i] = índices de las aves que pueden pelear con la i
 * @param {{ preferida?: (i:number, j:number) => boolean }} [opciones]
 * @returns {number[]}          pareja[i] = índice de su rival, o -1 si queda sin rival
 */
export function emparejamientoMaximo(vecinos, { preferida = null } = {}) {
    const n = vecinos.length;
    const pareja = new Array(n).fill(-1);
    const padre = new Array(n).fill(-1);
    const base = new Array(n).fill(0);

    // 1) Punto de partida: cada ave con su primera rival libre (la de menor índice),
    //    primero entre las parejas preferidas y luego entre todas.
    const pasadas = preferida ? [preferida, null] : [null];
    for (const filtro of pasadas) {
        for (let i = 0; i < n; i++) {
            if (pareja[i] !== -1) continue;
            const j = vecinos[i].find(v => pareja[v] === -1 && (!filtro || filtro(i, v)));
            if (j !== undefined) {
                pareja[i] = j;
                pareja[j] = i;
            }
        }
    }

    // Menor ancestro común de a y b en el árbol alterno: la base de la "flor".
    function ancestroComun(a, b) {
        const visto = new Array(n).fill(false);
        for (;;) {
            a = base[a];
            visto[a] = true;
            if (pareja[a] === -1) break;
            a = padre[pareja[a]];
        }
        for (;;) {
            b = base[b];
            if (visto[b]) return b;
            b = padre[pareja[b]];
        }
    }

    // Marca en `enFlor` los vértices del camino que va de v hasta la base b.
    function marcarCamino(v, b, hijo, enFlor) {
        while (base[v] !== b) {
            enFlor[base[v]] = enFlor[base[pareja[v]]] = true;
            padre[v] = hijo;
            hijo = pareja[v];
            v = padre[pareja[v]];
        }
    }

    // Busca un camino de aumento desde `raiz`; devuelve su último vértice o -1 si no hay.
    function buscarCaminoDeAumento(raiz) {
        const enArbol = new Array(n).fill(false);
        padre.fill(-1);
        for (let i = 0; i < n; i++) base[i] = i;

        enArbol[raiz] = true;
        const cola = [raiz];

        for (let cabeza = 0; cabeza < cola.length; cabeza++) {
            const v = cola[cabeza];

            for (const a of vecinos[v]) {
                if (base[v] === base[a] || pareja[v] === a) continue;

                if (a === raiz || (pareja[a] !== -1 && padre[pareja[a]] !== -1)) {
                    // Ciclo impar: se contrae en una sola flor.
                    const baseFlor = ancestroComun(v, a);
                    const enFlor = new Array(n).fill(false);
                    marcarCamino(v, baseFlor, a, enFlor);
                    marcarCamino(a, baseFlor, v, enFlor);
                    for (let i = 0; i < n; i++) {
                        if (enFlor[base[i]]) {
                            base[i] = baseFlor;
                            if (!enArbol[i]) {
                                enArbol[i] = true;
                                cola.push(i);
                            }
                        }
                    }
                } else if (padre[a] === -1) {
                    padre[a] = v;
                    if (pareja[a] === -1) return a; // ave libre: hay camino de aumento
                    enArbol[pareja[a]] = true;
                    cola.push(pareja[a]);
                }
            }
        }
        return -1;
    }

    // 2) Mejorar el casado con caminos de aumento hasta que ya no se pueda.
    for (let i = 0; i < n; i++) {
        if (pareja[i] !== -1) continue;
        let v = buscarCaminoDeAumento(i);
        while (v !== -1) {
            const anterior = padre[v];
            const siguiente = pareja[anterior];
            pareja[v] = anterior;
            pareja[anterior] = v;
            v = siguiente;
        }
    }

    return pareja;
}
