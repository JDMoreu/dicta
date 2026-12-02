# DESIGN.md — Dicta

Sistema visual de Dicta. Un solo acento recorre la app: **azul de acción**.
La onda de voz usa la misma familia (frío al escuchar, cálido al procesar).
Principio: **sólido, sin bordes, minimal**. La forma se delimita con luz, no
con trazos.

## Tokens

| Token | Oscuro | Claro |
|---|---|---|
| `--bg` | `#141418` | `#F2F2F5` |
| `--surface` | `#1C1C1F` | `#FFFFFF` |
| `--surface-2` | `#26262A` | `#F5F5F7` |
| `--text` | `#F5F5F7` | `#1D1D1F` |
| `--text-2` | `#B6B6BF` | `#52525A` |
| `--text-3` | `#94949E` | `#6E6E73` |
| `--line` | `rgba(255,255,255,.09)` | `rgba(0,0,0,.10)` |
| `--accent` | `#5B9DFF` | `#0066CC` |
| `--accent-soft` | `#16294A` | `#E8F1FE` |
| `--accent-tx` | `#0B1220` | `#FFFFFF` |
| `--ok` | `#30D158` | `#2E7D32` |
| `--warn` | `#FF9F0A` | `#B25000` |
| `--err` | `#FF453A` | `#D70015` |
| `--surface-3` | `#2F2F34` | `#EBEBEF` |
| `--line-2` | `rgba(255,255,255,.06)` | `rgba(0,0,0,.06)` |
| `--ok-sf` · `--warn-sf` · `--err-sf` | `#12291A` · `#2C2113` · `#2E1517` | `#E7F3E9` · `#FBEFE1` · `#FCE8EA` |

Contraste AA verificado en todas las parejas texto/superficie (≥4.5:1) y en los
acentos sobre su superficie (≥3:1 gráfico).

Seis pasos tipográficos (`--fs-display` 22, `--fs-title` 16, `--fs-row` 14,
`--fs-body` 13, `--fs-secondary` 12, `--fs-micro` 11) y cuatro duraciones
(`--t-micro` 120, `--t-fast` 180, `--t-base` 240, `--t-slow` 320 ms) con tres
curvas (`--ease-out`, `--ease-in`, `--ease-spring`). Las superficies de estado
(`-sf`) existen porque el blanco sobre el verde/rojo de aviso no llega a AA.

## Onda de voz

Cuerpo de la isla **sólido** (grafito `#0E0F13` / blanco `#FFFFFF`), **sin
bordes**. La onda son 9 cápsulas planas (sin gloss ni 3D) con:

| Estado | Oscuro (3 paradas) | Claro (3 paradas) |
|---|---|---|
| Escuchando | `#3DD9C4` → `#5B9DFF` → `#9B7BFF` | `#0C917E` → `#1F7FE0` → `#6D46D6` |
| Transcribiendo | `#FFC24A` → `#FF7A6B` → `#FF5FA2` | `#C2760A` → `#D6402F` → `#C41E7A` |
| Cancelado | `#C24C4C` → `#B35266` → `#995478` | `#B82E33` → `#A8334D` → `#8F335C` |

Reglas de render (`dicta_ui.render_notch_rgba`):

- **1 px de imagen = 1 px físico** (proceso DPI-aware, `UpdateLayeredWindow`).
- **Anti-alias analítico con rampa escalada al DPI**: 1 px *lógico* (2 px a
  200 %). Una rampa de 1 px físico se ve escalonada en pantallas HiDPI.
- Luz plana: `lit = 0.82 + 0.18 * key` (algo más claro arriba). Sin brillos
  3D, sin eco, sin rim.
- Glow aditivo acotado (≤0.075 oscuro / ≤0.095 claro): realza color, no lava
  el cuerpo sólido.
- Premultiplicado: `out_c = min(out_c, out_a)` antes de BGRA.
- Geometría (SDF, máscara, rejilla) cacheada; un único composite de las 9
  barras. Presupuesto ~2.6–4 ms por fotograma (16 ms a 60 fps).

