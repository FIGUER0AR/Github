import { generador } from '../utils/Aleatorio.js';

/**
 * Aves de ejemplo para practicar (datos inventados, no son de ningún evento ni club real).
 * Respeta las reglas: jaulas únicas y como máximo 4 aves por frente de cada cuerda.
 * Con la misma semilla siempre salen las mismas aves.
 */
const CUERDAS = [
    ['Los Cedros', 'Villa del Rosario'],
    ['La Parada', 'Villa del Rosario'],
    ['Pamplonita', 'Los Patios'],
    ['San Mateo', 'Cúcuta'],
    ['El Zulia', 'El Zulia'],
    ['Tienditas', 'Cúcuta'],
    ['Las Margaritas', 'San Cayetano'],
    ['Frontera', 'San Antonio del Táchira'],
];
const CIUDADES_VISITANTES = ['Pamplona', 'Ocaña', 'Ureña', 'Cúcuta'];
const COLORES = ['Giro', 'Colorado', 'Canelo', 'Pinto', 'Negro', 'Blanco', 'Cenizo', 'Jabao', 'Pava'];

const limitar = (v, min, max) => Math.min(max, Math.max(min, v));

export function crearAvesDeEjemplo({ semilla = 4 } = {}) {
    const azar = generador(semilla);
    const entre = (a, b) => a + Math.floor(azar() * (b - a + 1));
    const elegir = (lista) => lista[entre(0, lista.length - 1)];
    // Suma de tres uniformes: una campana suficiente para pesos de ejemplo.
    const normal = (media, desviacion) => media + desviacion * (azar() + azar() + azar() - 1.5) * 2;

    const aves = [];
    let jaula = 0;
    for (const [cuerda, ciudad] of CUERDAS) {
        for (let frente = 1; frente <= 2; frente++) {
            const cantidad = frente === 1 ? entre(3, 4) : entre(1, 3);
            for (let k = 0; k < cantidad; k++) {
                const esPollo = azar() < 0.3;
                const onzasTotales = esPollo
                    ? Math.round(limitar(normal(58, 3), 50, 66))   // pollos: de 3 lb 2 oz a 4 lb 2 oz
                    : Math.round(limitar(normal(72, 4), 62, 84));  // gallos: de 3 lb 14 oz a 5 lb 4 oz
                jaula += 1;
                aves.push({
                    cuerda,
                    frente,
                    ciudad: azar() < 0.85 ? ciudad : elegir(CIUDADES_VISITANTES),
                    color: elegir(COLORES),
                    libras: Math.floor(onzasTotales / 16),
                    onzas: onzasTotales % 16,
                    jaula,
                    tipo: esPollo ? 'Pollo' : 'Gallo',
                });
            }
        }
    }

    return {
        aves,
        evento: { nombre: 'Derby de práctica', lugar: 'Villa del Rosario, Norte de Santander' },
    };
}
