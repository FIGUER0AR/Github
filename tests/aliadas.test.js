import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { Gallera } from '../js/services/Gallera.js';
import { ErrorDeRegla } from '../js/models/Errores.js';
import { sanearGrupos, sugerirGruposAliados } from '../js/services/Aliadas.js';
import { mapaAliadas, sePuedenCasar, sePuedenCasarPorAcuerdo, sonAliadas } from '../js/services/Reglas.js';
import { analizarSinRival } from '../js/services/Estadisticas.js';

function nueva() {
    Gallera.instance = undefined;
    const g = new Gallera();
    let t = 1_700_000_000_000;
    g.reloj = () => (t += 1000);
    return g;
}
const esRegla = (codigo) => (e) => e instanceof ErrorDeRegla && e.codigo === codigo;
let jaula = 0;
const ave = (cuerda, onzas, tipo = 'Gallo', frente = 1) =>
    ({ cuerda, frente, ciudad: 'Cúcuta', color: 'Giro', libras: 3, onzas, jaula: ++jaula, tipo });

// ---------- funciones puras ----------

test('sanearGrupos: normaliza, quita repetidos, une los que comparten cuerda y descarta los de una sola', () => {
    assert.deepEqual(sanearGrupos([['Álamo', 'b'], ['B', 'c'], ['d'], ['x', 'X'], 'no', null]), [['alamo', 'b', 'c']]);
    assert.deepEqual(sanearGrupos(undefined), []);
    assert.deepEqual(sanearGrupos([[1, 2], ['a', '  ']]), []);
});

test('sugerirGruposAliados: comodines y nombres contenidos, sin unir por palabras comunes', () => {
    assert.deepEqual(sugerirGruposAliados(['COMODIN 3F', '3/F', 'EL PEÑON 3/F', 'Los Cedros']), [['3/F', 'COMODIN 3F', 'EL PEÑON 3/F']]);
    assert.deepEqual(sugerirGruposAliados(['COMODIN D&J', 'D&J OFICIAL', 'NIÑO PALO BLANCO', 'PALO BLANCO']),
        [['COMODIN D&J', 'D&J OFICIAL'], ['NIÑO PALO BLANCO', 'PALO BLANCO']]);
    // "VICTORIA", "OFICIAL" o "LA" solos no relacionan cuerdas
    assert.deepEqual(sugerirGruposAliados(['DOBLE J VICTORIA', 'DUBAI VICTORIA', 'MYH OFICIAL', 'LA 128 OFICIAL', 'LA CUMBRE']), []);
    assert.deepEqual(sugerirGruposAliados([]), []);
});

test('Reglas: dos cuerdas aliadas no se cruzan, ni en el casado ni por acuerdo', () => {
    const a = { tipo: 'Gallo', claveCuerda: 'palo blanco', pesoTotalOnzas: 50 };
    const b = { tipo: 'Gallo', claveCuerda: 'nino palo blanco', pesoTotalOnzas: 50 };
    const aliadas = mapaAliadas([['nino palo blanco', 'palo blanco']]);
    assert.ok(sePuedenCasar(a, b), 'sin grupos la regla no aplica');
    assert.ok(sonAliadas(a, b, aliadas));
    assert.ok(!sePuedenCasar(a, b, { aliadas }));
    assert.ok(!sePuedenCasarPorAcuerdo(a, b, { aliadas }));
    assert.ok(!sonAliadas(a, a, aliadas), 'la misma cuerda no es "aliada" de sí misma');
});

// ---------- en la gallera ----------

test('Gallera: el grupo cambia el casado, queda en Movimientos con su efecto y se puede quitar', () => {
    const g = nueva();
    g.registrarGallo(ave('PALO BLANCO', 4));
    g.registrarGallo(ave('NIÑO PALO BLANCO', 4));
    g.registrarGallo(ave('Los Cedros', 6));
    assert.equal(g.casado.peleas.length, 1);

    g.configurarEvento({ cuerdasAliadas: [['palo blanco', 'Niño Palo Blanco']] });
    assert.deepEqual(g.evento.cuerdasAliadas, [['nino palo blanco', 'palo blanco']]);
    assert.deepEqual(g.gruposAliados(), [['NIÑO PALO BLANCO', 'PALO BLANCO']]);
    assert.equal(g.casado.peleas.length, 0);
    const m = g.movimientos.items[0];
    assert.equal(m.detalle, 'Cambió: cuerdas aliadas (NIÑO PALO BLANCO y PALO BLANCO).');
    assert.deepEqual(m.peleas, [1, 0]);

    // la explicación de "sin rival" nombra a las aliadas
    const { detalle } = analizarSinRival(g.casado, g.aptas(), g.opcionesCasado(), { reacomodo: false });
    const palo = detalle.find(d => d.ave.cuerda === 'PALO BLANCO');
    assert.equal(palo.codigo, 'peso');
    assert.match(palo.texto, /de su propia cuerda o de cuerdas aliadas/);

    g.configurarEvento({ cuerdasAliadas: [] });
    assert.equal(g.casado.peleas.length, 1);
    assert.equal(g.movimientos.items[0].detalle, 'Cambió: ya no hay cuerdas aliadas.');
});

