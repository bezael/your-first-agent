# Tu primer agente de IA

Taller de Dominicode en la Escola d'Enginyeria de la UAB. Un agente que usa herramientas, en TypeScript, **sin ninguna dependencia en tiempo de ejecución**.

## Antes del taller (10 minutos)

1. **Node 24.** Comprueba con `node --version` (tiene que empezar por `v24`). Si no, descárgalo de https://nodejs.org/en/download eligiendo la versión 24.x. Ojo: en diciembre la LTS que sale por defecto puede ser ya la 26.
2. **Descarga este repositorio** (o el zip), abre la carpeta en tu editor y ejecuta `npm install`.
3. **Consigue tu API key de Gemini, gratis:** entra en https://aistudio.google.com/apikey con tu cuenta de Google → *Create API key*.
4. Copia `.env.example` a `.env` y pega la key en `GEMINI_API_KEY=`.
5. Ejecuta `npm run step0`. Si el modelo te contesta, estás listo.

El agente no necesita dependencias para funcionar: solo usa `fetch`, que ya viene con Node. Haz `npm install` igualmente: instala los tipos de Node y TypeScript para que tu editor no marque `process` en rojo y te autocomplete. Con `npm run typecheck` compruebas los tipos.

## Los pasos

| Comando | Qué aprendes |
|---|---|
| `npm run step0` | Un LLM solo recibe mensajes y devuelve texto. No sabe ni qué hora es |
| `npm run step1` | Una herramienta es una descripción. El modelo **pide** que la ejecutes, no la ejecuta él |
| `npm run step2` | El bucle: ejecutas, le devuelves el resultado, repites. Eso es un agente |
| `npm run agent` | Un Claude Code en miniatura: lee y escribe ficheros en `workspace/` y te pide permiso antes de escribir. Aquí añades tu herramienta en `steps/tools.ts` |
| `npm run fixer` | De juguete a sistema: un agente que arregla los bugs de `lab/` hasta que pasan los tests, y te enseña cuántos tokens ha gastado |
| `npm run eval` | Mide el fixer: lo ejecuta 3 veces desde cero y te da la tasa de éxito (`npm run eval -- 5` para 5 veces) |
| `npm run trace` | Observabilidad: la timeline de la última ejecución del fixer (qué tardó cuánto). Cada ejecución se guarda en `traces/*.jsonl`, un span por llamada al modelo y por herramienta |

## El agente del paso 3

Trabaja solo dentro de la carpeta `workspace/`, que trae dos ficheros de ejemplo (`tasks.md` y `meeting-notes.md`). Prueba a pedirle:

> Mira qué tengo en el workspace y créame un plan.md con las tareas pendientes ordenadas por fecha límite, diciendo cuántos días quedan para cada una.

Verás cómo encadena él solo `list_files`, `read_file`, `get_current_time` y `write_file`, y cómo te pregunta antes de guardar nada.

## El fixer (pasos 4 y 5)

En `lab/` hay un módulo que calcula la nota final de una asignatura (`grades.ts`) con varios bugs, y sus tests (`grades.test.ts`). La especificación está en los comentarios del principio.

1. `npm run lab:reset` → crea `lab/` a partir de `lab-template/` (no viene en el repo).
2. `npm run test:lab` → verás los tests en rojo.
3. `npm run fixer` → el agente ejecuta los tests, lee el código, lo corrige (te pide permiso) y vuelve a ejecutar los tests hasta que todo pasa. Al final imprime la traza: llamadas al modelo y tokens.
4. `npm run lab:reset` → vuelve a dejar los bugs para repetirlo.
5. `npm run eval` → lo ejecuta varias veces, cada una en una copia limpia, y comprueba él mismo que los tests pasan y que nadie los ha tocado.

Fíjate en `lib/fixer.ts`: `run_tests` solo puede ejecutar los tests (no cualquier comando), y `write_file` rechaza los ficheros de test pase lo que pase. Las reglas importantes van en el código, no en el prompt.

## Ideas para tu herramienta

- `roll_dice` — tira N dados (para que el modelo no se invente el azar)
- `count_words` — cuenta palabras o letras de un fichero (los LLM fallan con esto)
- `search_files` — busca un texto en todos los ficheros del workspace
- `get_weather` — el tiempo de una ciudad con https://open-meteo.com (gratis, sin key)
- `delete_file` — **reto:** tiene que pedir confirmación y no salir del workspace, como `write_file`
- `random_joke` — un chiste de programación en castellano de https://v2.jokeapi.dev (`/joke/Programming?lang=es&type=single`)
- `convert_currency` — cambio de divisas del día con https://api.frankfurter.dev (gratis, sin key)
- `wiki_summary` — resumen de un artículo de Wikipedia (`https://es.wikipedia.org/api/rest_v1/page/summary/<título>`)
- `pokemon` — datos de un Pokémon desde https://pokeapi.co

## Si algo falla

- **`No API key found`** → no existe el `.env` o la key está vacía.
- **`429`** → demasiadas peticiones a la vez. Espera unos segundos; si tienes `OPENAI_API_KEY`, el agente cambia solo de proveedor.
- **`Unknown file extension ".ts"`** → tu Node es antiguo. Instala Node 24.
- **Sin internet** → instala [Ollama](https://ollama.com), descarga un modelo con conexión (`ollama pull qwen3:4b`, unos 2,5 GB) y pon `PROVIDER=ollama` en el `.env`. Va más lento, pero funciona sin red.
