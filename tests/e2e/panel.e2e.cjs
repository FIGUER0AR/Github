'use strict';
/*
 * Pruebas de extremo a extremo del panel (Playwright + Chromium).
 *
 *   NODE_PATH=$(npm root -g) node tests/e2e/panel.e2e.cjs
 *
 * Levanta su propio servidor estático en un puerto libre, abre el panel como lo haría una persona y revisa las
 * reglas de negocio, los mensajes, la persistencia, los reportes y la accesibilidad básica.
 * No hace parte de `npm test` (que corre solo las pruebas del dominio con node --test).
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require('playwright');

const RAIZ = path.resolve(__dirname, '..', '..');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8' };

function servidor() {
    return new Promise((resolver) => {
        const s = http.createServer((req, res) => {
            const url = new URL(req.url, 'http://local');
            const ruta = path.join(RAIZ, decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname));
            if (!ruta.startsWith(RAIZ)) { res.writeHead(403); res.end(); return; }
            fs.readFile(ruta, (error, datos) => {
                if (error) { res.writeHead(404); res.end('no encontrado'); return; }
                res.writeHead(200, { 'content-type': MIME[path.extname(ruta)] || 'application/octet-stream' });
                res.end(datos);
            });
        }).listen(0, '127.0.0.1', () => resolver({ s, base: `http://127.0.0.1:${s.address().port}/` }));
    });
}

const MENSAJES = {
    obligatorios: 'Todos los campos son obligatorios y numéricos donde corresponde.',
    jaula: (n) => `La jaula número ${n} ya está asignada a otro gallo/pollo.`,
    frente: (f, c) => `El Frente ${f} de la cuerda ${c} ya tiene 4 aves registradas.`,
};

const limpiar = (t) => String(t).replace(/\s+/g, ' ').trim();
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

/** Reintenta hasta que la condición sea verdadera (la interfaz anima y reacciona de forma asíncrona). */
async function hasta(fn, mensaje, ms = 6000) {
    const fin = Date.now() + ms;
    let ultimo;
    while (Date.now() < fin) {
        try { ultimo = await fn(); if (ultimo) return ultimo; } catch (e) { ultimo = e; }
        await dormir(60);
    }
    throw new Error(`Tiempo agotado: ${mensaje}${ultimo instanceof Error ? ` (${limpiar(ultimo.message).slice(0, 120)})` : ''}`);
}
const texto = async (loc) => limpiar(await loc.first().innerText());
const contiene = (loc, t) => hasta(async () => (await texto(loc)).includes(t), `se esperaba «${t}»`);
const cuenta = (loc, n) => hasta(async () => (await loc.count()) === n, `se esperaban ${n} elementos`);

// ------------------------------------------------------------------------------------------ ayudas de la interfaz

const ir = async (p, ruta) => { await p.evaluate((r) => { location.hash = r; }, `#/${ruta}`); await p.waitForSelector(`.vista-${ruta.split('?')[0]}`); };
const fila = (p, jaula) => p.locator('.tabla-aves .fila').filter({ has: p.locator('.c-jaula').filter({ hasText: new RegExp(`^Jaula ${jaula}$`) }) });
const dialogo = (p) => p.locator('dialog.dialogo[open]');
const aviso = (p) => p.locator('.aviso-texto');

async function inscribir(p, d) {
    const f = p.locator('form.formulario');
    for (const k of ['cuerda', 'frente', 'ciudad', 'color', 'libras', 'onzas', 'jaula']) {
        if (d[k] !== undefined) await f.locator(`[name="${k}"]`).fill(String(d[k]));
    }
    if (d.tipo) await f.locator('.segmentado label', { hasText: d.tipo }).click();
    await f.getByRole('button', { name: /^(Inscribir ave|Guardar cambios)$/ }).click();
}

async function cargarEjemplo(p) {
    await ir(p, 'ajustes');
    await p.getByRole('button', { name: 'Cargar ejemplo' }).click();
    if (await dialogo(p).count()) await dialogo(p).getByRole('button', { name: 'Reemplazar con ejemplo' }).click();
    await contiene(aviso(p), 'Datos de ejemplo cargados: 45 aves de 8 cuerdas');
}

const BASICO = [
    { cuerda: 'Alfa', frente: 1, ciudad: 'Cúcuta', color: 'Giro', libras: 4, onzas: 4, jaula: 1, tipo: 'Gallo' },
    { cuerda: 'Beta', frente: 1, ciudad: 'Pamplona', color: 'Negro', libras: 4, onzas: 5, jaula: 2, tipo: 'Gallo' },
    { cuerda: 'Gamma', frente: 1, ciudad: 'Ocaña', color: 'Pinto', libras: 4, onzas: 9, jaula: 3, tipo: 'Gallo' },
];
async function sembrarBasico(p) {
    await ir(p, 'inscripciones');
    for (const d of BASICO) await inscribir(p, d);
    await cuenta(p.locator('.tabla-aves .fila'), 3);
}

