import { Gallera } from './services/Gallera.js';
import { crearAvisos } from './ui/toast.js';
import { crearRouter } from './ui/router.js';
import { crearShell, TITULOS } from './ui/shell.js';
import { crearResumen } from './ui/views/resumen.js';
import { crearInscripciones } from './ui/views/inscripciones.js';
import { crearEmparejamientos } from './ui/views/emparejamientos.js';
import { crearMovimientos } from './ui/views/movimientos.js';
import { crearReportes } from './ui/views/reportes.js';
import { crearAjustes } from './ui/views/ajustes.js';

/** localStorage puede no estar disponible (modo privado, permisos): en ese caso el panel trabaja solo en memoria. */
function abrirAlmacen() {
    try {
        const almacen = window.localStorage;
        almacen.setItem('3f.prueba', '1');
        almacen.removeItem('3f.prueba');
        return almacen;
    } catch {
        return null;
    }
}

const g = new Gallera();
const almacen = abrirAlmacen();
const avisos = crearAvisos();
const { aviso } = almacen ? g.conectarAlmacenamiento(almacen) : { aviso: null };

// Estado de la interfaz que se conserva al cambiar de pantalla (filtros, pestañas, orden).
const ui = {
    inscripciones: { pestana: 'todas', texto: '', cuerda: '', orden: 'jaula', limite: 100 },
    movimientos: { tipos: [], texto: '', limite: 60 },
};
const ctx = { g, avisos, ui, router: null };

const rutas = {
    resumen: (o) => crearResumen({ ...ctx, ...o }),
    inscripciones: (o) => crearInscripciones({ ...ctx, ...o }),
    emparejamientos: (o) => crearEmparejamientos({ ...ctx, ...o }),
    movimientos: (o) => crearMovimientos({ ...ctx, ...o }),
    reportes: (o) => crearReportes({ ...ctx, ...o }),
    ajustes: (o) => crearAjustes({ ...ctx, ...o }),
};

const shell = crearShell({ g, router: { ir: (...a) => ctx.router.ir(...a) }, guardado: Boolean(almacen) });
document.getElementById('raiz').replaceWith(shell.el);

let primeraVez = true;
ctx.router = crearRouter({
    rutas,
    contenedor: shell.contenedor,
    alCambiar: ({ ruta }) => {
        shell.marcarRuta(ruta, TITULOS[ruta]);
        if (!primeraVez) shell.contenedor.focus({ preventScroll: true });
        primeraVez = false;
    },
});

g.suscribir((cambio) => {
    if (cambio.tipo === 'aviso') {
        avisos.error(cambio.mensaje);
        return;
    }
    shell.actualizar();
    ctx.router.refrescar(cambio);
});

shell.actualizar();
ctx.router.iniciar();
if (aviso) avisos.error(aviso, { duracion: 0 });
if (!almacen) avisos.info('Este navegador no permite guardar datos: lo que registres se perderá al cerrar la página. Descarga una copia desde Reportes.', { duracion: 12000 });