## Movimiento

- 9 cápsulas, tres senos con desfase por barra + un bulto que recorre la fila.
- Amplitud por nivel de voz (τ ataque 45 ms, caída 200 ms) → sube rápido, baja
  suave. En silencio quedan puntos redondos vivos.
- Al pegar el texto, la isla desaparece al instante. Al cancelar, colapsa a
  puntos con degradado rojo y se apaga en ~0.7 s.

## Interfaz

- Panel HTML/CSS (Chrome en modo aplicación, sin barra nativa del sistema: se
  elimina `WS_CAPTION` y se refuerza en cada tick).
- **Sin cabecera de marca aparte**: el panel empieza con un único renglón
  superior (ver «Márgenes verticales») y debajo el raíl. La marca vive en la
  ventana, la bandeja y el `.exe` y, como **única excepción** dentro del panel,
  **en la columna del raíl, en el renglón superior** desde la propuesta C
  (decisión del usuario, como en el mockup): la misma onda y cursor de
  `dicta_icon.mark_wave_caret`, sin azulejo, 26 px y centrada en los 64 px del
  raíl (`BrandMark` en `components/brand-mark.tsx`). En ningún otro sitio del
  panel (cabeceras, tarjetas, estados vacíos) se repite. El tema
  se elige en Apariencia, en el segmentado Sistema/Claro/Oscuro de la fila
  «Claro u oscuro» (monitor, sol y luna, con un pulgar deslizante).
- **Raíl de seis secciones** (Dictado, Diccionario, Reunión, Audios y
  documentos, Atajos de teclado, Apariencia), **solo iconos** desde la
  propuesta C (ver «Desviaciones de la propuesta C»), y
  **filas agrupadas** dentro: azulejo de icono + título + ayuda, control a la
  derecha. Antes era una rejilla de tarjetas, y ocho bloques de «título + un
  control + aire» era justo lo que la hacía genérica: misma información, la
  mitad de alto y cada ajuste siempre en el mismo sitio.
- **44 iconos SVG en línea** (`ICONS` + `paintIcons()` en `app.js`), rejilla
  24×24 y trazo 1,8 — 2 por debajo de 18 px, la misma corrección óptica del
  icono de la app.
- Ninguna superficie se delimita con borde: filo de luz (`inset`) en oscuro y
  anillo *hairline* en claro, obligatorio porque el blanco sobre `#F2F2F5` está
  a 1,09:1.
- Arranque sin consola (`pythonw`); registro en `dicta.log`.

### Propuesta C · «Producto con protagonismo»

Dictado abre con una **tarjeta de estado** (lo más grande de la pantalla): el
estado real del dictado (`dictation_state` de `/state`: Escuchando… /
Transcribiendo… / Listo para escuchar), idioma · motor · modelo, la onda de la
isla con el nivel real de entrada (`rms`; tonos fríos al escuchar, cálidos al
transcribir, puntos en silencio), los atajos configurados (`hotkey`,
`cancel_key`), «Voz detectada» / umbral (`thr`) y «Probar entrada». Debajo,
los ajustes en dos columnas (Reconocimiento | Micrófono + Aplicación), que
pasan a una sola por debajo de 880 px de lienzo y a tres (Reconocimiento |
Micrófono | Aplicación) desde 1400 px. El estado de la actualización
sube a la cabecera de cada sección y Salir baja al pie del raíl
(desaparece la barra inferior). No hay botón «Listo»: los ajustes se guardan
al cambiarlos y el panel se cierra con el ✕ de la barra de la ventana (o
Alt+F4); queda en la bandeja. La barra de la ventana no lleva línea divisoria
ni el nombre «Dicta»: la marca ya está en el renglón superior, sobre el raíl. El resto sigue este documento: superficies
sólidas sin bordes, azul de acción, filas con azulejo.