test('Gallera: un acuerdo entre cuerdas aliadas se rechaza, y el que ya existía se anula al agruparlas', () => {
    const g = nueva();
    const a = g.registrarGallo(ave('COMODIN DUBAI', 0));
    const b = g.registrarGallo(ave('DUBAI VICTORIA', 2));
    g.acordarCruce(a.id, b.id, 'antes de saber que eran la misma cuerda');
    assert.equal(g.casado.peleas.length, 1);

    g.configurarEvento({ cuerdasAliadas: g.sugerirCuerdasAliadas() });
    assert.equal(g.acuerdos.length, 0);
    assert.equal(g.casado.peleas.length, 0);
    assert.ok(g.movimientos.items.some(x => x.titulo === 'Acuerdo anulado' && x.detalle.startsWith('Cuerdas aliadas:')));
    assert.deepEqual(g.sugerirCuerdasAliadas(), [], 'lo aplicado ya no se sugiere');
    assert.throws(() => g.acordarCruce(a.id, b.id), (e) => esRegla('acuerdo')(e)
        && e.message === 'COMODIN DUBAI y DUBAI VICTORIA son cuerdas aliadas: no se cruzan entre sí.');
});

test('Gallera: la copia de seguridad conserva los grupos y una copia mal formada no rompe nada', () => {
    const origen = nueva();
    origen.registrarGallo(ave('3/F', 4));
    origen.registrarGallo(ave('COMODIN 3F', 4));
    origen.configurarEvento({ cuerdasAliadas: origen.sugerirCuerdasAliadas() });
    const copia = JSON.parse(JSON.stringify(origen.exportarEstado()));
    const destino = nueva();
    destino.importarEstado(copia);
    assert.deepEqual(destino.evento.cuerdasAliadas, [['3/f', 'comodin 3f']]);
    assert.equal(destino.casado.peleas.length, 0);

    copia.evento.cuerdasAliadas = 'cualquier cosa';
    destino.importarEstado(copia);
    assert.deepEqual(destino.evento.cuerdasAliadas, []);
    assert.equal(destino.casado.peleas.length, 1);
});

// ---------- con la cartelera real ----------

test('real: con los grupos sugeridos ninguna pelea cruza cuerdas aliadas y se llega igual a 59', () => {
    Gallera.instance = undefined;
    const g = new Gallera();
    let t = 1_740_844_800_000;
    g.reloj = () => (t += 1000);
    const csv = readFileSync(new URL('../datos/evento-real-2025-03-01/cartelera-3f-2025-03-01-dia2.csv', import.meta.url), 'utf8');
    g.importarAves(csv, { nombreArchivo: 'cartelera-3f-2025-03-01-dia2.csv' });
    const relacionadas = () => {
        const aliadas = g.opcionesCasado().aliadas;
        return g.casado.peleas.filter(p => sonAliadas(p.a, p.b, aliadas)).length;
    };

    const sugeridos = g.sugerirCuerdasAliadas();
    assert.equal(sugeridos.length, 7);
    assert.deepEqual(sugeridos[0], ['3/F', 'COMODIN 3F', 'EL PEÑON 3/F']);
    // Sin la regla, el panel cruza dos pares de cuerdas relacionadas; la cartelera real, ninguno.
    g.configurarEvento({ cuerdasAliadas: sugeridos });
    assert.equal(g.casado.peleas.length, 57, 'la regla no le cuesta peleas al casado automático');
    assert.equal(relacionadas(), 0);

    // Los dos acuerdos de siempre: el pollo de 2-14 a 2 oz y el gallo de 3-14 con un pollo de 3-13.
    let { detalle } = analizarSinRival(g.casado, g.aptas(), g.opcionesCasado());
    const liviano = detalle.find(d => d.ave.pesoTotalOnzas === 46);
    g.acordarCruce(liviano.ave.id, liviano.candidatasAcuerdo[0].ave.id);
    g.configurarEvento({ acuerdoEntreTipos: true });
    detalle = analizarSinRival(g.casado, g.aptas(), g.opcionesCasado()).detalle;
    const gallo = detalle.find(d => d.ave.tipo === 'Gallo');
    g.acordarCruce(gallo.ave.id, gallo.candidatasAcuerdo[0].ave.id);
    assert.equal(g.casado.peleas.length, 59);
    assert.equal(g.casado.sinRival.length, 0);
    assert.equal(relacionadas(), 0);
});
