import { test } from 'node:test';
import assert from 'node:assert/strict';

import { Gallera } from '../js/services/Gallera.js';
import { Gallo } from '../js/models/Gallo.js';
import { ErrorDeCampo, ErrorDeRegla } from '../js/models/Errores.js';
import { avesDesdeCSV, leerCSV, leerPeso } from '../js/services/ImportarCSV.js';
import { csvAves } from '../js/services/Exportar.js';
import { candidatasDeAcuerdo } from '../js/services/Casado.js';

function nueva() {
    Gallera.instance = undefined;
    const g = new Gallera();
    let t = 1_700_000_000_000;
    g.reloj = () => (t += 1000);
    return g;
}

const esRegla = (codigo) => (e) => e instanceof ErrorDeRegla && e.codigo === codigo;
const ENCABEZADO = 'Cuerda,Frente,Ciudad,Color,Peso,Jaula,Tipo,Placa,Anillo,Marca';

// ---------- identificación del ave ----------

test('Gallo: placa, anillo y marca son opcionales y conservan los ceros', () => {
    const base = { cuerda: 'A', frente: 1, ciudad: 'Cúcuta', color: 'Giro', libras: 3, onzas: 4, jaula: 1, tipo: 'Pollo' };
    const sin = new Gallo(base);
    assert.deepEqual([sin.placa, sin.anillo, sin.marca], ['', '', '']);

    const con = new Gallo({ ...base, placa: ' 03918 ', anillo: '06', marca: '04' });
    assert.deepEqual([con.placa, con.anillo, con.marca], ['03918', '06', '04']);
    assert.equal(con.toJSON().placa, '03918', 'la copia guarda la placa');
    assert.throws(() => new Gallo({ ...base, placa: 'x'.repeat(21) }), (e) => e instanceof ErrorDeCampo && e.campo === 'placa');
});

test('editar la placa deja constancia en movimientos', () => {
    const g = nueva();
    const a = g.registrarGallo({ cuerda: 'A', frente: 1, ciudad: 'C', color: 'Giro', libras: 3, onzas: 4, jaula: 1, tipo: 'Gallo' });
    g.editarGallo(a.id, { placa: '7310' });
    assert.equal(a.placa, '7310');
    assert.equal(g.movimientos.items[0].detalle, 'Placa: sin dato a 7310.');
});

// ---------- lectura del CSV ----------

test('leerPeso: el formato de la planilla del club y el del panel', () => {
    assert.deepEqual(leerPeso('3-10.0'), { libras: 3, onzas: 10 });
    assert.deepEqual(leerPeso('2-14'), { libras: 2, onzas: 14 });
    assert.deepEqual(leerPeso('3 lb 10 oz'), { libras: 3, onzas: 10 });
    assert.deepEqual(leerPeso('3lb 0oz'), { libras: 3, onzas: 0 });
    assert.throws(() => leerPeso('3-10.5'), /onzas enteras/);
    assert.throws(() => leerPeso('tres libras'), /no se entiende/);
});

test('leerCSV: comillas, BOM, punto y coma y líneas vacías', () => {
    const { separador, encabezados, filas } = leerCSV('﻿Cuerda;Color\r\n"Los ""Cedros""; S.A.";Giro\r\n\r\n;\r\nLa Ceiba;Negro\r\n');
    assert.equal(separador, ';');
    assert.deepEqual(encabezados, ['Cuerda', 'Color']);
    assert.deepEqual(filas.map(f => f.celdas), [['Los "Cedros"; S.A.', 'Giro'], ['La Ceiba', 'Negro']]);
    assert.deepEqual(filas.map(f => f.numero), [2, 5], 'el número de línea sirve para los mensajes');
});

test('avesDesdeCSV: entiende la planilla del club (mayúsculas, peso 3-10.0, tipo GALLO)', () => {
    const { aves, errores } = avesDesdeCSV(`Orden,Cuerda,Frente,Ciudad,Color,Peso,Jaula,Marca,Tipo,Placa,Anillo
1,LOS CEDROS,2,NORTE,COLORADO,3-10.0,16,,GALLO,7310,16
4,LA ESPERANZA,2,NORTE,COLORADO,3-11.0,22,04,POLLO,480157,22`);
    assert.deepEqual(errores, []);
    assert.equal(aves.length, 2);
    assert.deepEqual(aves[1].datos, {
        cuerda: 'LA ESPERANZA', frente: 2, ciudad: 'NORTE', color: 'COLORADO', libras: 3, onzas: 11, jaula: 22,
        tipo: 'Pollo', placa: '480157', anillo: '22', marca: '04',
    });
});

