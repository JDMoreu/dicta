# Dicta — dictado y transcripción de voz 100 % local

[![Release](https://img.shields.io/github/v/release/JDMoreu/dicta?label=release&color=2ea44f)](https://github.com/JDMoreu/dicta/releases/latest)
[![Windows 10/11](https://img.shields.io/badge/Windows-10%2F11-0078D6?logo=windows&logoColor=white)](#requisitos)
[![Licencia MIT](https://img.shields.io/badge/licencia-MIT-blue)](LICENSE)

Pulsas **Alt+Q**, hablas y vuelves a pulsar: el texto aparece donde tengas el
cursor. También graba reuniones y transcribe audios y vídeos. Todo ocurre en tu
equipo: **el audio y el texto no salen de tu PC**.

![Demo: se añade un audio, se transcribe con barra de progreso y el texto queda en el panel](demo/dicta-demo.gif)

*Esa es la demo completa (1 min, sin recortes): se añade un audio, se transcribe solo y el resultado
aparece en el panel. El [vídeo original (1 min)](https://github.com/JDMoreu/dicta/releases/download/v1.0.7/Dicta_demo.mp4)
está adjunto en la release.*

## Qué hace

- **Dictado (Alt+Q)** — el texto se inserta en la ventana activa al parar de
  hablar (o tras una pausa). Al dictar aparece arriba la **isla**, una muesca
  pequeña con la onda de tu voz. **Alt+E** cancela el dictado en curso.
- **Reunión** — graba el **audio del sistema** (o solo el de una aplicación
  concreta, p. ej. Teams o el navegador) **y tu micrófono** en un `.wav` estéreo,
  y transcribe la reunión **en vivo**. Separa a los hablantes en dos: **Yo** (tu
  micrófono) y **Remotos** (el audio del sistema). Al parar, identifica a cada
  participante remoto. La transcripción se guarda en `textos\` con el formato
  `**Nombre** [hh:mm:ss]: texto`.
- **Audios y documentos** — sueltas wav, flac, ogg, mp3 o m4a y se transcriben en
  cola con barra de progreso y vista previa de la onda. Cada uno deja un
  documento que puedes leer, editar, descargar en `.md` o `.txt`, o borrar.
- **Diccionario** — los términos y nombres propios que dictas a menudo, para que
  salgan bien escritos.

### Identificación de hablantes

Es automática y siempre activa. Al parar una reunión, Dicta separa a las personas
del canal remoto (la voz que sale de tu sistema) y las etiqueta como **User 1**,
**User 2**… Se hace en tu PC, con modelos de sherpa-onnx que se descargan la
primera vez. En CPU tarda unos 6 minutos por cada hora de audio (medido en un Ryzen
5 5500GT). Si falla, la reunión se queda con las etiquetas **Yo** y **Remotos**.

- **Tu voz es «Yo».** Lo que entra por tu micrófono aparece como **Yo** en la
  transcripción, sin configurar nada.
- **Solo quien habla.** Un hablante remoto aparece únicamente si tiene una
  intervención real en la reunión.
- **Renombrar y fusionar.** En el bloque **Hablantes**, debajo de la
  transcripción, cambia el nombre de cualquier hablante, incluido «Yo», con su
  campo de texto (p. ej. «User 1» → «Ana») y pulsa **Renombrar** o Intro. También
  puedes fusionar dos que son la misma persona. El `.md` se regenera con los
  cambios.
- **Participantes.** El número de participantes se estima solo. El método puede
  sobresegmentar: a veces divide a una persona en dos. Corrígelo fusionando.
- **Ediciones a mano.** Regenerar el `.md` (al renombrar, fusionar o al terminar
  la identificación) **pierde lo que hayas editado en el texto**. Si el `.md` cambió
  desde la última generación, el panel te avisa y pide confirmación antes de
  regenerarlo. Haz tus correcciones de texto después de identificar a los hablantes.
- **Límite.** La separación de varias personas en el canal remoto es automática
  y puede equivocarse: a veces divide a una persona en dos o mezcla a dos.
- **Sensibilidad en vivo.** La clave `meeting_speaker_ratio` (por defecto 1,5, entre
  1 y 10) ajusta cuándo «Yo» pasa a «Remotos» mientras se graba. Súbela si se
  atribuyen de más al remoto. Sin campo en Ajustes: se edita en `dicta_config.json`.
- **Reuniones largas.** Las de más de 4 horas no se identifican automáticamente:
  se queda la transcripción en `textos\` con las etiquetas **Yo** y **Remotos**.

## Cómo se usa (sin instalar nada)

1. Descarga **`dicta-portable-1.2.0-windows-x64.zip`** desde
   [Releases](https://github.com/JDMoreu/dicta/releases/latest).
2. Descomprímelo en una carpeta escribible (p. ej. `%LOCALAPPDATA%\Programs\dicta`).
3. Ejecuta **`dicta.exe`** y acepta el aviso de administrador.

No hace falta Python ni instalar nada más, pero **la carpeta se distribuye
completa**: el `.exe` solo no arranca. Si el modelo de whisper que elijas no está
en `models\`, se descarga solo la primera vez desde HuggingFace.

### Notas honestas

- **Ventanas elevadas.** Si la aplicación donde quieres pegar corre como
  administrador, Dicta tiene que correr igual: el `.exe` ya pide permisos al
  abrir; desde el código, arráncalo con `run.bat` y acepta el aviso de UAC.
  Windows bloquea la automatización entre procesos de distinto nivel, así que no
  hay forma de evitarlo. No hay que desactivar Windows Defender.
- **El panel** usa Chrome o Edge en modo aplicación (o WebView2). Sin ninguno de
  ellos el dictado y las transcripciones funcionan igual, pero los ajustes quedan
  solo en el menú de la bandeja.
- **Windows 11 esconde los iconos nuevos de la bandeja.** Si no ves el de Dicta
  junto al reloj: Configuración → Personalización → Barra de tareas → Otros
  iconos de la bandeja del sistema → Dicta.

## Ajustes (panel)

Secciones **Dictado**, **Diccionario**, **Reunión**, **Audios y documentos**,
**Atajos de teclado** y **Apariencia**. En el pie, el motor activo y la versión
(`Actualizado · v1.2.0`).

| Dictado: idioma, motor, modelo y micrófono | Reunión: grabando sistema + micrófono |
|---|---|
| ![Pantalla de Dictado](demo/panel-dictado.png) | ![Pantalla de Reunión](demo/panel-reunion.png) |

## Motor de transcripción

- **Automático** — lo mejor disponible: CUDA si hay NVIDIA, si no Vulkan, si no CPU.
- **GPU Vulkan** — vale para **AMD, Intel y NVIDIA**; carga el modelo una vez en
  la GPU y cada dictado es una petición local. En una RX 9070, `turbo` transcribe
  10 s en **~0,17 s** (≈60× tiempo real).
- **GPU CUDA** — para NVIDIA, colocando ese build en `whisper_cuda\`.
- **CPU** — respaldo universal.

Modelos `tiny`, `base`, `small`, `medium` y `turbo` (recomendado con GPU): se
descargan al seleccionarlos.

## Privacidad

**El audio y el texto nunca salen del equipo.** La única conexión que la app abre
por sí sola es la **comprobación de versión**: un `GET` anónimo a la lista
pública de releases de GitHub, sin ningún dato tuyo. Viene activada por defecto y
se puede desactivar con su interruptor. Lo demás lo inicias tú: la descarga de un
modelo que falte y la de una actualización si pulsas el botón.
Los modelos de identificación de voz (sherpa-onnx, desde GitHub) se descargan una
sola vez, la primera vez que usas esa función, igual que los de whisper. Sin enviar
audio ni texto.

## Desde el código

```bat
git clone https://github.com/JDMoreu/dicta && cd dicta
py -3.12 -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
run.bat            :: abre el panel y queda en la bandeja
```

Los binarios de whisper.cpp (`whisper_vulkan\`, `whisper_bin\`) y los modelos
(`models\*.bin`) no se versionan. Opciones útiles de `run.bat`:

```bat
run.bat --mode hold            :: mantener Alt+Q pulsada mientras hablas
run.bat --hotkey ctrl+alt+d    :: otra combinación
run.bat --engine vulkan        :: auto | vulkan | cuda | cpu
run.bat --model turbo          :: más precisión (recomendado con GPU)
run.bat --file ruta\audio.flac :: prueba rápida con un archivo
run.bat --list-mics            :: lista micrófonos
run.bat --no-panel             :: no abrir los ajustes al arrancar
```

Atajos globales: **Alt+Q** dicta, **Alt+E** cancela y **Ctrl+Alt+P** abre los
ajustes. Los tres se cambian en el panel.

Para el ejecutable portable:

```bat
build_exe.bat      :: crea dist\dicta\dicta.exe (onedir, sin consola, manifiesto de admin)
```

`dist\dicta\` se distribuye **completa** (el `.exe` solo no arranca): dentro va
`_internal\` con `panel\` y los motores. `models\` es **externa** y se copia
aparte. Instálalo en una carpeta escribible; en `Program Files` el perfil del
panel necesita permisos de escritura.

## Arquitectura (resumen)

- El atajo usa una cola: el hilo detector no toca Tk, el foco ni la
  transcripción; los cambios de estado y el pegado se aplican desde Tk.
- Inserción por UI Automation (`ValuePattern.SetValue`) y Ctrl+V como respaldo;
  el texto queda en el portapapeles aunque el pegado automático se rechace.
- El panel es same-origin: `dicta.py` sirve `panel/` y la API (`GET /state`,
  `POST /rpc`) en `127.0.0.1:47810`, solo en local, sin CORS ni puentes.
- La isla es una ventana *layered* con transparencia real por píxel
  (`dicta_ui.py` sobre `dicta_layered.py`): un solo DIB cuyo tamaño se recrea
  para que coincida con el fotograma, y `WM_NCHITTEST` devolviendo
  `HTTRANSPARENT` sobre los píxeles transparentes.
- Todo el Win32 lleva `argtypes`/`restype` declarados: sin eso ctypes trunca los
  punteros y las ventanas no llegan a crearse.
- La captura por aplicación (`dicta_capture.py`) es WASAPI *process loopback* en
  `ctypes` puro, sin instalar nada; si falla, la reunión sigue con el micrófono.
- `whisper-server` **ignora el flag `-l`** al arrancar: el idioma y el prompt
  viajan en cada petición, así que cambiar de idioma o el diccionario no reinicia
  nada.
- Un solo lenguaje recorre la app: **la onda de la isla** (cápsulas con degradado
  cian → azul → violeta) y **la marca del icono** —tres barras azules que
  terminan en un cursor de texto—, dibujada por `dicta_icon` para la bandeja, el
  icono de la ventana y el favicon.

## Requisitos

- Windows 10/11 de 64 bits.
- El portable: nada más. Desde el código: Python 3.12, y Chrome o Edge para el panel.
- La primera vez se descarga el modelo de whisper elegido (p. ej.
  `large-v3-turbo`, ~574 MB).

## Licencia

MIT — ver [LICENSE](LICENSE).

Identificación de voz con modelos [TitaNet-small](https://github.com/k2-fsa/sherpa-onnx/releases/tag/speaker-recongition-models) (`nemo_en_titanet_small`) (NVIDIA, [CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/)) y pyannote segmentation 3.0 (MIT) vía sherpa-onnx (Apache-2.0).
