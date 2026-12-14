# Prueba del panel con la cartelera real del Día 2 (01/03/2025)

Este documento usa los nombres y las placas reales. Las pruebas automáticas usan una versión anónima, [`tests/fixtures/cartelera-real-anonima.csv`](../../tests/fixtures/cartelera-real-anonima.csv), con «Cuerda 01…35» y sin placas.

## Qué se hizo

1. Se transcribió la hoja impresa "Peleas Ordenadas DIA 2" a CSV, fila por fila: 118 aves, 35 cuerdas y 59 peleas ([`cartelera-3f-2025-03-01-dia2.csv`](cartelera-3f-2025-03-01-dia2.csv)).
2. Se importaron las 118 aves al panel, tal como lo haría el club, con el botón **Importar CSV**. El panel casó solo, sin mirar las parejas reales.
3. Se resolvieron las aves sin rival con las herramientas del panel: un cruce por acuerdo y la opción pollo–gallo.
4. Se cerró la inscripción, se sortearon los turnos (boleo) y se imprimió la cartelera ([`cartelera-dia2-panel.pdf`](cartelera-dia2-panel.pdf)).
5. Se comparó el resultado con la cartelera real.

## Resultado

![Emparejamientos con la cartelera oficial y los turnos por boleo](capturas/07-emparejamientos-oficial-boleo.png)

| | Cartelera real | Panel, casado automático | Panel con 2 acuerdos |
|---|---:|---:|---:|
| Peleas | 59 | 57 | **59** |
| A igual peso | 26 | 48 | **46** |
| A 1 oz | 32 | 9 | 12 |
| A 2 oz | 1 | 0 | 1 |
| Suma de diferencias | 34 oz | 9 oz | **14 oz** |
| Pollo contra gallo | 1 | 0 | 1 |
| Aves sin rival | 0 | 4 | 0 |

- **El panel llega a las mismas 59 peleas** con menos diferencia de peso: 46 a igual peso frente a 26, y 14 oz de diferencia total frente a 34.
- **57 de las 59 peleas reales cumplen las reglas automáticas.** Las otras dos son justamente las que el panel resuelve por acuerdo:
  - **Pelea 45**: NIÑO PALO BLANCO (pollo 2-14, J98) contra JHON 23 (pollo 3-0, J55), a 2 oz. Para esta ave el panel propuso **el mismo rival que eligió el club**, reacomodando 5 peleas sin perder ninguna.
  - **Pelea 32**: DUBAI VICTORIA (pollo 3-13) contra EL PEÑON 3/F (gallo 3-14). Con la opción pollo–gallo activada, el panel ofreció tres pollos de 3-13 para el gallo de EL PEÑON. En primer lugar puso a D&J OFICIAL, que también estaba sin rival. DUBAI VICTORIA, el rival real, aparecía en la lista ("ya pelea · se reacomoda 1 pelea").
- 12 de las 59 parejas finales son idénticas a las reales. Es normal que sean pocas: con 118 aves hay muchas carteleras válidas.

## Preguntas para el club

