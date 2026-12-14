import { test } from 'node:test';
import assert from 'node:assert/strict';

import { Gallera } from '../js/services/Gallera.js';
import { crearAvesDeEjemplo } from '../js/services/Demo.js';
import { explicarSinRival, compararCasados } from '../js/services/Casado.js';
import {
    analizarSinRival, distribucionDiferencias, fraseHallazgo, histogramaPeso, mapaJaulas,
    ocupacionFrentes, porCuerda, resumenGeneral, siguienteJaulaLibre,
} from '../js/services/Estadisticas.js';
import { aCSV, csvAves, csvCartelera } from '../js/services/Exportar.js';
import { etiquetaDia, normalizarClave, tiempoRelativo } from '../js/utils/Formatter.js';

function nueva() {
    Gallera.instance = undefined;
    return new Gallera();
}

let jaula = 1000; // lejos de las jaulas del ejemplo (1 a ~45)
const ave = (cuerda, frente, libras, onzas, extra = {}) => ({
    cuerda, frente, ciudad: 'Cúcuta', color: 'Giro', libras, onzas, jaula: jaula++, tipo: 'Gallo', ...extra,
});

function conEjemplo() {
    const g = nueva();
    g.cargarEjemplo();
    return g;
}

// ---------- datos de ejemplo ----------

test('ejemplo: es determinista, cumple las reglas y sirve para practicar', () => {
    const a = crearAvesDeEjemplo({ semilla: 4 });
    assert.deepEqual(a, crearAvesDeEjemplo({ semilla: 4 }));
    assert.notDeepEqual(a.aves, crearAvesDeEjemplo({ semilla: 5 }).aves);

    assert.equal(new Set(a.aves.map(x => x.jaula)).size, a.aves.length, 'jaulas únicas');
    const porFrente = new Map();
    for (const x of a.aves) {
        const k = `${x.cuerda}#${x.frente}`;
        porFrente.set(k, (porFrente.get(k) ?? 0) + 1);
    }
    assert.ok([...porFrente.values()].every(n => n <= 4), 'a lo sumo 4 aves por frente');

    const g = conEjemplo();
    const r = resumenGeneral(g.registros, g.casado, g.jaulasTotales());
    const { porCodigo, detalle } = analizarSinRival(g.casado, g.aptas());
    assert.ok(r.aves >= 40 && r.cuerdas === 8);
    assert.ok(r.peleas >= 15 && r.sinRival >= 3, 'hay peleas y también aves sin rival');
    assert.ok(porCodigo.peso > 0 && porCodigo.impar > 0, 'se ven los dos motivos más comunes');
    assert.ok(detalle.some(d => d.candidatasAcuerdo.length > 0), 'hay un cruce posible por acuerdo');
});

// ---------- cifras: todo cuadra ----------

test('resumen: los totales salen de las mismas aves y cuadran entre sí', () => {
    const g = conEjemplo();
    g.marcarNoApta(g.registros[3].id, 'Prueba');
    const c = g.casado;
    const r = resumenGeneral(g.registros, c, g.jaulasTotales());

    assert.equal(r.aves, g.registros.length);
    assert.equal(r.aptas + r.noAptas, r.aves);
    assert.equal(r.gallos + r.pollos, r.aves);
    assert.equal(r.enPelea + r.sinRival, r.aptas);
    assert.equal(r.sinRivalGallos + r.sinRivalPollos, r.sinRival);
    assert.equal(r.jaulasOcupadas + r.jaulasLibres, r.jaulasTotales);
    assert.equal(r.cobertura, r.enPelea / r.aptas);
    assert.ok(r.pesoMin <= r.pesoPromedio && r.pesoPromedio <= r.pesoMax);
});

test('resumen sin aves: ceros reales y valores que faltan como null', () => {
    const g = nueva();
    const r = resumenGeneral(g.registros, g.casado, g.jaulasTotales());
    assert.equal(r.aves, 0);
    assert.equal(r.peleas, 0);
    assert.equal(r.pesoPromedio, null);
    assert.equal(r.cobertura, null);
    assert.equal(r.jaulasLibres, 60);
    assert.equal(fraseHallazgo(r, analizarSinRival(g.casado, []).porCodigo), 'Aún no hay aves inscritas.');
});

test('histograma de pesos: cada ave cae en una sola barra y las barras son continuas', () => {
    const g = conEjemplo();
    const { ancho, bins } = histogramaPeso(g.aptas(), g.casado);
    assert.ok(bins.length > 0 && bins.length <= 36);
    assert.equal(bins.reduce((s, b) => s + b.total, 0), g.aptas().length);
    for (const b of bins) assert.equal(b.casadas + b.sinRival, b.total);
    assert.equal(bins.reduce((s, b) => s + b.sinRival, 0), g.casado.sinRival.length);
    bins.slice(1).forEach((b, i) => assert.equal(b.desde, bins[i].hasta + 1));
    assert.ok(bins.every(b => b.hasta - b.desde + 1 === ancho));
    assert.deepEqual(histogramaPeso([], g.casado), { ancho: 1, bins: [] });
});

