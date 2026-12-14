/**
 * Bitácora de movimientos: cada cosa que cambia en el panel deja una entrada
 * (inscripciones, ediciones, eliminaciones, aves no aptas, cruces por acuerdo, boleo,
 * cierre de inscripción, impresiones, cambios del evento y carga de datos).
 */
export const TIPOS_MOVIMIENTO = [
    'inscripcion', 'edicion', 'eliminacion', 'estado', 'acuerdo', 'orden', 'fase', 'evento', 'impresion', 'datos',
];

export class Movimientos {
    constructor(limite = 500) {
        this.limite = limite;
        this.items = [];      // el más reciente primero
        this.contador = 0;
    }

    registrar(entrada, ts = Date.now()) {
        this.contador += 1;
        const movimiento = { id: `m${ts.toString(36)}${this.contador.toString(36)}`, ts, ...entrada };
        this.items.unshift(movimiento);
        if (this.items.length > this.limite) this.items.length = this.limite;
        return movimiento;
    }

    /** Filtra por tipo(s) y por texto (título, detalle, cuerda y número de jaula). */
    listar({ tipos = null, texto = '' } = {}) {
        const buscado = texto.trim().toLowerCase();
        return this.items.filter(m => {
            if (tipos && tipos.length && !tipos.includes(m.tipo)) return false;
            if (!buscado) return true;
            const pajar = [m.titulo, m.detalle, m.ave?.cuerda, m.ave && `jaula ${m.ave.jaula}`, m.rival?.cuerda]
                .filter(Boolean).join(' ').toLowerCase();
            return pajar.includes(buscado);
        });
    }

    contarPorTipo() {
        const cuenta = {};
        for (const m of this.items) cuenta[m.tipo] = (cuenta[m.tipo] ?? 0) + 1;
        return cuenta;
    }

    vaciar() {
        this.items = [];
    }

    toJSON() {
        return this.items;
    }

    cargar(lista) {
        this.items = (Array.isArray(lista) ? lista : [])
            .filter(m => m && typeof m === 'object' && typeof m.id === 'string' && Number.isFinite(m.ts) && typeof m.titulo === 'string')
            .slice(0, this.limite);
        this.contador = this.items.length;
    }
}
