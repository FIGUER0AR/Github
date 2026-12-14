import { test } from 'node:test';
import assert from 'node:assert/strict';

import { Gallera } from '../js/services/Gallera.js';
import { Gallo } from '../js/models/Gallo.js';
import { emparejamientoMaximo } from '../js/utils/Emparejamiento.js';
import { escaparHTML, formatearPeso } from '../js/utils/Formatter.js';

// ---------- utilidades de prueba ----------

// Generador pseudoaleatorio con semilla (mulberry32): las pruebas siempre dan lo mismo.
function generador(semilla) {
    return () => {
        semilla = (semilla + 0x6D2B79F5) | 0;
        let t = Math.imul(semilla ^ (semilla >>> 15), 1 | semilla);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// Máximo de parejas por búsqueda exhaustiva (solo viable con pocos vértices).
function maximoExhaustivo(n, hayArista) {
    const usado = new Array(n).fill(false);
    const buscar = (desde) => {
        let i = desde;
        while (i < n && usado[i]) i++;
        if (i === n) return 0;

        usado[i] = true;
        let mejor = buscar(i + 1); // i se queda sin pareja
        for (let j = i + 1; j < n; j++) {
            if (!usado[j] && hayArista(i, j)) {
                usado[j] = true;
                mejor = Math.max(mejor, 1 + buscar(i + 1));
                usado[j] = false;
            }
        }
        usado[i] = false;
        return mejor;
    };
    return buscar(0);
}

// Casado voraz: cada vértice con su primera pareja libre.
function parejasVoraz(vecinos) {
    const libre = vecinos.map(() => true);
    let parejas = 0;
    vecinos.forEach((lista, i) => {
        if (!libre[i]) return;
        const j = lista.find(v => libre[v]);
        if (j !== undefined) {
            libre[i] = libre[j] = false;
            parejas++;
        }
    });
    return parejas;
}

const compatibles = (a, b) =>
    a.tipo === b.tipo && a.cuerda !== b.cuerda && Math.abs(a.pesoTotalOnzas - b.pesoTotalOnzas) <= 1;

// Gallera es un singleton: se reinicia para que cada prueba parta de cero.
function nuevaGallera() {
    Gallera.instance = undefined;
    return new Gallera();
}

// Cada ave lleva una jaula distinta y, por cuerda, un frente nuevo cada 4 aves: así los datos
// cumplen las reglas de inscripción (jaula única y máximo 4 aves por frente).
let siguienteJaula = 1;
const avesPorCuerda = new Map();
function datos(cuerda, libras, onzas, tipo = 'Gallo') {
    const n = avesPorCuerda.get(cuerda) ?? 0;
    avesPorCuerda.set(cuerda, n + 1);
    return {
        cuerda, frente: Math.floor(n / 4) + 1, ciudad: 'Ciudad', color: 'Rojo',
        libras, onzas, jaula: siguienteJaula++, tipo,
    };
}

function casar(...aves) {
    const g = nuevaGallera();
    aves.forEach(a => g.registrarGallo(a));
    return g.casadoAutomatico();
}

// ---------- casado ----------

test('casado: consigue 2 peleas donde el casado voraz solo conseguía 1', () => {
    const { emparejamientos, sinRival } = casar(
        datos('X', 2, 0), datos('Y', 2, 1), datos('Z', 2, 1), datos('Z', 2, 2)
    );
    assert.equal(emparejamientos.length, 2);
    assert.equal(sinRival.length, 0);
});

test('casado: respeta tipo, cuerda y tolerancia de 1 oz', () => {
    const peleas = (...aves) => casar(...aves).emparejamientos.length;

    assert.equal(peleas(datos('A', 3, 0), datos('B', 3, 0)), 1);
    assert.equal(peleas(datos('A', 3, 0), datos('A', 3, 0)), 0, 'misma cuerda');
    assert.equal(peleas(datos('A', 3, 0), datos('B', 3, 0, 'Pollo')), 0, 'distinto tipo');
    assert.equal(peleas(datos('A', 3, 0), datos('B', 3, 1)), 1, '1 oz de diferencia');
    assert.equal(peleas(datos('A', 3, 0), datos('B', 3, 2)), 0, '2 oz de diferencia');
});

test('casado: numera de la pelea más liviana a la más pesada', () => {
    const { emparejamientos } = casar(
        datos('A', 4, 0), datos('B', 4, 0), datos('C', 3, 0), datos('D', 3, 0)
    );
    assert.deepEqual(emparejamientos.map(([a]) => a.orden), [1, 2]);
    assert.deepEqual(emparejamientos.map(([a]) => a.pesoTotalOnzas), [48, 64]);
});

test('casado: reinicia `orden` en cada casado', () => {
    const g = nuevaGallera();
    const a = g.registrarGallo(datos('X', 2, 1)); // 33 oz
    const b = g.registrarGallo(datos('Y', 2, 2)); // 34 oz
    g.casadoAutomatico();
    assert.deepEqual([a.orden, b.orden], [1, 1]);

    // Con la nueva ave, `a` pasa a pelear con ella y `b` se queda sin rival.
    const c = g.registrarGallo(datos('Y', 2, 1)); // 33 oz
    const { emparejamientos, sinRival } = g.casadoAutomatico();
    assert.deepEqual(emparejamientos, [[a, c]]);
    assert.deepEqual(sinRival, [b]);
    assert.equal(b.orden, null);
});

// ---------- algoritmo ----------

test('emparejamientoMaximo: coincide con la búsqueda exhaustiva en grafos aleatorios', () => {
    const azar = generador(2024);
    let casosQueExigenMejorar = 0;

    for (let caso = 0; caso < 2000; caso++) {
        const n = 2 + Math.floor(azar() * 10); // de 2 a 11 vértices
        const densidad = azar();
        const arista = Array.from({ length: n }, () => new Array(n).fill(false));
        const vecinos = Array.from({ length: n }, () => []);
        for (let i = 0; i < n; i++) {
            for (let j = i + 1; j < n; j++) {
                if (azar() < densidad) {
                    arista[i][j] = arista[j][i] = true;
                    vecinos[i].push(j);
                    vecinos[j].push(i);
                }
            }
        }

        const maximo = maximoExhaustivo(n, (i, j) => arista[i][j]);
        // Con o sin preferencia por unas parejas (igual peso), siempre el máximo de parejas.
        const marca = Array.from({ length: n }, () => Math.floor(azar() * 3));
        for (const opciones of [undefined, { preferida: (i, j) => marca[i] === marca[j] }]) {
            const pareja = emparejamientoMaximo(vecinos, opciones);
            let enParejas = 0;
            pareja.forEach((j, i) => {
                if (j === -1) return;
                assert.equal(pareja[j], i, `caso ${caso}: pareja no simétrica`);
                assert.ok(arista[i][j], `caso ${caso}: pareja sin arista`);
                enParejas++;
            });
            assert.equal(enParejas / 2, maximo, `caso ${caso}${opciones ? ' con preferencia' : ''}`);
        }
        if (parejasVoraz(vecinos) < maximo) casosQueExigenMejorar++;
    }

    assert.ok(casosQueExigenMejorar > 0, 'debería haber casos donde el casado voraz no basta');
});

test('casado: máximo de peleas y resultado coherente en casos aleatorios', () => {
    const azar = generador(7);
    const entre = (min, max) => min + Math.floor(azar() * (max - min + 1));

    for (let caso = 0; caso < 500; caso++) {
        const g = nuevaGallera();
        const n = entre(2, 11);
        for (let i = 0; i < n; i++) {
            g.registrarGallo(datos('ABCD'[entre(0, 3)], 2, entre(0, 5), entre(0, 4) === 0 ? 'Pollo' : 'Gallo'));
        }
        const aves = g.obtenerListado();
        const { emparejamientos, sinRival } = g.casadoAutomatico();

        assert.equal(
            emparejamientos.length,
            maximoExhaustivo(n, (i, j) => compatibles(aves[i], aves[j])),
            `caso ${caso}`
        );

        const todas = [...emparejamientos.flat(), ...sinRival];
        assert.equal(todas.length, n);
        assert.equal(new Set(todas).size, n, 'cada ave aparece una sola vez');

        emparejamientos.forEach(([a, b], i) => {
            assert.ok(compatibles(a, b), `caso ${caso}: pelea no permitida`);
            assert.equal(a.orden, i + 1);
            assert.equal(b.orden, i + 1);
            assert.ok(a.pesoTotalOnzas <= b.pesoTotalOnzas);
            if (i > 0) assert.ok(emparejamientos[i - 1][0].pesoTotalOnzas <= a.pesoTotalOnzas);
        });
        sinRival.forEach(a => assert.equal(a.orden, null));
    }
});

// ---------- modelo y utilidades ----------

test('Gallo: valida rangos y tipo', () => {
    const base = datos('A', 3, 0);
    assert.doesNotThrow(() => new Gallo(base));

    const invalidos = [
        { onzas: 16 }, { onzas: -1 }, { onzas: 1.5 }, { onzas: NaN },
        { libras: -1 }, { libras: 2.5 }, { libras: NaN },
        { libras: 0, onzas: 0 },
        { frente: 0 }, { jaula: 0 }, { jaula: 1.5 },
        { tipo: 'Gallina' }, { tipo: undefined },
        { cuerda: '   ' }, { ciudad: '' }, { color: undefined },
    ];
    for (const malo of invalidos) {
        assert.throws(() => new Gallo({ ...base, ...malo }), Error, JSON.stringify(malo));
    }
});

test('Gallo: acepta onzas de 0 a 15 y los dos tipos', () => {
    assert.equal(new Gallo(datos('A', 3, 15)).pesoTotalOnzas, 63);
    assert.equal(new Gallo(datos('A', 0, 8, 'Pollo')).pesoTotalOnzas, 8);
});

test('formato de peso', () => {
    assert.equal(formatearPeso(53), '3 lb 5 oz');
    assert.equal(new Gallo(datos('A', 3, 5)).getPesoFormateado(), '3 lb 5 oz');
});

test('escaparHTML neutraliza el HTML', () => {
    assert.equal(
        escaparHTML(`<img src=x onerror="a('b')">&`),
        '&lt;img src=x onerror=&quot;a(&#39;b&#39;)&quot;&gt;&amp;'
    );
    assert.equal(escaparHTML(12), '12');
});
