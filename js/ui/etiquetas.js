/** Textos y símbolos que comparten varias pantallas. */

export const TIPOS_MOV = {
    inscripcion: { etiqueta: 'Inscripciones', icono: 'mas' },
    edicion: { etiqueta: 'Ediciones', icono: 'editar' },
    eliminacion: { etiqueta: 'Eliminaciones', icono: 'papelera' },
    estado: { etiqueta: 'Aptitud', icono: 'no_apta' },
    acuerdo: { etiqueta: 'Acuerdos', icono: 'acuerdo' },
    orden: { etiqueta: 'Orden', icono: 'boleo' },
    fase: { etiqueta: 'Fases', icono: 'candado' },
    evento: { etiqueta: 'Evento', icono: 'evento' },
    impresion: { etiqueta: 'Impresiones', icono: 'imprimir' },
    datos: { etiqueta: 'Datos', icono: 'datos' },
};

export const MOTIVOS_SIN_RIVAL = {
    unica: 'Única de su tipo',
    'misma-cuerda': 'Misma cuerda',
    peso: 'Por peso',
    impar: 'Quedó impar',
};

/** Reglas del casado con su origen, para mostrarlas sin mezclar lo que dice el Acuerdo con lo que decide el club. */
export const REGLAS = [
    {
        titulo: 'Peso parecido',
        texto: 'Dos aves pueden pelear si su peso difiere hasta 1 onza. El casado busca primero las parejas de igual peso, como pide el Acuerdo, y después las de 1 oz.',
        origen: 'acuerdo',
    },
    {
        titulo: 'Concertación por acuerdo',
        texto: 'Con más de 1 onza el representante debe aceptar. El panel permite cruzar hasta 2 onzas: el Acuerdo lista esa categoría pero no fija un tope, así que ese límite es de este panel. Si el rival elegido ya tiene pelea, el panel reacomoda la cartelera; solo acepta el cruce si suma peleas.',
        origen: 'acuerdo',
    },
    {
        titulo: 'Mismo tipo',
        texto: 'Gallo con gallo y pollo con pollo. Por acuerdo se puede cruzar pollo con gallo solo si el evento lo activa (abajo).',
        origen: 'club',
    },
    {
        titulo: 'Cuerdas distintas',
        texto: 'Una cuerda no cruza sus propias aves entre sí, ni con sus cuerdas aliadas si el evento las define (abajo).',
        origen: 'club',
    },
    {
        titulo: 'Cuatro aves por frente',
        texto: 'Cada frente de una cuerda admite como máximo 4 aves.',
        origen: 'club',
    },
    {
        titulo: 'Una jaula por ave',
        texto: 'El número de jaula no se repite entre aves.',
        origen: 'club',
    },
    {
        titulo: 'Orden por defecto',
        texto: 'Las peleas se numeran de la más liviana a la más pesada.',
        origen: 'club',
    },
    {
        titulo: 'Sorteo de turnos (boleo)',
        texto: 'Los jueces sortean los turnos una vez casados. Aquí solo se puede sortear después de cerrar la inscripción.',
        origen: 'acuerdo',
    },
];

export const ORIGEN = {
    acuerdo: { etiqueta: 'Acuerdo 009 de 2005', ayuda: 'Está en el Acuerdo 009 de 2005 del Consejo Nacional de Juegos de Suerte y Azar.' },
    club: { etiqueta: 'Regla del club', ayuda: 'Convención del club o del derby: confirmarla con el club antes de usarla en un evento.' },
};
