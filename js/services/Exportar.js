import { formatearPeso } from '../utils/Formatter.js';

/**
 * CSV compatible con Excel (BOM, comillas, CRLF). Los textos que empiezan por = + - @ se
 * neutralizan con un apóstrofo para que una hoja de cálculo no los ejecute como fórmula.
 */
function celda(valor) {
    let texto = valor == null ? '' : String(valor);
    if (typeof valor === 'string' && /^[=+\-@\t\r]/.test(texto)) texto = `'${texto}`;
    return /[",\r\n]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
}

export function aCSV(columnas, filas) {
    const lineas = [
        columnas.map(c => celda(c.titulo)).join(','),
        ...filas.map(fila => columnas.map(c => celda(c.valor(fila))).join(',')),
    ];
    return `﻿${lineas.join('\r\n')}\r\n`;
}

export function csvAves(registros, casado) {
    const enPelea = new Map();
    casado.peleas.forEach(p => { enPelea.set(p.a, p.orden); enPelea.set(p.b, p.orden); });
    const columnas = [
        { titulo: 'Jaula', valor: g => g.jaula },
        { titulo: 'Cuerda', valor: g => g.cuerda },
        { titulo: 'Frente', valor: g => g.frente },
        { titulo: 'Ciudad', valor: g => g.ciudad },
        { titulo: 'Color', valor: g => g.color },
        { titulo: 'Tipo', valor: g => g.tipo },
        { titulo: 'Placa', valor: g => g.placa },
        { titulo: 'Anillo', valor: g => g.anillo },
        { titulo: 'Marca', valor: g => g.marca },
        { titulo: 'Libras', valor: g => g.libras },
        { titulo: 'Onzas', valor: g => g.onzas },
        { titulo: 'Peso total (oz)', valor: g => g.pesoTotalOnzas },
        { titulo: 'Estado', valor: g => (g.apta ? 'Apta' : 'No apta') },
        { titulo: 'Motivo', valor: g => g.motivo },
        { titulo: 'Pelea', valor: g => enPelea.get(g) ?? '' },
    ];
    return aCSV(columnas, [...registros].sort((a, b) => a.jaula - b.jaula));
}

export function csvCartelera(casado) {
    const columnas = [
        { titulo: 'Pelea', valor: p => p.orden },
        { titulo: 'Tipo', valor: p => (p.a.tipo === p.b.tipo ? p.a.tipo : `${p.a.tipo} / ${p.b.tipo}`) },
        { titulo: 'Cuerda 1', valor: p => p.a.cuerda },
        { titulo: 'Frente 1', valor: p => p.a.frente },
        { titulo: 'Jaula 1', valor: p => p.a.jaula },
        { titulo: 'Peso 1', valor: p => formatearPeso(p.a.pesoTotalOnzas) },
        { titulo: 'Placa 1', valor: p => p.a.placa },
        { titulo: 'Cuerda 2', valor: p => p.b.cuerda },
        { titulo: 'Frente 2', valor: p => p.b.frente },
        { titulo: 'Jaula 2', valor: p => p.b.jaula },
        { titulo: 'Peso 2', valor: p => formatearPeso(p.b.pesoTotalOnzas) },
        { titulo: 'Placa 2', valor: p => p.b.placa },
        { titulo: 'Diferencia (oz)', valor: p => p.diferencia },
        { titulo: 'Por acuerdo', valor: p => (p.porAcuerdo ? 'Sí' : 'No') },
    ];
    return aCSV(columnas, casado.peleas);
}
