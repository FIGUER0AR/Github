import { test } from 'node:test';
import assert from 'node:assert/strict';

import { Gallera, VERSION_ESTADO } from '../js/services/Gallera.js';
import { ErrorDeRegla } from '../js/models/Errores.js';

// ---------- utilidades ----------

function nueva() {
    Gallera.instance = undefined;
    const g = new Gallera();
    let t = 1_700_000_000_000;
    g.reloj = () => (t += 1000); // reloj determinista: cada llamada avanza un segundo
    return g;
}

let siguienteJaula = 1000;
const ave = (cuerda, frente, libras, onzas, extra = {}) => ({
    cuerda, frente, ciudad: 'Cúcuta', color: 'Giro', libras, onzas, jaula: siguienteJaula++, tipo: 'Gallo', ...extra,
});

const clave = (p) => [p.a.id, p.b.id].sort().join('|');
const esRegla = (codigo, mensaje) => (e) =>
    e instanceof ErrorDeRegla && e.codigo === codigo && (mensaje === undefined || e.message === mensaje);

function almacenFalso(inicial = {}) {
    const datos = new Map(Object.entries(inicial));
    return {
        datos,
        getItem: (k) => (datos.has(k) ? datos.get(k) : null),
        setItem: (k, v) => { datos.set(k, String(v)); },
    };
}

// ---------- reglas de inscripción ----------

test('inscripción: la jaula es única y el mensaje es el de siempre', () => {
    const g = nueva();
    g.registrarGallo(ave('A', 1, 4, 0, { jaula: 5 }));
    assert.throws(
        () => g.registrarGallo(ave('B', 1, 4, 0, { jaula: 5 })),
        (e) => esRegla('jaula-ocupada', 'La jaula número 5 ya está asignada a otro gallo/pollo.')(e) && e.campo === 'jaula'
    );
    assert.equal(g.registros.length, 1);
});

test('inscripción: máximo 4 aves por frente de cada cuerda', () => {
    const g = nueva();
    for (let i = 0; i < 4; i++) g.registrarGallo(ave('Los Cedros', 2, 4, i));
    assert.throws(
        () => g.registrarGallo(ave('Los Cedros', 2, 4, 9)),
        (e) => esRegla('frente-lleno', 'El Frente 2 de la cuerda Los Cedros ya tiene 4 aves registradas.')(e) && e.campo === 'frente'
    );
    // otro frente de la misma cuerda y el mismo frente de otra cuerda sí admiten aves
    assert.doesNotThrow(() => g.registrarGallo(ave('Los Cedros', 3, 4, 9)));
    assert.doesNotThrow(() => g.registrarGallo(ave('La Parada', 2, 4, 9)));
    // la misma cuerda escrita distinto cuenta como la misma (y el mensaje usa el nombre ya registrado)
    assert.throws(
        () => g.registrarGallo(ave('  los   CEDROS ', 2, 4, 10)),
        esRegla('frente-lleno', 'El Frente 2 de la cuerda Los Cedros ya tiene 4 aves registradas.')
    );
});

test('inscripción: "los cedros" y "Los Cedros" son la misma cuerda y no se cruzan entre sí', () => {
    const g = nueva();
    const a = g.registrarGallo(ave('Los Cedros', 1, 4, 0));
    const b = g.registrarGallo(ave('los  cedros', 1, 4, 0));
    assert.equal(b.cuerda, 'Los Cedros');
    assert.equal(g.cuerdas.length, 1);
    assert.equal(g.casadoAutomatico().emparejamientos.length, 0);
    assert.deepEqual(g.casado.sinRival, [a, b]);
});

test('inscripción: los campos mal escritos siguen fallando con el mensaje del modelo', () => {
    const g = nueva();
    assert.throws(() => g.registrarGallo(ave('A', 1, 4, 16)), /Las onzas deben ser un número entero entre 0 y 15\./);
    assert.throws(() => g.registrarGallo(ave('A', 1, 0, 0)), /El peso debe ser mayor que 0\./);
    assert.throws(() => g.registrarGallo(ave('', 1, 4, 0)), /La cuerda es obligatoria\./);
    assert.throws(() => g.registrarGallo(ave('A', 0, 4, 0)), /El frente debe ser un número entero mayor o igual a 1\./);
    assert.equal(g.registros.length, 0);
});

