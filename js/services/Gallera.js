import { Gallo } from '../models/Gallo.js';
import { emparejamientoMaximo } from '../utils/Emparejamiento.js';

const TOLERANCIA_ONZAS = 1; // diferencia máxima de peso entre dos rivales

// Dos aves pueden pelear si son del mismo tipo, de cuerdas distintas y de peso parecido.
function sePuedenCasar(a, b) {
    return a.tipo === b.tipo &&
        a.cuerda !== b.cuerda &&
        Math.abs(a.pesoTotalOnzas - b.pesoTotalOnzas) <= TOLERANCIA_ONZAS;
}

export class Gallera {
    constructor() {
        if (Gallera.instance) {
            return Gallera.instance; // Singleton
        }
        this.registros = [];
        Gallera.instance = this;
    }

    registrarGallo(datos) {
        const gallo = new Gallo(datos);
        this.registros.push(gallo);
        return gallo;
    }

    obtenerListado() {
        return this.registros;
    }

    /**
     * Casa el mayor número posible de peleas. Se numeran de la más liviana a la más
     * pesada; las aves que no consiguen rival se devuelven en `sinRival`.
     */
    casadoAutomatico() {
        this.registros.forEach(g => { g.orden = null; });

        // De menor a mayor peso (a igual peso se respeta el orden de registro).
        const aves = [...this.registros].sort((a, b) => a.pesoTotalOnzas - b.pesoTotalOnzas);

        // vecinos[i] = índices de las aves con las que aves[i] puede pelear.
        const vecinos = aves.map(() => []);
        for (let i = 0; i < aves.length; i++) {
            for (let j = i + 1; j < aves.length; j++) {
                // Ordenadas por peso: si ésta ya pesa demasiado, las siguientes también.
                if (aves[j].pesoTotalOnzas - aves[i].pesoTotalOnzas > TOLERANCIA_ONZAS) break;

                if (sePuedenCasar(aves[i], aves[j])) {
                    vecinos[i].push(j);
                    vecinos[j].push(i);
                }
            }
        }

        const pareja = emparejamientoMaximo(vecinos);

        const emparejamientos = [];
        const sinRival = [];

        aves.forEach((g1, i) => {
            const j = pareja[i];

            if (j === -1) {
                sinRival.push(g1);
            } else if (i < j) {
                const g2 = aves[j];
                const numeroPelea = emparejamientos.length + 1;

                g1.orden = numeroPelea;
                g2.orden = numeroPelea;

                emparejamientos.push([g1, g2]);
            }
        });

        return { emparejamientos, sinRival };
    }
}
