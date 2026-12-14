# Panel de inscripciones y emparejamientos — Club Gallístico 3F

Panel de control para **inscribir** aves (cazar), **casarlas** (cruzarlas por peso) y **ver con claridad quién pelea con quién**.
Es un proyecto de práctica: HTML, CSS y JavaScript con módulos ES, sin dependencias ni paso de compilación.

> **Aviso.** Las peleas de gallos no están habilitadas legalmente por ahora y este panel es un ejercicio académico y de
> preparación para cuando un evento esté autorizado. Cada evento lleva un **número de autorización**; mientras esté vacío el
> panel trabaja en **modo práctica** y todo reporte sale marcado como «sin valor oficial». No incluye apuestas ni sirve para
> eventos clandestinos. Esto no es asesoría legal: antes de usarlo en un evento real, confirma con la autoridad competente.

## Cómo ejecutarlo

Usa módulos ES, así que no abre con doble clic (`file://`). Sirve la carpeta y abre <http://localhost:8000>:

```
python3 -m http.server 8000
# o bien: npx serve
```

Los datos se guardan **solo en este navegador** (`localStorage`, clave `3f.panel.v1`). Para llevarlos a otro equipo:
Reportes → «Copia de seguridad (JSON)» y luego «Importar copia». El panel arranca vacío; en **Ajustes → Cargar ejemplo**
hay 45 aves inventadas de 8 cuerdas para practicar (reemplázalas por las reales).

## Las seis pantallas

Cada una responde una pregunta:

| Pantalla | Pregunta que responde |
| --- | --- |
| **Resumen** | ¿Cuántas peleas salen y quién queda sin rival? Indicadores, histograma por peso, cuerdas, mapa de jaulas, etapa del evento y últimos movimientos. |
| **Inscripciones** | ¿Qué aves hay y qué falta registrar? Tabla con filtros, formulario con validación en vivo y vista previa del cruce, e **Importar CSV** para inscribir muchas aves de una vez. |
| **Emparejamientos** | ¿Con quién pelea cada ave y quién se queda sin rival? Cartelera con la diferencia de peso de cada pelea y la razón de cada ave sin rival. |
| **Movimientos** | ¿Qué cambió, cuándo y con qué efecto sobre el casado? Registro por día con filtros. |
| **Reportes** | ¿Qué se imprime y qué se lleva? La hoja de la pantalla es la que sale en papel; descargas CSV y copia JSON. |
| **Ajustes** | Datos del evento, reglas vigentes (opción pollo–gallo por acuerdo y cuerdas aliadas), importación de aves y zona de reinicio. |

Atajos: `/` enfoca la búsqueda global; `Esc` cierra diálogos y menús.

## Reglas de negocio

Viven en `js/services/Reglas.js` y `js/services/Casado.js`. Las separo según su origen, porque **no todas están en la norma**.