test('fase: cerrar inscripción casa, bloquea nuevas aves y se puede reabrir', () => {
    const g = nueva();
    g.registrarGallo(ave('A', 1, 4, 0));
    assert.throws(() => g.cerrarInscripcion(), esRegla('pocas-aves'), 'con una sola ave apta no se puede casar');

    g.registrarGallo(ave('B', 1, 4, 1));
    const casado = g.cerrarInscripcion();
    assert.equal(casado.peleas.length, 1);
    assert.equal(g.inscripcionAbierta, false);
    assert.equal(g.evento.fase, 'cerrada');
    assert.ok(g.evento.cerradaEn);

    assert.throws(() => g.registrarGallo(ave('C', 1, 4, 0)), esRegla('cerrada'));

    // restaurar un ave eliminada sí es posible aunque esté cerrada
    const copia = g.eliminarGallo(g.registros[0].id);
    assert.doesNotThrow(() => g.restaurarGallo(copia));

    g.reabrirInscripcion();
    assert.equal(g.inscripcionAbierta, true);
    assert.doesNotThrow(() => g.registrarGallo(ave('C', 1, 4, 0)));
    assert.deepEqual(g.movimientos.items.filter(m => m.tipo === 'fase').map(m => m.titulo).reverse(),
        ['Inscripción cerrada', 'Inscripción reabierta']);
});

// ---------- edición, eliminación y aves no aptas ----------

test('edición: cambia el ave completa o no cambia nada', () => {
    const g = nueva();
    const a = g.registrarGallo(ave('A', 1, 4, 0, { jaula: 1 }));
    const b = g.registrarGallo(ave('B', 1, 4, 0, { jaula: 2 }));

    g.editarGallo(a.id, { libras: 4, onzas: 5, color: 'Canelo' });
    assert.equal(a.pesoTotalOnzas, 69);
    assert.equal(a.color, 'Canelo');
    assert.equal(g.movimientos.items[0].tipo, 'edicion');
    assert.match(g.movimientos.items[0].detalle, /Peso: 4 lb 0 oz a 4 lb 5 oz/);

    // una jaula ocupada por otra ave se rechaza y no deja nada a medias
    assert.throws(() => g.editarGallo(a.id, { color: 'Negro', jaula: 2 }), esRegla('jaula-ocupada'));
    assert.equal(a.color, 'Canelo');
    assert.equal(a.jaula, 1);
    // conservar la propia jaula no es un conflicto
    assert.doesNotThrow(() => g.editarGallo(a.id, { jaula: 1, ciudad: 'Pamplona' }));

    // un dato inválido tampoco cambia nada
    assert.throws(() => g.editarGallo(b.id, { onzas: 99, ciudad: 'Ocaña' }), /Las onzas deben/);
    assert.equal(b.ciudad, 'Cúcuta');

    // sin cambios reales no se anota nada
    const antes = g.movimientos.items.length;
    g.editarGallo(b.id, { ciudad: 'Cúcuta' });
    assert.equal(g.movimientos.items.length, antes);
});

test('edición: no se puede llenar un frente de más', () => {
    const g = nueva();
    for (let i = 0; i < 4; i++) g.registrarGallo(ave('A', 1, 4, i));
    const e = g.registrarGallo(ave('A', 2, 4, 9));
    assert.throws(() => g.editarGallo(e.id, { frente: 1 }), esRegla('frente-lleno'));
    assert.equal(e.frente, 2);
});

test('eliminar y restaurar: la lista conserva su identidad y el ave vuelve igual', () => {
    const g = nueva();
    const lista = g.obtenerListado();
    const a = g.registrarGallo(ave('A', 1, 4, 0, { jaula: 7 }));
    g.registrarGallo(ave('B', 1, 4, 0));

    const copia = g.eliminarGallo(a.id);
    assert.equal(g.obtenerListado(), lista, 'sigue siendo el mismo arreglo');
    assert.equal(lista.length, 1);
    assert.equal(g.movimientos.items[0].tipo, 'eliminacion');
    assert.deepEqual(g.movimientos.items[0].restaurable, copia);
    assert.throws(() => g.buscar(a.id), esRegla('no-existe'));

    const vuelta = g.restaurarGallo(copia);
    assert.equal(vuelta.id, a.id);
    assert.equal(vuelta.jaula, 7);
    assert.equal(lista.length, 2);

    // si mientras tanto otra ave tomó la jaula, restaurar falla con el mensaje de siempre
    const otra = g.eliminarGallo(a.id);
    g.registrarGallo(ave('C', 1, 4, 0, { jaula: 7 }));
    assert.throws(() => g.restaurarGallo(otra), esRegla('jaula-ocupada'));
});