/** La cartelera como se ve en Emparejamientos: una lista de pelea, cuerdas, pesos y sitios. */
const carteleraEnPantalla = (p) => p.evaluate(() => [...document.querySelectorAll('.vista-emparejamientos .pelea')].map((li) => {
    const lado = (c) => ({ cuerda: li.querySelector(`${c} .lado-nombre`).textContent.trim(), peso: li.querySelector(`${c} .lado-detalle b`).textContent.trim(), sitio: li.querySelector(`${c} .lado-sitio`).textContent.trim() });
    return { orden: li.querySelector('.pelea-orden').textContent.replace('Pelea', '').trim(), a: lado('.lado-a'), b: lado('.lado-b'), clave: li.dataset.clave };
}));
/** La misma cartelera como queda en la hoja del reporte. */
const carteleraEnHoja = (p) => p.evaluate(() => [...document.querySelectorAll('.hoja-tabla')[0].querySelectorAll('tbody tr')].map((tr) => {
    // la celda de la cuerda puede llevar debajo la placa o la marca: se toma solo el nombre
    const c = [...tr.children].map((td) => td.firstChild.textContent.trim());
    return { orden: c[0], a: { cuerda: c[2], peso: c[5], sitio: `Frente ${c[3]} · Jaula ${c[4]}` }, b: { cuerda: c[6], peso: c[9], sitio: `Frente ${c[7]} · Jaula ${c[8]}` } };
}));

// ------------------------------------------------------------------------------------------ arranque

