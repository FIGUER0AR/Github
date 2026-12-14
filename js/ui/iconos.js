const NS = 'http://www.w3.org/2000/svg';

/*
 * Íconos propios de trazo (16 px, trazo 1.5, extremos redondeados) dibujados en una rejilla de 24.
 * Cada entrada es una lista: un texto es un trazo (atributo d) y un arreglo [cx, cy, r] es un punto relleno.
 */
const ICONOS = {
    resumen: ['M4 4h6.5v7H4z', 'M13.5 4H20v4.5h-6.5z', 'M13.5 12H20v8h-6.5z', 'M4 14.5h6.5V20H4z'],
    inscripciones: ['M9.5 6.5H20', 'M9.5 12H20', 'M9.5 17.5H20', [4.75, 6.5, 1], [4.75, 12, 1], [4.75, 17.5, 1]],
    emparejamientos: ['M4 8h13.5', 'M14 4.5 17.5 8 14 11.5', 'M20 16H6.5', 'M10 12.5 6.5 16 10 19.5'],
    movimientos: ['M3 12h4l3-8 4 16 3-8h4'],
    reportes: ['M7 3.5h7l4.5 4.5v12.5H7z', 'M14 3.5V8h4.5', 'M10 13h5.5', 'M10 16.5h5.5'],
    ajustes: ['M4 7h8', 'M17 7h3', 'M4 17h3', 'M12 17h8', 'M14.5 4.75a2.25 2.25 0 1 0 0 4.5 2.25 2.25 0 0 0 0-4.5z', 'M9.5 14.75a2.25 2.25 0 1 0 0 4.5 2.25 2.25 0 0 0 0-4.5z'],
    mas: ['M12 5v14', 'M5 12h14'],
    buscar: ['M11 4.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13z', 'M16 16l4.5 4.5'],
    cerrar: ['M6 6l12 12', 'M18 6 6 18'],
    ok: ['M5 12.5l4.5 4.5L19 7.5'],
    derecha: ['M9 6l6 6-6 6'],
    abajo: ['M6 9l6 6 6-6'],
    mas_opciones: [[5.5, 12, 1.3], [12, 12, 1.3], [18.5, 12, 1.3]],
    aviso: ['M12 4 3 19.5h18z', 'M12 10v4', [12, 16.75, 0.9]],
    info: ['M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z', 'M12 11v5', [12, 8.1, 0.9]],
    editar: ['M4 20l1-4.2L16 4.8l3.2 3.2L8.2 19z', 'M14 6.8l3.2 3.2'],
    papelera: ['M5 7h14', 'M10 7V4.5h4V7', 'M7 7l1 13h8l1-13', 'M10 11v6', 'M14 11v6'],
    no_apta: ['M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z', 'M6.4 6.4l11.2 11.2'],
    deshacer: ['M9 14 4 9l5-5', 'M4 9h10a6 6 0 0 1 0 12h-3'],
    descargar: ['M12 4v11', 'M7.5 11 12 15.5 16.5 11', 'M5 20h14'],
    subir: ['M12 16V5', 'M7.5 9 12 4.5 16.5 9', 'M5 20h14'],
    imprimir: ['M7 9V4h10v5', 'M7 17H5v-7h14v7h-2', 'M7 14h10v6H7z'],
    boleo: ['M4 7h3.5c4 0 5 10 9 10H20', 'M4 17h3.5c1.4 0 2.4-1.2 3.2-2.6', 'M13.3 9.6C14 8.2 15 7 16.5 7H20', 'M17.5 4 20 7l-2.5 3', 'M17.5 14 20 17l-2.5 3'],
    candado: ['M6 11h12v9H6z', 'M8.5 11V8a3.5 3.5 0 0 1 7 0v3'],
    candado_abierto: ['M6 11h12v9H6z', 'M8.5 11V8a3.5 3.5 0 0 1 6.8-1.2'],
    reloj: ['M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z', 'M12 8v4.5l3 1.5'],
    menu: ['M4 7h16', 'M4 12h16', 'M4 17h16'],
    acuerdo: ['M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1', 'M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1'],
    datos: ['M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3z', 'M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6', 'M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3'],
    evento: ['M5 21V4', 'M5 4h11l-2 4 2 4H5'],
    ave: ['M5 19.5c0-5 3.5-8.5 8.5-8.5H15', 'M15 11V7.5a2.5 2.5 0 0 1 5 0V9l1.5 1-1.5 1v1c0 4-3 7.5-7.5 7.5H5z'],
    cruce: ['M7 5v14', 'M17 5v14', 'M7 12h10'],
};

/** Devuelve un <svg> con el ícono. Es decorativo (aria-hidden) salvo que se le dé una etiqueta. */
export function icono(nombre, { tam = 16, clase = '', etiqueta = '' } = {}) {
    const formas = ICONOS[nombre];
    if (!formas) throw new Error(`Ícono desconocido: ${nombre}`);
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', tam);
    svg.setAttribute('height', tam);
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.5');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('class', `icono ${clase}`.trim());
    if (etiqueta) {
        svg.setAttribute('role', 'img');
        svg.setAttribute('aria-label', etiqueta);
    } else {
        svg.setAttribute('aria-hidden', 'true');
        svg.setAttribute('focusable', 'false');
    }
    for (const forma of formas) {
        if (Array.isArray(forma)) {
            const c = document.createElementNS(NS, 'circle');
            c.setAttribute('cx', forma[0]);
            c.setAttribute('cy', forma[1]);
            c.setAttribute('r', forma[2]);
            c.setAttribute('fill', 'currentColor');
            c.setAttribute('stroke', 'none');
            svg.appendChild(c);
        } else {
            const p = document.createElementNS(NS, 'path');
            p.setAttribute('d', forma);
            svg.appendChild(p);
        }
    }
    return svg;
}

/**
 * Marca de la casa: una cresta de tres lóbulos (la cresta del gallo) sobre la base del escudo.
 * Se dibuja en una rejilla de 32 y toma el acento y el texto de la paleta.
 */
export function marca({ tam = 30 } = {}) {
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 32 32');
    svg.setAttribute('width', tam);
    svg.setAttribute('height', tam);
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('class', 'marca-svg');
    const forma = (tag, attrs) => {
        const el = document.createElementNS(NS, tag);
        for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
        svg.appendChild(el);
    };
    // cresta: tres lóbulos que crecen hacia el pico
    forma('circle', { cx: 8, cy: 12, r: 4.4, fill: 'var(--accent)' });
    forma('circle', { cx: 16, cy: 8.6, r: 5.4, fill: 'var(--accent)' });
    forma('circle', { cx: 24, cy: 12, r: 4.4, fill: 'var(--accent)' });
    // cuerpo: el escudo que sostiene la cresta
    forma('path', { d: 'M3.5 14.5h25v5.2c0 4.6-4.9 8.1-12.5 9.8C8.4 27.8 3.5 24.3 3.5 19.7z', fill: 'var(--text)' });
    // el 3 que se lee dentro del escudo
    forma('path', { d: 'M11.6 18.4h5.2l-2.6 2.5c1.6 0 2.6 1 2.6 2.4 0 1.6-1.3 2.6-3.1 2.6-1.1 0-2-.3-2.8-1', fill: 'none', stroke: 'var(--ground)', 'stroke-width': '1.9', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
    return svg;
}
