import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { Gallera } from '../js/services/Gallera.js';
import { analizarSinRival, distribucionDiferencias } from '../js/services/Estadisticas.js';
import { sePuedenCasar, sePuedenCasarPorAcuerdo, diferenciaOnzas } from '../js/services/Reglas.js';
import { leerCSV } from '../js/services/ImportarCSV.js';

/**
 * Cartelera real de un evento anterior (día 2: 59 peleas, 118 aves), transcrita de la hoja impresa.
 * Los nombres de las cuerdas se reemplazaron por "Cuerda 01"... y se quitaron las placas.
 * La columna Orden es la pelea en que quedó cada ave en la cartelera real.
 */
const CSV = readFileSync(new URL('./fixtures/cartelera-real-anonima.csv', import.meta.url), 'utf8');

function cargar() {
    Gallera.instance = undefined;
    const g = new Gallera();
    let t = 1_740_844_800_000;
    g.reloj = () => (t += 1000);
    g.importarAves(CSV, { nombreArchivo: 'cartelera-real-anonima.csv' });
    return g;
}

/** Las 59 peleas de la cartelera real, como pares de aves del panel. */
function peleasReales(g) {
    const { filas } = leerCSV(CSV);
    const porJaula = new Map(g.registros.map(a => [a.jaula, a]));
    const peleas = new Map();
    for (const f of filas) {
        const orden = Number(f.celdas[0]);
        if (!peleas.has(orden)) peleas.set(orden, []);
        peleas.get(orden).push(porJaula.get(Number(f.celdas[6])));
    }
    return peleas;
}

test('real: la transcripción es coherente (118 aves, jaulas 1 a 118 sin repetir, 59 peleas)', () => {
    const g = cargar();
    assert.equal(g.registros.length, 118);
    assert.deepEqual(g.registros.map(a => a.jaula).sort((a, b) => a - b), Array.from({ length: 118 }, (_, i) => i + 1));
    assert.equal(g.registros.filter(a => a.tipo === 'Gallo').length, 67);
    assert.equal(g.registros.filter(a => a.tipo === 'Pollo').length, 51);
    assert.ok(g.registros.every(a => Number(a.anillo) === a.jaula), 'en esta hoja el anillo es la jaula');
    assert.ok(g.registros.every(a => (a.tipo === 'Pollo') === (a.marca !== '')), 'solo los pollos llevan marca');
    assert.equal(new Set(g.registros.map(a => a.claveCuerda)).size, 35);
    assert.equal(g.evento.jaulasDisponibles, 118);
    const reales = peleasReales(g);
    assert.equal(reales.size, 59);
    assert.ok([...reales.values()].every(p => p.length === 2));
});

test('real: 57 de las 59 peleas reales cumplen las reglas automáticas del panel', () => {
    const g = cargar();
    const reales = peleasReales(g);
    const cuenta = { auto: [], acuerdo: [], otroTipo: [] };
    for (const [orden, [a, b]] of reales) {
        if (sePuedenCasar(a, b)) cuenta.auto.push(orden);
        else if (sePuedenCasarPorAcuerdo(a, b)) cuenta.acuerdo.push(orden);
        else if (a.tipo !== b.tipo) cuenta.otroTipo.push(orden);
    }
    assert.equal(cuenta.auto.length, 57);
    assert.deepEqual(cuenta.acuerdo, [45], 'pelea 45: dos pollos a 2 oz (por acuerdo)');
    assert.deepEqual(cuenta.otroTipo, [32], 'pelea 32: un pollo contra un gallo');
    const d = distribucionDiferencias([...reales.values()].map(([a, b]) => ({ diferencia: diferenciaOnzas(a, b), porAcuerdo: false })));
    assert.deepEqual([d.iguales, d.unaOnza], [26, 33], 'la real: 26 a igual peso y 33 con diferencia');
    // Ninguna cuerda tuvo más de 3 aves en un frente: la regla de 4 por frente se cumple.
    const porFrente = new Map();
    for (const a of g.registros) porFrente.set(`${a.claveCuerda}#${a.frente}`, (porFrente.get(`${a.claveCuerda}#${a.frente}`) ?? 0) + 1);
    assert.equal(Math.max(...porFrente.values()), 3);
});

test('real: el casado automático logra las mismas 57 peleas, con más a igual peso', () => {
    const g = cargar();
    const { peleas, sinRival } = g.casado;
    assert.equal(peleas.length, 57);
    assert.equal(sinRival.length, 4);
    const d = distribucionDiferencias(peleas);
    assert.ok(d.iguales >= 40, `igual peso: ${d.iguales} (la cartelera real tuvo 26)`);
    assert.ok(peleas.every(p => sePuedenCasar(p.a, p.b)));
});

test('real: con dos acuerdos el panel llega a las 59 peleas, como la cartelera real', () => {
    const g = cargar();
    // 1) El pollo de 2 lb 14 oz no tiene a nadie a ±1 oz: se cruza a 2 oz reacomodando la cartelera.
    let { detalle } = analizarSinRival(g.casado, g.aptas(), g.opcionesCasado());
    const liviano = detalle.find(d => d.ave.pesoTotalOnzas === 46);
    assert.equal(liviano.codigo, 'peso');
    const [mejor] = liviano.candidatasAcuerdo;
    assert.equal(mejor.diferencia, 2);
    assert.equal(mejor.directa, false);
    assert.ok(mejor.cambios <= 8, `reacomoda ${mejor.cambios} peleas`);
    g.acordarCruce(liviano.ave.id, mejor.ave.id, 'Concertado por los representantes');
    assert.equal(g.casado.peleas.length, 58);

    // 2) Quedan un pollo de 3 lb 13 oz y un gallo de 3 lb 14 oz: solo se cruzan si el evento lo permite.
    detalle = analizarSinRival(g.casado, g.aptas(), g.opcionesCasado()).detalle;
    assert.deepEqual(detalle.map(d => d.ave.tipo).sort(), ['Gallo', 'Pollo']);
    assert.ok(detalle.every(d => d.candidatasAcuerdo.length === 0));
    g.configurarEvento({ acuerdoEntreTipos: true });
    detalle = analizarSinRival(g.casado, g.aptas(), g.opcionesCasado()).detalle;
    const gallo = detalle.find(d => d.ave.tipo === 'Gallo');
    assert.equal(gallo.candidatasAcuerdo[0].directa, true);
    g.acordarCruce(gallo.ave.id, gallo.candidatasAcuerdo[0].ave.id);

    const { peleas, sinRival } = g.casado;
    assert.equal(peleas.length, 59);
    assert.equal(sinRival.length, 0);
    assert.equal(peleas.filter(p => p.porAcuerdo).length, 2);

    // Cierre, boleo y cartelera: el flujo completo con los datos reales.
    g.cerrarInscripcion();
    g.sortearTurnos(20250301);
    assert.equal(g.casado.peleas.length, 59);
    assert.deepEqual(g.casado.peleas.map(p => p.orden), Array.from({ length: 59 }, (_, i) => i + 1));
});
