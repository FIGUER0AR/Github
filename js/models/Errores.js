/**
 * Errores del dominio. Llevan el campo afectado (para marcarlo en el formulario)
 * y un código estable (para que la interfaz y las pruebas no dependan del texto).
 */
export class ErrorDeCampo extends Error {
    constructor(mensaje, campo = null, codigo = 'campo') {
        super(mensaje);
        this.name = 'ErrorDeCampo';
        this.campo = campo;
        this.codigo = codigo;
    }
}

/** Una regla de negocio no se cumple (jaula repetida, frente lleno, inscripción cerrada...). */
export class ErrorDeRegla extends ErrorDeCampo {
    constructor(mensaje, campo = null, codigo = 'regla') {
        super(mensaje, campo, codigo);
        this.name = 'ErrorDeRegla';
    }
}
