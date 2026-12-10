# prueba-2024-05
Repositorio de Prueba.

## Casado de peleas

Registro de gallos y pollos y casado automático por peso.

### Estructura

```
index.html
css/style.css
js/app.js                     interfaz (DOM)
js/models/Gallo.js            ave y validación de sus datos
js/services/Gallera.js        registro y casado
js/utils/Formatter.js         formato de peso y escape de HTML
js/utils/Emparejamiento.js    emparejamiento máximo (algoritmo de Edmonds)
tests/                        pruebas
```

### Cómo ejecutar

La app usa módulos ES (`import`), así que **no funciona abriendo `index.html` con doble clic** (`file://`). Sirve la carpeta con un servidor local y abre <http://localhost:8000>:

```
python3 -m http.server 8000
# o bien: npx serve
```

### Reglas del casado

- Pueden pelear dos aves del mismo tipo (Gallo/Pollo), de cuerdas distintas y con hasta 1 oz de diferencia de peso.
- Se casa el **máximo número posible de peleas**; las aves que no consiguen rival se listan aparte.
- Las peleas se numeran de la más liviana a la más pesada.

### Pruebas

```
npm test    # requiere Node 18 o superior
```