test('no apta: sale del casado, sigue contando en su frente y puede volver', () => {
    const g = nueva();
    const a = g.registrarGallo(ave('A', 1, 4, 0));
    const b = g.registrarGallo(ave('B', 1, 4, 0));
    assert.equal(g.casadoAutomatico().emparejamientos.length, 1);

    g.marcarNoApta(b.id, 'Enfermedad manifiesta');
    const r = g.casadoAutomatico();
    assert.equal(r.emparejamientos.length, 0);
    assert.deepEqual(r.sinRival, [a], 'la no apta no aparece como sin rival: está fuera');
    assert.equal(b.orden, null);
    assert.equal(b.motivo, 'Enfermedad manifiesta');

    for (let i = 0; i < 3; i++) g.registrarGallo(ave('B', 1, 3, i));
    assert.throws(() => g.registrarGallo(ave('B', 1, 3, 9)), esRegla('frente-lleno'), 'la no apta cuenta en su frente');

    g.marcarApta(b.id);
    assert.equal(b.estado, 'apta');
    assert.equal(b.motivo, '');
    assert.equal(g.casadoAutomatico().emparejamientos.length, 1);
});

// ---------- cruces por acuerdo ----------

function dosAvesFueraDeTolerancia() {
    const g = nueva();
    const a = g.registrarGallo(ave('X', 1, 4, 0));          // 64 oz
    const b = g.registrarGallo(ave('Y', 1, 4, 2));          // 66 oz: 2 oz de diferencia
    return { g, a, b };
}

test('acuerdo: dos aves sin rival a 2 oz se cruzan si los representantes lo conciertan', () => {
    const { g, a, b } = dosAvesFueraDeTolerancia();
    assert.equal(g.casadoAutomatico().emparejamientos.length, 0);

    g.acordarCruce(a.id, b.id, 'Concertado con los representantes');
    const r = g.casadoAutomatico();
    assert.equal(r.peleas.length, 1);
    assert.equal(r.peleas[0].porAcuerdo, true);
    assert.equal(r.peleas[0].diferencia, 2);
    assert.deepEqual(r.sinRival, []);
    assert.deepEqual([a.orden, b.orden], [1, 1]);
    assert.equal(g.movimientos.items[0].titulo, 'Cruce por acuerdo');

    g.anularAcuerdo(a.id, b.id);
    assert.equal(g.casadoAutomatico().emparejamientos.length, 0);
    assert.equal(g.movimientos.items[0].titulo, 'Acuerdo anulado');
});

test('acuerdo: solo con aves sin rival, de su tipo, de otra cuerda y hasta 2 oz', () => {
    const g = nueva();
    const a = g.registrarGallo(ave('X', 1, 4, 0));
    const mismaCuerda = g.registrarGallo(ave('X', 1, 4, 2));
    const lejos = g.registrarGallo(ave('Y', 1, 4, 3));          // 3 oz
    const pollo = g.registrarGallo(ave('Z', 1, 4, 1, { tipo: 'Pollo' }));
    const cerca = g.registrarGallo(ave('W', 1, 4, 1));          // 1 oz: ya tiene rival automático

    assert.throws(() => g.acordarCruce(a.id, mismaCuerda.id), esRegla('acuerdo'));
    assert.throws(() => g.acordarCruce(a.id, lejos.id), esRegla('acuerdo'));
    assert.throws(() => g.acordarCruce(a.id, pollo.id), esRegla('acuerdo'));
    // `a` y `cerca` ya casan solos: no están "sin rival"
    assert.throws(() => g.acordarCruce(a.id, cerca.id), esRegla('acuerdo'));
    assert.equal(g.acuerdos.length, 0);
});

test('acuerdo: se anula solo si el ave se elimina, se marca no apta o su peso deja de servir', () => {
    for (const accion of [
        (g, a) => g.eliminarGallo(a.id),
        (g, a) => g.marcarNoApta(a.id, 'Ciego'),
        (g, a) => g.editarGallo(a.id, { libras: 5, onzas: 0 }),   // 80 oz: ya no hay 2 oz de diferencia
    ]) {
        const { g, a, b } = dosAvesFueraDeTolerancia();
        g.acordarCruce(a.id, b.id);
        accion(g, a);
        assert.equal(g.acuerdos.length, 0);
        assert.ok(g.movimientos.items.some(m => m.titulo === 'Acuerdo anulado'));
        assert.equal(g.casadoAutomatico().peleas.length, 0);
    }
    // cambiar un dato que no afecta al cruce no lo anula
    const { g, a, b } = dosAvesFueraDeTolerancia();
    g.acordarCruce(a.id, b.id);
    g.editarGallo(a.id, { color: 'Negro' });
    assert.equal(g.acuerdos.length, 1);
    assert.equal(g.casadoAutomatico().peleas.length, 1);
});