**«Probar entrada»** es un solo botón de 32 px (no una caja ni un aviso) que
cambia en su sitio: reposo (micro + «Probar entrada») → escuchando (barra de
2 px al pie con el nivel en vivo; pulsarlo detiene) → resultado sobrio con el
nivel medido («Entrada correcta · −26 dB», «Nivel bajo · …», «No se detecta
voz»), que se queda 4,5 s y vuelve solo al reposo con un fundido. Las
etiquetas comparten celda, así el ancho no salta. Al lado, «Escuchar»
reproduce lo grabado. Ajustes de un número corto (p. ej. «Espera antes de
transcribir») van en la misma fila: campo numérico con su unidad y − / +.

**Desviaciones de la propuesta C** (aceptadas a propósito):

1. **Raíl solo iconos**, con la marca encima (en el renglón superior). 64 px de ancho, sin etiquetas
   visibles ni recuentos.
   Cada botón lleva su etiqueta en `aria-label` (lector de pantalla) y en
   `title` (al pasar el ratón); la sección activa es una superficie sólida con
   el icono en azul de acción. Se mantienen las seis secciones y su orden.
2. **Tintes por hablante** en la reunión guardada: cada hablante tiene un
   color discreto (fondo suave + texto oscuro en claro, al revés en oscuro)
   en la transcripción, en la fila «Hablantes» y en el avatar del bloque de
   renombrar. «Yo» es siempre el primero (azul); el resto, por orden de
   primera intervención. Cinco tintes (`--spk-1..5-bg/-tx` en `index.css`):
   es el único sitio donde aparecen colores fuera del azul de acción y de los
   de estado. Texto sobre su tinte medido ≥ 6,3:1 en claro y oscuro.

**Márgenes verticales** (arriba y abajo pesan lo mismo que los lados):

- **Un solo renglón superior** (`[data-app-head]` en `app-shell.tsx`), de
  lado a lado de la ventana y de **56 px** de alto (`--app-head-h`), con el
  mismo fondo que el panel y sin línea ni sombra: no hay franja distinta ni
  hueco vacío arriba. De izquierda a derecha: la marca (26 px, centrada en la
  columna de 64 px del raíl), a 20 px el título de la sección (22 px) y su
  descripción en la misma línea (13 px; si no cabe se corta con «…» y va
  entera en `title`), el hueco de arrastre, el estado de la actualización y,
  en la ventana de escritorio, los tres botones de ventana (3 × 40 px, 4 px
  entre ellos, a 12 px del borde derecho). Su fondo al pasar el ratón mide lo
  mismo que la píldora de estado («Actualizado · v…»): 32 px de alto y radio
  `--radius-lg` (10 px), `accent` al 70 %; la ✕ conserva su rojo con esa misma
  caja. Nunca ocupa el alto entero del renglón. Todo centrado en el mismo
  eje. Cada sección proyecta ahí su cabecera (`PaneHead`, por portal).
- La barra de `panel/desktop.js` se funde con ese renglón: mismo alto,
  transparente y sin recoger el ratón salvo en los botones. El hueco de la
  cabecera reserva su ancho más 12 px (`--dtbtns-w`), así nunca quedan encima
  del texto ni del estado. Arrastra la parte vacía del renglón (y el texto o
  la marca), nunca un control. Reglas en `index.css` (`.dt-desktop .dtbar…`),
  por encima de las que inyecta `panel/desktop.js`.
- El contenido empieza **20 px** bajo el renglón (lo mismo que a los lados) y
  acaba con **20 px** abajo. El raíl lleva también 20 px arriba: su primer
  botón queda a la altura del primer elemento de la sección.

**Ancho de la ventana** (mínimo 800×520, sin máximo). Se mide sobre el
lienzo, el ancho útil de `.contenido` (contenedor de las `@container`):

