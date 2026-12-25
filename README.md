# 🚍 TransMi — Investigación aplicada en movilidad urbana para Bogotá

<p align="center">
  <strong>Un proyecto de investigación con fines educativos: ¿cómo sería una app de transporte público si se diseñara hoy, desde cero? TransMi es una aplicación web progresiva sobre los datos en vivo de TransMilenio y el SITP, con planeador de viajes, buses en vivo, un copiloto que te avisa antes de tu parada, un asistente con IA y un servidor MCP para usarla desde Claude, ChatGPT o Gemini.</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-16-black?logo=next.js" alt="Next.js" />
  <img src="https://img.shields.io/badge/React-19-61DAFB?logo=react" alt="React" />
  <img src="https://img.shields.io/badge/Mapbox-GL_3-4264FB?logo=mapbox" alt="Mapbox" />
  <img src="https://img.shields.io/badge/IA-API_compatible_con_OpenAI-555555" alt="IA" />
  <img src="https://img.shields.io/badge/MCP-Claude_·_ChatGPT_·_Gemini-D97757" alt="MCP" />
  <img src="https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Tailwind-4-06B6D4?logo=tailwindcss" alt="Tailwind" />
  <img src="https://img.shields.io/badge/pruebas-317_con_Vitest-6E9F18?logo=vitest" alt="317 pruebas con Vitest" />
</p>

<p align="center">
  <img src="docs/media/mapa-en-vivo.webp" width="300" alt="Mapa en vivo de TransMi: zoom desde toda Bogotá hasta la Autopista Norte, con los buses de tres rutas moviéndose en tiempo real" />
</p>

<p align="center">
  <a href="#-demo">🎬 Demo</a> ·
  <a href="#-preguntas-de-investigación">🔬 Preguntas de investigación</a> ·
  <a href="#-transmi-en-tu-ia-servidor-mcp">🔌 Servidor MCP</a> ·
  <a href="#️-arquitectura">🏗️ Arquitectura</a> ·
  <a href="#-cómo-citar">📚 Cómo citar</a>
</p>

