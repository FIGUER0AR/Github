import { Gallera } from './services/Gallera.js';
import { escaparHTML } from './utils/Formatter.js';

const sistema = new Gallera();

const btnRegistrar = document.getElementById('btnRegistrar');
const btnCasar = document.getElementById('btnCasar');
const btnImprimir = document.getElementById('btnImprimirReporte');
const mensajeAdvertencia = document.getElementById('mensajeAdvertencia');
const totalPeleas = document.getElementById('totalPeleas');

btnRegistrar.addEventListener('click', registrarGallo);
btnCasar.addEventListener('click', cerrarInscripcion);
btnImprimir.addEventListener('click', imprimirReporte);

// Campo vacío -> NaN. Los decimales no se truncan: el modelo los rechaza.
function leerNumero(id) {
    const texto = document.getElementById(id).value.trim();
    return texto === '' ? NaN : Number(texto);
}

function registrarGallo() {
    const cuerda = document.getElementById('cuerda').value.trim();
    const frente = leerNumero('frente');
    const ciudad = document.getElementById('ciudad').value.trim();
    const color = document.getElementById('color').value.trim();
    const libras = leerNumero('libras');
    const onzas = leerNumero('onzas');
    const jaula = leerNumero('jaula');
    const tipo = document.getElementById('tipo').value;

    if (!cuerda || isNaN(frente) || !ciudad || !color || isNaN(libras) || isNaN(onzas) || isNaN(jaula)) {
        alert('Todos los campos son obligatorios y numéricos donde corresponde.');
        return;
    }

    const jaulaOcupada = sistema.obtenerListado().some(g => g.jaula === jaula);
    if (jaulaOcupada) {
        alert(`⚠️ La jaula número ${jaula} ya está asignada a otro gallo/pollo.`);
        return;
    }

    const registrosEnFrente = sistema.obtenerListado().filter(g =>
        g.cuerda === cuerda &&
        g.frente === frente
    );
    if (registrosEnFrente.length >= 4) {
        alert(`⚠️ El Frente ${frente} de la cuerda ${cuerda} ya tiene 4 aves registradas.`);
        return;
    }

    try {
        sistema.registrarGallo({ cuerda, frente, ciudad, color, libras, onzas, jaula, tipo });
    } catch (error) {
        alert(`⚠️ ${error.message}`);
        return;
    }

    mostrarListado();
    limpiarFormulario();
    mensajeAdvertencia.textContent = "";
}

// Casa, muestra el resultado en pantalla y lo devuelve.
function casarYMostrar() {
    const resultado = sistema.casadoAutomatico();
    const { emparejamientos, sinRival } = resultado;

    if (emparejamientos.length === 0) {
        mensajeAdvertencia.textContent = "⚠️ No se pudieron casar peleas.";
        totalPeleas.textContent = "";
    } else {
        mensajeAdvertencia.textContent = "";
        totalPeleas.textContent = `Total de Peleas Casadas: ${emparejamientos.length}`;
    }

    mostrarCasado(emparejamientos);
    mostrarSinRival(sinRival);

    return resultado;
}

function cerrarInscripcion() {
    casarYMostrar();
}

function mostrarListado() {
    const listado = sistema.obtenerListado();

    let html = '<table><tr><th>Cuerda</th><th>Frente</th><th>Ciudad</th><th>Color</th><th>Peso</th><th>Jaula</th><th>Tipo</th></tr>';

    listado.forEach(g => {
        html += `<tr>
            <td>${escaparHTML(g.cuerda)}</td>
            <td>${g.frente}</td>
            <td>${escaparHTML(g.ciudad)}</td>
            <td>${escaparHTML(g.color)}</td>
            <td>${g.getPesoFormateado()}</td>
            <td>${g.jaula}</td>
            <td>${escaparHTML(g.tipo)}</td>
        </tr>`;
    });

    html += '</table>';
    document.getElementById('listado').innerHTML = html;
}

function mostrarCasado(emparejamientos) {
    let html = '<table><tr><th>Orden</th><th>Cuerda 1</th><th>Peso</th><th>VS</th><th>Cuerda 2</th><th>Peso</th><th>Diferencia</th></tr>';

    emparejamientos.forEach(([g1, g2]) => {
        const diferencia = Math.abs(g1.pesoTotalOnzas - g2.pesoTotalOnzas);
        html += `<tr>
            <td>${g1.orden}</td>
            <td>${escaparHTML(g1.cuerda)}</td>
            <td>${g1.getPesoFormateado()}</td>
            <td>VS</td>
            <td>${escaparHTML(g2.cuerda)}</td>
            <td>${g2.getPesoFormateado()}</td>
            <td>${diferencia} oz</td>
        </tr>`;
    });

    html += '</table>';
    document.getElementById('casado').innerHTML = html;
}

function mostrarSinRival(sinRival) {
    if (sinRival.length === 0) {
        document.getElementById('sinRival').innerHTML = '<p>Ningún gallo quedó sin rival.</p>';
        return;
    }

    let html = '<table><tr><th>Cuerda</th><th>Frente</th><th>Peso</th></tr>';

    sinRival.forEach(g => {
        html += `<tr>
            <td>${escaparHTML(g.cuerda)}</td>
            <td>${g.frente}</td>
            <td>${g.getPesoFormateado()}</td>
        </tr>`;
    });

    html += '</table>';

    document.getElementById('sinRival').innerHTML = html;
}

function imprimirReporte() {
    // Se casa de nuevo y se actualiza la pantalla: el reporte siempre coincide con lo que se ve.
    const { emparejamientos } = casarYMostrar();

    const fechaActual = new Date().toLocaleDateString();
    document.getElementById('fechaReporte').textContent = `Fecha: ${fechaActual}`;

    let html = '<table><tr><th>Orden</th><th>Cuerda 1</th><th>Frente</th><th>Peso</th><th>VS</th><th>Cuerda 2</th><th>Frente</th><th>Peso</th><th>Diferencia</th></tr>';

    emparejamientos.forEach(([g1, g2]) => {
        const diferencia = Math.abs(g1.pesoTotalOnzas - g2.pesoTotalOnzas);
        html += `<tr>
            <td>${g1.orden}</td>
            <td>${escaparHTML(g1.cuerda)}</td>
            <td>${g1.frente}</td>
            <td>${g1.getPesoFormateado()}</td>
            <td>VS</td>
            <td>${escaparHTML(g2.cuerda)}</td>
            <td>${g2.frente}</td>
            <td>${g2.getPesoFormateado()}</td>
            <td>${diferencia} oz</td>
        </tr>`;
    });

    html += '</table>';

    document.getElementById('tablaReporte').innerHTML = html;
    document.getElementById('reporteImprimible').style.display = 'block';

    window.print();

    document.getElementById('reporteImprimible').style.display = 'none';
}

function limpiarFormulario() {
    document.getElementById('cuerda').value = "";
    document.getElementById('frente').value = "";
    document.getElementById('ciudad').value = "";
    document.getElementById('color').value = "";
    document.getElementById('libras').value = "";
    document.getElementById('onzas').value = "";
    document.getElementById('jaula').value = "";
    document.getElementById('tipo').value = "Gallo";
}