1. **Pollo con gallo.** La pelea 32 cruzó un pollo con un gallo. ¿Es una práctica aceptada por acuerdo? El panel la deja **apagada por defecto** (Ajustes → Reglas del casado).
2. **Comodines y su cuerda "madre".** En la cartelera real ninguna cuerda peleó contra otra de nombre relacionado. El panel, en cambio, casó NIÑO PALO BLANCO contra PALO BLANCO y COMODIN 3F contra 3/F. Algunos ejemplos de nombres relacionados: COMODIN DUBAI y DUBAI VICTORIA, COMODIN D&J y D&J OFICIAL, COMODIN PALERMO y PALERMO. ¿Son la misma cuerda a efectos del casado? **El panel ya tiene la regla** (Ajustes → Cuerdas aliadas) y sugiere por el nombre 7 grupos: 3/F, COMODIN 3F y EL PEÑON 3/F; AGROCAMPO y PLAYA AGROCAMPO; COMODIN D&J y D&J OFICIAL; COMODIN DUBAI y DUBAI VICTORIA; COMODIN PALERMO y PALERMO; LA PERLA y RANCHO LA PERLA; NIÑO PALO BLANCO y PALO BLANCO. Con los 7 aplicados, el casado sigue en 57 peleas automáticas y 59 con los dos acuerdos, y ninguna pelea enfrenta cuerdas aliadas, igual que la cartelera real. Falta que el club confirme cuáles grupos son reales.
3. **Décimas de onza.** La hoja escribe el peso como 3-10.0 y todas las aves llevan .0. ¿Alguna vez se pesa en décimas? Por ahora el panel rechaza las décimas con un mensaje claro.
4. **Marca.** Solo los pollos tienen marca: 04 (7 pollos), 05 (14), 06 (16) y 07 (14). ¿Qué indica? Podría ser el mes de marcado o de nacimiento, pero es una suposición sin confirmar. Si sirve para casar, por ejemplo para no cruzar pollos de edades muy distintas, se puede convertir en regla.
5. **Placa y anillo.** En las 118 aves el anillo coincide con la jaula. ¿Es siempre así o fue casualidad de este evento?
6. **Orden de las peleas.** El orden real no va por peso: solo 35 de 58 pasos suben de peso. Parece un sorteo, que el panel ya hace como "boleo" después de cerrar la inscripción. ¿Es así?
7. **Tope del acuerdo.** El club usó 2 oz (pelea 45). El panel permite hasta 2 oz. ¿Hay casos de más?

## Datos que conviene revisar en la hoja original

- Pelea 57: no se lee bien la placa de DOBLE J VICTORIA (J80), que puede ser 12583 o 12533. Tampoco la de SAN MIGUEL (J104), que puede ser 629019 o 629018. Se transcribieron como 12583 y 629019.

## Qué cambió en el panel gracias a esta prueba

- **Importar aves desde CSV** (Inscripciones → Importar CSV, o Ajustes → Datos). Acepta el formato de la hoja del club (3-10.0, GALLO/POLLO, coma, punto y coma o tabulador). Si una sola fila falla, no importa nada y lista cada fila con su motivo.
- **Placa, anillo y marca** como datos opcionales de cada ave: en el formulario, la tabla, la búsqueda, los CSV y la hoja impresa.
- **Cruce por acuerdo con reacomodo.** Antes solo se podían cruzar dos aves que estuvieran ambas sin rival. Con eso la pelea 45 era imposible, porque JHON 23 ya tenía pelea. Ahora el panel prueba a reacomodar la cartelera y solo acepta el cruce si suma peleas.
- **Opción pollo–gallo por acuerdo**, desactivada por defecto y con registro en Movimientos.
- **Casado que prefiere igual peso**, como indica el Acuerdo 009: primero las parejas exactas y después las de 1 oz.
- **Cuerdas aliadas**: grupos de cuerdas que no se cruzan entre sí, con sugerencias por el nombre. Viene sin grupos y la hoja impresa lista los que se apliquen.
- **Un fallo corregido:** con más de tres avisos seguidos, la página se quedaba congelada. Aparecía al inscribir aves rápido.

## Archivos de esta carpeta

- [`cartelera-3f-2025-03-01-dia2.csv`](cartelera-3f-2025-03-01-dia2.csv): la transcripción completa.
- [`copia-panel-3f-dia2-real.json`](copia-panel-3f-dia2-real.json): el evento completo, listo para Ajustes → Importar copia.
- [`cartelera-dia2-panel.pdf`](cartelera-dia2-panel.pdf): la cartelera impresa por el panel, con las 59 peleas.
- [`capturas/`](capturas/): Inscripciones, Resumen, Emparejamientos (antes y después de los acuerdos), Ajustes, Reportes y Movimientos.
- [`alias-cuerdas.csv`](alias-cuerdas.csv): la correspondencia entre "Cuerda 01…35" de la versión anónima y los nombres reales.