test('acuerdo: los cruces concertados no le quitan rivales al casado automático', () => {
    const g = nueva();
    const x = g.registrarGallo(ave('X', 1, 4, 0));      // 64
    const y = g.registrarGallo(ave('Y', 1, 4, 2));      // 66
    g.registrarGallo(ave('P', 1, 3, 0));                // 48
    g.registrarGallo(ave('Q', 1, 3, 1));                // 49: casan solos
    g.acordarCruce(x.id, y.id);
    const r = g.casadoAutomatico();
    assert.equal(r.peleas.length, 2);
    assert.deepEqual(r.peleas.map(p => p.porAcuerdo), [false, true], 'ordenadas por peso: 48/49 y luego 64/66');
});

// ---------- boleo ----------

function seisPeleas() {
    const g = nueva();
    for (let i = 0; i < 6; i++) {
        const frente = i < 4 ? 1 : 2;
        g.registrarGallo(ave('A', frente, 3 + i, 0));
        g.registrarGallo(ave('B', frente, 3 + i, 0));
    }
    return g;
}

test('boleo: mismas peleas, otro orden, y el mismo sorteo da siempre el mismo orden', () => {
    const g = seisPeleas();
    const porPeso = g.casadoAutomatico().peleas.map(clave);
    assert.equal(porPeso.length, 6);
    assert.deepEqual(g.casado.peleas.map(p => p.a.pesoTotalOnzas), [48, 64, 80, 96, 112, 128].map(x => x), 'por peso: de liviana a pesada');

    const ordenes = new Set();
    for (let semilla = 1; semilla <= 20; semilla++) {
        g.sortearTurnos(semilla);
        const primero = g.casadoAutomatico();
        const otra = g.casadoAutomatico();
        assert.deepEqual(primero.peleas.map(clave), otra.peleas.map(clave), 'misma semilla, mismo orden');
        assert.deepEqual([...primero.peleas.map(clave)].sort(), [...porPeso].sort(), 'las peleas son las mismas');
        assert.deepEqual(primero.peleas.map(p => p.orden), [1, 2, 3, 4, 5, 6]);
        assert.deepEqual(primero.peleas.flatMap(p => [p.a.orden, p.b.orden]), [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6]);
        ordenes.add(primero.peleas.map(clave).join());
    }
    assert.ok(ordenes.size > 1, 'semillas distintas producen órdenes distintos');

    g.ordenarPorPeso();
    assert.equal(g.evento.modoOrden, 'peso');
    assert.deepEqual(g.casadoAutomatico().peleas.map(clave), porPeso);
    assert.deepEqual(g.movimientos.items.filter(m => m.tipo === 'orden').map(m => m.titulo).slice(0, 2),
        ['Orden por peso', 'Turnos sorteados']);
});

// ---------- evento ----------

test('evento: valida los datos y solo anota lo que cambió', () => {
    const g = nueva();
    g.registrarGallo(ave('A', 1, 4, 0, { jaula: 40 }));
    const antes = g.movimientos.items.length;

    assert.throws(() => g.configurarEvento({ nombre: '   ' }), esRegla('evento'));
    assert.throws(() => g.configurarEvento({ fecha: '2026-02-31' }), esRegla('evento'));
    assert.throws(() => g.configurarEvento({ fecha: 'mañana' }), esRegla('evento'));
    assert.throws(() => g.configurarEvento({ jaulasDisponibles: 30 }), esRegla('evento'), 'hay un ave en la jaula 40');
    assert.throws(() => g.configurarEvento({ jaulasDisponibles: 1.5 }), esRegla('evento'));
    assert.equal(g.movimientos.items.length, antes);

    g.configurarEvento({ nombre: 'Derby de prueba', fecha: '2026-12-12', autorizacion: 'Res. 123', jaulasDisponibles: 80 });
    assert.equal(g.evento.nombre, 'Derby de prueba');
    assert.equal(g.evento.jaulasDisponibles, 80);
    assert.equal(g.movimientos.items.length, antes + 1);
    assert.match(g.movimientos.items[0].detalle, /nombre, fecha, número de autorización, jaulas disponibles/);

    g.configurarEvento({ nombre: 'Derby de prueba' });
    assert.equal(g.movimientos.items.length, antes + 1, 'sin cambios no hay movimiento');
    assert.equal(g.jaulasTotales(), 80);
});