- El raíl va pegado al borde izquierdo y el contenido empieza **siempre a
  20 px del raíl** y acaba **a 20 px del borde derecho**, en TODAS las
  secciones: mismo margen a los dos lados y sin anchos máximos (ni centrados
  ni fijos) que dejen hueco. La legibilidad en pantallas anchas la dan las
  columnas, que se reorganizan con `@container` (a menos lienzo, una sola):
  - Dictado: ajustes en 2 columnas desde 880 px y 3 desde 1400.
  - Reunión: ajustes | grabación lado a lado desde 1100 px.
  - Diccionario: Términos | Cómo se usa desde 880 px.
  - Audios y documentos: tarjetas en 2 columnas desde 880 px y 3 desde
    1400; la tarjeta abierta ocupa la fila entera.
  - Atajos de teclado: las filas en 2 columnas desde 880 px, con filetes
    entre celdas; la captura de un atajo ocupa la fila entera.
  - Apariencia: Tema | La isla desde 1100 px.
  La transcripción de la tarjeta ocupa todo el ancho de su recuadro, sin
  límite de lectura.
- Tarjeta de estado: la onda mide 92 px de alto por debajo de 760 px de
  lienzo, 132 px de 760 a 1399 y 156 px desde 1400; se reduce, nunca se corta.
- Reunión guardada: documento | Hablantes en dos columnas desde 900 px de
  lienzo; por debajo, una sola (la transcripción baja a 360 px de alto).
- Medidas de alineación con el mockup a 1100 px: cabecera de 34 px con 18 px
  debajo, filas de 54 px, cabeceras de grupo de 36 px (52 con ayuda debajo).

Además, el título de estado de la tarjeta (40 px; 32 px con el lienzo
estrecho) y el de «Reunión guardada» (26 px) quedan fuera de los seis pasos
tipográficos: son el foco de la propuesta y no se usan en ningún otro sitio.

## La isla de dictado

**Cuerpo sólido** (grafito `#0E0F13` en oscuro, blanco en claro), **sin
bordes**: delimitar con luz y no con trazos. El aro de actividad late mientras
dictas. Es la **única** ventana flotante de la app: no hay burbuja ni panel
desplegable.

**Cuelga del borde** (no flota): **hombros cóncavos** en el lado que toca la
pantalla —el cuerpo se ensancha en la primera fila y la curva se abre HACIA
AFUERA, como una rampa que se vuelve plana— y esquinas grandes en el lado
libre, para que se lea como una muesca del borde y no como una pastilla
suelta. La silueta es la del diseño (`viewBox` 675×113):

```
M-12 0A12 12 0 0 1 0 12V68A45 45 0 0 0 45 113H606A45 45 0 0 0 651 68V12A12 12 0 0 1 663 0Z
```

Es el notch de un MacBook: cuerpo recto, hombros cóncavos que lo abren hacia
afuera en la fila del borde y esquinas grandes en el lado libre. El SVG los da
en 12/113 del alto (3,4 px con 32) y 45/113; a 32 px el hombro del SVG se lee
como un escalón, así que `ISLAND_FLARE` sube a **7 px**, que es el "ear" con el
que las islas reales de macOS se leen como una rampa (las librerías de notch
usan 10-13 pt sobre 32). La esquina libre se queda en 45/113 (12,7 px). Los dos
entran como **fracción del alto**, así que la forma escala sola con el DPI y
con el tamaño del cuerpo. El hombro se resta como un cuarto de disco con centro
en el canto del cuerpo y radio `flare`: el material queda FUERA del disco, que
es lo que abre la curva hacia afuera; restarlo así no toca el cuerpo porque el
disco solo es tangente a su canto.

**Los hombros son solo del tema oscuro.** En claro el cuerpo es blanco y el
hombro no aporta nada: arriba va **recto** (sin radio ni hombros, pegado al
borde) y el redondeo queda **solo abajo**. En los dos casos la isla mide lo
mismo de ancho (128 de cuerpo; en oscuro la caja crece a 142 con los hombros y
en claro el cuerpo va centrado en esa misma caja), así que cambiar de tema no
mueve la ventana ni la onda.

Con la isla **abajo no hay muesca**: flota, así que es una **pastilla** de
cuatro esquinas redondeadas (r = alto/2) y del ancho del cuerpo (128), centrada
en la misma ventana para que el tamaño no cambie al cambiar de posición.

