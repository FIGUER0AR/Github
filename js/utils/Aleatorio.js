/** Generador pseudoaleatorio con semilla (mulberry32): la misma semilla da siempre la misma secuencia. */
export function generador(semilla) {
    let estado = semilla | 0;
    return () => {
        estado = (estado + 0x6D2B79F5) | 0;
        let t = Math.imul(estado ^ (estado >>> 15), 1 | estado);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Copia barajada (Fisher–Yates) usando el generador dado. */
export function barajar(lista, azar) {
    const copia = [...lista];
    for (let i = copia.length - 1; i > 0; i--) {
        const j = Math.floor(azar() * (i + 1));
        [copia[i], copia[j]] = [copia[j], copia[i]];
    }
    return copia;
}

/** Semilla nueva para un sorteo (boleo). */
export function semillaNueva() {
    return Math.floor(Math.random() * 4294967296) >>> 0;
}