test('avesDesdeCSV: avisa las columnas que faltan y los pesos malos con su fila', () => {
    const sinPeso = avesDesdeCSV('Cuerda,Frente,Ciudad,Color,Jaula,Tipo\nA,1,C,Giro,1,Gallo');
    assert.match(sinPeso.errores[0].mensaje, /^Faltan columnas: Peso\./);
    const malo = avesDesdeCSV(`${ENCABEZADO}\nA,1,C,Giro,3-10.5,1,Gallo,,,\nB,1,C,Giro,3-9,2,Gallo,,,`);
    assert.deepEqual(malo.errores.map(e => e.fila), [2]);
    assert.equal(malo.aves.length, 1);
    assert.match(avesDesdeCSV('').errores[0].mensaje, /vacío/);
});

// ---------- importación en la gallera ----------

test('importarAves: entra todo de una vez, con un solo movimiento', () => {
    const g = nueva();
    const r = g.importarAves(`${ENCABEZADO}
Los Cedros,1,Cúcuta,Giro,4-0,1,Gallo,7310,1,
La Ceiba,1,Cúcuta,Negro,4-1,2,Gallo,NN,2,
El Zulia,1,Ureña,Pinto,3-2,75,Pollo,03918,75,06`, { nombreArchivo: 'derby.csv' });
    assert.deepEqual(r, { importadas: 3, cuerdas: 3, peleas: [0, 1] });
    assert.equal(g.registros.length, 3);
    assert.equal(g.casado.peleas.length, 1);
    assert.equal(g.evento.jaulasDisponibles, 75, 'las jaulas disponibles crecen hasta la mayor jaula importada');
    assert.equal(g.movimientos.items.length, 1);
    assert.equal(g.movimientos.items[0].titulo, 'Aves importadas');
    assert.match(g.movimientos.items[0].detalle, /^3 aves de 3 cuerdas desde derby\.csv\. La cartelera pasa de 0 peleas a 1\. Jaulas disponibles: 60 a 75\.$/);
    assert.equal(g.registros[2].marca, '06');
});

test('importarAves: si una fila falla no entra ninguna, y se dicen todas las filas malas', () => {
    const g = nueva();
    g.registrarGallo({ cuerda: 'A', frente: 1, ciudad: 'C', color: 'Giro', libras: 4, onzas: 0, jaula: 7, tipo: 'Gallo' });
    const csv = `${ENCABEZADO}
B,1,C,Giro,4-0,7,Gallo,,,
C,1,C,Giro,4-0,8,Gallo,,,
D,1,C,Giro,4-0,8,Gallo,,,
E,x,C,Giro,4-0,9,Gallo,,,
a,1,C,Giro,4-0,10,Gallo,,,
A,1,C,Giro,4-0,11,Gallo,,,
A,1,C,Giro,4-0,12,Gallo,,,
A,1,C,Giro,4-0,13,Gallo,,,`;
    let capturado = null;
    try { g.importarAves(csv); } catch (e) { capturado = e; }
    assert.ok(esRegla('importacion')(capturado));
    assert.deepEqual(capturado.errores.map(e => e.fila), [2, 4, 5, 9]);
    assert.match(capturado.errores[0].mensaje, /^La jaula número 7 ya está asignada a otro gallo\/pollo\. \(otra ave ya inscrita\)$/);
    assert.match(capturado.errores[1].mensaje, /\(fila 3\)$/);
    assert.match(capturado.errores[3].mensaje, /^El Frente 1 de la cuerda A ya tiene 4 aves registradas\.$/, '"a" y "A" son la misma cuerda');
    assert.match(capturado.message, /^Fila 2: .* \(y 3 más\)$/);
    assert.equal(g.registros.length, 1, 'no entró ninguna');
    assert.equal(g.movimientos.items.length, 1);
});

test('importarAves: con la inscripción cerrada no se importa', () => {
    const g = nueva();
    g.importarAves(`${ENCABEZADO}\nA,1,C,Giro,4-0,1,Gallo,,,\nB,1,C,Giro,4-0,2,Gallo,,,`);
    g.cerrarInscripcion();
    assert.throws(() => g.importarAves(`${ENCABEZADO}\nC,1,C,Giro,4-0,3,Gallo,,,`), esRegla('cerrada'));
});

test('el CSV de aves que descarga el panel se puede volver a importar igual', () => {
    const origen = nueva();
    origen.cargarEjemplo();
    origen.editarGallo(origen.registros[0].id, { placa: '0917', anillo: '1', marca: '06' });
    origen.marcarNoApta(origen.registros[1].id, 'Herido en el pesaje');
    const csv = csvAves(origen.registros, origen.casado);

    const destino = nueva();
    destino.importarAves(csv);
    const resumen = (g) => g.registros.map(a => JSON.stringify([a.jaula, a.cuerda, a.frente, a.ciudad, a.color, a.tipo, a.pesoTotalOnzas, a.placa, a.anillo, a.marca, a.estado, a.motivo]))
        .sort();
    assert.deepEqual(resumen(destino), resumen(origen));
    assert.equal(destino.casado.peleas.length, origen.casado.peleas.length);
});