| Medida | Valor | Por qué |
|---|---|---|
| Alto | 32 | la onda de 16 cápsulas cabe sin aire de sobra |
| Hombro | 7 px · 12/113 en el SVG · solo oscuro | a 3,4 px la rampa se leía como un escalón |
| Esquina libre | 45/113 del alto (≈12,7 px) | la muesca del diseño, sin borde ni sombra |
| Relleno lateral | 16 | con 15 la onda tocaba la esquina inferior |
| Onda | 96 (16 cápsulas de 3 con 3 de hueco) | a 84 el silencio parecía una raya |
| Cuerpo recto | 128 · caja 142 | sin texto: la isla es solo la onda |
| Distancia al borde | 0 arriba · 10 abajo (`ISLAND_BOTTOM_GAP`) | pegada arriba, flotando abajo |

Medido sobre el fotograma a 100 % (perfil del canto por filas): **en oscuro** la
primera fila ocupa **136 px** de la caja y baja de uno en uno —134, 132, 130—
hasta los **128** del cuerpo recto en la cuarta fila, que es la rampa del
hombro; **en claro** las filas de arriba ya miden **128** desde la primera (el
canto va recto) y solo cierran abajo. En las dos, las esquinas libres acaban en
110 px en la última fila y el canto superior sale **opaco** (sin línea
translúcida pegada al borde de la pantalla). En pantalla: **142×32 en oscuro y
128×32 en claro, centradas en x=960 sobre 1920**.

**Contraste (medido, no estimado).** Todo el texto pasa AA. Dos tokens del
sistema se corrigieron al medirlos: el texto sobre el acento **no es blanco en
oscuro** (blanco sobre `#5B9DFF` da 2,72:1; `--accent-tx` `#0B1220` da 6,88:1),
y el rojo/verde de estado **necesitan la variante clara** (`#D70015`, `#2E7D32`)
porque los del tema oscuro se quedan en 2,9:1 y 2,0:1 sobre blanco. El botón
secundario en tema claro lleva filo: su relleno está a 1,19:1 del fondo.

## Icono

La marca es **onda y cursor** (`dicta_icon.mark_wave_caret`): tres cápsulas de
voz en el azul de acento que terminan en un cursor de texto —la voz avanza hacia
el punto de inserción, que es lo que hace la app—. El cursor va en el neutro del
tema (`#F5F5F5` en oscuro, `#0A0A0A` en claro). Es asimétrica a propósito: así no
se lee como una onda genérica.

**Cada talla se redibuja**, pero la marca es siempre la misma —barras con radio
y cursor completo, con el asta y sus dos remates—: por debajo de 28 px la
geometría es entera y sin reescalado, para que caiga en la rejilla de píxeles de
la barra de tareas y los remates bajan a 1 px; de 28 a 47 px el trazo va más
grueso; desde 48 px es más fino. El `.ico` trae las tallas de los escalados de
Windows (16, 20, 24, 28, 32, 36, 40, 48, 56, 64, 96, 128 y 256) y la bandeja se
dibuja a `SM_CXSMICON` y se entrega 1:1: sin tallas exactas el sistema reescala
y el icono pierde nitidez. El azulejo es **opaco** —blanco puro en claro,
grafito `#0A0A0A` en oscuro, con filo de luz— y el mismo dibujo sirve a bandeja,
`.exe`, ventana del panel y favicon: no pueden divergir. En el panel (renglón
superior, sobre el raíl) va la marca sola, sin azulejo, dibujada en SVG con la geometría de 180 unidades
de la misma función (trazo grueso hasta 47 px físicos, fino desde 48): al ser
vectorial no necesita la rejilla entera de las tallas pequeñas. La isla conserva
`dicta_icon.wave_mark` (su onda con degradado es movimiento, no marca).


## Referencias

- `DESIGN-apple.md` — análisis del sistema Apple usado como base de la paleta.