**Del Acuerdo 009 de 2005 del Consejo Nacional de Juegos de Suerte y Azar** (reglamento de las apuestas en eventos
gallísticos; en vigor desde el 3 de febrero de 2006; [texto](https://www.alcaldiabogota.gov.co/sisjur/normas/Norma1.jsp?i=18929))

- *Casar* es seleccionar los dos gallos que se enfrentan según el peso y otros acuerdos (art. 2, num. 10). *Boleo* es sortear
  los turnos una vez casados (art. 2, num. 8); lo hacen los jueces (art. 3, num. 2).
- Si la diferencia de peso supera **1 onza**, se avisa al representante, que decide si acepta la pelea (art. 4, num. 1.1).
- Orden del casado: primero **igual peso**, luego **1 onza** y luego **2 onzas** (art. 4, num. 1.4).

**Reglas del club o decisiones de este panel** (el Acuerdo no las define; hay que confirmarlas con el club antes de usarlas
en un evento)

- Cada ave tiene cuerda, frente, ciudad, color, peso (libras + onzas, con onzas de 0 a 15), jaula y tipo (**Gallo** o **Pollo**).
  **Placa**, **anillo** y **marca** son opcionales (hasta 20 caracteres): salen en la tabla, la búsqueda, los CSV y la hoja impresa.
  El Acuerdo solo habla de «gallos»: no menciona cuerdas, pollos ni un máximo de aves.
- Las peleas se numeran **por peso**, de la más liviana a la más pesada (el Acuerdo no fija un orden por defecto).
- Solo pelean aves del **mismo tipo** y de **cuerdas distintas**. Por acuerdo se puede cruzar **pollo con gallo** solo si el
  evento lo activa en Ajustes (apagado por defecto; al apagarlo se anulan esos cruces).
- **Cuerdas aliadas**: grupos de cuerdas que no se cruzan entre sí, ni en el casado ni por acuerdo (por ejemplo, un comodín y
  la cuerda de la que sale). Sin grupos la regla no aplica. El panel **sugiere grupos por el nombre** («COMODIN DUBAI» y
  «DUBAI VICTORIA»; «NIÑO PALO BLANCO» y «PALO BLANCO»), sin unir por palabras comunes como «VICTORIA» u «OFICIAL»; el club
  decide cuáles aplica. Al agregar un grupo se anulan los cruces por acuerdo entre esas cuerdas, y la hoja impresa los lista.
- Máximo **4 aves por frente** de una misma cuerda.
- La **jaula** es única por ave (60 por defecto; al importar aves se amplía hasta la jaula mayor del archivo).
- El cruce **por acuerdo** de los representantes llega hasta **2 onzas**: el Acuerdo lista esa categoría pero no fija un tope.

**Cómo casa el panel**

1. Los cruces **por acuerdo** (hasta 2 oz) se fijan primero. Se ofrecen para un ave sin rival: el rival puede estar
   también sin rival o ya tener pelea; en ese caso el panel **reacomoda** la cartelera y solo acepta el cruce si **suma
   peleas** (el diálogo dice cuántas peleas cambian).
2. El resto se casa con el **mayor número posible de peleas** a ±1 oz (emparejamiento máximo, algoritmo de Edmonds),
   partiendo de las parejas de **igual peso**, como pide el num. 1.4. Esa preferencia orienta el resultado sin sacrificar
   ninguna pelea.
3. Cada ave sin rival muestra **por qué**: no hay otra de su tipo, solo quedan de su cuerda, ninguna está a ±1 oz, o su
   único rival posible ya quedó casado con otra ave. Indica la más cercana y a quién podría cruzarse por acuerdo.
4. Orden de las peleas: **por peso** (la más liviana primero). El **boleo** (sorteo con semilla, mismo resultado en
   pantalla y en el reporte) solo se puede aplicar **después de cerrar la inscripción**.

**Fases del evento**

- **Inscripción abierta → cartelera provisional.** Se recalcula con cada ave nueva.
- **Cerrar la inscripción → cartelera oficial.** Se puede sortear el orden. Reabrir la inscripción vuelve al orden por
  peso y descarta el sorteo.
- Cada cambio queda en **Movimientos** con su efecto sobre las peleas y las aves sin rival.

## Importar aves desde CSV

Inscripciones → **Importar CSV** (o Ajustes → Datos). Una fila por ave; el encabezado nombra las columnas en cualquier
orden y sin importar mayúsculas ni tildes:

```
Cuerda,Frente,Ciudad,Color,Peso,Jaula,Tipo,Placa,Anillo,Marca
LOS ÁLAMOS,1,CÚCUTA,GIRO,3-10.0,16,GALLO,7310,16,
```

- Obligatorias: Cuerda, Frente, Ciudad, Color, Peso (o Libras y Onzas), Jaula y Tipo. Opcionales: Placa, Anillo, Marca,
  Estado y Motivo. Se aceptan sinónimos (Criadero, Fr, Procedencia, Plumaje, Lb, Oz, Clase).
- El peso se lee como `3-10`, `3-10.0` o `3 lb 10 oz`. Las décimas distintas de cero se rechazan: el panel trabaja con
  onzas enteras.
- Separador coma, punto y coma o tabulador; admite comillas, BOM y el apóstrofo que se antepone para evitar fórmulas.
- **O entran todas o ninguna:** si alguna fila falla (dato inválido, jaula repetida, frente lleno), no se importa nada y
  el panel lista cada fila con su motivo. El CSV de «Aves inscritas» que descarga el panel se puede volver a importar.

## Prueba con un evento real

Se transcribió la cartelera impresa de un evento anterior del club (Día 2, 1 de marzo de 2025): 118 aves (67 gallos,
51 pollos), 35 cuerdas y 59 peleas. Todo está en [`datos/evento-real-2025-03-01/`](datos/evento-real-2025-03-01/):

- [`informe-prueba-real.md`](datos/evento-real-2025-03-01/informe-prueba-real.md): comparación con la cartelera real
  y preguntas para el club.
- [`cartelera-3f-2025-03-01-dia2.csv`](datos/evento-real-2025-03-01/cartelera-3f-2025-03-01-dia2.csv): la
  transcripción, lista para **Importar CSV**.
- [`copia-panel-3f-dia2-real.json`](datos/evento-real-2025-03-01/copia-panel-3f-dia2-real.json): el evento ya casado,
  para **Importar copia**.
- [`cartelera-dia2-panel.pdf`](datos/evento-real-2025-03-01/cartelera-dia2-panel.pdf) y
  [`capturas/`](datos/evento-real-2025-03-01/capturas/): la cartelera que imprime el panel y cada pantalla.

Las pruebas automáticas usan una versión anónima (`tests/fixtures/cartelera-real-anonima.csv`, con «Cuerda 01…35» y
sin placas), para no depender de los nombres.

| | Cartelera real | Panel, automático | Panel con 2 acuerdos |
| --- | ---: | ---: | ---: |
| Peleas | 59 | 57 | **59** |
| A igual peso | 26 | 48 | **46** |
| A 1 oz / 2 oz | 32 / 1 | 9 / 0 | 12 / 1 |
| Aves sin rival | 0 | 4 | 0 |

- 57 de las 59 peleas reales cumplen las reglas automáticas. Las otras dos se cruzaron por acuerdo: un pollo a 2 oz (el
  panel propone el **mismo rival** que eligió el club, reacomodando 5 peleas) y un **pollo con un gallo** (posible solo con
  la opción del evento activada).
- En la cartelera real ninguna cuerda peleó con otra de nombre relacionado; sin la regla, el panel cruzaba dos pares
  (NIÑO PALO BLANCO con PALO BLANCO y COMODIN 3F con 3/F). Con los **7 grupos de cuerdas aliadas** que sugiere el panel, el
  casado sigue en 57 peleas automáticas y 59 con los dos acuerdos, y ninguna enfrenta cuerdas aliadas.
- `tests/evento-real.test.js` comprueba estas cifras y `tests/e2e/panel.e2e.cjs` repite el flujo en el navegador:
  importar, dos acuerdos, cerrar, boleo y hoja impresa.

## Mensajes de validación

Se conservan tal cual:

- `Todos los campos son obligatorios y numéricos donde corresponde.`
- `La jaula número N ya está asignada a otro gallo/pollo.`
- `El Frente F de la cuerda C ya tiene 4 aves registradas.`
- `La inscripción está cerrada. Reábrela para inscribir más aves.`

## Contexto legal (lo que pude verificar)

- **Sentencia C-374 de 2025** de la Corte Constitucional (4 de septiembre de 2025): declaró exequible la Ley 2385 de 2024
  y declaró **inexequible** la expresión que cubría las peleas de gallos (parágrafo 4 del artículo 3), con efectos
  diferidos tres años, es decir, hasta el **4 de septiembre de 2028**.
- **Acuerdo 009 de 2005**: la copia consultada no muestra reformas ni derogatorias, pero no verifiqué si otro acto lo
  modificó después.
- No pude confirmar el desenlace de la demanda de nulidad de los estatutos de la Fedegallos.

## Estructura

```
index.html
css/tokens.css                colores, tipografía, espacios y movimiento (un solo lugar)
css/app.css                   carcasa y pantallas
css/reporte.css               la hoja que se ve y se imprime
fonts/                        Inter (licencia OFL incluida)
js/app.js                     arranque: dominio, rutas y barra lateral
js/models/Gallo.js            ave y validación de sus datos
js/models/Errores.js          errores de campo y de regla
js/services/Reglas.js         reglas y mensajes
js/services/Casado.js         casado, orden, acuerdos y razones de «sin rival»
js/services/Gallera.js        estado del evento, aves, acuerdos, guardado y copia
js/services/Estadisticas.js   cifras de las pantallas (las mismas que usa el reporte)
js/services/Movimientos.js    registro de cambios
js/services/Exportar.js       CSV
js/services/ImportarCSV.js    lectura de CSV de aves (funciones puras)
js/services/Aliadas.js        cuerdas aliadas: saneamiento y sugerencias por nombre (funciones puras)
js/services/Demo.js           datos inventados de ejemplo
js/utils/                     emparejamiento máximo, sorteo con semilla, formato
js/ui/                        router, barra lateral, componentes y las seis vistas
tests/                        pruebas del dominio y E2E del panel
tests/fixtures/               la cartelera real anónima
datos/evento-real-2025-03-01/ la cartelera real: CSV, informe, PDF, copia JSON y capturas
```

El dominio (`js/models`, `js/services`, `js/utils`) no toca el DOM; la interfaz (`js/ui`) solo lo consume.

## Pruebas

```
npm test                                  # 71 pruebas del dominio (Node 18 o superior)
NODE_PATH=$(npm root -g) node tests/e2e/panel.e2e.cjs
                                          # 17 pruebas del panel en un navegador real
```

La E2E levanta su propio servidor estático y usa Playwright instalado de forma global (no es dependencia del proyecto).
Cubre las reglas con sus mensajes exactos, el casado en vivo, las fases, los acuerdos, la copia e importación, la impresión,
el escape de HTML, el teclado, el movimiento reducido, el teléfono (390 px), la cartelera real anónima y las cuerdas aliadas.

## Pendientes por definir con el club

- Formato del derby: peleas por cuerda, desempates, puntos.
- Definición de *pollo* y de *gallo* (edad, peso) y si hay más categorías.
- Si el orden va siempre por boleo o a veces por peso, y quién lo hace.
- Quién casa y qué significan la **placa**, el **anillo** y la **marca** (en la cartelera real solo los pollos llevan
  marca, de 04 a 07, y el anillo coincide con la jaula). Si la marca indica edad, ¿debe limitar el casado?
- **Cuerdas aliadas**: ¿son correctos los 7 grupos que sugiere el panel para la cartelera real? ¿«EL PEÑON 3/F» es del
  mismo grupo que «3/F»? ¿«RANCHO LA PERLA» y «LA PERLA», o «PLAYA AGROCAMPO» y «AGROCAMPO», son la misma cuerda?
- ¿Se cruza **pollo con gallo** por acuerdo? (La cartelera real lo hizo una vez.)
- ¿Se pesa alguna vez en **décimas de onza**? La hoja escribe 3-10.0.
- Reglas del Acuerdo que el panel aún no modela: segundo pesaje (num. 1.2), aves con enfermedad visible (1.3), aves
  condicionadas (1.7) y gallos tuertos (1.4.4).
- Documentos que acompañan a cada ave y a cada cuerda.

## Créditos

Tipografía **Inter** (SIL Open Font License 1.1; texto en `fonts/OFL-Inter.txt`).
