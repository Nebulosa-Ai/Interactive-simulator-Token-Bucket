# Token Bucket Rate Limiter Simulator

Simulador interactivo del algoritmo **Token Bucket** para comprender cómo se controla la frecuencia de peticiones a una API. Permite modificar la capacidad de la cubeta y su tasa de recarga, generar solicitudes individuales o en ráfaga y observar en tiempo real cuáles son aceptadas o rechazadas.

La interfaz también muestra una representación de las respuestas HTTP (`200 OK` y `429 Too Many Requests`), cabeceras relacionadas con el límite de solicitudes y métricas de actividad.

> **Nota:** Este proyecto es un simulador ejecutado en el navegador. Las respuestas HTTP y sus cabeceras se representan visualmente; no constituye por sí mismo un servidor API ni aplica límites a solicitudes de un servicio externo.

## Características

- **Simulación del algoritmo Token Bucket:** los tokens se consumen al procesar solicitudes y se regeneran con el paso del tiempo.
- **Estado independiente por cliente:** permite observar cubetas y contadores separados para distintos clientes/API Key.
- **Configuración dinámica:** modifica la capacidad máxima (`capacity`) y la tasa de recarga (`refill_rate`).
- **Pruebas de solicitudes:** genera una petición individual o una ráfaga de peticiones.
- **Tráfico automático:** activa tráfico periódico y ajusta su frecuencia.
- **Visualización de la cubeta:** muestra los tokens disponibles y el progreso de recarga.
- **Inspector HTTP:** presenta ejemplos de respuestas `200 OK` y `429 Too Many Requests`, junto con cabeceras como `X-Client-ID`, `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset` y `Retry-After`.
- **Registro de eventos:** muestra solicitudes aceptadas y rechazadas con su hora y cliente.
- **Telemetría en tiempo real:** gráfica solicitudes aceptadas, rechazadas y nivel de tokens.
- **Controles de reinicio y limpieza:** permite reiniciar la simulación y limpiar el registro de eventos.

## ¿Qué es Token Bucket?

Token Bucket (cubeta de tokens) es un algoritmo de control de tráfico. Una cubeta almacena tokens hasta un máximo definido. Cada solicitud necesita consumir un token para ser aceptada. Los tokens se reponen progresivamente a una tasa determinada.

Esto permite controlar la frecuencia promedio de solicitudes y, al mismo tiempo, admitir ráfagas mientras existan tokens disponibles.

### Parámetros principales

| Parámetro | Descripción |
|---|---|
| `capacity` | Cantidad máxima de tokens que puede almacenar la cubeta. |
| `refill_rate` | Velocidad a la que se agregan tokens, expresada en tokens por segundo. |
| `tokens` | Cantidad de tokens disponibles en un momento determinado. |
| `elapsed` | Tiempo transcurrido desde la última recarga. |

### Fórmula de recarga

```text
elapsed = now - last_refill_timestamp
tokens = min(capacity, tokens + elapsed * refill_rate)
```

La función `min` evita que la cantidad de tokens supere la capacidad máxima de la cubeta.

### ¿Qué ocurre cuando llega una solicitud?

1. El simulador calcula cuánto tiempo pasó desde la última recarga.
2. Actualiza los tokens disponibles, sin superar `capacity`.
3. Si hay al menos un token, consume uno y acepta la solicitud (`200 OK`).
4. Si no hay tokens suficientes, rechaza la solicitud (`429 Too Many Requests`) y calcula un tiempo estimado para volver a intentarlo (`Retry-After`).

## Respuestas HTTP representadas

### Solicitud aceptada

Cuando hay tokens disponibles, el simulador representa una respuesta `200 OK` e incluye información como:

- `X-Client-ID`
- `X-RateLimit-Limit`
- `X-RateLimit-Remaining`
- `X-RateLimit-Reset`

### Solicitud rechazada

Cuando la cubeta no tiene tokens suficientes, representa una respuesta `429 Too Many Requests`. También muestra `Retry-After`, que indica cuánto tiempo debería esperar el cliente antes de volver a intentar la solicitud.

Estas respuestas y cabeceras son una representación didáctica generada por el simulador en el navegador.

## Tecnologías utilizadas

- **HTML5:** estructura de la interfaz.
- **CSS3:** estilos personalizados, animaciones y barra de desplazamiento.
- **JavaScript:** lógica del algoritmo, controles, actualización de la interfaz y simulación del tráfico.
- **Tailwind CSS:** utilidades de diseño para colores, distribución, espaciado y diseño adaptable.
- **Canvas API:** dibujo de la gráfica de telemetría.
- **Google Fonts:** tipografías Inter y JetBrains Mono.

Tailwind CSS y las fuentes de Google se cargan mediante CDN, por lo que se necesita conexión a Internet para que esos recursos externos se visualicen correctamente.

## Estructura del proyecto

```text
token-bucket-rate-limiter/
├── index.html
├── styles.css
├── app.js
└── README.md
```

- `index.html`: estructura de la aplicación y referencias a los recursos.
- `styles.css`: estilos personalizados.
- `app.js`: lógica de simulación e interacción.
- `README.md`: documentación del proyecto.

## Cómo ejecutar el proyecto

No requiere instalación de dependencias ni un proceso de compilación.

1. Descarga o clona este repositorio.
2. Comprueba que `index.html`, `styles.css` y `app.js` estén en la misma carpeta.
3. Abre `index.html` en un navegador moderno.
4. Para cargar Tailwind CSS y las fuentes externas, mantén la conexión a Internet.

También puedes ejecutarlo con la extensión **Live Server** de Visual Studio Code.

## Pruebas sugeridas

### 1. Observar una solicitud aceptada

Con tokens disponibles, envía una solicitud individual y observa cómo disminuye la cantidad de tokens y cómo aparece el estado `200 OK`.

### 2. Agotar la cubeta

Envía varias solicitudes seguidas o una ráfaga hasta consumir los tokens. Las solicitudes posteriores se mostrarán como `429 Too Many Requests`.

### 3. Observar la recarga

Cuando la cubeta esté vacía, espera y observa cómo se regeneran los tokens según `refill_rate`.

### 4. Comparar tráfico y recarga

Configura una tasa de recarga baja y una frecuencia de tráfico superior. Observa cómo se agotan los tokens y aumenta la cantidad de solicitudes rechazadas.

### 5. Comparar clientes

Cambia de cliente/API Key y observa cómo se mantienen estados y contadores independientes en la simulación.

## Alcance y limitaciones

- La simulación se ejecuta en el navegador y utiliza estado local en memoria.
- No envía solicitudes a una API real ni implementa un middleware de limitación de tráfico en un servidor.
- Los datos y las métricas se reinician al recargar la página.
- Tailwind CSS y Google Fonts dependen de recursos externos cargados por CDN.

## Objetivo del proyecto

Proyecto educativo para explorar el funcionamiento de **Token Bucket**, practicar conceptos de control de tráfico de APIs y visualizar el efecto de diferentes capacidades, tasas de recarga y patrones de solicitudes.

---

**Autor:** Tu nombre  
**Repositorio:** Token Bucket Rate Limiter Simulator
