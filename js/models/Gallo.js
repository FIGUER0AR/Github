export class Gallo {
    constructor({ cuerda, frente, ciudad, color, libras, onzas, jaula, tipo }) {
        if (
            !cuerda || isNaN(frente) || !ciudad ||
            !color || isNaN(libras) || isNaN(onzas) || isNaN(jaula)
        ) {
            throw new Error('Datos inválidos para registrar un Gallo o Pollo.');
        }

        this.cuerda = cuerda;
        this.frente = frente;
        this.ciudad = ciudad;
        this.color = color;
        this.pesoTotalOnzas = (libras * 16) + onzas;
        this.jaula = jaula;
        this.tipo = tipo;
        this.orden = null;  // Se asigna durante el casado automático
    }

    getPesoFormateado() {
        return `${Math.floor(this.pesoTotalOnzas / 16)} lb ${this.pesoTotalOnzas % 16} oz`;
    }
}