test('histograma: con un rango amplio agrupa en intervalos iguales de 2, 4, 8 o 16 oz', () => {
    const g = nueva();
    g.registrarGallo(ave('A', 1, 1, 0));
    g.registrarGallo(ave('B', 1, 12, 0));
    const { ancho, bins } = histogramaPeso(g.aptas(), g.casado, { maxBarras: 36 });
    assert.equal(ancho, 8);
    assert.equal(bins.reduce((s, b) => s + b.total, 0), 2);
});

test('por cuerda: suma todas las aves y ordena de mayor a menor', () => {
    const g = conEjemplo();
    const filas = porCuerda(g.registros, g.casado);
    assert.equal(filas.reduce((s, f) => s + f.total, 0), g.registros.length);
    assert.equal(filas.reduce((s, f) => s + f.enPelea, 0), g.casado.peleas.length * 2);
    assert.equal(filas.reduce((s, f) => s + f.sinRival, 0), g.casado.sinRival.length);
    for (const f of filas) {
        assert.equal(f.aptas + f.noAptas, f.total);
        assert.equal(f.gallos + f.pollos, f.total);
        assert.equal([...f.frentes.values()].reduce((s, n) => s + n, 0), f.total);
    }
    filas.slice(1).forEach((f, i) => assert.ok(filas[i].total >= f.total));
});

test('frentes y jaulas: ocupación a la vista', () => {
    const g = conEjemplo();
    const { cuerdas, maxFrente, maximo } = ocupacionFrentes(g.registros);
    assert.equal(maximo, 4);
    assert.equal(cuerdas.length, 8);
    assert.ok(maxFrente >= 2);
    for (const c of cuerdas) for (const n of c.frentes.values()) assert.ok(n >= 1 && n <= maximo);

    const mapa = mapaJaulas(g.registros, g.jaulasTotales());
    assert.equal(mapa.length, 60);
    assert.equal(mapa.filter(j => j.ave).length, g.registros.length);
    assert.equal(mapa[0].numero, 1);
    assert.equal(siguienteJaulaLibre(g.registros), g.registros.length + 1);

    g.eliminarGallo(g.registros[2].id);
    assert.equal(siguienteJaulaLibre(g.registros), 3, 'la jaula liberada es la siguiente libre');
});

test('diferencias: cada pelea cuenta una sola vez', () => {
    const g = conEjemplo();
    const x = g.registrarGallo(ave('Rara', 1, 6, 0));
    const y = g.registrarGallo(ave('Otra', 1, 6, 2));
    g.acordarCruce(x.id, y.id);
    const d = distribucionDiferencias(g.casado.peleas);
    assert.equal(d.iguales + d.unaOnza + d.acuerdo, g.casado.peleas.length);
    assert.equal(d.acuerdo, 1);
});

// ---------- por qué sobra un ave ----------

test('sin rival: explica cada motivo', () => {
    const motivo = (...datosAves) => {
        const g = nueva();
        datosAves.forEach(d => g.registrarGallo(d));
        const { sinRival } = g.casado;
        return sinRival.map(a => explicarSinRival(a, g.aptas(), sinRival));
    };

    const [sola] = motivo(ave('A', 1, 4, 0));
    assert.equal(sola.codigo, 'unica');

    const propias = motivo(ave('A', 1, 4, 0), ave('A', 1, 4, 0));
    assert.deepEqual(propias.map(e => e.codigo), ['misma-cuerda', 'misma-cuerda']);

    const lejos = motivo(ave('A', 1, 4, 0), ave('B', 1, 4, 3));
    assert.deepEqual(lejos.map(e => e.codigo), ['peso', 'peso']);
    assert.equal(lejos[0].masCercana.diferencia, 3);
    assert.deepEqual(lejos[0].candidatasAcuerdo, [], 'a 3 oz no hay acuerdo posible');

    const vecina = motivo(ave('A', 1, 4, 0), ave('A', 1, 4, 1), ave('B', 1, 4, 9));
    const deLaPropia = vecina.find(e => /propia cuerda/.test(e.texto));
    assert.ok(deLaPropia, 'avisa cuando la vecina de peso es de su misma cuerda');

    const impar = motivo(ave('A', 1, 4, 0), ave('B', 1, 4, 0), ave('C', 1, 4, 1));
    assert.equal(impar.length, 1);
    assert.equal(impar[0].codigo, 'impar');

    const posible = motivo(ave('A', 1, 4, 0), ave('B', 1, 4, 2));
    assert.equal(posible[0].candidatasAcuerdo[0].diferencia, 2);
});