// ---------- movimientos ----------

test('movimientos: cada inscripción dice qué hizo con la cartelera', () => {
    const g = nueva();
    g.registrarGallo(ave('A', 1, 4, 0));
    const primero = g.movimientos.items[0];
    assert.equal(primero.titulo, 'Ave inscrita');
    assert.equal(primero.detalle, 'Queda sin rival por ahora.');
    assert.deepEqual(primero.peleas, [0, 0]);
    assert.deepEqual(primero.sinRival, [0, 1]);

    g.registrarGallo(ave('B', 1, 4, 1));
    const segundo = g.movimientos.items[0];
    assert.match(segundo.detalle, /^Casa con A \(4 lb 0 oz, dif\. 1 oz\)\.$/);
    assert.deepEqual(segundo.peleas, [0, 1]);
    assert.deepEqual(segundo.sinRival, [1, 0]);
    assert.equal(segundo.rival.cuerda, 'A');
});

test('movimientos: se pueden filtrar por tipo y por texto, y tienen tope', () => {
    const g = nueva();
    g.registrarGallo(ave('Los Cedros', 1, 4, 0, { jaula: 14 }));
    g.registrarGallo(ave('La Parada', 1, 4, 1));
    g.configurarEvento({ nombre: 'Otro nombre' });
    assert.equal(g.movimientos.listar({ tipos: ['evento'] }).length, 1);
    assert.equal(g.movimientos.listar({ texto: 'cedros' }).length >= 1, true);
    assert.equal(g.movimientos.listar({ texto: 'jaula 14' }).length, 1);
    assert.equal(g.movimientos.listar({ texto: 'no existe' }).length, 0);
    assert.deepEqual(g.movimientos.contarPorTipo(), { inscripcion: 2, evento: 1 });

    g.movimientos.limite = 3;
    for (let i = 0; i < 5; i++) g.movimientos.registrar({ tipo: 'evento', titulo: `x${i}` });
    assert.equal(g.movimientos.items.length, 3);
    assert.equal(g.movimientos.items[0].titulo, 'x4');
});

// ---------- colores de cuerda ----------

test('colores: cada cuerda conserva su color y la novena pasa al color neutro', () => {
    const g = nueva();
    const aves = [];
    for (let i = 1; i <= 9; i++) aves.push(g.registrarGallo(ave(`Cuerda ${i}`, 1, 4, 0)));
    assert.deepEqual(g.cuerdas.map(c => c.slot), [1, 2, 3, 4, 5, 6, 7, 8, 0]);
    assert.equal(g.slotDeCuerda('cuerda  3'), 3);
    assert.equal(g.slotDeCuerda('no existe'), 0);

    // al eliminar aves, las demás cuerdas no cambian de color
    g.eliminarGallo(aves[0].id);
    assert.equal(g.slotDeCuerda('Cuerda 2'), 2);
    assert.equal(g.slotDeCuerda('Cuerda 8'), 8);

    // con los 8 colores usados, una cuerda nueva recupera el de una cuerda que ya no tiene aves
    g.registrarGallo(ave('Cuerda 10', 1, 4, 0));
    assert.equal(g.slotDeCuerda('Cuerda 10'), 1);
});

// ---------- copia, almacenamiento y lotes ----------

test('copia: exportar e importar deja todo igual', () => {
    const origen = nueva();
    origen.cargarEjemplo();
    origen.configurarEvento({ nombre: 'Copia', autorizacion: 'Acto 9' });
    origen.sortearTurnos(99);
    const x = origen.registrarGallo(ave('Rara', 1, 7, 0));     // 112 oz: más pesada que cualquier ave de ejemplo
    const y = origen.registrarGallo(ave('Otra', 1, 7, 2));
    origen.acordarCruce(x.id, y.id, 'nota');
    const copia = JSON.parse(JSON.stringify(origen.exportarEstado()));
    const casadoOrigen = origen.casadoAutomatico().peleas.map(clave);

    const destino = nueva();
    destino.importarEstado(copia);
    assert.deepEqual(destino.registros.map(r => r.toJSON()), origen.registros.map(r => r.toJSON()));
    assert.deepEqual(destino.evento, origen.evento);
    assert.deepEqual(destino.cuerdas, origen.cuerdas);
    assert.deepEqual(destino.acuerdos, origen.acuerdos);
    assert.equal(destino.movimientos.items.length, origen.movimientos.items.length);
    assert.deepEqual(destino.casadoAutomatico().peleas.map(clave), casadoOrigen);
});

