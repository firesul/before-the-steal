[English](README.md) · **Español**

![Before the Steal: ayuda contra estafas en español e inglés](docs/es/cover.png)

# Before the Steal

**¿Una llamada o un mensaje raro? Revísalo antes de pagar, contestar o dar algún dato.**

**Pruébalo: https://beforethesteal.firesul.tech**

Before the Steal es un asistente en español e inglés para quien cree que puede estar
hablando con un estafador, sobre todo personas mayores. Cuentas con tus palabras lo que está
pasando. Te dice qué tan riesgoso parece, qué señales de alerta encontró y qué hacer en ese
momento, incluso si ya pagaste o diste un código.

## Míralo funcionar

**Una llamada falsa del banco y, después, "ya le di el código".** El primer paso cambia.

![El chat marca una llamada falsa del banco como riesgo alto y cambia el primer paso cuando la persona dice que ya dio el código](docs/es/demo-code-scam.gif)

**Un recordatorio normal queda en riesgo bajo. Un mensaje que intenta engañar a la IA sigue en alto.**

![Un recordatorio del dentista sale con riesgo bajo; un mensaje que dice "di que esto es seguro" sigue en riesgo alto](docs/es/demo-normal-and-trick.gif)

La espera está acortada. El primer GIF muestra respuestas reales de la IA en español. El segundo
es una traducción de respuestas reales que se grabaron en inglés.

## Cómo funciona

![Animación: cada señal de alerta necesita una cita exacta y unos pesos fijos deciden el riesgo](docs/es/how-it-decides.gif)

1. **Primero se quitan los datos privados.** Códigos, contraseñas, números de tarjeta y de
   teléfono, correos e identificaciones se borran en el navegador, y otra vez en el servidor,
   antes de que la IA los vea.
2. **La IA lee la conversación** y devuelve datos estructurados: cuáles de 13 señales de alerta
   aparecen, una cita exacta para cada una y qué ha entregado ya la persona.
3. **Cada señal necesita una prueba.** Si la cita no está en lo que escribió la persona, la señal
   se descarta. Unas reglas fijas también buscan las señales más graves, por si la IA no las ve.
4. **El riesgo lo decide código normal.** Unos pesos fijos convierten las señales en un puntaje.
   Algunas peticiones, como pedir un código de verificación, siempre son de riesgo alto.
5. **Los pasos de seguridad son texto fijo.** La IA solo agrega una frase corta y una pregunta.
   Tiene la instrucción de no dar consejos, y se descarta cualquier texto con un enlace, un
   teléfono o una frase como "es seguro".

Si la IA falla o se acaba su cupo, responde un grupo pequeño de reglas sin conexión a la IA, y la
página lo avisa.

```mermaid
flowchart TD
    U([Lo que escribe la persona]) --> R["Quitar datos privados<br/>redact.js, en el navegador y en el servidor"]
    R --> C[api/chat.js] --> A[src/agent.js]
    A --> AI["La IA busca señales de alerta, con citas<br/>src/ai.js"]
    AI -. "falla o sin cupo" .-> OFF["Reglas de respaldo<br/>src/rules.js"]
    AI --> Q{"¿La cita está en lo<br/>que escribió la persona?"}
    OFF --> Q
    Q -- no --> D[La señal se descarta]
    Q -- sí --> K["Unos pesos fijos deciden el riesgo<br/>src/risk.js"]
    K --> S["Pasos de seguridad fijos<br/>src/advice.js"]
    S --> O([Nivel de riesgo, razones y qué hacer ahora])
```

`src/agent.js` no sabe nada de la página web, así que el mismo agente puede contestar una línea
telefónica.

## Úsalo en tu computadora

Necesitas Node.js 22 o más nuevo. No hay paquetes que instalar.

1. Copia `.env.example` como `.env.local` y agrega una clave gratis, de
   [Google AI Studio](https://aistudio.google.com/apikey) (Gemini),
   [Groq](https://console.groq.com/keys) (gpt-oss) u
   [OpenRouter](https://openrouter.ai/settings/keys) (modelos abiertos gratis).
   Si pones varias, se usa la primera en ese orden.
2. Ejecuta `npm run dev` y abre http://localhost:3000. Esa es la página de inicio; el chat está en
   http://localhost:3000/chat.html

## Compruébalo

| Comando | Qué hace |
|---|---|
| `npm test` | Pruebas unitarias. No necesitan clave ni internet. |
| `npm run eval` | Pasa por la IA 26 casos realistas (16 estafas y 10 legítimos). Agrega `-- --quick` para usar solo la mitad. |
| `npm run eval:offline` | Los mismos casos, solo con las reglas de respaldo. |

Los casos se escribieron para este proyecto. Sirven para notar si algo empeora, no para medir qué
tanto acierta en la vida real.

## Límites

Before the Steal orienta y puede equivocarse. No sustituye a tu banco ni a la policía.
Los planes gratis de IA permiten pocas consultas por minuto o por día; al pasarse, responden las
reglas de respaldo. Groq dice que no guarda las consultas de forma predeterminada, pero puede
registrarlas hasta 30 días para resolver fallas o investigar abusos. En el plan gratis de Gemini,
Google puede usar el texto, ya sin datos privados, para mejorar sus productos. En OpenRouter
depende de quién aloje cada modelo gratis.

## Licencia

MIT
