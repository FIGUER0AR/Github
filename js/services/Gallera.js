import { Gallo } from '../models/Gallo.js';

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

    casadoAutomatico() {
        const disponibles = [...this.registros];
        disponibles.sort((a, b) => a.pesoTotalOnzas - b.pesoTotalOnzas);

        const emparejamientos = [];
        const sinRival = [];
        let numeroPelea = 1;

        while (disponibles.length > 1) {
            const g1 = disponibles.shift();
            let encontrado = false;

            for (let i = 0; i < disponibles.length; i++) {
                const g2 = disponibles[i];

                if (
                    g1.tipo === g2.tipo &&
                    g1.cuerda !== g2.cuerda &&
                    Math.abs(g1.pesoTotalOnzas - g2.pesoTotalOnzas) <= 1
                ) {
                    g1.orden = numeroPelea;
                    g2.orden = numeroPelea;

                    emparejamientos.push([g1, g2]);
                    disponibles.splice(i, 1); // Retirar g2
                    numeroPelea++;
                    encontrado = true;
                    break;
                }
            }

            if (!encontrado) {
                sinRival.push(g1);
            }
        }

        if (disponibles.length === 1) {
            sinRival.push(disponibles.shift());
        }

        return { emparejamientos, sinRival };
    }
}