// ---------- cruces por acuerdo que reacomodan la cartelera ----------

/**
 * P (2 lb 14 oz) no tiene a nadie a ±1 oz. Q1 (3-0) casa con R1 (3-1) y R2 (3-2) con Q2 (3-3);
 * T (3-4) sobra. Cruzar P con Q1 a 2 oz obliga a correr la cadena: R1-R2, Q2-T. Nadie queda fuera.
 */
function cadena() {
    const g = nueva();
    const pollo = (cuerda, libras, onzas, jaula) => g.registrarGallo({ cuerda, frente: 1, ciudad: 'C', color: 'Giro', libras, onzas, jaula, tipo: 'Pollo' });
    const p = pollo('P', 2, 14, 1);
    const q1 = pollo('Q', 3, 0, 2);
    const r1 = pollo('R', 3, 1, 3);
    const r2 = pollo('S', 3, 2, 4);
    const q2 = pollo('U', 3, 3, 5);
    const t = pollo('T', 3, 4, 6);
    return { g, p, q1, r1, r2, q2, t };
}

test('acuerdo con reacomodo: el ave sin rival se cruza con una que ya tenía pelea si la cartelera gana una', () => {
    const { g, p, q1, t } = cadena();
    assert.equal(g.casado.peleas.length, 2);
    assert.deepEqual(new Set(g.casado.sinRival), new Set([p, t]));

    const candidatas = candidatasDeAcuerdo(p, g.aptas(), g.casado, g.opcionesCasado());
    assert.deepEqual(candidatas.map(c => [c.ave, c.diferencia, c.directa]), [[q1, 2, false]]);
    assert.ok(candidatas[0].cambios >= 1);

    g.acordarCruce(p.id, q1.id, 'Concertado');
    assert.equal(g.casado.peleas.length, 3);
    assert.deepEqual(g.casado.sinRival, []);
    assert.match(g.movimientos.items[0].detalle, /Se reacomodaron \d+ peleas? sin perder ninguna\.$/);
});

test('acuerdo con reacomodo: no se acepta si deja a otra ave sin rival', () => {
    const g = nueva();
    const pollo = (cuerda, libras, onzas, jaula) => g.registrarGallo({ cuerda, frente: 1, ciudad: 'C', color: 'Giro', libras, onzas, jaula, tipo: 'Pollo' });
    const p = pollo('P', 2, 14, 1);      // sin rival
    const q = pollo('Q', 3, 0, 2);       // casa con r; si se va con p, r se queda solo
    pollo('R', 3, 1, 3);
    assert.deepEqual(candidatasDeAcuerdo(p, g.aptas(), g.casado, g.opcionesCasado()), []);
    assert.throws(() => g.acordarCruce(p.id, q.id), esRegla('acuerdo'));
});

test('cruce pollo–gallo: solo si el evento lo permite, y al desactivarlo se anula', () => {
    const g = nueva();
    const pollo = g.registrarGallo({ cuerda: 'A', frente: 1, ciudad: 'C', color: 'Colorado', libras: 3, onzas: 13, jaula: 1, tipo: 'Pollo' });
    const gallo = g.registrarGallo({ cuerda: 'B', frente: 1, ciudad: 'C', color: 'Colorado', libras: 3, onzas: 14, jaula: 2, tipo: 'Gallo' });
    assert.equal(g.casado.peleas.length, 0);
    assert.throws(() => g.acordarCruce(pollo.id, gallo.id), esRegla('acuerdo'));
    assert.deepEqual(candidatasDeAcuerdo(pollo, g.aptas(), g.casado, g.opcionesCasado()), []);

    g.configurarEvento({ acuerdoEntreTipos: true });
    assert.match(g.movimientos.items[0].detalle, /se permite cruzar pollo con gallo por acuerdo/);
    const [c] = candidatasDeAcuerdo(pollo, g.aptas(), g.casado, g.opcionesCasado());
    assert.deepEqual([c.ave, c.mismoTipo, c.directa], [gallo, false, true]);
    g.acordarCruce(pollo.id, gallo.id);
    assert.equal(g.casado.peleas.length, 1);
    assert.match(g.movimientos.items[0].detalle, /Pollo con gallo\.$/);

    // se guarda en la copia
    const copia = nueva();
    copia.importarEstado(g.exportarEstado());
    assert.equal(copia.evento.acuerdoEntreTipos, true);
    assert.equal(copia.casado.peleas.length, 1);

    g.configurarEvento({ acuerdoEntreTipos: false });
    assert.equal(g.acuerdos.length, 0);
    assert.equal(g.casado.peleas.length, 0);
    assert.ok(g.movimientos.items.some(m => m.titulo === 'Acuerdo anulado'));
});
