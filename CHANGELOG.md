# Historial de versiones — dicta

**dicta** es un dictado por voz y transcripción de reuniones que funciona
**100 % en tu equipo**: el audio y el texto nunca salen de tu ordenador.

Aquí tienes, **de la versión más nueva a la más antigua**, qué cambió en cada
una, por qué y qué se solucionó. Cada versión publicada en GitHub conserva su
paquete portable descargable, así que siempre puedes volver a una anterior.

- **Última versión publicada:** v1.2.0
- **Cómo se usa:** descarga el ZIP portable de la release, descomprímelo y abre
  `dicta.exe`. No hace falta instalar Python, ni Chrome, ni nada más.

---

## Sin publicar

**Hablantes de reunión más simples.**

**Qué cambió**

- **Tu voz es «Yo»:** aparece así en la transcripción, y desaparece el campo
  «Tu nombre» de **Ajustes → Reunión**.
- **Solo quien habla:** los hablantes remotos aparecen únicamente si tienen una
  intervención real.
- **Renombrar:** cada hablante, incluido «Yo», se renombra en el bloque
  **Hablantes**, debajo de la transcripción.

---

## v1.2.0 — 2 de diciembre de 2026

**Revisión de la interfaz del panel, sin cambiar su aspecto.**

**Qué cambió**

- **Accesibilidad:** el foco por teclado se ve con un anillo sólido. La captura
  de atajos se maneja solo con teclado (Tab, Intro y Esc) y anuncia lo que pasa.
- **Contraste:** etiquetas de estado, interruptores apagados y el botón de
  iniciar reunión cumplen el mínimo de legibilidad en claro y en oscuro.
- **Botón de iniciar reunión:** azul liso en vez de degradado, con texto legible.
- **Movimiento:** con «reducir movimiento» activado en Windows, la interfaz no
  desliza ni parpadea.
- **Textos:** «Ajuste» pasa a «Dictado», y los mensajes de subida, error y
  cancelación son más claros y se leen en voz alta.
- **Confirmaciones:** cancelar una reunión y fusionar hablantes piden confirmar
  con el mismo patrón que eliminar.

---

## v1.1.0 — 2 de diciembre de 2026

**Identificación de hablantes en reuniones y pistas separadas por canal.**

**Qué cambió**

- **La app ya no se congela al identificar hablantes.** La identificación corre en
  un proceso aparte, con prioridad baja. Antes, durante unos segundos la
  interfaz y los atajos quedaban bloqueados.
- **Renombrar y fusionar** espera unos segundos si un archivo de la reunión está
  abierto (por ejemplo, reproduciéndose) en vez de fallar. Si sigue ocupado, avisa.
- Al terminar una reunión, Dicta identifica a los participantes del canal remoto
  (User 1, User 2…) con modelos locales. Es automática y siempre activa.
- Umbral de identificación fijado en 0,8: en una reunión real, 0,5 separaba a una
  misma persona en 19 hablantes.
- Se guarda una pista por canal (`audios\reunion-<stamp>.pistas.flac`, 16 kHz,
  sistema a la izquierda y micro a la derecha) para separar «Tú» de «Remotos».
- **Marcas de tiempo corregidas:** la transcripción se desfasaba unos 69 s por hora.
- El `.md` de reuniones usa el formato `**Nombre** [hh:mm:ss]: texto`.
- Renombrar y fusionar hablantes en el bloque Hablantes, con un campo de texto.
  El `.md` se regenera.
- «Tu nombre» opcional en Ajustes → Reunión, precargado para la voz del micrófono.
- Las reuniones de más de 4 horas no se identifican automáticamente; se queda la
  transcripción con «Tú» y «Remotos».
- Si el `.md` se editó a mano, el panel avisa antes de regenerarlo, porque
  regenerar pierde esas ediciones.
- Nuevas claves de configuración: `meeting_my_name` y `meeting_speaker_ratio`.

---

## v1.0.1 — 15 de octubre de 2026

**Pegado automático dentro de las terminales.**

**Qué cambió**

- Ahora dicta **mira qué ventana tiene el foco** y pega con la combinación
  correcta según el programa:
  - **Windows Terminal, VS Code, JetBrains, mintty, WezTerm** → `Ctrl+Shift+V`.
  - **Consola clásica** (cmd/PowerShell en su propia ventana) → `Ctrl+V`, que
    ahí sí funciona.
  - **Cualquier otra aplicación** → `Ctrl+V`, como siempre.
  - Si no reconoce la ventana, usa `Shift+Insert`, que cubre la mayoría.
- Se añade el ajuste **`paste_mode`** en la configuración, por si alguna
  terminal concreta se resiste: `auto` (por defecto, detecta sola), `ctrl+v`,
  `ctrl+shift+v` o `shift+insert`.
- Se publica el paquete **portable 1.0.1** con todo esto ya incluido dentro del
  `.exe` (sin instalar nada aparte).

**Por qué**

Si dictabas dentro de una terminal, el texto **no aparecía**: dicta pegaba
siempre con `Ctrl+V`, y la terminal se queda esa combinación para sí misma, así
que había que dar `Ctrl+Shift+V` a mano. La combinación correcta depende del
programa que muestra la terminal, no del que corre dentro.

**Qué se solucionó**