test('frase del hallazgo: dice cuántas y por qué', () => {
    const g = conEjemplo();
    const { porCodigo } = analizarSinRival(g.casado, g.aptas());
    const r = resumenGeneral(g.registros, g.casado, g.jaulasTotales());
    const frase = fraseHallazgo(r, porCodigo);
    assert.match(frase, new RegExp(`^${r.peleas} peleas casadas\\. ${r.sinRival} aves quedan sin rival: `));
    assert.match(frase, /por peso \(nadie a ±1 oz\)/);

    const sinSobrantes = nueva();
    sinSobrantes.registrarGallo(ave('A', 1, 4, 0));
    sinSobrantes.registrarGallo(ave('B', 1, 4, 0));
    const r2 = resumenGeneral(sinSobrantes.registros, sinSobrantes.casado, 60);
    assert.equal(fraseHallazgo(r2, analizarSinRival(sinSobrantes.casado, sinSobrantes.aptas()).porCodigo),
        '1 pelea casada: todas las aves aptas tienen rival.');

    const ninguna = nueva();
    ninguna.registrarGallo(ave('A', 1, 4, 0));
    const r3 = resumenGeneral(ninguna.registros, ninguna.casado, 60);
    assert.match(fraseHallazgo(r3, analizarSinRival(ninguna.casado, ninguna.aptas()).porCodigo), /todavía no se puede casar/);
});

test('cambios del casado: detecta peleas nuevas y quitadas', () => {
    const g = nueva();
    const a = g.registrarGallo(ave('A', 1, 4, 0));
    const b = g.registrarGallo(ave('B', 1, 4, 0));
    const antes = g.casado.emparejamientos.map(p => [...p]);
    const c = g.registrarGallo(ave('C', 1, 4, 0));
    g.registrarGallo(ave('D', 1, 4, 0));
    const cambios = compararCasados(antes, g.casado.emparejamientos);
    assert.ok(cambios.nuevas.size >= 1);
    assert.equal(cambios.nuevas.size + cambios.iguales, g.casado.emparejamientos.length);
    assert.deepEqual(compararCasados(null, []), { nuevas: new Set(), quitadas: 0, iguales: 0 });
    assert.ok([a, b, c].every(x => x.id));
});

// ---------- exportación ----------

test('CSV: comillas, saltos de línea y fórmulas', () => {
    const csv = aCSV(
        [{ titulo: 'Nombre', valor: f => f.n }, { titulo: 'Número', valor: f => f.v }],
        [{ n: 'Los "Cedros", S.A.', v: 3 }, { n: '=SUMA(1;1)', v: 4 }, { n: 'dos\nlíneas', v: 5 }, { n: '-5 y más', v: 6 }]
    );
    assert.ok(csv.startsWith('﻿Nombre,Número\r\n'));
    assert.ok(csv.includes('"Los ""Cedros"", S.A.",3'));
    assert.ok(csv.includes("'=SUMA(1;1),4"), 'una fórmula se neutraliza');
    assert.ok(csv.includes('"dos\nlíneas",5'));
    assert.ok(csv.includes("'-5 y más,6"));
    assert.ok(csv.endsWith('\r\n'));
});

test('CSV de aves y de cartelera: una fila por ave y por pelea', () => {
    const g = conEjemplo();
    const aves = csvAves(g.registros, g.casado).trim().split('\r\n');
    assert.equal(aves.length, g.registros.length + 1);
    assert.match(aves[0], /Jaula,Cuerda,Frente,Ciudad,Color,Tipo,Placa,Anillo,Marca,Libras,Onzas,Peso total \(oz\),Estado,Motivo,Pelea$/);

    const cartelera = csvCartelera(g.casado).trim().split('\r\n');
    assert.equal(cartelera.length, g.casado.peleas.length + 1);
    assert.match(cartelera[1], /^1,/);
});

// ---------- formato ----------

test('formato: claves y tiempos', () => {
    assert.equal(normalizarClave('  Los   CEDRÓS '), 'los cedros');
    assert.equal(normalizarClave(undefined), '');
    const ahora = new Date(2026, 11, 10, 20, 0).getTime();
    assert.equal(tiempoRelativo(ahora - 10_000, ahora), 'ahora');
    assert.equal(tiempoRelativo(ahora - 5 * 60_000, ahora), 'hace 5 min');
    assert.equal(tiempoRelativo(ahora - 3 * 3600_000, ahora), 'hace 3 h');
    assert.equal(etiquetaDia(ahora - 3600_000, ahora), 'Hoy');
    assert.equal(etiquetaDia(ahora - 86_400_000, ahora), 'Ayer');
});