test('copia: lo que no es válido se rechaza sin tocar nada', () => {
    const g = nueva();
    g.registrarGallo(ave('A', 1, 4, 0));
    const buena = g.exportarEstado();
    const intentos = [
        ['no es un objeto', null],
        ['versión', { ...buena, version: VERSION_ESTADO + 1 }],
        ['sin aves', { ...buena, registros: 'nada' }],
        ['ave inválida', { ...buena, registros: [{ ...buena.registros[0], onzas: 40 }] }],
        ['jaula repetida', { ...buena, registros: [buena.registros[0], { ...buena.registros[0], id: 'otra', cuerda: 'B' }] }],
        ['frente lleno', {
            ...buena,
            registros: Array.from({ length: 5 }, (_, i) => ({ ...buena.registros[0], id: `x${i}`, jaula: 100 + i })),
        }],
        ['ave repetida', { ...buena, registros: [buena.registros[0], buena.registros[0]] }],
    ];
    for (const [nombre, copia] of intentos) {
        assert.throws(() => g.importarEstado(copia), esRegla('datos'), nombre);
        assert.equal(g.registros.length, 1, `${nombre}: no cambió nada`);
    }
});

test('almacenamiento: guarda cada cambio, lo recupera y sobrevive a datos dañados', () => {
    const almacen = almacenFalso();
    const a = nueva();
    assert.deepEqual(a.conectarAlmacenamiento(almacen), { aviso: null });
    a.registrarGallo(ave('A', 1, 4, 0));
    a.registrarGallo(ave('B', 1, 4, 1));
    assert.ok(almacen.datos.has('3f.panel.v1'));

    const b = nueva();
    b.conectarAlmacenamiento(almacen);
    assert.equal(b.registros.length, 2);
    assert.equal(b.casado.peleas.length, 1);

    // datos dañados: avisa, guarda un respaldo y arranca vacío (sin romper)
    const roto = almacenFalso({ '3f.panel.v1': '{no es json' });
    const c = nueva();
    const { aviso } = c.conectarAlmacenamiento(roto);
    assert.match(aviso, /dañado/);
    assert.equal(roto.datos.get('3f.panel.v1.respaldo'), '{no es json');
    assert.equal(c.registros.length, 0);

    // si el almacenamiento falla (sin espacio) se avisa en vez de lanzar
    const lleno = { getItem: () => null, setItem: () => { throw new Error('QuotaExceededError'); } };
    const d = nueva();
    const avisos = [];
    d.conectarAlmacenamiento(lleno);
    d.suscribir(e => { if (e.tipo === 'aviso') avisos.push(e.mensaje); });
    assert.doesNotThrow(() => d.registrarGallo(ave('A', 1, 4, 0)));
    assert.equal(avisos.length, 1);
});

test('eventos y lotes: los cambios avisan y un lote avisa una sola vez', () => {
    const g = nueva();
    const tipos = [];
    g.suscribir(e => tipos.push(e.tipo));
    g.registrarGallo(ave('A', 1, 4, 0));
    g.configurarEvento({ nombre: 'Otro' });
    assert.deepEqual(tipos, ['inscripcion', 'evento']);

    tipos.length = 0;
    g.cargarEjemplo();
    assert.deepEqual(tipos, ['datos'], 'cargar el ejemplo es un solo aviso');
    assert.ok(g.registros.length > 30);
    assert.equal(g.movimientos.items[0].titulo, 'Datos de ejemplo cargados');

    tipos.length = 0;
    g.reiniciar();
    assert.deepEqual(tipos, ['datos']);
    assert.equal(g.registros.length, 0);
    assert.equal(g.cuerdas.length, 0);
});

test('fase: al reabrir la inscripción se descarta el boleo', () => {
    const g = nueva();
    g.registrarGallo(ave('A', 1, 4, 0));
    g.registrarGallo(ave('B', 1, 4, 0));
    g.cerrarInscripcion();
    g.sortearTurnos(7);
    assert.equal(g.evento.modoOrden, 'boleo');
    g.reabrirInscripcion();
    assert.equal(g.evento.modoOrden, 'peso');
    assert.equal(g.evento.semillaBoleo, null);
});