(async () => {
    const { s, base } = await servidor();
    const navegador = await chromium.launch();
    const errores = [];
    const resultados = [];
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'panel-e2e-'));

    async function abrir(opciones = {}) {
        const ctx = await navegador.newContext({ viewport: { width: 1440, height: 900 }, locale: 'es-CO', timezoneId: 'America/Bogota', acceptDownloads: true, ...opciones });
        const p = await ctx.newPage();
        p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errores.push(`${m.type()}: ${m.text()}`); });
        p.on('pageerror', (e) => errores.push(`pageerror: ${e.message}`));
        await p.addInitScript(() => { window.print = () => { window.__impresiones = (window.__impresiones || 0) + 1; }; });
        await p.goto(`${base}#/resumen`);
        await p.waitForSelector('.contenido .vista');
        return { p, ctx };
    }

    async function prueba(nombre, fn, opciones) {
        const { p, ctx } = await abrir(opciones);
        try {
            await fn(p);
            resultados.push({ nombre, ok: true });
            console.log(`  ok     ${nombre}`);
        } catch (e) {
            resultados.push({ nombre, ok: false, error: e });
            console.log(`  FALLA  ${nombre}\n         ${limpiar(e.message).slice(0, 300)}`);
            await p.screenshot({ path: path.join(tmp, `falla-${resultados.length}.png`), fullPage: false }).catch(() => {});
        } finally {
            await ctx.close();
        }
    }

    console.log(`Panel en ${base}`);

    await prueba('estado vacío: guía de primeros pasos y navegación', async (p) => {
        assert.ok(await p.locator('.vacio-grande').isVisible());
        assert.ok(await p.locator('.primeros-pasos').isVisible());
        assert.match(await p.title(), /Resumen/);
        assert.equal(await texto(p.locator('.nav-item[aria-current="page"]')), 'Resumen');
        for (const ruta of ['inscripciones', 'emparejamientos', 'movimientos', 'reportes', 'ajustes']) {
            await ir(p, ruta);
            assert.ok(await p.locator('.vista h1').first().isVisible(), `h1 en ${ruta}`);
        }
    });

    await prueba('datos de ejemplo: las cifras del resumen coinciden con el dominio', async (p) => {
        await cargarEjemplo(p);
        await ir(p, 'resumen');
        await hasta(async () => (await texto(p.locator('.kpi-lider .kpi-numero'))) === '19', 'peleas 19');
        await hasta(async () => (await texto(p.locator('.kpi:nth-child(2) .kpi-numero'))) === '45', 'aves 45');
        await hasta(async () => (await texto(p.locator('.kpi[data-estado="aviso"] .kpi-numero'))) === '7', 'sin rival 7 en ámbar');
        assert.equal(await p.locator('.sr-fila').count(), 4);
        assert.match(await texto(p.locator('.enlace-pie')), /Ver las 7 en Emparejamientos/);
        assert.match(await texto(p.locator('.vista-texto')), /19 peleas casadas/);
        assert.ok(await p.locator('.mapa-jaulas, .jaulas').first().isVisible());
        // el globo del histograma nunca muestra valores vacíos como «false» o «undefined»
        const zonas = p.locator('.histo-svg rect[fill="transparent"]');
        const cuantas = await zonas.count();
        assert.ok(cuantas > 5, 'hay intervalos de peso');
        for (let i = 0; i < cuantas; i++) {
            await zonas.nth(i).hover({ force: true });
            const globo = await texto(p.locator('.histo-info'));
            assert.ok(!/false|undefined|null|NaN/.test(globo), `globo del intervalo ${i}: «${globo}»`);
        }
    });

    await prueba('inscripción: mensajes exactos de validación (campos, jaula, frente)', async (p) => {
        await ir(p, 'inscripciones');
        const f = p.locator('form.formulario');
        await f.getByRole('button', { name: 'Inscribir ave' }).click();
        await contiene(f.locator('.form-alertas [role="alert"]'), MENSAJES.obligatorios);
        await inscribir(p, { cuerda: 'Los Álamos', frente: 1, ciudad: 'Cúcuta', color: 'Giro', libras: 4, onzas: 4, jaula: 1, tipo: 'Gallo' });
        await contiene(aviso(p), 'Gallo inscrito: Los Álamos, jaula 1');
        // jaula repetida: aviso en vivo y mensaje del servicio al enviar
        await f.locator('[name="jaula"]').fill('1');
        await contiene(f.locator('.pista.warn'), 'Jaula 1: ocupada por Los Álamos');
        await inscribir(p, { color: 'Negro', libras: 4, onzas: 6, jaula: 1 });
        await contiene(f.locator('.form-alertas [role="alert"]'), MENSAJES.jaula(1));
        // cuatro aves por frente y la quinta rechazada
        for (const [jaula, onzas] of [[2, 6], [3, 8], [4, 10]]) await inscribir(p, { color: 'Canelo', libras: 4, onzas, jaula, frente: 1 });
        await cuenta(p.locator('.tabla-aves .fila'), 4);
        await inscribir(p, { cuerda: 'Los Álamos', frente: 1, color: 'Pava', libras: 4, onzas: 12, jaula: 5 });
        await contiene(f.locator('.form-alertas [role="alert"]'), MENSAJES.frente(1, 'Los Álamos'));
        assert.equal(await p.locator('.tabla-aves .fila').count(), 4);
        // onzas fuera de rango: error en el campo
        await inscribir(p, { frente: 2, onzas: 16 });
        assert.equal(await f.locator('[name="onzas"]').getAttribute('aria-invalid'), 'true');
    });

    await prueba('casado en vivo: ±1 oz pelea, más lejos queda sin rival', async (p) => {
        await ir(p, 'inscripciones');
        await inscribir(p, BASICO[0]);
        await inscribir(p, BASICO[1]);
        await contiene(aviso(p), 'Casa con Alfa (dif. 1 oz)');
        await inscribir(p, BASICO[2]);
        await contiene(aviso(p), 'Queda sin rival por ahora');
        await contiene(fila(p, 1).locator('.c-estado'), 'Pelea 1');
        await contiene(fila(p, 1).locator('.c-estado'), 'con Beta · J2');
        await contiene(fila(p, 3).locator('.c-estado'), 'Sin rival');
        await contiene(fila(p, 3).locator('.c-estado'), 'Por peso');
        await ir(p, 'emparejamientos');
        assert.equal(await p.locator('.pelea').count(), 1);
        assert.equal(await p.locator('.sr').count(), 1);
        const [pelea] = await carteleraEnPantalla(p);
        assert.deepEqual([pelea.a.cuerda, pelea.b.cuerda], ['Alfa', 'Beta']);
        // la persistencia: al recargar siguen las tres aves
        await p.reload();
        await p.waitForSelector('.contenido .vista');
        await ir(p, 'inscripciones');
        await cuenta(p.locator('.tabla-aves .fila'), 3);
    });

    await prueba('editar, eliminar y deshacer', async (p) => {
        await sembrarBasico(p);
        await fila(p, 3).getByRole('button', { name: /Acciones de la jaula 3/ }).click();
        await p.getByRole('menuitem', { name: 'Editar' }).click();
        await contiene(p.locator('.panel-formulario h2'), 'Editar ave · jaula 3');
        await p.locator('form.formulario [name="color"]').fill('Jabao');
        await p.locator('form.formulario').getByRole('button', { name: 'Guardar cambios' }).click();
        await contiene(aviso(p), 'Cambios guardados');
        await contiene(fila(p, 3), 'Jabao');
        // eliminar con deshacer
        await fila(p, 2).getByRole('button', { name: /Acciones de la jaula 2/ }).click();
        await p.getByRole('menuitem', { name: 'Eliminar' }).click();
        await cuenta(p.locator('.tabla-aves .fila'), 2);
        await contiene(aviso(p), 'Ave eliminada: Beta, jaula 2');
        await p.locator('.aviso-accion', { hasText: 'Deshacer' }).click();
        await cuenta(p.locator('.tabla-aves .fila'), 3);
        await contiene(fila(p, 2), 'Beta');
        await contiene(fila(p, 1).locator('.c-estado'), 'Pelea 1');
    });

    await prueba('no apta: sale del casado y vuelve al marcarla apta', async (p) => {
        await sembrarBasico(p);
        await fila(p, 2).getByRole('button', { name: /Acciones de la jaula 2/ }).click();
        await p.getByRole('menuitem', { name: 'Marcar no apta' }).click();
        await dialogo(p).getByLabel('Motivo').fill('Lesión');
        await dialogo(p).getByRole('button', { name: 'Marcar no apta' }).click();
        await contiene(fila(p, 2).locator('.c-estado'), 'No apta');
        await contiene(fila(p, 2).locator('.c-estado'), 'Lesión');
        await contiene(fila(p, 1).locator('.c-estado'), 'Sin rival');
        await contiene(p.locator('.pestana', { hasText: 'No aptas' }), '1');
        await p.locator('.pestana', { hasText: 'No aptas' }).click();
        await cuenta(p.locator('.tabla-aves .fila'), 1);
        await p.locator('.pestana', { hasText: 'Todas' }).click();
        await fila(p, 2).getByRole('button', { name: /Acciones de la jaula 2/ }).click();
        await p.getByRole('menuitem', { name: 'Marcar apta' }).click();
        await contiene(fila(p, 2).locator('.c-estado'), 'Pelea 1');
    });

    await prueba('fases: cerrar, boleo, volver a peso y reabrir', async (p) => {
        await cargarEjemplo(p);
        await ir(p, 'emparejamientos');
        assert.ok(await p.getByRole('button', { name: 'Por peso' }).isDisabled(), 'el boleo espera a que se cierre la inscripción');
        const porPeso = (await carteleraEnPantalla(p)).map((x) => x.clave);
        assert.equal(porPeso.length, 19);
        await p.getByRole('button', { name: 'Cerrar inscripción y casar' }).click();
        await contiene(dialogo(p), '19 peleas casadas');
        await dialogo(p).getByRole('button', { name: 'Cerrar y casar' }).click();
        await contiene(p.locator('.banner'), 'Cartelera oficial');
        // el formulario se reemplaza por el aviso de inscripción cerrada
        await ir(p, 'inscripciones');
        assert.equal(await p.locator('form.formulario').count(), 0);
        await contiene(p.locator('.aviso-cerrada'), 'La inscripción está cerrada');
        await ir(p, 'emparejamientos');
        await p.getByRole('button', { name: 'Boleo' }).click();
        await contiene(p.locator('.panel-meta').first(), 'turnos por boleo');
        const boleo = (await carteleraEnPantalla(p)).map((x) => x.clave);
        assert.deepEqual([...boleo].sort(), [...porPeso].sort(), 'el boleo reordena, no cambia las parejas');
        assert.notDeepEqual(boleo, porPeso, 'el boleo cambia el orden');
        await p.getByRole('button', { name: 'Por peso' }).click();
        await hasta(async () => JSON.stringify((await carteleraEnPantalla(p)).map((x) => x.clave)) === JSON.stringify(porPeso), 'vuelve al orden por peso');
        await p.getByRole('button', { name: 'Boleo' }).click();
        await p.getByRole('button', { name: 'Reabrir inscripción' }).click();
        await dialogo(p).getByRole('button', { name: 'Reabrir' }).click();
        await contiene(p.locator('.banner'), 'Cartelera provisional');
        await contiene(p.locator('.panel-meta').first(), 'Provisional · por peso');
        assert.ok(await p.getByRole('button', { name: 'Por peso' }).isDisabled());
        assert.deepEqual((await carteleraEnPantalla(p)).map((x) => x.clave), porPeso);
    });

    await prueba('acuerdo: aves sin rival a 2 oz se cruzan y el acuerdo se puede anular', async (p) => {
        await ir(p, 'inscripciones');
        await inscribir(p, { cuerda: 'Este', frente: 1, ciudad: 'Cúcuta', color: 'Giro', libras: 4, onzas: 0, jaula: 1, tipo: 'Gallo' });
        await inscribir(p, { cuerda: 'Oeste', frente: 1, ciudad: 'Ocaña', color: 'Negro', libras: 4, onzas: 2, jaula: 2, tipo: 'Gallo' });
        await ir(p, 'emparejamientos');
        assert.equal(await p.locator('.pelea').count(), 0);
        await cuenta(p.locator('.sr'), 2);
        await p.locator('.sr').first().getByRole('button', { name: /Cruzar por acuerdo/ }).click();
        await dialogo(p).locator('textarea').fill('Lo acordaron los dos representantes');
        await dialogo(p).getByRole('button', { name: 'Cruzar por acuerdo' }).click();
        await contiene(aviso(p), 'Cruce por acuerdo');
        await cuenta(p.locator('.pelea'), 1);
        await contiene(p.locator('.pelea'), 'Acuerdo');
        assert.ok(await p.locator('.con-acuerdos').count() > 0);
        await ir(p, 'reportes');
        await contiene(p.locator('.hoja-tabla').first(), '2 oz (acuerdo)');
        await ir(p, 'emparejamientos');
        await p.locator('.pelea').getByRole('button', { name: /Anular/ }).click();
        await cuenta(p.locator('.pelea'), 0);
        await cuenta(p.locator('.sr'), 2);
    });

    await prueba('copia JSON, CSV e importación (reiniciar y recuperar)', async (p) => {
        await cargarEjemplo(p);
        await ir(p, 'reportes');
        const bajar = async (titulo) => {
            const [d] = await Promise.all([p.waitForEvent('download'), p.locator('.accion-dato', { hasText: titulo }).getByRole('button').click()]);
            const archivo = path.join(tmp, d.suggestedFilename());
            await d.saveAs(archivo);
            return archivo;
        };
        const csv = fs.readFileSync(await bajar('Cartelera (CSV)'), 'utf8');
        const lineas = csv.replace(/^﻿/, '').trim().split(/\r\n/);
        assert.equal(lineas.length, 20, 'encabezado y 19 peleas');
        assert.match(lineas[0], /^Pelea,Tipo,Cuerda 1,/);
        const aves = fs.readFileSync(await bajar('Aves inscritas (CSV)'), 'utf8').trim().split(/\r\n/);
        assert.equal(aves.length, 46);
        const archivoJSON = await bajar('Copia de seguridad (JSON)');
        const estado = JSON.parse(fs.readFileSync(archivoJSON, 'utf8'));
        assert.equal(estado.registros.length, 45);
        assert.equal(typeof estado.version, 'number');
        // reiniciar
        await ir(p, 'ajustes');
        await p.getByRole('button', { name: 'Reiniciar el panel' }).click();
        await dialogo(p).getByRole('button', { name: 'Borrar todo' }).click();
        await contiene(aviso(p), 'El panel quedó vacío');
        await ir(p, 'inscripciones');
        await cuenta(p.locator('.tabla-aves .fila'), 0);
        // importar la copia
        await ir(p, 'reportes');
        await p.locator('input[type="file"]').setInputFiles(archivoJSON);
        await contiene(dialogo(p), '45 aves');
        await dialogo(p).getByRole('button', { name: 'Importar' }).click();
        await contiene(aviso(p), 'Copia importada: 45 aves');
        await ir(p, 'emparejamientos');
        await cuenta(p.locator('.pelea'), 19);
        // un archivo que no es una copia no cambia nada y avisa
        const malo = path.join(tmp, 'malo.json');
        fs.writeFileSync(malo, '{"hola": 1}');
        await ir(p, 'reportes');
        await p.locator('input[type="file"]').setInputFiles(malo);
        await dialogo(p).getByRole('button', { name: 'Importar' }).click();
        await hasta(async () => (await p.locator('.aviso-error').count()) > 0, 'aviso de error por copia inválida');
        await ir(p, 'emparejamientos');
        await cuenta(p.locator('.pelea'), 19);
    });

    await prueba('impresión: la hoja es la cartelera de la pantalla y la vista de papel oculta el panel', async (p) => {
        await cargarEjemplo(p);
        await ir(p, 'emparejamientos');
        const enPantalla = await carteleraEnPantalla(p);
        await ir(p, 'reportes');
        const enHoja = await carteleraEnHoja(p);
        assert.equal(enHoja.length, enPantalla.length);
        assert.deepEqual(enHoja.map(({ orden, a, b }) => ({ orden, a, b })), enPantalla.map(({ orden, a, b }) => ({ orden, a, b })));
        await p.emulateMedia({ media: 'print' });
        assert.equal(await p.locator('.lateral').evaluate((e) => getComputedStyle(e).display), 'none');
        assert.equal(await p.locator('.topbar').evaluate((e) => getComputedStyle(e).display), 'none');
        assert.ok(await p.locator('.hoja').isVisible());
        assert.equal(await p.locator('.hoja').evaluate((e) => getComputedStyle(e).backgroundColor), 'rgb(255, 255, 255)');
        await p.emulateMedia({ media: 'screen' });
        await p.getByRole('button', { name: 'Imprimir cartelera' }).first().click();
        await hasta(async () => (await p.evaluate(() => window.__impresiones || 0)) === 1, 'window.print() llamado una vez');
        await ir(p, 'movimientos');
        await contiene(p.locator('.vista-movimientos'), 'Cartelera impresa');
    });

    await prueba('texto del usuario siempre como texto (sin inyección de HTML)', async (p) => {
        await ir(p, 'inscripciones');
        const raro = '<img src=x onerror="window.__xss=1">';
        await inscribir(p, { cuerda: raro, frente: 1, ciudad: '<b>Cúcuta</b>', color: 'Giro', libras: 4, onzas: 4, jaula: 1, tipo: 'Gallo' });
        await inscribir(p, { cuerda: 'Normal', frente: 1, ciudad: 'Ocaña', color: 'Negro', libras: 4, onzas: 4, jaula: 2, tipo: 'Gallo' });
        await contiene(fila(p, 1), raro);
        for (const ruta of ['resumen', 'emparejamientos', 'movimientos', 'reportes']) {
            await ir(p, ruta);
            await dormir(150);
            assert.equal(await p.locator('img[src="x"]').count(), 0, `sin <img> inyectada en ${ruta}`);
        }
        assert.equal(await p.evaluate(() => window.__xss), undefined);
        await ir(p, 'reportes');
        await contiene(p.locator('.hoja'), raro);
    });

    await prueba('teclado: diálogo con Escape devuelve el foco; menú con flechas', async (p) => {
        await cargarEjemplo(p);
        await ir(p, 'emparejamientos');
        const disparador = p.getByRole('button', { name: 'Cerrar inscripción y casar' });
        await disparador.focus();
        await p.keyboard.press('Enter');
        await dialogo(p).waitFor();
        await p.keyboard.press('Escape');
        await hasta(async () => (await dialogo(p).count()) === 0, 'el diálogo se cierra con Escape');
        assert.equal(await p.evaluate(() => document.activeElement?.textContent.trim()), 'Cerrar inscripción y casar');
        await ir(p, 'inscripciones');
        const kebab = fila(p, 1).getByRole('button', { name: /Acciones de la jaula 1/ });
        await kebab.focus();
        await p.keyboard.press('Enter');
        await p.locator('.menu').waitFor();
        await p.keyboard.press('ArrowDown');
        assert.equal(await p.evaluate(() => document.activeElement?.getAttribute('role')), 'menuitem');
        await p.keyboard.press('Escape');
        await hasta(async () => (await p.locator('.menu').count()) === 0, 'el menú se cierra con Escape');
        assert.match(await kebab.getAttribute('aria-label'), /jaula 1/);
        assert.equal(await p.evaluate(() => document.activeElement?.getAttribute('aria-label')), await kebab.getAttribute('aria-label'));
    });

    await prueba('buscador global, filtros de inscripciones y movimientos', async (p) => {
        await cargarEjemplo(p);
        await p.locator('body').press('/');
        assert.equal(await p.evaluate(() => document.activeElement?.closest('.buscador-global') !== null), true);
        await p.keyboard.type('Frontera');
        await p.keyboard.press('Enter');
        await cuenta(p.locator('.tabla-aves .fila'), 6);
        await p.locator('.pestana', { hasText: 'Pollos' }).click();
        await cuenta(p.locator('.tabla-aves .fila'), 0);
        await p.getByRole('button', { name: 'Quitar filtros' }).click();
        await cuenta(p.locator('.tabla-aves .fila'), 45);
        await p.locator('.pestana', { hasText: 'Pollos' }).click();
        await cuenta(p.locator('.tabla-aves .fila'), 8);
        await p.locator('.pestana', { hasText: 'Todas' }).click();
        await p.getByLabel('Buscar aves por cuerda, ciudad, color o número de jaula').fill('j31');
        await cuenta(p.locator('.tabla-aves .fila'), 1);
        await ir(p, 'movimientos');
        await contiene(p.locator('.vista-movimientos .filtro', { hasText: 'Inscripciones' }), '45');
        await p.locator('.vista-movimientos .filtro', { hasText: 'Datos' }).click();
        await hasta(async () => (await p.locator('.vista-movimientos .mov').count()) === 1, 'solo el movimiento de datos');
    });

    await prueba('movimiento reducido: las animaciones se apagan', async (p) => {
        const duracion = await p.locator('.vista').evaluate((e) => parseFloat(getComputedStyle(e).animationDuration));
        assert.ok(duracion < 0.001, `duración de animación ${duracion}s`);
    }, { reducedMotion: 'reduce' });

    await prueba('cartelera real anónima: importar 118 aves, dos acuerdos y 59 peleas como el evento', async (p) => {
        const fuente = path.join(RAIZ, 'tests', 'fixtures', 'cartelera-real-anonima.csv');
        const elegirCSV = async (archivo) => {
            const [selector] = await Promise.all([p.waitForEvent('filechooser'), p.getByRole('button', { name: 'Importar CSV' }).click()]);
            await selector.setFiles(archivo);
        };
        await ir(p, 'inscripciones');

        // 1) Un archivo con errores no importa nada y dice qué fila corregir
        const lineas = fs.readFileSync(fuente, 'utf8').trim().split(/\r?\n/);
        const columna = (linea, i, valor) => linea.split(',').map((c, j) => (j === i ? valor : c)).join(',');
        const malas = [...lineas];
        malas[3] = columna(malas[3], 5, '3-10.5');                    // fila 4: décimas de onza
        malas[5] = columna(malas[5], 6, lineas[1].split(',')[6]);    // fila 6: la jaula de la fila 2
        const archivoMalo = path.join(tmp, 'aves-con-errores.csv');
        fs.writeFileSync(archivoMalo, malas.join('\n'));
        await elegirCSV(archivoMalo);
        await contiene(dialogo(p), 'No se importó ninguna ave');
        assert.ok(await dialogo(p).locator('.errores-importacion li').count() >= 2);
        await contiene(dialogo(p).locator('.errores-importacion'), 'Fila 4');
        await contiene(dialogo(p).locator('.errores-importacion'), 'décimas de onza');
        await dialogo(p).getByRole('button', { name: 'Entendido' }).click();
        assert.equal(await p.locator('.tabla-aves .fila').count(), 0, 'no entró ninguna ave');

        // 2) El archivo bueno entra completo
        await elegirCSV(fuente);
        await contiene(aviso(p), '118 aves importadas (35 cuerdas nuevas). La cartelera pasa de 0 a 57 peleas.');
        await ir(p, 'resumen');
        await hasta(async () => (await texto(p.locator('.kpi-lider .kpi-numero'))) === '57', 'peleas 57');
        await hasta(async () => (await texto(p.locator('.kpi:nth-child(2) .kpi-numero'))) === '118', 'aves 118');
        await hasta(async () => (await texto(p.locator('.kpi[data-estado="aviso"] .kpi-numero'))) === '4', 'sin rival 4');

        // 3) Acuerdo con reacomodo: el pollo de 2 lb 14 oz se cruza a 2 oz con un ave que ya peleaba
        await ir(p, 'emparejamientos');
        await cuenta(p.locator('.pelea'), 57);
        await cuenta(p.locator('.sr'), 4);
        const tarjeta = (cuerda) => p.locator('.sr').filter({ has: p.locator('.sr-nombre', { hasText: new RegExp(`^${cuerda}$`) }) });
        await tarjeta('Cuerda 18').getByRole('button', { name: /Cruzar por acuerdo/ }).click();
        await contiene(dialogo(p), 'Ya pelea · se reacomodan 5 peleas');
        await dialogo(p).locator('textarea').fill('Concertado por los representantes');
        await dialogo(p).getByRole('button', { name: 'Cruzar por acuerdo' }).click();
        await contiene(aviso(p), 'La cartelera suma una pelea');
        await cuenta(p.locator('.pelea'), 58);
        await cuenta(p.locator('.sr'), 2);
        assert.equal(await p.locator('.sr').getByRole('button', { name: /Cruzar por acuerdo/ }).count(), 0, 'pollo y gallo no se cruzan por defecto');

        // 4) Pollo con gallo, solo si el evento lo activa
        await ir(p, 'ajustes');
        await p.getByRole('switch', { name: /Cruzar pollo con gallo por acuerdo/ }).check();
        await contiene(aviso(p), 'Se permite cruzar pollo con gallo por acuerdo.');
        await ir(p, 'emparejamientos');
        await tarjeta('Cuerda 26').getByRole('button', { name: /Cruzar por acuerdo/ }).click();
        await contiene(dialogo(p), 'Pollo · También sin rival');
        await dialogo(p).getByRole('button', { name: 'Cruzar por acuerdo' }).click();
        await cuenta(p.locator('.pelea'), 59);
        await cuenta(p.locator('.sr'), 0);
        assert.equal(await p.locator('.pelea-tipo', { hasText: '/' }).count(), 1, 'una pelea pollo / gallo');
        assert.equal(await p.locator('.pelea .pastilla', { hasText: 'Acuerdo' }).count(), 2);

        // 5) Cierre, boleo y la hoja impresa
        await p.getByRole('button', { name: 'Cerrar inscripción y casar' }).click();
        await contiene(dialogo(p), '59 peleas casadas');
        await dialogo(p).getByRole('button', { name: 'Cerrar y casar' }).click();
        await contiene(p.locator('.banner'), 'Cartelera oficial');
        await p.getByRole('button', { name: 'Boleo' }).click();
        await contiene(p.locator('.panel-meta').first(), 'turnos por boleo');
        const enPantalla = await carteleraEnPantalla(p);
        await ir(p, 'reportes');
        const enHoja = await carteleraEnHoja(p);
        assert.equal(enHoja.length, 59);
        assert.deepEqual(enHoja.map((x) => [x.orden, x.a.cuerda, x.b.cuerda]), enPantalla.map((x) => [x.orden, x.a.cuerda, x.b.cuerda]));
        await contiene(p.locator('.hoja-datos'), 'también pollo con gallo');
        assert.equal(await p.locator('.hoja-tabla').first().locator('td', { hasText: /^(Pollo \/ Gallo|Gallo \/ Pollo)$/ }).count(), 1);
        assert.equal(await p.locator('.hoja-tabla').first().locator('td', { hasText: '(acuerdo)' }).count(), 2);
        assert.equal(await p.locator('.hoja-subtitulo', { hasText: 'Aves sin rival' }).count(), 0);

        // 6) El historial deja constancia de la importación
        await ir(p, 'movimientos');
        await contiene(p.locator('.vista-movimientos'), 'Aves importadas');
        await contiene(p.locator('.vista-movimientos'), '118 aves de 35 cuerdas desde cartelera-real-anonima.csv');
    });

    await prueba('cuerdas aliadas: sugerencias por nombre, grupo a mano y efecto en la cartelera', async (p) => {
        await ir(p, 'inscripciones');
        await inscribir(p, { cuerda: 'PALO BLANCO', frente: 1, ciudad: 'Cúcuta', color: 'Giro', libras: 3, onzas: 4, jaula: 1, tipo: 'Gallo' });
        await inscribir(p, { cuerda: 'NIÑO PALO BLANCO', frente: 1, ciudad: 'Medellín', color: 'Negro', libras: 3, onzas: 4, jaula: 2 });
        await inscribir(p, { cuerda: 'Los Cedros', frente: 1, ciudad: 'Ocaña', color: 'Pinto', libras: 3, onzas: 9, jaula: 3 });
        await ir(p, 'ajustes');
        const regla = p.locator('.regla-aliadas');
        await contiene(regla.locator('.aliadas-sugerencias'), 'NIÑO PALO BLANCO y PALO BLANCO');
        await regla.getByRole('button', { name: 'Agregar el grupo NIÑO PALO BLANCO y PALO BLANCO' }).click();
        await contiene(aviso(p), 'Cuerdas aliadas: NIÑO PALO BLANCO y PALO BLANCO. La cartelera pasa de 1 a 0 peleas.');
        await cuenta(regla.locator('.aliada:not(.sugerida)'), 1);
        await cuenta(regla.locator('.aliada.sugerida'), 0);
        await ir(p, 'emparejamientos');
        await cuenta(p.locator('.pelea'), 0);
        await contiene(p.locator('.sr').first(), 'cuerdas aliadas');
        await ir(p, 'reportes');
        await contiene(p.locator('.hoja-datos'), 'NIÑO PALO BLANCO + PALO BLANCO');
        // quitar el grupo devuelve la pelea
        await ir(p, 'ajustes');
        await regla.getByRole('button', { name: 'Quitar el grupo NIÑO PALO BLANCO y PALO BLANCO' }).click();
        await contiene(aviso(p), 'La cartelera pasa de 0 a 1 pelea.');
        // grupo a mano: se eligen las cuerdas en el diálogo
        await regla.getByRole('button', { name: 'Agregar grupo' }).click();
        await dialogo(p).getByRole('button', { name: 'Agregar grupo' }).click();
        await contiene(dialogo(p).locator('[role="alert"]'), 'Elige al menos dos cuerdas.');
        await dialogo(p).getByLabel('Los Cedros').check();
        await dialogo(p).getByLabel('PALO BLANCO', { exact: true }).check();
        await dialogo(p).getByRole('button', { name: 'Agregar grupo' }).click();
        await contiene(aviso(p), 'Cuerdas aliadas: Los Cedros y PALO BLANCO.');
        await contiene(regla.locator('.aliadas').first(), 'Los Cedros y PALO BLANCO');
        await ir(p, 'movimientos');
        await contiene(p.locator('.vista-movimientos'), 'cuerdas aliadas (Los Cedros y PALO BLANCO)');
    });

    await prueba('teléfono (390 px): sin desbordes, menú lateral y formulario en diálogo', async (p) => {
        await cargarEjemplo(p);
        for (const ruta of ['resumen', 'inscripciones', 'emparejamientos', 'movimientos', 'reportes', 'ajustes']) {
            await ir(p, ruta);
            await dormir(250);
            const sobra = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
            assert.ok(sobra <= 0, `desborde horizontal de ${sobra}px en ${ruta}`);
        }
        // cerrado, el menú no se ve ni se puede enfocar con Tab; abierto, sí
        assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('.lateral')).visibility), 'hidden', 'menú cerrado debe estar oculto');
        assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('.velo')).visibility), 'hidden', 'telón cerrado debe estar oculto');
        await p.locator('.topbar .boton-menu').click();
        await hasta(async () => (await p.locator('.app.menu-abierto').count()) === 1, 'el menú se abre');
        assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('.lateral')).visibility), 'visible', 'menú abierto debe verse');
        await p.locator('.lateral').getByRole('link', { name: 'Inscripciones' }).click();
        await hasta(async () => (await p.locator('.app.menu-abierto').count()) === 0, 'el menú se cierra al navegar');
        await p.getByRole('button', { name: 'Inscribir ave' }).first().click();
        await dialogo(p).waitFor();
        await dialogo(p).locator('[name="cuerda"]').fill('Móvil');
        await dialogo(p).locator('[name="frente"]').fill('1');
        await dialogo(p).locator('[name="ciudad"]').fill('Cúcuta');
        await dialogo(p).locator('[name="color"]').fill('Giro');
        await dialogo(p).locator('[name="libras"]').fill('4');
        await dialogo(p).locator('[name="onzas"]').fill('3');
        await dialogo(p).getByRole('button', { name: 'Inscribir ave' }).click();
        await hasta(async () => (await dialogo(p).count()) === 0, 'el diálogo se cierra al inscribir');
        await contiene(p.locator('.tabla-aves'), 'Móvil');
    }, { viewport: { width: 390, height: 844 } });

    // ---------------------------------------------------------------------------------------- cierre

    await navegador.close();
    s.close();
    const fallas = resultados.filter((r) => !r.ok);
    console.log(`\n${resultados.length - fallas.length} de ${resultados.length} pruebas pasaron.`);
    if (errores.length) console.log(`Errores o avisos en la consola (${errores.length}):\n  ${errores.slice(0, 10).join('\n  ')}`);
    else console.log('Consola sin errores ni avisos.');
    if (fallas.length) console.log(`Capturas de las fallas en ${tmp}`);
    process.exit(fallas.length || errores.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