- El texto dictado ya llega solo **dentro de las terminales**.
- **Arreglo de fondo:** la función que trae al frente la ventana de destino no
  se estaba ejecutando (un error silenciado), así que a veces el texto podía
  caer en el sitio equivocado. Ya funciona.

> Si usabas la v1.0.0 y dictas solo en aplicaciones normales (chat, documentos,
> correo), este fallo no te afectaba: la v1.0.0 te sirve igual.

---

## v1.0.0 — 15 de octubre de 2026

**Primera versión pública.**

**Qué cambió**

- Primer paquete **portable autónomo**: un ZIP que trae la aplicación, el motor
  de transcripción, las bibliotecas y un modelo de voz listo para usar, de modo
  que **transcribe desde el primer arranque**.
- **Sin instalar nada**: no necesita Python ni Chrome. La ventana de la
  aplicación usa el WebView2 que ya viene con Windows.
- **Sin permisos de administrador**: arranca y funciona sin pedir UAC.
- La app instala su propia configuración de arranque (`dicta.exe.config`) si
  falta, para que abra la ventana correctamente aunque se copie sola.

**Por qué**

Era la primera entrega para que cualquiera pudiera probarla sin montar un
entorno de desarrollo: un solo fichero, se descomprime y funciona.

**Qué se solucionó**

- El ejecutable compilado **arrancaba, pero la ventana no se abría** con su
  interfaz integrada (caía al navegador). La causa era que .NET se negaba a
  cargar una biblioteca desde un fichero marcado como «de internet» (lo que
  Windows hace con lo que se descomprime de un ZIP descargado). Se resolvió
  incluyendo en el paquete el fichero de configuración que lo permite, así que
  **le funciona igual a quien se descarga la release**, no solo en este equipo.
- El ejecutable pedía permisos de administrador y **ni siquiera abría** desde un
  proceso sin elevar. Ahora arranca normal.

---

## Próxima versión — en preparación

Todavía **sin publicar**. Esto es lo que ya está hecho y entrará en la próxima
release:

**Pegado automático que funciona en los agentes de terminal y en Terax.**

- **Mecanismo de pegado elegido según el destino**, en vez de una sola
  combinación:
  - **Consolas reales** → se escribe directamente en el **búfer de entrada** de
    la consola (lo que leen las interfaces de texto), y **llega aunque la
    ventana no tenga el foco**.
  - **Ventanas Chromium/Electron con terminal integrada** (Hermes, OpenCode,
    Cursor, y agentes como Claude/Codex…) → el texto se **teclea como entrada
    real**, que entra en cualquier xterm.js.
  - **Emuladores de terminal** → `Ctrl+Shift+V`; **apps normales** → `Ctrl+V`
    (sin cambios).
  - Último recurso: envío posteado a la ventana.
  - Se añade el modo forzado **`type`** a `paste_mode` (teclear el texto, sin
    depender de la combinación ni del portapapeles).
- **Terax** (terminal hecho con Tauri + WebView2, el que usa el autor con `pi`)
  se detecta y se pega **tecleando** el texto, que es lo único que entra en su
  xterm.js. Antes caía a `Ctrl+V` y no llegaba nada.

**Comprobación de actualizaciones desde la propia app — y encendida por defecto.**

- La app **avisa cuando hay una versión nueva** publicada, muestra sus notas y
  puede **descargarla y aplicarla** sin tener que ir a GitHub.
- Desde esta versión la comprobación viene **activada por defecto** (ajuste
  `check_updates`): al arrancar, dicta consulta la **lista pública de versiones**
  de GitHub para saber si hay una nueva.
- **Qué sale y qué no:** el **audio y el texto nunca salen del equipo**. Lo
  único que puede salir es esa consulta de versión, que **no lleva ningún dato
  del usuario** (ni identificadores, ni telemetría, ni el estado de la app): es
  una petición anónima a una URL pública.
- **Se puede desactivar** con su interruptor en el panel (la franja de la
  versión, en el pie). Con la comprobación apagada, dicta **no abre ninguna
  conexión de red**.

**Por qué este cambio de comportamiento**

Antes la comprobación venía **apagada de fábrica** y había que encenderla a mano
para enterarse de que había versión nueva. Al dejarla **encendida por defecto**,
dicta se mantiene al día sin que nadie toque nada, a cambio de una consulta
anónima y desactivable que no compromete la privacidad: ni el audio ni el texto
salen del equipo.

**Otras correcciones de esta versión**

- **El reproductor de un audio subido ya no se pierde al reiniciar.** La
  referencia del audio vivía solo en la sesión, así que al reiniciar la tarjeta
  se quedaba sin reproductor; ahora se guarda con cada subida y se conserva.
- **El interruptor de actualizaciones se guarda de verdad:** al cambiarlo solo
  quedaba en memoria y se perdía al cerrar; ahora persiste en `dicta_config.json`.

---

## Cómo se publica cada versión

- Cada versión se publica en GitHub como una **release** con su paquete portable
  descargable; **las versiones anteriores se conservan**, no se borran, para que
  puedas volver a cualquiera de ellas.
- Las notas de cada release explican, en lenguaje claro, qué cambió y por qué
  (este fichero es el resumen ordenado de todas).
- El registro técnico interno, con el detalle y las medidas de cada cambio, vive
  en `CHANGES.md`.