> [!IMPORTANT]
> **Proyecto independiente, educativo y sin fines comerciales.** No es la [app oficial de TransMilenio](https://play.google.com/store/apps/details?id=com.nexura.transmilenio&hl=es_CO) ni busca reemplazarla o competir con ella. Los datos de rutas y estaciones pertenecen a TransMilenio S.A.

---

## 📄 Resumen

TransMi nació como un ejercicio para aprender a integrar APIs de mapas, diseñar interfaces mobile-first y consumir datos de transporte público. Al usar la app oficial surgió una pregunta: *¿qué tendría una app de transporte si se diseñara hoy, desde cero?* La versión 3 es un prototipo funcional que explora esa pregunta con datos reales.

El proyecto prueba ideas concretas. Una app web, sin tienda de aplicaciones, puede avisarte antes de tu parada aunque tengas el teléfono bloqueado. Puedes compartir tu viaje en vivo sin compartir la ubicación de tu celular. Un asistente de IA responde mejor cuando consulta datos en vivo en lugar de responder de memoria. Y los asistentes que la gente ya usa, como Claude, ChatGPT o Gemini, pueden consultar el transporte de una ciudad a través del protocolo MCP, sin instalar nada nuevo.

---

## 🔬 Preguntas de investigación

| Pregunta | Qué propone TransMi | Dónde verlo |
|---|---|---|
| ¿Puede una app web avisarte antes de tu parada con el teléfono bloqueado? | El teléfono congela las apps web en segundo plano, así que el **servidor sigue el bus en que vas** con los datos en vivo y te envía una notificación push antes de bajarte | [Modo viaje](#️-modo-viaje-viaje) |
| ¿Se puede compartir un viaje en vivo sin compartir tu ubicación? | El teléfono reconoce en qué bus vas (dos lecturas seguidas a menos de 150 m de un bus de la ruta) y el enlace **sigue a ese bus**, no a tu celular | [Sigue mi viaje](#️-modo-viaje-viaje) |
| ¿Qué cambia cuando un asistente de IA consulta datos reales en lugar de responder de memoria? | Un agente con **18 herramientas** sobre los datos en vivo responde con tarjetas que se pueden usar: itinerarios que se inician con un toque, tableros de llegadas y avisos de bus listos para activar | [Asistente](#-asistente-con-ia-asistente) |
| ¿Pueden los asistentes que la gente ya usa consultar el transporte de una ciudad? | Las mismas herramientas de consulta expuestas como **servidor MCP**, sin cuenta ni clave, para Claude, ChatGPT, Gemini y cualquier cliente MCP | [Servidor MCP](#-transmi-en-tu-ia-servidor-mcp) |
| ¿Cómo diseñar para planes prepago, teléfonos lentos y personas con baja visión? | Ahorro de datos (mapas bajo pedido, la mitad de consultas), tamaño de letra y más contraste | [Para todos los días](#-para-todos-los-días) |
| ¿Cómo se ve un sistema de transporte con señalética clara y color con significado? | Interfaz monocroma donde el único color viene de los datos: troncales, rutas y ocupación | [Diseño](#-diseño) |

---

## 🎬 Demo

Grabado con datos en vivo: los buses, las llegadas y el clima son reales. Casa, Trabajo y la tarjeta TuLlave son datos de demostración. Las vistas previas van aceleradas.

<p align="center">
  <img src="docs/media/inicio.webp" width="270" hspace="2" alt="Inicio: tu rutina, las llegadas en vivo y el saldo TuLlave" />
  <img src="docs/media/planear.webp" width="270" hspace="2" alt="Planeador de viajes: opciones del planeador oficial y detalle paso a paso" />
  <img src="docs/media/modo-viaje.webp" width="270" hspace="2" alt="Modo viaje: transbordo, aviso para bajarse con voz y resumen de llegada (simulación)" />
</p>

<p align="center">
  <img src="docs/media/sigue-mi-viaje.webp" width="520" hspace="2" alt="Sigue mi viaje en pantalla dividida: quien viaja y quien recibe el enlace ven el mismo bus B12 en vivo" />
  <img src="docs/media/asistente.webp" width="270" hspace="2" alt="Asistente con IA: pregunta cómo llegar al Movistar Arena y responde con una tarjeta de viaje y el clima" />
</p>

<p align="center">
  <img src="docs/media/comparar-rutas.webp" width="270" hspace="2" alt="Comparar rutas: desde la estación más cercana, tres rutas con sus buses en vivo" />
  <img src="docs/media/luz-del-mapa.webp" width="270" hspace="2" alt="Mapa 3D: edificios en 3D y la luz del mapa de día a noche" />
  <img src="docs/media/tema-oscuro.webp" width="270" hspace="2" alt="Tu movilidad, tema oscuro y letra grande" />
</p>

<p align="center">
  <img src="docs/media/computadora.webp" width="720" hspace="2" alt="Versión para computadora: al pasar el cursor por cada opción del planeador se dibuja su ruta en el mapa" />
</p>

---

## 🏗️ Arquitectura

```mermaid
flowchart LR
    subgraph Clientes
        PWA["PWA TransMi<br/>celular y computadora"]
        IAS["Claude · ChatGPT · Gemini<br/>Claude Code · Gemini CLI"]
    end
    subgraph Servidor["Next.js 16 · rutas API"]
        AS["/api/asistente<br/>agente en streaming"]
        MCP["/api/mcp<br/>MCP · Streamable HTTP"]
        TOOLS["16 herramientas de consulta<br/>+ 2 solo en la app"]
        DATA["Capa de datos<br/>normaliza y cachea"]
        LIVE["Avisos push y<br/>Sigue mi viaje"]
    end
    subgraph Fuentes["Fuentes externas"]
        TM["Datos en vivo<br/>de TransMilenio"]
        GTFS["Datos abiertos oficiales<br/>GTFS Realtime"]
        OTP["Planeador oficial<br/>OpenTripPlanner"]
        OSM["Photon · OpenStreetMap"]
        METEO["Open-Meteo"]
        BICI["Bicis públicas<br/>GBFS"]
        LLM["Proveedor de IA<br/>compatible con OpenAI"]
        TTS["Voces neuronales<br/>de Edge"]
    end
    PWA --> DATA
    PWA --> AS
    PWA --> LIVE
    IAS --> MCP
    AS --> LLM
    AS --> TOOLS
    MCP --> TOOLS
    TOOLS --> DATA
    LIVE --> TM
    DATA --> TM
    DATA -- "minutos, respaldo y desvíos" --> GTFS
    DATA --> OTP
    DATA --> OSM
    DATA --> METEO
    DATA --> BICI
    DATA --> TTS
```

- **Un solo conjunto de herramientas**: el asistente de la app y el servidor MCP usan las mismas 16 herramientas de consulta ([`src/lib/server/assistant/tools.ts`](src/lib/server/assistant/tools.ts)); un cambio en una llega a los dos. El asistente tiene dos más, para dejar listo un lugar o un aviso de bus en tu teléfono.
- **La capa de datos** normaliza las respuestas de los servicios en vivo (ocupación, rumbo, horarios) y las cachea por tiempo, para no consultar dos veces lo mismo.
- **Minutos con el tráfico que hay**: TransMilenio calcula la llegada a 35 km/h, siempre. TransMi mira cómo avanzan todos los buses de la ciudad en los datos abiertos y cuenta con lo que se están demorando en las calles que faltan ([`src/lib/server/gtfs/pace.ts`](src/lib/server/gtfs/pace.ts)).
- **Dos fuentes para los buses**: si el servicio en vivo falla o tarda más de 4 segundos, la posición, la llegada y el tablero de cada estación salen de los [datos abiertos oficiales de TransMilenio](https://gtfs.transmilenio.gov.co/manifest.json) (GTFS Realtime, sin clave). Son los mismos buses, con el mismo número; solo falta qué tan llenos van ([`src/lib/server/transit/official.ts`](src/lib/server/transit/official.ts)).
- **Tus datos viven en tu teléfono**: lugares, viajes, rutina, ajustes y tarjeta se guardan en el navegador. De lo tuyo, el servidor solo guarda los viajes que compartes y los avisos activos. Para cambiar de teléfono, los datos viajan cifrados con un código que el servidor no conoce ([`src/lib/transfer.ts`](src/lib/transfer.ts)).
- **El mapa** usa Mapbox (estilo Standard en 3D). Sin token, o si Mapbox lo rechaza, cambia solo a OpenFreeMap dibujado con MapLibre, que no necesita clave.

---

## ✨ Funcionalidades

### 🏠 Inicio
- **Tu rutina**: aprende tus viajes frecuentes (y usa Casa/Trabajo) para decirte **"Sal en 6 min"**, sumando la caminata y el próximo bus en la dirección correcta
- **Mis paradas**: fija las estaciones que usas a diario y mira sus llegadas en vivo apenas abres la app
- **Instalar TransMi**: aviso en el celular para tenerla en la pantalla de inicio, y una página (`/instalar`) con los pasos de cada teléfono y navegador, lista para compartir
- **¿A dónde vas?**: un toque para planear, con accesos a Casa, Trabajo, lugares guardados y recientes
- **Cerca de ti**: la estación de **TransMilenio** o el paradero del **SITP** más cercano (eliges cuál; recuerda tu elección) con un **tablero de llegadas en vivo** (animación tipo split-flap) que dice **qué tan lleno viene** cada bus y si el siguiente trae más espacio, y los otros paraderos a pocos pasos, como el del otro lado de la calle
- **Avísame cuando venga mi bus**: toca la campana de una ruta en su estación o paradero, elige 5, 10 o 15 minutos y cierra TransMi. El servidor mira los buses que van llegando y te envía una **notificación push**. Los avisos activos se ven y se quitan aquí
- **Tus rutas**, con aviso cuando una tiene un **desvío** reportado; cada una abre su página
- **Clima** de Bogotá con aviso de **"lluvia en ~N min"**
- **Saldo TuLlave** con cuántos viajes alcanzan según la tarifa vigente; descuenta los viajes hechos desde la última consulta y, cuando el saldo es bajo, muestra el **punto de recarga más cercano abierto ahora** (con su horario, festivos incluidos). Tu rutina también avisa si no alcanza para el pasaje

### 🧭 Planeador de viajes (`/planear`)
- Origen y destino con búsqueda de lugares (OpenStreetMap), estaciones, tu ubicación y lugares guardados
- Itinerarios del planeador oficial (OpenTripPlanner) con barra de tramos proporcional al tiempo, transbordos, caminata y **tarifa**
- **Salir ahora, salir a las… o llegar a las…**: el planeador oficial solo sabe de salidas, así que TransMi prueba varias y deja las que llegan a tiempo, primero la que sale más tarde
- Las opciones que empiezan con el mismo bus van juntas, y quedan a la vista las que ganan en algo: **Llega primero / Menos transbordos / Menos caminata**
- Los **dos próximos buses** en la estación o el paradero donde te subes, y qué tan llenos vienen
- **Bici pública** cuando una caminata es larga: si hay bicis cerca, espacio donde dejarla y te ahorra tiempo, te dice en qué estación tomarla y en cuál dejarla
- **De noche**: avisa cuando un bus es de los últimos del día y, si ya no hay servicio, muestra los primeros viajes de la mañana
- Detalle con mapa, paso a paso y paradas intermedias
- **Desvíos**: te dice si el bus de una opción va por un tramo con desvío, y si puede no parar donde te subes o te bajas

### 🛰️ Modo viaje (`/viaje`)
- Progreso en vivo sobre el **diagrama de la línea**, próxima parada y hora estimada de llegada
- **Despiértame**: vibración, sonido, voz y notificación N paradas antes de bajarte (las frases se sintetizan por adelantado para sonar al instante)
- **Avisos con la app cerrada**: el teléfono congela las apps web en segundo plano, así que el servidor sigue **el bus en que vas** (datos en vivo de TransMilenio, nunca tu ubicación) y te envía una **notificación push** antes de tu parada y al llegar, con el siguiente paso si haces transbordo. Basta con tener TransMi abierta hasta que reconozca tu bus; si no lo reconoce, avisa una vez según el tiempo estimado. En iPhone requiere TransMi instalada en la pantalla de inicio (iOS 16.4+)
- **Sigue mi viaje**: comparte un **enlace corto** (`/sigue/Xk3a9Qz2Lp`) por la app que quieras; quien lo abre ve **tu bus moviéndose en vivo**, tu hora de llegada y **el siguiente bus si haces transbordo**. Se sigue al bus (datos en vivo de TransMilenio), nunca la ubicación de tu celular: el teléfono solo informa en qué tramo y en qué bus vas. Los viajes se guardan como archivos en `.data/` (configurable con `DATA_DIR`) y se borran a los 3 días
- **Contacto de confianza**: guarda en tu teléfono el número de una persona y cada viaje empieza con un **WhatsApp listo** para ella, con el enlace para seguirte; al llegar, otro para decirle que ya llegaste. Tú los envías con un toque, y la otra persona no instala nada
- Pantalla siempre encendida (Wake Lock) y modo simulación (`/viaje?demo=1`) para probar sin moverse

### 🗺️ Mapa en vivo (`/mapa`)
- Mapbox **Standard monocromo en 3D**, con luz real del cielo de Bogotá (amanecer, día, atardecer, noche)
- **Trazado real** de cada ruta y **buses que se desplazan suavemente**, con **ocupación** (vacío / medio / lleno) y accesibilidad
- **Diagrama de línea** estilo metro con los buses moviéndose entre estaciones y tiempos de llegada por parada; si hay un **desvío**, marca las paradas que el bus puede saltarse
- Comparación de varias rutas (multi-ruta), estaciones con llegadas en vivo y capas de **puntos de recarga** y **personalización** TuLlave

### ✨ Asistente con IA (`/asistente`)
- Conversación en español con **cualquier proveedor compatible con el estándar de chat completions** (Groq, Xiaomi MiMo, OpenRouter, DeepSeek, Ollama…) y herramientas sobre los datos reales: buscar lugares, planear viajes, rutas (también por estación), troncales, zonas del SITP, llegadas, buses en vivo, saldo TuLlave, recargas abiertas ahora, viajes compartidos, desvíos, clima y tarifa
- Respuestas con **tarjetas interactivas** (itinerarios que se inician con un toque, tableros de llegadas, rutas)
- **También te deja cosas listas**: guardar un lugar ("guarda esta dirección como mi trabajo") o avisarte cuando venga un bus. No cambia nada por su cuenta: tú lo confirmas con un toque
- **Dictado por voz** (es-CO) y lectura en voz alta con voces neuronales
- Se queda en el tema: además de las instrucciones del modelo, un filtro corta cualquier respuesta que no sea sobre moverse por Bogotá (p. ej. código)

### 🔌 Conéctala a tu IA
- Las herramientas de consulta del asistente, como **servidor MCP** para Claude, ChatGPT, Gemini y otros clientes. Detalles en [TransMi en tu IA](#-transmi-en-tu-ia-servidor-mcp)

### 🔍 Explorar (`/explorar`)
- **Una sola búsqueda** para rutas, estaciones y paraderos, por código o por nombre. Las 1.236 rutas llegan en una descarga de 27 KB, así que responde mientras escribes
- Sin buscar nada ya muestra las paradas cercanas, tus búsquedas recientes, las troncales y las zonas del SITP
- **Cada ruta, estación, troncal y zona tiene su página**, con título y enlace para compartir: `/ruta/B13/portal-norte`, `/estacion/TM0002`, `/troncal/B`, `/zona/suba`
- La página de una ruta dice si está operando, **a qué hora sale el último bus o vuelve el primero**, sus paradas con los buses en vivo y cuánto falta en cada una
- Marca rutas en cualquier pantalla para **compararlas en el mapa**

### ⭐ Guardados (`/favoritos`) y ⚙️ Ajustes (`/ajustes`)
- Casa, Trabajo y lugares propios, que puedes editar y ordenar; rutas guardadas; estadísticas de **tu movilidad** (viajes, horas, km, CO₂ evitado estimado)
- Tema, tamaño de letra, contraste, luz del mapa, alarma, **voz** (Ava, Emma, Andrew o Brian, con muestra), ahorro de datos, contacto de confianza y avisos con la app cerrada, con uno **de prueba** para saber si suenan en tu teléfono
- **Pasar tus datos a otro teléfono** (`/pasar`) con un código QR o de 12 letras y números, sin crear una cuenta, y **borrar todo** lo que TransMi guarda en este

### 🎨 Diseño
- **Monocromo + color con significado**: la interfaz es negra y blanca; el único color viene de los datos (colores de troncales y rutas, ocupación)
- Tipografía de señalética: **Barlow** y **Barlow Condensed**
- **Franja del sistema**: firma visual con los 15 colores oficiales de las troncales
- Modo claro, oscuro o del sistema, sin parpadeo al cargar
- **Versión para computadora** (desde 1024 px): barra de navegación vertical con la franja del sistema como eje; mapa con panel lateral; planeador con las opciones a la izquierda y la ruta en el mapa a la derecha (al pasar el cursor por una opción se dibuja); copiloto e inicio en dos columnas. En el celular nada cambia

### 📶 Para todos los días
- **Ahorro de datos** (se activa solo si el teléfono lo pide): mapas planos y bajo pedido (mientras tanto, un **esquema del recorrido dibujado sin descargar nada**), datos en vivo con la mitad de consultas y avisos con la voz del teléfono. El catálogo de 7.400 paradas se guarda un mes en el teléfono
- **Horarios sin señal**: los de todas las rutas, y también las paradas de las que tienes guardadas
- **Tamaño de letra** (Normal, Grande, Muy grande) y **Más contraste**; la app sigue además el tamaño de letra y el contraste del teléfono
- **Festivos de Colombia** calculados en el teléfono (Ley Emiliani y Semana Santa): horarios de rutas, rutina y puntos de recarga usan el horario de domingos y festivos

---

## 🔌 TransMi en tu IA: servidor MCP

TransMi publica sus herramientas como un servidor [MCP (Model Context Protocol)](https://modelcontextprotocol.io) en `/api/mcp`. Así puedes preguntarle a Claude, ChatGPT o Gemini cómo moverte por Bogotá y te responden con los datos en vivo de TransMi, sin instalar otra app.

**Cómo está hecho**

- **Streamable HTTP sin estado**: cada solicitud crea su propio servidor y lo cierra al responder. No hay sesiones que mantener ([`src/app/api/mcp/route.ts`](src/app/api/mcp/route.ts)).
- **Solo lectura y sin cuenta**: las 16 herramientas consultan datos públicos y se marcan como de solo lectura. No se necesita clave.
- **Instrucciones para el modelo**: no inventar rutas ni horarios, preguntar dónde está la persona (el servidor no conoce su ubicación) y no repetir completo el número de la tarjeta TuLlave ([`src/lib/server/mcp.ts`](src/lib/server/mcp.ts)).
- **Enlaces de vuelta a la app**: cada viaje planeado trae un enlace que lo abre en el planeador de TransMi.

**Herramientas**

| Herramienta | Qué hace |
|---|---|
| `buscar_lugar` | Busca sitios, barrios, direcciones y estaciones de Bogotá |
| `planear_viaje` | Planea un viaje entre dos puntos, para salir o para llegar a una hora |
| `buscar_rutas` | Busca rutas por código o nombre y dice si operan ahora |
| `detalle_ruta` | Recorrido completo, horarios y si opera ahora |
| `rutas_estacion` | Rutas que paran en una estación o paradero |
| `troncales` | Troncales de TransMilenio y sus estaciones en orden |
| `zonas_sitp` | Zonas del SITP y sus rutas zonales |
| `llegadas_estacion` | Próximos buses en vivo de una estación o paradero |
| `buses_en_vivo` | Cuántos buses de una ruta circulan ahora y qué tan llenos van |
| `estaciones_cercanas` | Estaciones y paraderos más cercanos a un punto |
| `puntos_recarga_cercanos` | Puntos de recarga o personalización TuLlave, con horario y si están abiertos |
| `consultar_saldo` | Saldo de una tarjeta TuLlave y para cuántos viajes alcanza |
| `seguir_viaje` | Cómo va un viaje compartido con "Sigue mi viaje" |
| `desvios` | Desvíos reportados ahora: rutas, tramo y desde cuándo |
| `clima` | Clima actual y si va a llover en las próximas 2 horas |
| `tarifa` | Valor actual del pasaje |

**Pregúntale, por ejemplo**

- *¿Cómo llego de Portal Norte a Unicentro si salgo a las 6 p. m.?*
- *Tengo que estar en el Movistar Arena a las 8. ¿A qué hora salgo desde Suba?*
- *¿Cuándo pasa la B13 por la Calle 72?*
- *¿Qué tan llena va la K23 ahora?*
- *¿Cuánto saldo tiene mi TuLlave? Y si está bajo, ¿dónde recargo cerca del Parque de la 93?*
- *¿Mi hermana ya casi llega? Me mandó este enlace de Sigue mi viaje…*

**Cómo conectarla**

La pantalla **`/conectar`** (enlazada desde Ajustes y el asistente) explica los pasos con la dirección del sitio lista para copiar.

- **Claude (web o escritorio)**: *Configuración → Conectores → Agregar conector personalizado* y pega `https://tu-dominio/api/mcp`. Después también funciona en la app del celular
- **ChatGPT** (plan de pago, desde la web): activa *Configuración → Apps y conectores → Avanzado → Modo desarrollador*, luego *Crear*, pega la URL y elige *Sin autenticación*. En cada chat se activa desde *+ → Más → Modo desarrollador*
- **Gemini** (por ahora solo en EE. UU., en inglés y con cuenta personal de Google): en gemini.google.com, *Settings → Connected Apps → Add a custom app* y pega la URL. En el chat se usa con *@TransMi*
- **Claude Code**: `claude mcp add --transport http transmi https://tu-dominio/api/mcp`. Sirve cualquier otro cliente MCP por HTTP
- **Gemini CLI**: `gemini mcp add --transport http transmi https://tu-dominio/api/mcp`. Necesita una clave de API de Gemini: Google ya no lo atiende con la cuenta personal gratuita
- Las apps se conectan desde sus servidores, así que la URL debe ser pública y con https. Para probar en local usa Claude Code con `http://localhost:3000/api/mcp`

---

## 🔒 Privacidad y decisiones de diseño

- **Se sigue al bus, no al teléfono.** Para *Sigue mi viaje* y los avisos con la app cerrada, el teléfono solo informa en qué tramo y en qué bus vas; la posición que ven los demás es la del bus, con los datos en vivo de TransMilenio. El enlace tampoco dice de dónde saliste: solo lleva lo que falta del viaje.
- **Tus datos cambian de teléfono sin que el servidor los lea.** Se cifran en tu navegador (AES-GCM) con una clave que sale del código, y el servidor solo recibe el paquete cerrado y un nombre derivado: lo tiene en memoria, nunca en disco, hasta que el otro teléfono lo recoge o pasan 15 minutos.
- **TransMi no le escribe a nadie.** El contacto de confianza se guarda solo en tu teléfono, y el mensaje sale de tu WhatsApp cuando tú lo envías. Con un contacto elegido, el enlace de *Sigue mi viaje* se crea al empezar cada viaje, para que esté listo.
- **La rutina se calcula en el teléfono.** "Tu rutina" adivina a dónde vas con tus viajes terminados y tu Casa/Trabajo, sin enviar tu historial a ningún servidor.
- **Lo que guarda el servidor dura poco.** Los viajes compartidos se borran a los 3 días, y los avisos al terminar el viaje. Un aviso de bus se borra apenas llega (o a las 2 horas): solo guarda la parada, la ruta y la suscripción de tu teléfono, nunca tu ubicación.
- **Hay límites por dirección IP** (cada 10 minutos) donde una persona o un script podrían gastar los créditos de la IA, probar números de tarjeta o llenar el disco: 30 preguntas al asistente, 20 consultas de saldo, 150 frases de voz, 300 viajes planeados, 40 avisos de bus (3 activos por teléfono), 30 enlaces o avisos de viaje y 20 códigos para pasar datos. El servidor MCP admite 600 solicitudes, y 30 saldos.
- **El asistente no cambia nada solo.** Guardar un lugar o pedir un aviso siempre termina en un botón que tocas tú. De tus lugares guardados solo recibe Casa, Trabajo y los que nombras en la conversación.
- **El asistente no se sale del tema**, y las herramientas MCP son de solo lectura y no conocen la ubicación de quien pregunta.

---

## 🧪 Cómo se construyó y se probó

- **317 pruebas con Vitest** en 47 archivos sobre la lógica que no se ve: horas reales de salida y llegada, minutos según el tráfico, "llegar a las…", último bus, servicio después de la medianoche, rutina, saldo y viajes que alcanzan, festivos, ahorro de datos, datos en vivo vencidos, dirección de los buses, geometría, enlaces compartidos, viajes olvidados, avisos push, avisos de bus, los datos abiertos oficiales, desvíos, límites por persona, qué tan llenos vienen los buses, cuándo conviene la bici, el paso de tus datos a otro teléfono, el contacto de confianza, instalación según el teléfono, fallos de conexión, el servidor MCP y el alcance del asistente (`pnpm test`).
- **36 pruebas de punta a punta con Playwright**, cada una en teléfono y en computador, sobre la app compilada: planear un viaje, también con hora de llegada o de noche, recorrerlo parada por parada con avisos y transbordo, reconocer el bus, compartirlo, recargar a mitad de camino, pedir y quitar un aviso de bus, buscar y comparar rutas, ir de una troncal a su estación y a sus rutas, editar los lugares guardados, pasar los datos a otro teléfono y borrarlos, ver una ruta sin señal, dejarle listo el mensaje al contacto de confianza, confirmar lo que propone el asistente, y lo que se ve cuando algo falla (`pnpm test:e2e`). Las respuestas de TransMilenio son fijas, así que no dependen de los servicios en vivo.
- **Revisión automática en GitHub Actions** en cada cambio: estilo, tipos, pruebas, compilación e imagen de Docker.
- **Modo simulación** (`/viaje?demo=1`) para recorrer un viaje completo sin moverse, con avisos y voz.
- **`GET /api/asistente?probar=1`** verifica la conexión con el proveedor de IA y que el modelo sepa llamar herramientas.
- **Los videos del demo** se grabaron sobre la app funcionando con datos en vivo; *Sigue mi viaje* siguió un bus B12 real.

---

## ⚠️ Limitaciones

- **Fuentes no garantizadas**: los datos en vivo vienen de los servicios que usa la app oficial. No son una API pública con garantías, así que pueden cambiar o dejar de responder. Fuera de Colombia se necesita un proxy (`PROXY_BASE`). La posición y la llegada de los buses tienen respaldo en los datos abiertos; el planeador, el saldo y los puntos de recarga no.
- **Los minutos son una estimación**: un miércoles entre las 9:30 y las 10:20 a. m. comparamos lo que decíamos con lo que hicieron unos 5.500 buses. A 1,2 km de la parada el error mediano fue de 0,9 min; a 35 km/h, como los calcula TransMilenio, 2,0 en las troncales y 2,9 en el SITP. A 4 km sube a 1,4 y 1,8, y hasta uno de cada cinco buses llegó más de 2 minutos antes de lo dicho. No lo hemos medido en hora pico, de noche ni con lluvia.
- **Los horarios son del inicio de la ruta**: TransMilenio publica a qué hora salen el primer y el último bus, no cuándo pasan por cada parada.
- **No todos los buses dicen qué tan llenos vienen**: el 23 de diciembre de 2026 a las 11 a. m., en 11 rutas, lo decían 79 de 94. Los demás salen sin ese dato.
- **La bici es un cálculo aproximado**: a 12 km/h y con las bicis que hay en ese momento. Cuando llegues a la estación pueden haber cambiado.
- **No se ven todos los desvíos**: los avisos oficiales nombran una ruta que no pasa por las paradas del desvío, así que TransMi la deduce por las paradas y solo lo muestra cuando queda una posible. El 23 de diciembre de 2026 fueron 9 de 14.
- **El GPS de los buses llega con unos segundos de retraso**, por eso reconocer tu bus exige dos lecturas seguidas cerca de él.
- **El asistente depende del modelo**: con destinos sin una ruta directa (por ejemplo, Monserrate) puede tardar o proponer primero una opción poco útil.
- **Disponibilidad de los clientes MCP**: ChatGPT lo permite solo en planes de pago, y Gemini por ahora solo en EE. UU.
- **Sin estudios con usuarios**: es un prototipo de investigación. Sus decisiones de diseño no se han validado con pruebas de usabilidad.

---

## 🛠️ Stack Tecnológico

| Tecnología | Uso |
|---|---|
| **Next.js 16** | App Router, rutas API como capa de datos y proxy |
| **React 19** | UI con hooks |
| **TypeScript 5** | Tipado estático |
| **Tailwind CSS 4** | Sistema de diseño con tokens |
| **Mapbox GL JS 3** | Estilo Standard monocromo, 3D, capas GeoJSON |
| **MapLibre GL JS 6 + OpenFreeMap** | El mapa cuando no hay token de Mapbox. Solo se descarga si hace falta |
| **Cliente `openai` + Zod** | Asistente con herramientas en streaming sobre cualquier API compatible (host + clave + modelo) |
| **SDK de MCP** | Servidor MCP (Streamable HTTP) con las herramientas del asistente |
| **Zustand** | Estado persistente (favoritos, lugares, viajes, ajustes) con migración desde v2 |
| **Motion** | Paneles inferiores arrastrables |
| **Open-Meteo / Photon** | Clima y búsqueda de lugares sin clave |
| **@andresaya/edge-tts** | Voces neuronales de Microsoft Edge (multilingües, en español de Colombia) servidas por `/api/voz` con caché |
| **GTFS y GTFS Realtime** | Datos abiertos de TransMilenio: respaldo de los buses en vivo y desvíos |
| **GBFS** | Datos abiertos de las bicis públicas de Bogotá: bicis y espacios de cada estación |
| **uqr** | El código QR para pasar tus datos, dibujado en el teléfono |
| **web-push** | Notificaciones push con la app cerrada |
| **Vitest · Playwright** | Pruebas de la lógica y de punta a punta |

---

## 📁 Estructura del Proyecto

```
src/
├── app/
│   ├── page.tsx              # Inicio
│   ├── planear/              # Planeador A→B
│   ├── viaje/                # Modo viaje (copiloto)
│   ├── mapa/                 # Mapa en vivo
│   ├── asistente/            # Chat con IA
│   ├── explorar/             # Buscar rutas, estaciones y paraderos
│   ├── ruta/  estacion/  troncal/  zona/   # La página de cada una
│   ├── favoritos/            # Guardados y tu movilidad
│   ├── ajustes/              # Tema, letra, voz, avisos, ahorro de datos, tus datos
│   ├── pasar/                # Pasar tus datos a otro teléfono
│   ├── conectar/             # Cómo usar TransMi desde Claude, ChatGPT o Gemini (MCP)
│   ├── instalar/             # Cómo instalarla en cada teléfono y navegador
│   ├── offline/              # Lo que se abre sin conexión cuando una pantalla necesita internet
│   ├── sw.js/                # Entrega service-worker.js con la versión de cada compilación
│   ├── not-found.tsx  error.tsx  global-error.tsx   # Cuando algo no existe o falla
│   └── api/
│       ├── plan/             # Planeador (OpenTripPlanner oficial)
│       ├── geocode/          # Lugares y dirección inversa
│       ├── llegadas/         # Llegadas en vivo por estación/paradero
│       ├── live/             # Buses en vivo normalizados (ocupación, rumbo)
│       ├── eta/              # Próximos buses de una ruta en una parada
│       ├── routes/detail/    # Ruta con trazado real y paradas
│       ├── stations/         # Estaciones (+ /nearby)
│       ├── rutas/            # Todas las rutas, en una sola lista
│       ├── troncales/  zonas/  estaciones/   # Catálogo para Explorar
│       ├── puntos/           # Puntos de recarga y personalización
│       ├── clima/  info/     # Clima y tarifa
│       ├── bicis/            # Hacer una caminata en bici pública
│       ├── pasar/            # Datos cifrados que van de un teléfono a otro
│       ├── sigue/            # Enlaces cortos de "Sigue mi viaje"
│       ├── avisos/           # Avisos push con la app cerrada: tu parada y (bus/) el bus que esperas
│       ├── desvios/          # Desvíos reportados, por ruta
│       ├── asistente/        # Asistente (streaming NDJSON)
│       └── mcp/              # Servidor MCP para Claude, ChatGPT, Gemini y otros clientes
├── components/
│   ├── transit/              # RouteBadge, LineDiagram, ArrivalBoard, SegmentBar…
│   ├── mapa/  plan/  trip/  explorar/  ruta/  estacion/  guardados/  ajustes/   # Piezas de cada pantalla
│   ├── assistant/            # Chat, tarjetas, voz
│   ├── pwa/                  # Instalar, versión nueva, sin conexión
│   └── home/  places/  brand/  layout/  ui/
├── lib/
│   ├── server/
│   │   ├── upstream.ts       # Conexión con TransMilenio: tiempo límite, caché y errores
│   │   ├── transit/          # Sus datos ya limpios, por tema: estaciones, rutas, en vivo, planeador…
│   │   ├── gtfs/             # Datos abiertos oficiales: posiciones, velocidad de las calles, desvíos y catálogo
│   │   └── assistant/  tripAlerts/  busAlerts/   # Asistente y MCP, avisos push
│   ├── api.ts                # Cómo piden datos todas las pantallas
│   ├── transfer.ts  wipe.ts  # Pasar tus datos a otro teléfono, o borrarlos
│   ├── geo.ts  schedule.ts  color.ts  mapbox.ts
├── services/                 # Catálogos que se guardan en el teléfono
├── stores/app.ts             # Estado persistente
├── service-worker.js         # Abrir sin señal, versiones nuevas y notificaciones
└── hooks/                    # useLiveData, useGeolocation, useInstall…
scripts/                      # Actualizar el catálogo de los datos abiertos
e2e/                          # Pruebas de punta a punta (Playwright)
docs/media/                   # Vistas previas animadas del README
```

---

## 🚀 Instalación y Uso

```bash
pnpm install
cp .env.example .env.local   # completa las variables
pnpm dev                     # http://localhost:3000
pnpm test                    # pruebas de la lógica (Vitest)
pnpm lint && pnpm typecheck  # estilo y tipos
```

Para las pruebas de punta a punta, compila primero y deja que Playwright descargue su navegador (o usa el tuyo con `PLAYWRIGHT_CHANNEL=msedge` o `chrome`):

```bash
pnpm exec playwright install chromium
pnpm build && pnpm test:e2e
```

El catálogo de los datos abiertos (qué rutas oficiales tiene cada código, sus calles y sus paradas) viene en el repositorio. Actualízalo de vez en cuando, o si a una ruta nueva le faltan los minutos con tráfico, el respaldo o los desvíos:

```bash
pnpm gtfs            # descarga el GTFS oficial (115 MB) y lo rehace
```

### Con Docker

```bash
docker build -t transmi --build-arg NEXT_PUBLIC_MAPBOX_TOKEN=pk.… .
docker run -d -p 3000:3000 --env-file .env -v transmi-data:/data transmi
```

- El token de Mapbox se elige **al construir**, porque queda dentro de las páginas. Sin él, el mapa usa OpenFreeMap. Las demás variables se leen al iniciar y nunca entran en la imagen.
- En `/data` quedan los viajes compartidos, los avisos y las llaves push: consérvala en un volumen.
- Usa **un solo contenedor**: los avisos con la app cerrada se siguen en memoria.

### Variables de entorno

| Variable | Requerida | Descripción |
|---|---|---|
| `NEXT_PUBLIC_MAPBOX_TOKEN` | ❌ Recomendada | Token de [Mapbox](https://account.mapbox.com/access-tokens/) para el mapa. Sin él se usa OpenFreeMap, con menos detalle en 3D y sin la luz de cada hora |
| `BUS_API_TOKEN` | ❌ Opcional | Token del proxy (`x-auth-token`) para los datos en vivo |
| `TM_DEVICE_UUID` | ✅ Para datos en vivo | `uuid` de una instalación de TransMiApp. Si el servicio no lo acepta, los datos en vivo responden 403 |
| `PROXY_BASE` | ❌ Opcional | Proxy para la API en vivo cuando se despliega fuera de Colombia |
| `AI_BASE_URL` | ❌ Opcional | Host de una API compatible (p. ej. `https://api.groq.com/openai/v1`, `https://api.xiaomimimo.com/v1`) |
| `AI_API_KEY` | ❌ Opcional | Clave de ese proveedor (vacía para servidores locales como Ollama) |
| `AI_MODEL` | ❌ Opcional | Modelo con soporte de *tools* (p. ej. `openai/gpt-oss-120b` en Groq, `mimo-v2.6-flash` en MiMo) |
| `AI_FALLBACK_BASE_URL` · `_API_KEY` · `_MODEL` | ❌ Opcional | Segundo proveedor que responde si el principal falla |
| `AI_REASONING_EFFORT` · `AI_MAX_TOKENS` | ❌ Opcional | Parámetros estándar, solo se envían si los defines |
| `NEXT_PUBLIC_MAP_PROVIDER` | ❌ Opcional | `mapbox` o `openfreemap`. Sin definir: Mapbox si hay token, con cambio automático a OpenFreeMap si Mapbox lo rechaza |
| `DATA_DIR` | ❌ Opcional | Carpeta de los viajes compartidos y de los avisos (por defecto `./.data`) |
| `TRUSTED_PROXIES` | ❌ Opcional | Proxies con IP pública delante de la app, para reconocer la IP de cada persona en los límites de solicitudes. Por defecto `1`; con Cloudflare delante de nginx, `2` |
| `APP_BUILD` | ❌ Opcional | Nombre de la versión al compilar (`pnpm build`), por ejemplo el commit. Sin definir, cada compilación es una versión distinta. Defínela si compilas el mismo código en varios servidores |
| `VAPID_PUBLIC_KEY` · `VAPID_PRIVATE_KEY` | ❌ Opcional | Llaves de las notificaciones push. Sin definir, se generan solas la primera vez y se guardan en `DATA_DIR/vapid.json` |
| `VAPID_SUBJECT` | ❌ Opcional | Contacto para los servicios push (`mailto:…` o `https://…`). Por defecto, la dirección https del sitio |

Para verificar la conexión y que el modelo llame herramientas: `GET /api/asistente?probar=1`.

#### TransMi como app instalada

- **Necesita HTTPS** (o `localhost`) y una compilación de producción: con `pnpm dev` el service worker se quita para no servir código viejo.
- **Abre sin señal**: Inicio, tu viaje, Planear, Explorar, Guardados y Ajustes quedan guardados en el teléfono. También la página de cualquier ruta con su horario, y las paradas de las que tienes guardadas. Los buses en vivo, el mapa y los viajes nuevos sí necesitan internet.
- **Versiones nuevas**: al publicar, quien tenga la app abierta ve “Hay una versión nueva · Actualizar” en Inicio, Guardados o Ajustes, nunca en medio de un viaje. Si no la toca, se actualiza al cerrar y volver a abrir.
- Si usas una CDN, `/sw.js` no debe quedar en su caché: la app lo entrega con `Cache-Control: no-cache`.

#### Sobre `PROXY_BASE`

Las rutas que consultan datos en vivo (`/api/live`, `/api/llegadas`, `/api/eta`, `/api/puntos`, `/api/saldo`…) usan `PROXY_BASE` si está definido:

```
PROXY_BASE?url=https://transmi-app.transmilenio.gov.co/endpoint
```

El planeador (`/api/plan`) siempre llama directo: el servicio de planeación rechaza las solicitudes que llegan por el proxy.

---

## 🎓 Aprendizajes Clave

1. **Mapbox GL 3**: estilo Standard configurable, capas por *slot*, interpolación de marcadores
2. **Next.js App Router**: rutas API como capa de normalización con caché por TTL
3. **IA aplicada**: un agente con herramientas sobre datos reales, en streaming, con tarjetas de UI
4. **Protocolo MCP**: las mismas herramientas del agente, publicadas para que otros asistentes las usen
5. **APIs del navegador**: geolocalización continua, Wake Lock, vibración, voz (Speech Synthesis / Recognition), notificaciones push
6. **Diseño de sistemas**: señalética, color con significado y un diagrama de línea como pieza central

---

## 📚 Cómo citar

Si usas TransMi como referencia en un trabajo académico, puedes citarlo así (GitHub también ofrece *Cite this repository* a partir de [`CITATION.cff`](CITATION.cff)):

```bibtex
@software{transmi,
  author = {andresayac},
  title  = {TransMi: investigación aplicada en movilidad urbana para Bogotá},
  url    = {https://github.com/andresayac/transmi-app},
  note   = {Proyecto educativo independiente; no es la app oficial de TransMilenio}
}
```

---

## 📄 Licencia

Este proyecto es de uso **exclusivamente educativo**. No cuenta con licencia comercial. Los datos y la marca TransMilenio pertenecen a **TransMilenio S.A.**

---

<p align="center">
  <em>Hecho con ❤️ como proyecto de investigación y aprendizaje — Bogotá, Colombia 🇨🇴</em>
</p>
