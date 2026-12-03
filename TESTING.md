# Batería de regresión — A320 Interview Trainer

Batería única acordada entre Claude y Codex tras la ronda 2 de auditoría, para
dejar de descubrir regresiones después de publicar. Cada caso nació de un bug
real encontrado durante el desarrollo o la auditoría (se referencia el ID
original). Cualquier bug nuevo que se encuentre se agrega aquí de forma
permanente antes de darlo por cerrado, y esta batería completa se corre
después de cualquier cambio al motor de evaluación, al saneamiento de estado
o a la integridad del banco.

## Cómo correrla (un solo comando)

```powershell
powershell -ExecutionPolicy Bypass -File tests\run.ps1
```

`tests/run.ps1` primero revisa la integridad de los datos con
`node tests/data-integrity.js` (si el equipo no tiene Node, avisa y sigue; ver
sección 17). Después arma una copia temporal de `index.html` con la batería al
final (las secciones de `tests/suite/`, unidas en orden de nombre), le copia
al lado los archivos que carga (`css/`, `data/`, `js/`, íconos; ver sección 13)
y la abre en Chrome o Edge sin ventana. Los casos corren dentro de la propia
app, con acceso a sus funciones y a su estado real. Termina en ~10 s con
`OK 114/114 casos...` (código 0) o con la lista de casos que fallan y su
mensaje (código 1). La app publicada no se modifica.

Está comprobado que detecta regresiones: rompiendo a propósito siete de los
arreglos de abajo, falló en los casos correspondientes. Ejecútala **antes de
cada commit** que toque la app (`index.html`, `css/`, `data/` o `js/`), y
agrega un caso por cada bug nuevo en la sección que corresponda de
`tests/suite/` (con el ID del hallazgo en el nombre). `00-arnes.js` abre la
batería con los ayudantes (`T`, `ok`, `eq`, `reset`…) y `99-ejecucion.js` la
cierra: los demás archivos son fragmentos de esa misma función.

Lo que esta batería **no** cubre: aspecto visual, tamaños en pantalla y
comportamiento real del micrófono/voz en un teléfono; eso se verifica a ojo
en el navegador o el dispositivo. Si dos verificaciones distintas (por ejemplo
el harness de Codex y esta) divergen en un caso de aquí, ese es el bug a
resolver primero, antes de seguir auditando.

## 1. Guardar, cerrar y recuperar el progreso

- **A07** — si `localStorage.setItem` falla (cuota llena / modo privado),
  `saveState()` devuelve `false` y se muestra un toast de error una sola vez
  por sesión; nunca se anuncia éxito si la escritura no ocurrió.
- **REG-01** — registrar 10 respuestas correctas y 1 incorrecta con
  `recordTechnical()`, guardar, recargar (o pasar por
  `sanitizeStatEntry` directamente). Esperado: `lastResult` sigue siendo `0`/`1`
  (nunca `null` por ser numérico en vez de booleano), el streak se preserva, y
  una respuesta correcta adicional después de recargar sigue incrementando el
  streak en vez de reiniciarlo en 1. "Mis errores"/débiles no deben perder
  entradas por esto.
- **A01/A06** — `localStorage` con `{"stats":null}` o `{"best":null}` no debe
  impedir que `renderHome()` cargue (antes tiraba `TypeError`).

## 2. Recuperar sesiones antiguas (resume)

- **A03** — `appState.resume.bankFingerprint` distinto de `BANK_FINGERPRINT`
  (incluyendo `null`/ausente, no solo un valor incorrecto) invalida el resume
  y muestra el toast de banco actualizado, sin dejar continuar con contenido
  desactualizado. Un fingerprint que sí coincide debe resumir con normalidad.
- **A06** — un resume con una pregunta `options:null` o con `correct` fuera de
  rango debe ser rechazado por completo por `sanitizeResume` (no debe llegar a
  `renderQuestion()` y crashear en `.map()`). Un resume válido cuyo
  `answers`/`counted`/`ratings`/`revealed` tiene una longitud distinta a
  `questions.length` debe conservar las preguntas pero descartar ese campo
  puntual (el fallback existente genera un arreglo nuevo del tamaño correcto).
  Una pregunta de modo `interview`/`oral` solo necesita algún campo de texto
  (`q`/`oral_q`/`scenario_q`), no `options`.

## 3. Importar datos dañados sin perder datos válidos

- **A01/A06** — `looksLikeValidBackup` debe rechazar `{"stats":null}` (o
  cualquier campo presente con el tipo equivocado) **antes** de tocar
  `appState`; el progreso previamente guardado debe seguir intacto después de
  un intento de importación inválido, sin importar lo que diga el toast.
- **A01** — un payload de import con HTML/`<script>` inyectado en un campo de
  texto (nombre, label, etc.) no debe insertarse sin escapar en ningún
  `innerHTML` (resume total/índice, mejor puntaje, contador de débiles).

## 4. Responder preguntas y conservar las claves correctas

- **A02** — las preguntas DGAC nunca deben mezclar el orden de sus
  alternativas (algunas referencian "A y B" literalmente); el resto del banco
  sí debe variar el orden entre sesiones. El índice de la respuesta correcta
  debe seguir apuntando al texto correcto en ambos casos.
- **MCQ-01** — `qid(sistema, pregunta)` no debe repetirse dentro de las
  ~1123 preguntas del banco principal; `bankIntegrity()` debe marcar un
  duplicado inyectado como incidencia y volver a reportar cero incidencias
  una vez removido.
- **A14** — un `RAW_SYSTEMS` con un sistema `null`, o con `questions` no-array
  (ej. `{}`), no debe crashear `enrich()`: el sistema `null` se omite, y
  `questions` no-array se trata como lista vacía en vez de tirar `TypeError`.

## 5. Iniciar y detener el micrófono

- Fix original de la sesión — el permiso de micrófono se pide una sola vez
  por sesión de práctica oral, no en cada pregunta.
- **A05** — salir con el botón de marca del encabezado (`goHome()`, alcanzable
  desde cualquier pantalla) debe detener cualquier grabación/reconocimiento
  activo, igual que `exitOralVoice()`/`exitSession()`.
- **A05** — si el usuario navega fuera de la pantalla de práctica oral
  mientras el permiso de micrófono todavía está pendiente, y el permiso se
  resuelve después, no debe arrancar un reconocimiento de voz "vivo" sobre una
  pantalla ya abandonada (`oralGeneration` debe haber cambiado y bloquear el
  arranque tardío).

## 6. Evaluar respuestas orales: correctas, incorrectas, negadas, contradictorias

- Las 32 preguntas de `ORAL_VOICE_BANK` deben puntuar ≥9.5/10 contra su propio
  texto de referencia (regresión base, correr después de cualquier cambio al
  motor).
- Una respuesta deliberadamente incorrecta/vacía debe puntuar bajo.
- **A04 — ENG FIRE, negación total de los 5 memory items**
  ("No pondria thrust lever a idle. No pondria eng master a off. No
  presionaria fire pushbutton. No esperaria 10 segundos. No creo que n1
  disminuye.") en `ov_engfire`: los 5 pasos deben quedar en `missing`, score
  bajo (no ~9/10 como en el bug original).
- **A04 — autobrake, afirmación de un término requerido negado**
  ("Aplica presion fija automaticamente segun el modo seleccionado y
  condiciones de pista.") en `ov_autobrake`: el concepto "Objetivo de
  desaceleración, no presión fija" debe quedar en `missing` (no detectado
  solo por coincidir "presión"+"fija" sin la negación).
- **A04 — microburst, negación a distancia** ("No es un fenomeno
  localizado...") en `ov_microburst`: el concepto "Fenómeno localizado" debe
  quedar en `missing` aun cuando el marcador de negación está a 4 tokens de
  la palabra clave (no solo a 1-3).
- **Caso de no-regresión — corrección legítima "no es X, es Y"**
  ("No es una corriente ascendente, es una corriente descendente...") en
  `ov_microburst`: el concepto correcto ("corriente descendente") debe seguir
  detectado con normalidad (score alto, sin falso negativo por la ventana de
  negación ampliada).
- **A09 — repetición de término** (`ov_pan_mayday`, término aceptado "mayday
  mayday mayday"): una sola mención de "mayday" en la respuesta no debe
  satisfacer un término que exige tres repeticiones distintas.
- **A09 — límite de palabra**: "desconectar" en la respuesta no debe
  satisfacer un término aceptado "conectar" (coincidencia de substring, no de
  palabra completa).
- **A10 — normalización de jerga aeronáutica**: palabras españolas comunes
  como "vientos" u "operativa" no deben corromperse al pasar por
  `normalizeAeroText` (ej. "vientos" → "vientaws" era el bug original).
- **REG-03 — el error crítico respeta el orden** (2026-09-30): en
  `ov_pan_mayday`, la respuesta correcta "El MAYDAY es más grave que el PAN
  PAN…" se penalizaba con −3 ("Es al revés") porque el error "pan pan es mas
  grave que mayday" tiene las mismas palabras en otro orden (antes 6.2/10).
  Ahora `criticalItemDetected` exige el orden del término: la respuesta
  correcta y "PAN PAN es menos grave que MAYDAY" no se penalizan; "PAN PAN es
  más grave que MAYDAY" y "MAYDAY es menos grave que PAN PAN" sí.
- **REG-03 — negación dentro del error crítico**: "el flex no está permitido
  en pista contaminada" no activa el error "flex esta permitido en pista
  contaminada" (la negación cae entre las palabras del término, no antes);
  la afirmación equivocada sí lo activa. Un término que ya es una negación
  ("no digo nada") sigue funcionando.
- **REG-04 — conceptos con palabras repetidas**: "el flex no está permitido …
  el derated sí está permitido" cumple "derated esta permitido", y "nunca hay
  que bajar de green dot … drift down a green dot" cumple "green dot" (antes
  la primera aparición de cada palabra, o una negación en la primera mención,
  lo impedían). Si la única mención está negada, no cuenta. La búsqueda
  complementaria (`anchoredConceptMatch`) solo suma: sobre todas las
  referencias (53) no quita ninguna detección de la búsqueda original.
- **REG-05 — `ov_elec_arch` no castiga una frase correcta** (2026-10-02): su
  error crítico incluía "las baterías están desconectadas en operación
  normal" (−3), pero el manual dice justamente eso (el BCL las desconecta del
  DC BAT BUS cuando están cargadas; siguen unidas a sus HOT BUS), y la clase
  de Eléctrico lo enseña así. Se quitó ese término; "las baterías solo se
  conectan si fallan los generadores" sigue penalizado. La referencia ya no
  dice que el BUS TIE "comparte" la alimentación (sugería generadores en
  paralelo). Prueba de mutación: con el término devuelto, REG-05 falla.
- **REG-15 — `ov_hyd_arch` revisa qué va con qué** (2026-10-13, 1.22.2; lote
  003 de una auditoría externa, verificado contra el FCOM). Con la lista de
  palabras, la respuesta modelo con los motores de Green y Yellow invertidos
  sacaba 10/10, y «verde azul amarillo» cumplía los cuatro criterios
  obligatorios. Dos cambios en el evaluador: (1) los números cuentan como
  palabras (`significantWords`): antes «motor 1» se cumplía con «motor 2» y
  «75 pies» con «mil pies»; (2) una pregunta puede declarar `relations`
  (sujetos y valores; cada valor va al sujeto más cercano, todos hacia atrás
  o todos hacia adelante; con `single`, un valor por sujeto; una negación
  anula solo el valor que la sigue), y un concepto o error crítico con
  `link:[relación, sujeto, valor]` se cumple si esa asignación existe. En
  `ov_hyd_arch`: verde–motor 1, amarillo–motor 2 y su bomba eléctrica,
  azul–bomba eléctrica y RAT; verde–motor 2, amarillo–motor 1 y presión
  normal–2500 son errores (−3 los de motor, −4 el de presión: con todo lo
  demás correcto, la presión normal equivocada no aprueba). La referencia dice que los 2500 PSI
  son del azul con RAT, y que el RAT se despliega solo al perder AC BUS 1 y
  AC BUS 2 sobre 100 kt, o a mano con RAT MAN ON. La prueba revisa los seis
  casos del informe y seis respuestas correctas dichas de otra forma (valor
  antes del color, compacta, en inglés, «3000 normal y 2500 con el RAT»,
  una negación), que la estación de repaso trae la copia nueva y que la
  entrevista oral conserva las relaciones. Por el cambio (1), en
  `ov_takeoff_segments` se aceptó «segmento final» (la respuesta de prueba
  nombra los cuatro segmentos) y el mínimo de la respuesta de prueba de
  `ov_rvsm_equipment` bajó de 8,5 a 8 (no menciona el procedimiento; antes
  lo ganaba con «mil pies»). Pruebas de mutación: sin `single`, sin la
  negación, sin copiar `relations` al cargar la pregunta y con la rúbrica
  anterior, REG-15 falla.
- **REG-16 — revisión de todas las orales** (2026-10-13, 1.23.0). Un sondeo
  automático cambió en cada respuesta modelo los números, los opuestos
  (más/menos, adelantado/atrasado, PAN PAN/MAYDAY…) y los valores entre ítems,
  y probó repetir la pregunta como respuesta. En casi todas las orales el
  cambio no bajaba la nota: los criterios se cumplían con nombrar el tema.
  Se corrigieron 24 orales donde el dato es lo central: PAN PAN y MAYDAY,
  efectos del CG, velocidades límite, combustible DAN 121, altura de
  estabilización, approach y landing climb, segmentos del despegue, cost
  index, FLEX y derated en pista contaminada, arquitectura eléctrica (EMER GEN
  con el azul, TR de AC a DC), leyes de vuelo, coffin corner, VMC con CG y
  peso, equipos RVSM, SRS, pesos operativos, RTO bajo 100 kt y hasta V1,
  autobrake, estrategias de descenso con un motor (green dot y crucero) y
  funciones del FMGS; además windshear, ETOPS y pista balanceada ya no dan
  puntos por palabras que trae la pregunta. Lo nuevo del evaluador
  (`js/oral.js`): si dos frases se pisan cuenta la más larga; un sujeto dentro
  de un valor es parte del valor; `negations` por relación; hacia atrás no se
  cruza «porque» y hacia adelante tampoco «pero», «aunque» ni «y»; `correct`
  más el error {relation, wrong:true} para «valor que no es el suyo»;
  `excuse` (listas con el orden mezclado: «230 en CONF 1 y 177 en FULL»);
  `otherNumbers`/`otherWindow` (un número inventado pegado al ítem es error:
  «VLE 421 kt»); un concepto acepta una lista de links o link y accepted. En
  `ov_flex_derate_contam` la relación reemplazó al error por frases (lo
  contaba dos veces). La prueba revisa 28 respuestas equivocadas (todas con
  error), 7 respuestas correctas cortas (sin error y con nota), que repetir
  la pregunta saque menos de 4 en todas las orales (en 1.23.1 se reescribió la
  de prioridades ECAM, que traía el orden «memory items, OEB, ECAM, QRH» y
  daba 6,2 al repetirla) y que cada
  referencia saque al menos 9,5 sin errores. Pruebas de mutación: con las
  rúbricas anteriores, sin `otherNumbers` y sin la frase más larga, falla.
  Lo que queda: un número inventado en un detalle secundario (por ejemplo los
  50% N1 del viento de cola) no se penaliza, y nombrar el tema sigue dando el
  punto en los criterios de cobertura.
- **REG-06 — ninguna oral cita un manual en lo que se ve** (2026-10-05,
  1.17.0): al armar Performance aparecieron dos referencias antiguas que lo
  hacían («fuera del FCOM…» en ETOPS, «la razón que da el FCTM» en sterile
  cockpit). Se reescribieron, y la prueba revisa pregunta, referencia,
  resumen, conceptos, pasos y avisos de las 53 orales. El FCOM puede
  aparecer solo como documento que la tripulación consulta («revisa el FCOM
  si hay tiempo»). También fija la corrección de `ov_v1_continue`: con FLEX,
  poner TOGA después de una falla da margen pero no es obligatorio; con
  derated, nunca bajo la velocidad F.
- **Entrevista oral, performance y operación (9 preguntas nuevas,
  2026-09-30)**: MAC% y envolvente, pesos operativos, cost index, combustible
  DAN 121, pista contaminada, FLEX vs derated, approach vs landing climb,
  mejorar el despegue y falla de motor en crucero. Una respuesta correcta
  dicha con otras palabras supera un mínimo (6.5–8.5) sin avisos falsos; el
  cost index confundido con fuel flow se penaliza. Cada una trae fuentes
  internas (`refs` con `src` y `cite`) que nunca se muestran: ni la pregunta,
  ni los conceptos, ni los avisos, ni la respuesta de referencia citan un
  manual. Las citas se comprueban contra los PDF con
  `C:\Users\yodie\Desktop\APP\MD\_herramientas\verificar_citas_orales.js`
  (al 2026-10-01: 252 citas en 31 preguntas, 0 problemas).

## Integridad estructural (no certifica precisión aeronáutica — ver más abajo)

- `bankIntegrity()` sobre el banco real y sin modificar: `{ok:true,
  issues:0}`.
- **A15** — un item de rúbrica `null` dentro de `concepts`/`steps` no debe
  crashear `oralBankIntegrity()`; un `accepted` que solo contiene strings
  vacíos no debe pasar como válido.
- **A15** — un ID duplicado en `ORAL_VOICE_BANK` debe incrementar el conteo de
  incidencias.

## 8. Pulido de la interfaz (revisión general, commits 3aa2fae–a60dd34)

- **Guardadas con DGAC (7764f5c)** — una pregunta DGAC marcada con ⭐ debe
  aparecer en `savedQuestions(null)` y `startSavedSession()` debe arrancar
  con ella (antes quedaba guardada pero invisible).
- **`.verify-badge` (7764f5c)** — la clase de las insignias "✓ FCOM 2025",
  "✓ AIRBUS REV 15", "BANCO DEPURADO" y "✓ EXPLICADA" debe tener estilo
  (borde y margen); antes no existía en el CSS y el texto se veía pegado.
- **Resumen del test (7764f5c)** — 20/20 dice "Puntaje perfecto"; 18/20 sigue
  diciendo "Revisa los pocos errores".
- **Recálculo de integridad (82ba29c)** — `renderHome()` reutiliza
  `BANK_HEALTH`; no debe volver a llamar `bankIntegrity()`.
- **Compartir progreso (fafa386)** — cancelar el panel de compartir
  (`AbortError`) no dispara una descarga; un fallo real sí cae a la descarga.
- **Etiqueta de la Autoevaluación (fafa386)** — el contador de la sesión dice
  `AUTOEVALUACIÓN`, nunca `ORAL`.
- **Plurales (fafa386)** — "1 pregunta por repasar", "1 error · 1 correcta".
- **Mejor test de DGAC/Entrevista técnica/Operación Airbus (fafa386)** — se
  guarda y aparece como pill "mejor test" en la pantalla del banco; un test
  DGAC no modifica las estadísticas de precisión.
- **Precisión del inicio (fafa386)** — cuenta FCOM + Operación Airbus +
  Entrevista técnica, el mismo alcance que "por repasar".
- **Autocalificación visible (a60dd34)** — la nota elegida ("No la sabía" /
  "Parcial" / "La sabía") queda marcada y se ve al volver a la pregunta.
- **Resultado oral (3aa2fae)** — etiqueta `ESTIMACIÓN`, nota aclaratoria y
  grados de cobertura (muy alta / alta / media / parcial / baja) con color
  verde/ámbar/rojo.

## 9. Accesibilidad (revisión de contraste y áreas táctiles)

- **Contraste** — `--muted` (gris de texto secundario) y `--amber` deben
  alcanzar ≥4.5:1 sobre `--bg`, `--panel`, `--panel2` y `--panel3`. Antes
  daban 4.0–4.2:1 y el texto pequeño (10–12 px) se leía mal a la luz.
- **Áreas táctiles** — el botón de marca, "Volver/Salir", los botones de
  autocalificación y "Crear/Restaurar copia" miden ≥44 px de alto (antes
  26–34 px); "Prefiero escribir mi respuesta" y "Ver qué se transcribió"
  pasaron de 14 px a 40 px. Diagnóstico completo por pantalla:
  `tests\run.ps1 -Script <archivo.js> -Width 375 -Height 812`.

## 10. Inglés OACI: 4 pruebas de una sola parte (sección nueva)

La sección es una sola **prueba** de una sola tanda: al entrar te toca una al
azar (1 de 4, luego 1 de las 3 que faltan, etc.) y esa prueba mezcla al azar
**8 alternativas, 4 audios (2 ATIS y 2 autorizaciones de ATC), 2 imágenes para
describir y 1 role-play de 3 turnos con ATC**. No hay partes, secciones ni menú
entre un ejercicio y el siguiente: se avanza siempre hacia adelante.

- **Banco y reparto** — 32 alternativas (8 por prueba, por tema), 8 imágenes,
  16 audios (8 ATIS y 8 autorizaciones) y 4 role-plays; todo está asignado a una
  prueba y nada está en dos (lo que sobró de versiones anteriores —42
  alternativas y 17 frases para hablar— queda en el historial de git, commit
  `f75627e`). `bankIntegrity()` no reporta incidencias (`englishIssues`). Las
  alternativas ya no viven en el banco técnico: `SYSTEMS` no tiene `english_icao`,
  no salen en la búsqueda, no cuentan como preguntas FCOM (`totalQuestions()`
  sigue en 415) ni entran en la precisión ni en «Mis errores», y el motor de
  preguntas es el de antes de esta sección.
- **Ningún texto cita un manual, una sección o una carpeta** — la app se va a
  distribuir a gente que no tiene esos documentos. `enVisibleTexts()` reúne lo que
  el usuario ve de cada ejercicio y `enSourceRef()` detecta «manual», «§», «9432»,
  «FCTM», «FCOM», «PDF», «carpeta», «Anexo», «AIP», «p. N», «foreword», «prólogo»,
  «table in» y «note in the»; `englishIntegrity()` cuenta como incidencia cualquier
  texto visible que las use (así aparece en el inicio, y falla la batería). El
  caso recorre las 4 pruebas completas y revisa también lo que se dibuja (menú,
  alternativas contestadas, modelos revelados, audios y role-plays): sin bloques
  «Referencia» ni «VERIFICADO». Las fuentes (`cite`, `src`, `refs`) siguen en los
  datos como dato interno para verificar y no se muestran.
- **`englishIntegrity()`** detecta un dato clave mal formado, un tipo de audio
  inválido, un id repetido, una alternativa con la respuesta fuera de rango, un
  enunciado, una opción, una explicación, una nota de audio o una nota de
  role-play que cite una fuente, una alternativa o un role-play que no existe, la
  misma alternativa en dos pruebas, un turno que responde a ATC sin audio, un
  turno sin fuente interna y un banco sin pruebas.
- **La mezcla** (`enOrderFor`) — los 15 ejercicios salen en orden aleatorio y
  repartidos: nunca dos ejercicios que no sean alternativas seguidos, ninguna
  racha de más de 3 alternativas, el primer ejercicio y el lugar del role-play
  cambian de una vez a otra. Un orden incompleto o de otra prueba no vale
  (`enValidOrder`).
- **El sorteo** — al entrar (`openEnglish` → `enAssign`) se asigna una prueba
  pendiente al azar, con su orden, y se guarda: al volver a entrar no se sortea
  ni se mezcla de nuevo; al terminarla te toca una de las que faltan; al terminar
  las 4 aparece «Completaste las 4 pruebas» con «Empezar otra vuelta»
  (`enStartNewRound`), cuyo primer sorteo no repite la última que hiciste. Con
  `Math.random` real, 300 sorteos sacan las 4 pruebas.
- **Una sola tanda** — el caso recorre una prueba completa: encabezado
  `PRUEBA n · k / 15` en cada ejercicio, sin pasar por el menú, sin botón
  «Anterior», «Siguiente» bloqueado hasta contestar o revelar (también por
  código), «Terminar prueba» solo en la última pantalla, el avance guardado en el
  dispositivo al terminar cada ejercicio y el resultado objetivo de las
  alternativas (`5 de 8 correctas`), nunca una nota.
- **Salir a mitad** — la prueba queda «EN CURSO»: al volver (incluso tras
  recargar) sigues en el mismo ejercicio, con el mismo orden y tus aciertos; una
  alternativa que no se terminó no cuenta y un role-play a medias vuelve al
  primer turno. Nada se guarda como sesión suelta (`appState.resume` sigue en
  `null`).
- **Estado guardado** — `sanitizeState` limpia el mapa `english` (valoración
  0/1/2, intentos, fecha) y `englishTests` (pruebas hechas: enteros 1–99 sin
  repetir; prueba en curso que no esté ya hecha, con su orden —solo referencias
  `q:`/`l:`/`i:`/`r:` más id—, el ejercicio por el que vas y los aciertos ≤
  total; vuelta y última). El formato de la versión anterior (por partes) se
  acepta y la prueba se vuelve a mezclar al entrar; un respaldo antiguo sin esos
  campos sigue siendo válido y con el tipo equivocado se rechaza.
- **Alternativas** — cuatro opciones mezcladas cada vez (la correcta no cae
  siempre en el mismo lugar), una sola respuesta que no se puede cambiar,
  «No la sé» cuenta como incorrecta, la explicación aparece al contestar y no
  trae citas, y no tocan las estadísticas del banco técnico.
- **Inicio** — la tarjeta dice «4 pruebas al azar…» y, cuando hay, «N de 4
  hechas»; el pie del inicio cuenta las 32 alternativas.
- **Sin nota, nunca** — en ninguna pantalla existe `.oral-score`, `.oral-grade` ni
  `.score-circle`. El autoexamen (Repetir / Casi / Bien) solo se guarda como
  avance y no aparece en las alternativas.
- **Imágenes** — las 2 fotos de la prueba; el título y el tema de la foto no se
  ven antes de describirla (darían vocabulario hecho) y aparecen al revelar el
  modelo.
- **Role-play** — 3 turnos seguidos que cuentan como un solo ejercicio de la
  prueba (falla de motor después de V1, antes de V1, pasajero con un problema de
  salud y pérdida de presión). La situación siempre está a la vista; el primer
  turno no tiene audio; los siguientes traen audio de ATC (con el texto oculto
  hasta pedirlo) y «Hasta ahora» con lo que ya pasó; tras el último turno sigue
  el ejercicio siguiente. Cada modelo lleva el indicativo y no se muestra ninguna
  cita.
- **Audios = copiar un ATIS o una autorización, con apuntes libres** — no hay
  campos ni etiquetas que den el orden: solo un cuadro de texto (el texto de
  ayuda no menciona viento, pista, QNH, etc.) y **un único botón de audio** (no
  hay selector de velocidad ni de voz, ni casilla de dígitos, ni «última
  frase»). Al comprobar se muestra la transcripción y una lista de «datos
  clave» marcados ✓ / • (nunca un total ni una nota). La comparación es
  flexible (`enNoteTokens` / `enKeyFound`): entiende `200/12`, `two zero zero
  one two`, `RWY27`, `QNH1018`, `T16 D10`, `8KM`, `eight thousand`, `two
  thousand five hundred`, `118.7` / `one one eight decimal seven`, sin unir
  cifras ajenas («dew point») ni encontrar `10` dentro de `1018`. Cada dato
  clave de los 16 audios debe reconocerse en su propia transcripción y no en un
  texto ajeno; unos apuntes abreviados «de cabina» (también los del ATIS con
  niebla) los reconocen y unos parciales marcan solo lo anotado. «Volver a
  intentarlo» borra los apuntes, oculta la comparación y sortea otra voz.
- **Voz al azar, una sola velocidad** — se lee con voces en inglés del
  dispositivo (`speechSynthesis`), siempre a velocidad 1. En cada ejercicio se
  sortea una voz (dos distintas para ATC y piloto si hay más de una; con una
  sola voz se distinguen por el tono), se excluyen las voces de novedad de
  macOS/iOS (Zarvox, Bells…) y las que no son inglés, se mantiene al repetir el
  audio, la colación modelo usa la voz del piloto de ese audio y se vuelve a
  sortear al reintentar. Con `Math.random` real salen todas las voces
  disponibles. Cambiar de pantalla cancela la voz. `radioSay` convierte 3/4/5/9
  en tree/fower/fife/niner y deletrea QNH, ILS, RVR y SSR sin tocar palabras
  como «nineteen».
- **Micrófono en inglés** — usa reconocimiento en `en-US`; `goHome()` lo detiene
  y lo aborta; un permiso que llega tarde no inicia el reconocimiento en otra
  pantalla; lo reconocido (provisional y final) llega al cuadro de texto y se
  conserva, pero no se puntúa.
- **Accesibilidad** — el botón de comenzar, «Salir», las alternativas, «No la
  sé», «Siguiente», el botón de escuchar, el de grabar, el de mostrar modelo, el
  cuadro de apuntes, los botones ▶ del modelo, las casillas de autoevaluación y
  los botones Repetir/Casi/Bien miden ≥44 px (`.dontknow`, que comparte el
  botón «No la sé» del banco técnico, pasó de 42 a 44 px).

**Comprobación de las fuentes internas (fuera de esta batería).** El `cite` de
cada alternativa, de cada audio y de cada turno de role-play se comprobó
textualmente contra la página PDF indicada de su fuente (*ICAO Doc 9432*,
*FCTM* 25 NOV 24 o *FCOM* 15 SEP 25, versiones .md de la carpeta APP), con la
misma normalización que `buscar.ps1 -Frase`; los diálogos de dos columnas
(piloto/controlador) y las tablas del Doc 9432 se leyeron además en la imagen
de la página. Esa comprobación necesita esos manuales en `Desktop\APP` y por
eso no forma parte de `run.ps1`; si se edita el texto de una fuente interna,
hay que repetirla con
`node C:\Users\yodie\Desktop\APP\MD\_herramientas\verificar_citas_ingles.js`
(lee `data/english/`; en la última corrida: 77 tramos
de cita comprobados, 0 problemas). Lo que **no** viene de un manual (los turnos
de ATC de los role-plays y el formato de los ATIS) es composición de práctica y
así se indica en pantalla.

**Prueba de mutación (una vez, al armar la versión de una sola parte).** Se
rompieron a propósito doce piezas (el sorteo o la mezcla que se repiten al volver
a entrar, la mezcla que deja de repartir, el avance que no se guarda, las
alternativas acertadas que no se cuentan, la vigilancia de textos que citan un
manual, una explicación que vuelve a mostrar una cita, poder pasar de una
alternativa sin contestarla, las voces de novedad, la voz que se vuelve a sortear
al repetir, una prueba terminada que no se marca como hecha, las opciones que no
se mezclan y el título de la foto visible) y la batería falló en cada caso (dos
de ellas obligaron a reforzar un caso primero).

## 11. Need to know (sección destacada, 2026-10-01)

Sección nueva, la primera del inicio y con color propio, con las preguntas
clave de la entrevista. Cada pregunta se estudia como tarjeta: responder con la
voz o escribiendo (misma evaluación de Entrevista oral) o «Ver respuesta».

- **Lista base y contenido** — 31 preguntas: 10 que ya estaban en Entrevista
  oral y 21 nuevas, que también quedan allí (el banco oral pasa de 32 a 53).
  Cada una trae una idea corta (`short`) y la respuesta en párrafos o listas
  (`formatRefHtml`: «- » y «1. » arman listas, «Etiqueta: texto» resalta la
  etiqueta; no queda ninguna marca suelta). Ningún texto visible cita una
  fuente; «FCOM» solo aparece como paso del procedimiento ECAM («revisar el FCOM
  si hay tiempo»). Las 21 nuevas tienen fuentes internas (`refs`, más
  `extRefs` para el AIP de SCEL) que el verificador comprueba página por página.
- **Estado** — `appState.needToKnow = {added, removed}` se sanea (referencias
  `o:<id>` / `q:<_id>`, sin repetidas ni basura), viaja en el respaldo, un
  respaldo antiguo sin el campo queda vacío y un tipo inválido rechaza el
  respaldo. La lista efectiva es «base − quitadas + agregadas»: una pregunta
  base nueva le llega a todos sin perder sus cambios, y una referencia que ya no
  existe se ignora. La regex de referencias es una función y no una `const`,
  porque `sanitizeState` corre al cargar, antes de esa parte del script.
- **Agregar, quitar y restaurar** — quitar una pregunta base, agregar una de
  alternativas (va al final, en «Agregadas por ti»), restaurar las iniciales
  sin borrar lo agregado, y «Quitar» desde la lista. Los cambios se guardan.
- **Botón + Need to know** — aparece en alternativas, autoevaluación y
  entrevista oral, muestra si la pregunta ya está («★ Need to know») y alterna.
- **Tarjeta oral** — el micrófono de Entrevista oral (`.oral-mic-box`) se
  presta a la tarjeta y vuelve a su lugar al salir o al abrir Entrevista oral;
  la evaluación se guarda y la lista muestra el último puntaje; «Ver respuesta»
  muestra idea corta y explicación con listas; Anterior y Siguiente cambian de
  pregunta y limpian el resultado anterior.
- **Tarjeta de alternativas** — se practica con sus alternativas, registra el
  intento y la explicación no muestra citas ni insignias de fuente.
- **Inicio** — la tarjeta va primero, tiene su propio color y cuenta las
  preguntas y las practicadas.
- **Rúbricas** — 22 respuestas correctas dichas con otras palabras superan su
  mínimo (6.5–8.5) sin avisos falsos. En el orden del ECAM se usan `steps`: el
  orden típico (recall items, OEB, ECAM, QRH, FCOM) aprueba y un orden
  equivocado se avisa. FLEX en pista contaminada se penaliza. «Si no,
  go-around» ya no se lee como una negación del go-around.
- **Término reemplazado** — «altura de pantalla» no aparece en ningún banco ni
  en pantalla (se dice screen height).
- **Áreas táctiles** — la tarjeta del inicio, la lista, «Quitar», la tarjeta y
  el botón + Need to know miden ≥44 px.

Comprobado que detecta regresiones: dejando el micrófono sin volver, aceptando
un `needToKnow` de tipo inválido en el respaldo y quitando el arreglo de «si no,
go-around», la batería falló en el caso correspondiente cada vez.

## 12. Banco DGAC: la pregunta de la PTU con parking brake (2026-10-01)

- **El banco DGAC es el examen oficial.** La sección sirve para preparar ese
  examen: las preguntas y sus alternativas quedan tal como las escribió la DGAC,
  aunque estén mal planteadas. Las respuestas marcadas en el archivo de origen no
  son una clave oficial: las destacó un piloto que compartió el archivo. Por eso
  la app marca la alternativa correcta para el avión real; si ninguna lo es del
  todo, marca la mejor y lo aclara en la explicación.
- **DGAC-01** — «IT IS POSSIBLE TO PRESSURIZE THE GREEN HYDRAULIC SYSTEM ON THE
  GROUND VIA THE PTU WHEN THE PARKING BRAKE IS SET» está en el banco con respuesta
  TRUE. En tierra, la PTU funciona aunque el parking brake esté puesto si los dos
  master levers están en OFF o los dos en ON. Con un master lever en ON y el otro
  en OFF (primer arranque), necesita el parking brake suelto y la NWS fuera de la
  posición de remolque.
  - Historia: en el archivo de origen venía marcada FALSE. Por eso se retiró
    (15e53b0) y después volvió con TRUE (1.11.3). El banco DGAC queda en 573.
  - La batería comprueba que la pregunta esté, con TRUE, con la explicación de
    los master levers y sin citar manuales.

## 13. Archivos de la app (2026-10-01; en módulos desde 2026-10-07)

La app dejó de ser un solo archivo de 1,5 MB, sin ningún cambio visible. Desde
la 1.22.0 los datos y la lógica están además en módulos pequeños (sección 17).
El mapa completo para personas e IA está en `AI_PROJECT_MAP.md`.

| Archivo | Qué tiene |
|---|---|
| `index.html` | La página: encabezado y el HTML de las pantallas. El manifiesto y los íconos están en `manifest.webmanifest` y `assets/icons/`. |
| `css/app.css` | Los estilos. |
| `data/questions/` | Banco de alternativas: un archivo por categoría (`hydraulic.js`, `fuel.js`…), el DGAC en `dgac/` (uno por sección) y `index.js`, que los reúne. |
| `data/english/` | Banco de Inglés OACI: un archivo por tipo de ejercicio e `index.js`. |
| `data/oral/` | Banco de Entrevista oral (`ORAL_VOICE_BANK`, también lo usa Need to know): tres grupos e `index.js`. |
| `data/manifest.json` | Solo metadatos: archivo y cantidad de cada parte (lo escribe `tools/manifest.js`). |
| `js/app.js` | Núcleo: bancos, progreso guardado, pruebas de alternativas, inicio, integridad y respaldo. |
| `js/oral.js`, `js/needtoknow.js`, `js/ingles.js` | Entrevista oral, Need to know e Inglés OACI. |
| `js/inicio.js` | Arranque: recupera el progreso, revisa la integridad y pinta el inicio. |
| `css/ruta.css`, `js/ruta.js` | La Ruta de entrenamiento: portada, mapa y estaciones (sección 14). Todo lleva el prefijo `rt-`. |
| `data/stations/` | Las materias (una por archivo), las estaciones y la ruta del mapa. Lo genera `Escritorio\APP\Estaciones\_herramientas\exportar_app.js`: no se edita a mano. |
| `assets/estaciones/` | Los diagramas, imágenes y fondos del mapa que usan las estaciones (los copia el mismo exportador). |
| `assets/portada/` | La textura de las nubes de la portada (sección 14). El exportador no toca esta carpeta. |

- **Orden de carga** — `index.html` carga los datos antes que `js/app.js`,
  porque la lógica los usa al arrancar. Al cargar el estado se usan funciones
  de Need to know e Inglés: por eso, desde la 1.22.0, esa carga
  (`appState=loadState()`) está en `js/inicio.js`, que corre después de todas
  las partes de la lógica y antes de `js/ruta.js` (sección 17).
- **Texto exacto del banco** — `BANK_FINGERPRINT` se calcula sobre el texto
  JSON del banco. Desde la 1.22.0 ese texto lo arma `data/questions/index.js`
  con `JSON.stringify` y sale idéntico byte a byte al de antes (huella
  `-me5xnl`), así que una sesión «Continuar» guardada sigue valiendo. Las
  herramientas leen los datos con `tools/cargar_datos.js`, que los carga igual
  que el navegador.
- **Versión en las rutas** — cada archivo se pide con `?v=` + `APP_VERSION`
  para que un teléfono no mezcle una parte nueva con otra vieja guardada en su
  memoria. **Cada versión nueva cambia `APP_VERSION` y los `?v=` de
  `index.html`**: desde la 1.22.0 lo hace `node tools/version.js X.Y.Z`.
- **ESTRUCTURA-01** — cada archivo local que carga `index.html` va una sola vez
  y con `?v=APP_VERSION`; las piezas principales van en orden (estilos, los
  `index.js` de `data/questions/`, `data/english/`, `data/oral/` y
  `data/stations/`, y después `js/app.js`, `js/oral.js`, `js/needtoknow.js`,
  `js/ingles.js`, `js/inicio.js` y `js/ruta.js`); cada parte de datos se carga
  antes del `index.js` de su carpeta; los archivos antiguos (`data/banco.js`,
  `data/ingles.js`, `data/oral.js`, `data/estaciones.js`) ya no se cargan; no
  queda `<style>` ni banco dentro de `index.html`; la huella sale del texto
  exacto del banco; ninguna parte queda suelta en `window`; y el banco de
  inglés está cargado.
- **Errores con detalle** — `run.ps1` abre la copia con
  `--allow-file-access-from-files`: sin eso, un error en `js/` o `data/` llega
  solo como «Script error.». Además lee la salida del navegador con
  reintentos, porque a veces el archivo sigue tomado un instante.
- **Comprobación de la división (una vez)** — al rearmar un solo archivo con
  las partes se obtuvo exactamente el `index.html` anterior, salvo las 8 líneas
  previstas: dónde se leen los dos bancos JSON, los mensajes y comentarios que
  los nombran, y `APP_VERSION`. Un recorrido de 14 pantallas con el azar fijo
  dio el mismo HTML, los mismos estilos calculados y la misma distribución en
  las dos versiones. Tampoco cambiaron la huella del banco (`xl140d`), los
  verificadores de citas ni lo que arma `construir.js` de las estaciones.
- **Recorrido de pantallas para cambios internos** — `tests/pantallas.js`
  repite esa comparación: con el azar fijo abre 14 pantallas y guarda el HTML,
  el estilo calculado y la caja de cada elemento. Para comprobar que un cambio
  interno no se ve, se corre antes y después (la versión «antes» puede ser una
  copia de un commit anterior con su propio `tests\run.ps1`) y se comparan las
  dos salidas:

  ```powershell
  powershell -ExecutionPolicy Bypass -File tests\run.ps1 -Script tests\pantallas.js -Width 390 -Height 844 > antes.json
  powershell -ExecutionPolicy Bypass -File tests\run.ps1 -Script tests\pantallas.js -Width 390 -Height 844 > despues.json
  node tests\comparar_pantallas.js antes.json despues.json
  ```

  Comprobado: la versión de un solo archivo contra la dividida sale igual, y
  una regla de CSS agregada a propósito (`body{letter-spacing:0.5px}`) sale
  distinta. Una alteración que no cambia nada (una regla que otra pisa, o una
  clase que no existe) también sale igual: la prueba de mutación tiene que
  cambiar algo de verdad.

Comprobado que detecta regresiones: un `?v=` atrasado en `js/app.js` falla en
ESTRUCTURA-01, y cargar `data/oral.js` (hoy `data/oral/`) después de `js/app.js` falla en 15
casos (`ORAL_VOICE_BANK is not defined`).

## 14. Ruta de entrenamiento: portada, mapa y estaciones (2026-10-01, 1.12.0; carta en ruta 1.13.0)

La app abre en una **portada** con el nombre de la app sobre el aeropuerto del
mapa y dos puertas: **Ruta de entrenamiento** (el mapa de estaciones) y **Banco de
preguntas** (el inicio de siempre, ahora titulado «Banco de preguntas», con un
botón «Portada» para volver). Ningún módulo cambió.

- **Mapa** — los 7 fondos apilados, de la pista de salida a la pista de
  llegada; las estaciones de las materias (desde la 1.14.0, 29: Hidráulico,
  Eléctrico y Controles de vuelo) mezcladas por nivel
  (`data/stations/`); la estación actual destacada, las demás con candado
  hasta ganar una estrella en la anterior, y el avión (la imagen
  `mapa-avion.webp`, fuera de escala) que espera antes de la estación que toca
  y vuela a la siguiente al terminar una, dejando una estela dorada.
- **Carta en ruta (1.13.0)** — el mapa se ve como una carta de navegación:
  - cada estación es un **VOR/DME** (hexágono dentro de un cuadrado) con su
    rosa de los vientos; los repasos van con el hexágono relleno, como los
    puntos de notificación obligatoria;
  - al lado, su caja con frecuencia de VOR (112.0 a 117.9) e identificador de
    3 letras (`ident` de cada estación, como PTU, RAT o IDG; `construir.js`
    exige que exista y no se repita);
  - la ruta es una aerovía (UA320) de tramos rectos, cada uno con su rumbo
    (sale de su dirección en el mapa: el norte de la pantalla es el norte) y
    su distancia en millas;
  - despega del umbral de la RWY 36 por el eje de pista, con las 3 primeras
    estaciones sobre el eje, sigue derecho hasta pasado el fin de pista y
    recién vira;
  - si dos estaciones quedan muy juntas en altura, la ruta se abre en zigzag
    para que cada tramo mida al menos 136 px y el avión quepa sin tapar
    ninguna (en la tormenta queda esquivando las celdas);
  - termina con una aproximación punteada a la RWY 36 del fondo de llegada,
    todavía sin estaciones;
  - una zona con más de 5 estaciones se alarga (1.14.0): su fondo se repite,
    alternando una copia al revés para que las uniones calcen, siempre en número
    impar; las pistas no se repiten nunca.
- **Avance al agregar materias (1.14.0)** — una materia nueva intercala sus
  estaciones de nivel 1 al comienzo de la ruta. Una estación está abierta si
  es la primera, si la anterior tiene estrellas o si ya la ganaste: lo ganado
  no queda con candado, y el avión vuelve a la primera estación sin hacer.
- **Estación** — presentación, fichas con diagramas, prueba y resultado: 3, 2
  y 1 estrellas con 90, 70 y 50 % de respuestas correctas en el primer
  intento, y segundo intento de las falladas. Al terminar se vuelve siempre al
  mapa: no hay botón para pasar directo a la estación siguiente (1.13.0).
- **Nombre** — la app dice «estación», nunca «misión» (decisión de Diego,
  1.13.0). En el código siguen nombres internos en inglés (`missions`).
- **Estadísticas compartidas** — la primera respuesta de cada pregunta de
  alternativas cuenta en las estadísticas de la app con `recordTechnical`
  (las del banco DGAC no, igual que en el resto de la app); el segundo intento
  no cuenta. Las orales se evalúan con el motor de Entrevista oral
  (`evaluateLocally`): aprueba con 6/10 («cobertura media») o más, y el
  puntaje queda en `appState.oralVoice`.
- **Avance** — `appState.ruta = {stars, streak, unlockAll}` se sanea
  (`sanitizeRuta`: solo estaciones que existen, 1 a 3 estrellas, fecha
  AAAA-MM-DD), viaja en la copia de seguridad, un respaldo antiguo sin el
  campo queda vacío y uno con el tipo equivocado se rechaza. Ajustes de la
  ruta: abrir todas las estaciones y borrar solo el avance de la ruta.
- **Contenido** — se exporta desde `Escritorio\APP\Estaciones` (donde
  `construir.js` revisa reglas y citas) con `exportar_app.js`; las fuentes
  internas no se copian a la app.
- **Casos RUTA-01 a RUTA-07** — la app abre en la portada con el nombre de la
  app y sin la frase anterior; Banco de preguntas y Portada llevan y traen;
  las 18 estaciones, cada pregunta enseñada en su estación, igual a la del banco
  (alternativas, orden y respuesta) y sin citar manuales; el saneo y el
  respaldo del avance; una estación completa (estrellas, siguiente abierta,
  racha y estadísticas); la DGAC no cuenta y la oral pasa por el motor; el
  segundo intento no cuenta doble y las alternativas DGAC salen en su orden;
  la portada y el mapa muestran avance, candados, la estación actual, el avión
  y los 7 fondos.
- **Nubes de la portada (1.12.1)** — dos capas de nubes pasan sobre el
  aeropuerto a distinta velocidad. Usan una textura que se repite sin costuras
  (`assets/portada/nubes.webp`, 73 KB; la genera
  `Escritorio\APP\Estaciones\_herramientas\nubes_portada.ps1`). Solo se anima
  el transform, así que la página no se repinta; se desvanecen antes del
  título y quedan quietas con «Reducir movimiento». Con la portada oculta no
  se animan.
- **RUTA-08** — las dos capas están ocultas para lectores de pantalla, no
  bloquean los toques y quedan bajo el degradado y el contenido; cada una
  avanza en bucle, a velocidad pareja, exactamente el ancho de su textura (si
  no, se vería un salto al repetirse), solo con transform y cubriendo la
  pantalla todo el recorrido; y alguna regla `(prefers-reduced-motion:
  reduce)` las detiene.
- **RUTA-09** — al terminar una estación el resultado solo ofrece volver al
  mapa (o salir) y «Volver al mapa» lleva al mapa; ninguna pantalla de la ruta
  (portada, mapa, hojas, ajustes, presentación y resultado, incluidas sus
  etiquetas para lectores de pantalla) dice «misión».
- **RUTA-10** — la carta: el umbral y las 3 estaciones de pista sobre el eje,
  la ruta sigue derecha por el eje pasada la última y el avión espera
  alineado; el avión es la imagen nueva; un VOR/DME por estación, relleno solo
  en los repasos; una caja por radioayuda con frecuencia de VOR e
  identificador distinto; cada tramo con rumbo de carta (001 a 360) y
  distancia, y el del primer tramo de aerovía coincide con su dirección en el
  mapa; la aerovía tiene nombre; cada tramo fuera de la pista mide al menos
  136 px; y la aproximación punteada con la RWY 36 en las dos pistas.
- **RUTA-11** — con estrellas en la segunda estación y no en la primera, la
  ganada y la siguiente quedan abiertas y toca la primera; en el mapa ninguna
  zona pasa de 5 estaciones por fondo, cada zona tiene un número impar de
  fondos con las copias pares al revés, la tormenta se alarga y las pistas no
  se repiten.
- **RUTA-12** (2026-10-05, 1.15.0) — títulos de materias, estaciones y
  fichas en inglés (ninguno empieza con artículo o palabra en español, ni
  lleva tildes), y el texto de las clases en español neutro: sin «al tiro»,
  «o sea», «recién», «apretar», «cañería», «estanque», «botar» (y desde la
  1.21.0 también «bota» y «botan»), «Ojo:»,
  «harto», «nomás», «partimos por» ni «letra chica». Prueba de mutación: con
  un título en español falló; con «al tiro» en una ficha, falló.
- **UI-01** (2026-10-05, 1.16.0) — la interfaz está en inglés (menús, botones,
  avisos, ajustes; pedido de Diego). Revisa la página tal como se publica, la
  portada y el inicio del banco recién dibujados, y la ficha de una estación
  del mapa: ningún texto ni atributo con tildes o palabras de interfaz en
  español. El contenido (clases, preguntas, explicaciones) sigue en español y
  no se revisa aquí. Los nombres de sistemas, secciones DGAC y temas de
  entrevista del banco también pasaron al inglés (son etiquetas de menú).
  Prueba de mutación: con «Todas las secciones» de vuelta en la portada,
  falló. Lección: en cadenas JS con comillas simples, los apóstrofos del
  inglés («don’t», «can’t») van tipográficos, o rompen el script.
- **RUTA-13** (2026-10-05, 1.17.0) — la materia Performance tiene 13
  estaciones, con su repaso al final, y cada pregunta de una estación
  muestra su origen sin nombrar documentos: «Interview question» en las de
  entrevista (alternativas y orales) y «DGAC exam» en las del examen DGAC;
  las del banco de sistemas no llevan etiqueta. Prueba de mutación: sin la
  etiqueta en la pantalla de la pregunta, falló.
- **REG-07** (2026-10-05, 1.17.0) — la pregunta de entrevista del second
  segment decía que empieza a 35 ft; empieza cuando el tren queda arriba
  (el first segment va del liftoff al tren arriba). Se corrigieron la
  alternativa correcta y la explicación; el enunciado no cambió, así que el
  progreso guardado sigue en la misma pregunta.
- **RUTA-14** (2026-10-05, 1.18.0) — la materia Tren de aterrizaje y frenos
  tiene 12 estaciones con su repaso al final. La clase del nosewheel steering
  lo enseña por MSN (desde la 1.21.1, pedido de Diego): Green en los MSN más
  antiguos y Yellow en los más nuevos, sin presentar a ninguno como «el»
  sistema del steering. Ninguna estación usa las tres preguntas DGAC del
  steering que responden según los aviones antiguos. RUTA-02 espera ahora
  cinco materias. Prueba de mutación: con el steering de la clase cambiado a
  Green, falló.
- **REG-08** (2026-10-05, 1.18.0) — esas tres preguntas DGAC conservan la
  respuesta del examen (solo el steering inoperativo después de una extensión
  por gravedad, no hay steering después de la gravedad, el steering usa Green),
  pero su explicación ya no dice que todos los aviones son así: aclara que es
  lo de los MSN más antiguos (Green) y que en los más nuevos la presión la da
  Yellow y el steering sigue disponible (desde la 1.21.1, sin hablar de «la
  mayor parte de la flota»).
- **REG-09** (2026-10-05, 1.18.1) — ninguna pregunta del banco menciona los
  Tutorials en lo que se ve (enunciado, alternativas, explicación): se
  reescribieron 29 enunciados y 29 explicaciones del banco de operaciones, y
  dos enunciados que atribuían la técnica a Airbus. Las alternativas y las
  respuestas no cambiaron. Los 31 enunciados nuevos tienen su id viejo → nuevo
  en `QID_RENAMES` (QID-01 espera ahora 42), así que el progreso se conserva.
  La prueba también exige que las estaciones muestren el enunciado del banco
  tal cual (ya no necesitan reescribirlo) y que el flow después de un RTO
  incluya avisar al ATC (la explicación anterior decía lo contrario). Prueba
  de mutación: con «Según el Tutorial» en una explicación, falló.
- **REG-10** (2026-10-06, 1.19.0) — una revisión externa de los dibujos de
  Tren y Performance encontró simplificaciones que también estaban en el
  texto: el triple indicator «muestra presión solo cuando frena Yellow» (la
  aguja ACCU muestra el accumulator; solo las de los frenos dependen de que
  Yellow controle el frenado), el parking brake como un escalón más después del accumulator
  (usa la misma reserva) y «el autobrake no aplica una presión fija» sin decir
  que MAX frena a fondo. La prueba revisa las fichas, las explicaciones del
  banco y las respuestas orales. Prueba de mutación: sin la frase de MAX en la
  oral del autobrake, falló.
- **REG-11** (2026-10-06, 1.19.0) — el giro de 180° enseñaba solo «30 m»: el
  A320 gira en una pista de 30 m, pero el giro ocupa unos 24 m en pista seca,
  sin margen (30 m es lo que ocupa el A321). La clase y la explicación de la
  pregunta lo dicen ahora; la clave sigue siendo 30 m. El tren que no se
  traba mezclaba dos procedimientos: el recycle del ECAM (y la gravedad si no
  resulta en 120 s) y los hasta 4 recycles, que son de la L/G GRAVITY
  EXTENSION. Pruebas de mutación: con los 4 recycles como parte del recycle
  del ECAM, o sin los 24 m, falló.
- **RUTA-15** (2026-10-06, 1.19.0) — los dibujos que mezclaban varias ideas se
  separaron: el mando del tren y la tabla de frenos (antes un solo dibujo), la
  secuencia y las velocidades del tren, los modos de frenado y el triple
  indicator, la falla en crucero y la planificación de la ruta, y la distancia
  de aterrizaje del despacho y la de vuelo. La prueba exige que cada ficha
  tenga el suyo y que todos tengan descripción. Prueba de mutación: con el
  dibujo antiguo de vuelta, falló. Desde la 1.20.0 (2026-10-06) también exige
  el pitch y el yaw de Controles por separado (`ctl-cabeceo` en la estación 2,
  `ctl-guinada` en la 7) y la descripción de los dibujos de todas las materias.
  Prueba de mutación: con la ficha del rudder apuntando al dibujo del pitch,
  falló. La letra mínima de 10 px de los dibujos no se prueba aquí (la copia de
  prueba no carga imágenes): la revisa `construir.js`, que no escribe nada si
  un dibujo en uso tiene un texto más chico.
- **REG-12** (2026-10-06, 1.21.0) — auditoría de las 54 estaciones contra el
  FCOM, el FCTM y Getting to Grips (pedido de Diego: «he encontrado muchos
  errores»). Lo que estaba mal o impreciso: el flare de normal law («hay que
  hacer un flare suave»; en realidad desde 30 ft el sistema baja la nariz y
  hay que tirar suavemente), el reset del pitch trim (no al tocar la rueda de
  nariz, sino con el pitch bajo 2,5° por más de 5 s), la media velocidad de
  flaps y slats (sin un hidráulico, solo lo que usa ese sistema), los wing
  tip brakes (bloquean los flaps o los slats, en las dos alas, y el otro
  sistema sigue), el aterrizaje con tren anormal (nunca autobrake; con el
  nose gear anormal tampoco reversa), el RTO sin el aviso a ATC, la oral de
  viento de cola («se calcula con el viento real»: el cálculo cuenta el 150%)
  y explicaciones del banco (PTU como «una bomba movida por otra bomba», el
  RAT sin los 100 kt, los wing tip brakes, el reset del THS y otras). La
  prueba revisa las fichas, la oral y el banco. RUTA-12 rechaza además
  «bota», «botan» y «botar». Pruebas de mutación: con «hacer un flare suave»
  de vuelta, con los wing tip brakes en «solo las superficies afectadas» y
  con «botan la sustentación», fallaron.
- **REG-13** (2026-10-06, 1.21.1) — Diego: «No menciones que el sistema
  hidráulico amarillo es el responsable del nose wheel steering; menciona
  que en los MSN antiguos lo hace el verde y en los más nuevos el amarillo»,
  y «usa la carpeta APP como única fuente». El manual solo da rangos de MSN,
  así que ningún texto puede decir lo que tiene «la mayor parte de la
  flota». La prueba revisa clases, dibujos (su descripción), explicaciones
  del banco y orales: ninguna frase sobre la flota, ningún «el steering usa
  Yellow» sin decir que es en los MSN más nuevos, y la ficha de después de la
  gravedad dice que el steering se pierde en los MSN antiguos y sigue en los
  nuevos. Pruebas de mutación: con la frase antigua del steering en la ficha
  de la estación 1, y con «la mayoría de la flota» en la oral de ALL ENGINES
  FAILURE, falló.
- **REG-14** (2026-10-13, 1.22.1) — lote 001 de una auditoría externa de
  Hidráulico, verificado contra el FCOM. (1) La pregunta «¿Cuál es la presión
  normal de operación…?» rechazaba «3000 PSI en los tres sistemas por igual»,
  que también es la presión normal: ahora pide las dos condiciones (normal y
  Blue con RAT), todas las alternativas responden ambas y solo una es
  correcta. Su id viejo → nuevo está en `QID_RENAMES` (QID-01 espera 46 desde REG-19).
  (2) En la oral `ov_hyd_arch`, el criterio «Presión normal 3000 PSI» aceptaba
  «2500 psi»; ya no. (3) La explicación de los case drain filters decía que no
  filtran, solo sirven de diagnóstico; ahora dice que filtran y además
  permiten vigilar el desgaste. La prueba revisa la pregunta (en el banco y en
  la estación hid-1), el criterio oral con «2500 psi», «La presión normal es
  2500 psi», «3000 psi», «normal 3000 PSI; Blue con RAT 2500 PSI» y «No
  recuerdo la presión», y la explicación.
- **REG-36** (2026-11-23, 1.41.1) — ENG FIRE no es un memory item (decisión de
  Diego, y así lo dice la lista del FCOM), pero la pregunta P9 decía «secuencia correcta
  de memory items ante un ENG 1(2) FIRE», su alternativa D hablaba de «acciones
  memorísticas», la explicación de P12 decía «el memory item establece» y la oral
  `ov_engfire` pedía «la secuencia de memory items». Ahora dicen «acciones» o «el
  procedimiento» (P9 cambió de id, con su `QID_RENAMES`, y la estación fir-8 usa el nuevo
  enunciado). La prueba revisa que ninguna pregunta ni oral junte ENG FIRE con memory
  items, salvo para decir que no lo es. Con el texto anterior, REG-36 falla.
- **REG-35** (2026-10-27, 1.39.0) — dos orales de Procedimientos mostraban el
  nombre del manual: `ov_ecam_priorities` y `ov_ecam_after` decían «revisa el FCOM»
  en la respuesta corta, la referencia y un criterio. Ahora dicen «la documentación del
  procedimiento», y una alternativa de la pregunta P42 ya no dice «del FCOM». La prueba
  revisa que ninguna oral muestre FCOM, FCTM, AFM, PDF, un código de sección ni «§» en
  el enunciado, la respuesta corta, la referencia o los criterios. Con el texto
  anterior, REG-35 falla.
- **REG-34** (2026-10-27, 1.37.0) — las listas numeradas («1. », «2. »…) de las
  fichas salían en una sola línea, con los números sueltos dentro del párrafo
  (Auto flight, Combustible e Indicación). Ahora se muestran como lista ordenada.
  La prueba abre la ficha «Five columns» de afs-4 y pide una lista ordenada de 5
  elementos, sin «2. modos» suelto en el texto. Mutación: sin la regla de los
  números, REG-34 falla.
- **REG-33** (2026-10-26, 1.33.0) — la intro de una estación se mostraba como
  texto plano: las viñetas («- ») de ele-4 salían en una sola línea con guiones.
  Ahora la intro usa el mismo formato que las fichas (párrafos, viñetas y
  negrita). La prueba abre ele-4 y pide al menos tres puntos de lista en el
  copiloto, sin «; - » suelto. Mutación: con la intro de vuelta a `esc()` en un
  párrafo, REG-33 falla.
- **REG-32** (2026-10-22, 1.31.2) — lote 013 de Codex (Controles, ctl-6). H026:
  alpha floor está disponible solo desde el lift-off hasta 100 ft RA en la
  aproximación, en normal law y con el A/THR disponible (mantener más de 15 s el
  botón de desconexión lo pierde el resto del vuelo); la DGAC «WHEN IS ALPHA FLOOR
  NOT AVAILABLE?» pasa a D (ALL THE ABOVE) en el banco y en la estación, que tenía
  su propia explicación. H027: la high speed protection se activa en VMO/MMO o por
  encima según las condiciones y no impide todo overspeed. La ficha «Alpha floor
  and high speed» se dividió en dos; al despegue alpha prot = alpha max 5 s; refs
  internas de PDF 3073 (A321neo) pasan a 3075/3078. Mutación: con la clave A de
  vuelta, REG-32 falla.
- **REG-31** (2026-10-22, 1.31.1) — arreglos del banco de Comunicaciones y
  oxígeno («aplica» de Diego): la DGAC «HOW DO YOU ERASE THE CVR?» pasa a la
  alternativa de los 2 segundos; cuatro enunciados ya no nombran el FCOM (el del
  CVR dice «hasta el MSN 09324»; el del umbral de OXY se reescribió para que calce
  con sus respuestas; QID_RENAMES 69); las DGAC de un solo grupo de aviones aclaran
  por motor o MSN (botellas, umbral de OXY, tolerancia de las máscaras, duración,
  galleys, luz SEL ámbar); y las DGAC que la documentación no respalda tal como
  están conservan su clave con una explicación de lo que sí se confirma. Mutación:
  con la clave antigua del CVR, REG-31 falla.
- **RUTA-26** (2026-10-27, 1.39.0) — la materia nueva Procedures and emergencies:
  16 estaciones con el repaso al final, en niveles que no bajan (golden rules, manejo
  del ECAM, después del ECAM, declarar una emergencia, memory items, falla de motor,
  falla de todos los motores, velocidad no confiable, stall, windshear, TAWS, TCAS,
  emergency descent, ceniza volcánica, evacuación). Revisa el orden de los
  procedimientos (memory items u OEB immediate actions, OEB, ECAM, QRH), los 10 memory
  items (sin ENG FIRE, que no está en esa lista), el pitch y empuje de la velocidad no
  confiable (15°/TOGA, 10°/CLB, 5°/CLB) y la optimum relight speed según el motor, y que
  ningún enunciado de sus pruebas nombre el manual. RUTA-02 pasa a 15 materias y 169
  estaciones.
- **RUTA-25** (2026-10-27, 1.38.0) — la materia nueva FMGS: 13 estaciones con el
  repaso al final, en niveles que no bajan (panorama y bases de datos, MCDU, ADIRS y
  alineación de los IRS, preparación del FMGS, FM position, precisión de la
  navegación, sintonía de radioayudas, plan lateral, plan vertical y fases,
  optimización y predicciones, engine out, fallas del FMGC y back-up nav). Revisa la
  prioridad de los modos de navegación (IRS-GPS, IRS-DME/DME, IRS-VOR/DME, IRS solo)
  y las dos alineaciones (OFF más de 5 s; OFF y NAV dentro de 5 s). Ninguna estación
  usa 4 preguntas DGAC que el FCOM actual no respalda (radio position «IRS,
  DME/DME», posición en el taxi «IRS only», RMP NAV junto con la sintonía
  automática, CDU antiguo que se detiene un minuto antes). RUTA-02 pasa a 14 materias
  y 153 estaciones.
- **RUTA-24** (2026-10-27, 1.37.0) — la materia nueva Auto flight: 15 estaciones
  con el repaso al final, en niveles que no bajan (panorama del FMGS, FCU, AP y FD,
  FMA, despegue y go-around, modos laterales, subida y descenso, nivelación, V/S y
  EXPED, A/THR, velocidad, aproximación, capacidad y autoland, FAC). Revisa que el
  FMGC tenga dos partes (FM y FG), que CAT 3 DUAL pida los dos AP y que CAT 1 sea
  aterrizaje manual. Ninguna estación usa 6 preguntas DGAC que el FCOM actual
  contradice: autoland con los dos AP, AP en tierra, «tres funciones» del FMGC,
  vertical managed con managed speed, FD2 en la columna 5 y colores de los modos
  enganchados. RUTA-02 pasa a 13 materias y 140 estaciones. La prueba falló una vez
  por un patrón mal escrito (contaba 5 de las 6), así que puede fallar.
- **RUTA-23** (2026-10-22, 1.31.0) — la materia Comunicaciones y oxígeno: 10
  estaciones con el repaso al final (panorama, RMP, ACP, SELCAL y llamadas al
  cockpit, interphones/PA/llamadas a la cabina, CVR, ELT y evacuación, oxígeno de
  cockpit y oxígeno de pasajeros). Por MSN: desde el 11482 el RMP también maneja el
  audio; el CVR guarda 2 h hasta el 09324 y 25 h desde el 10949; el oxígeno de
  cockpit es una botella (IAE o CFM) o dos (A320neo); el umbral de OXY ámbar va de
  200 a 400 PSI según el MSN. Una pregunta por dato (REG-30). Ninguna estación usa
  6 preguntas DGAC que el manual no respalda tal como están (BFO, NAV que «inhibe»
  el FMGC, los dos ILS, SEL «blanca», borrar el CVR sin los 2 s). RUTA-02 pasa a 12
  materias y 125 estaciones. Mutación: con el CVR de «2 horas» para todos, RUTA-23
  falla.
- **REG-30** (2026-10-22, 1.30.2) — Diego notó que la primera estación de
  Combustible preguntaba casi lo mismo cuatro veces (tres sobre los 750 kg, y dos
  eran la misma pregunta en el banco y en la DGAC). La estación se reordenó
  (dónde está el combustible → cómo llega al motor → orden de uso → las dos
  versiones por MSN → otras funciones) y su prueba tiene 6 preguntas nuevas del
  banco, una por tema. En toda la ruta se quitaron 70 preguntas que repetían en la
  misma clase el dato de otra (casi siempre la versión del banco en español de
  una pregunta DGAC; se dejó la DGAC), y se agregaron 8 preguntas nuevas (Indicación,
  Antihielo, Fuego) donde una clase quedaba corta. REG-30 comprueba ful-1 y ocho
  pares gemelos. Mutación: con la pregunta gemela de vuelta en ice-1, REG-30 falla.
- **REG-29** (2026-10-22, 1.30.1) — arreglos del banco de Indicación («aplica»
  de Diego): la respuesta del botón ALL dice «cada 3 s desde el MSN 02572» (cada
  1 s solo hasta el 02321); las explicaciones del DMC (también la DGAC de la
  sección Autoflight) aclaran que genera la imagen solo hasta el MSN 02321; las
  seis pantallas son del EIS (no del EFIS); las pantallas son CRT o LCD según el
  MSN; la inhibición abarca la mayoría de las warnings y cautions; el enunciado
  del ND ya no nombra el FCOM (QID_RENAMES 64); y se quitaron las menciones del
  FCOM y las razones sin respaldo de otras cuatro explicaciones. RUTA-22 ahora
  comprueba la respuesta del ALL. Mutación: con la explicación antigua de la
  inhibición, REG-29 falla.
- **RUTA-22** (2026-10-22, 1.30.0) — la materia Indicación (EIS y ECAM): 9
  estaciones con el repaso al final (pantallas y computadores, colores y niveles
  de alerta, fases de vuelo e inhibiciones, CLR/RCL/EMER CANC, páginas/STATUS/ALL,
  falla de pantallas, una sola pantalla ECAM, y PFD y ND). Las pantallas van por
  MSN (CRT hasta el 02321, LCD desde el 02572), igual que el DMC (genera la imagen
  o se la manda a la pantalla) y el botón ALL (cada 3 s desde el 02572, cada 1 s
  antes). Ninguna estación usa la pregunta del banco que dice «a intervalos de un
  segundo». RUTA-02 pasa a 11 materias y 115 estaciones. Mutación: con la frase
  del ALL cambiada a «cada segundo», RUTA-22 falla.
- **REG-28** (2026-10-22, 1.29.3) — arreglos del banco de Antihielo («aplica» de
  Diego) y revisión elemento por elemento de la materia. Las preguntas del ELEC
  EMER CONFIG y de la ignición dicen a qué aviones aplican («En un A320neo…», «En
  un A320 con motores IAE…»; QID_RENAMES 63). Las DGAC del engine anti-ice sin
  energía, del encendido continuo y de la potencia de las ventanas aclaran por
  motor o por nombre (HIGH = potencia normal de vuelo); la del PROBE/WINDOW HEAT ya
  no dice que no existe AUTO; la de la lluvia ya no dice que el bleed calienta las
  ventanas. Se quitaron razones que no están en las fuentes (flujo de aire que
  enfría, riesgo térmico, prioridades) y la mención del FCOM. Oral nueva ov_icing
  (cuándo encender el engine y el wing anti-ice), en el repaso de la materia: una
  respuesta correcta saca 8 o más y «solo cuando veo hielo» 4 o menos. Mutación:
  con la explicación antigua de la lluvia, REG-28 falla.
- **RUTA-21** (2026-10-22, 1.29.2) — pedido de Diego: la estación ctl-8 tiene
  una ficha «Releasing the sidestick, law by law» con su diagrama ctl-soltar.svg:
  en normal law el avión mantiene el bank hasta 33° y vuelve a 33° desde más
  arriba; con high speed protection vuelve a 0°; en alternate y direct law el roll
  es directo y no hay bank angle protection, así que nadie mantiene ni corrige el
  bank; la abnormal attitude law (por ejemplo, bank sobre 125°) también deja el
  roll directo. La prueba de ctl-8 suma «WHAT HAPPENS IF YOU RELEASE THE STICK AT
  40 DEGREES OF BANK?» y el bank máximo de 67°. Mutación: sin la frase de que el
  sistema no corrige el bank, RUTA-21 falla.
- **REG-27** (2026-10-22, 1.29.1) — lote 012 de Codex (Controles, ctl-5). H023:
  con la high speed protection, el bank máximo es 40° en los A320 con IAE o CFM y
  en el A320neo MSN 12226, y 20° en los demás A320neo (la página general de high
  speed dice 40° para todos; se sigue la de bank angle, más específica); ctl-5
  (ficha, diagrama) y ctl-6 lo dicen así. H024: en los A320neo el roll rate baja a
  7,5°/s con la protección de AOA o de pitch; la pregunta del roll rate dice «en
  condiciones normales» (renombrada en QID_RENAMES, 61). H025: la pregunta DGAC
  «ROLL CONTROL IN NORMAL LAW…» queda como está escrita, con clave C y una
  explicación de por qué la B es menos precisa. Mutación: con el 40° general de
  vuelta en ctl-5, o sin la frase de la B, REG-27 falla.
- **RUTA-20** (2026-10-21, 1.29.0) — la materia Antihielo y lluvia: 8 estaciones
  con el repaso al final (panorama y condiciones de engelamiento, wing anti-ice,
  engine anti-ice, ventanas, sondas, lluvia, y panel y alertas). El engine
  anti-ice se enseña por motor: en los A320 con IAE o CFM la válvula abre sola en
  la ELEC EMER CONFIG; en los A320neo las dos PRSOV siguen controlables. El
  encendido continuo automático es de los IAE, el ENG ANTI ICE tiene su excepción
  con SAT bajo -40 °C, los wipers van hasta 230 kt y las TAT no se calientan en
  tierra. Ninguna estación usa 3 preguntas que valen solo para un grupo de aviones
  (ice_rain «En ELEC EMER CONFIG, ¿se pierde…» y «¿Qué ocurre con la ignición…»,
  DGAC «IN THE EVENT OF AN ELECTRICAL POWER LOSS»). RUTA-02 pasa a 10 materias y
  106 estaciones. Mutación: con la pregunta de la ignición en una prueba de la materia,
  o con «abren solas» cambiado en la ficha, RUTA-20 falla.
- **REG-26** (2026-10-21, 1.28.2) — lote 011 de Codex (Controles, ctl-4). H021:
  el flare a 100 ft es de un grupo de MSN que son A321 (11524…); el A320 entra a
  50 ft, memoriza la actitud ahí y desde 30 ft baja la nariz hacia 2° en unos 8 s,
  así que la clase ya no menciona los 100 ft. H022: en high speed o high Mach el
  trim no siempre se congela; en algunos MSN antiguos (01143–01628 y otros) el
  THS queda limitado entre su posición al entrar y 11° nose up. Precisiones: la
  ley de g es la del flight mode, el avión «tiende a seguir» su trayectoria, el
  rotation mode (A320neo) va desde 70 kt hasta 10 s después del despegue con
  pitch sobre 8° y su protección de tail strike se puede superar, y el reset del
  trim necesita Green o Yellow. Mutación: con el flare a 100 ft de vuelta, falla.
- **REG-25** (2026-10-21, 1.28.1) — correcciones del banco de fuego. La clave
  DGAC de «WILL AN APU FIRE TEST SHUT DOWN THE APU?» pasa a YES: en tierra, un
  test de más de 3 s puede apagarlo. Las preguntas DGAC dudosas (APU arrancado
  con baterías, test de motor con la página ENGINE, humo de bodega con MASTER
  WARN y CRC) aclaran lo que dice el manual; la de la botella de carga va por
  MSN. Ninguna explicación de fuego nombra el FCOM ni da razones sin respaldo.
  Seis enunciados que nombraban el FCOM se reescribieron (uno del banco de
  fuego y cinco de procedimientos de estas estaciones), con su id viejo en
  `QID_RENAMES` (QID-01 espera ahora 60). La pregunta del test del APU entra a
  la estación de tests y RUTA-19 ya no la excluye. Mutación: con la clave «NO»
  de vuelta, falla.
- **RUTA-19** (2026-10-21, 1.28.0) — la materia Protección contra fuego: 10
  estaciones con el repaso al final (panorama, detección de motores y APU, humo
  en aviónica y lavatorios, ENG FIRE pb y agentes, fuego del APU, tests, humo en
  bodega, procedimiento ENG FIRE y humo y vapores, con las orales ov_engfire y
  ov_smoke). El test del APU de más de 3 s en tierra puede apagarlo (como dice el
  manual), y las botellas de carga van por MSN (una hasta el 11597, dos desde el
  11629). Ninguna estación usa 4 preguntas DGAC que el manual no respalda tal
  como están («WILL AN APU FIRE TEST SHUT DOWN THE APU? NO», la protección con el
  APU arrancado con baterías, el test de motor con la «lower ECAM engine page» y
  el humo de bodega con MASTER WARN y CRC). RUTA-02 espera ahora nueve materias.
  Mutación: sin la advertencia de los 3 s en la clase de tests, falla.
- **REG-24** (2026-10-21, 1.27.1) — correcciones del banco de APU y powerplant
  (solo explicaciones; claves iguales). La del EPR dice que es el modo normal de
  los IAE V2500, y que los CFM56 y PW1100G usan N1 (antes decía «todos los
  CEO»); la de la ignición continua, que la lista es de los IAE. Las preguntas
  DGAC dudosas aclaran lo que dice el manual: los tres techos del APU bleed, que
  el cierre a 23 000 ft no está descrito, y que las pack valves las cierra el
  ENG MODE. Ninguna explicación del banco de APU nombra el FCOM ni agrega
  razones sin respaldo («choque térmico», «tren de nariz», «certificado»). Un
  enunciado que decía «¿qué exige el FCOM…?» se reescribió con su id viejo en
  `QID_RENAMES` (QID-01 espera ahora 54). Mutación: con «todos los CEO» de
  vuelta en la explicación del EPR, falla.
- **RUTA-18** (2026-10-21, 1.27.0) — la materia APU y powerplant: 10 estaciones
  con el repaso al final (APU: panorama, arranque, apagado, apagado automático y
  límites; motores: motores y FADEC, thrust levers, arranque automático, y
  arranque manual e ignición). Los motores se enseñan por tipo (IAE V2500,
  CFM56-5B, PW1100G en los neo): el EPR es el parámetro de empuje de los IAE, y
  los CFM y PW usan N1; la explicación de la pregunta DGAC del EPR lo dice. El
  APU AVAIL se enseña con sus dos valores según el avión. Ninguna estación usa 4
  preguntas DGAC que el manual no respalda tal como están (altitud del APU bleed
  «20 000 ft», cierre «above 23 000 ft», FAULT con fuego «on ground or in
  flight», ENG MASTER que «closes the pack valves»). RUTA-02 espera ahora ocho
  materias. Mutación: con la explicación del EPR para «todos los CEO», falla.
- **REG-23** (2026-10-21, 1.26.1) — correcciones del banco de aire acondicionado.
  Tres claves DGAC pasan a la respuesta del avión real: la minimum idle sube
  sola (no «flight idle is sufficient»), la despresurización ocurre al tocar
  tierra (no «tres minutos después»: 500 ft/min y outflow valve abierta a los
  55 s) y se puede intervenir de las dos formas (manual y LDG ELEV). Las 4
  preguntas del ECON FLOW (botón de los A321) ahora preguntan por el selector
  PACK FLOW del A320; tres enunciados dejaron de nombrar el FCOM o la
  «effectivity auditada». Los 7 enunciados nuevos tienen su id viejo en
  `QID_RENAMES` (QID-01 espera ahora 53). Las explicaciones de los pack
  controllers y del zone controller dicen que son de los MSN hasta el 02321.
  RUTA-17 ya no excluye las tres preguntas corregidas. Mutación: con la clave
  de «tres minutos» de vuelta, falla.
- **RUTA-17** (2026-10-21, 1.26.0) — la materia Aire acondicionado y neumático:
  14 estaciones con el repaso al final. El control de temperatura se enseña por
  MSN: un zone controller y dos pack controllers hasta el 02321, dos ACSC desde
  el 02572. El bleed dice 45 PSI y separa a los A320neo. Ninguna estación usa
  las 9 preguntas DGAC de los MSN antiguos (pack controller, zone controller) o
  que el FCOM no respalda tal como están, ni las 4 del banco sobre el ECON FLOW
  (un botón de los A321). RUTA-02 espera ahora siete materias. Mutaciones: con
  el zone controller para «todos los A320», o con una estación que usa una
  pregunta del ECON FLOW, falla.
- **REG-22** (2026-10-20, 1.25.1) — explicaciones de combustible corregidas
  (las claves no cambian): el fuel used vuelve a cero al arrancar el motor en
  tierra, no al energizar el avión; un inner tank lleno sí detiene la bomba
  del center tank de ese lado, hasta que se gastan unos 500 kg; «2 pumps in
  each tank» vale para los tanques con bombas de los A320 más antiguos (los
  outer no tienen y el center de los más nuevos tampoco); la lógica AUTO para
  5 minutos después del nivel bajo del center tank, no después de vaciarse; y
  en los A320 más antiguos el center tank también alimenta directo a los
  motores. Las estaciones ful-3 y ful-8 usan ahora la explicación del banco.
  Mutación: con la explicación anterior del fuel used, falla.
- **RUTA-16** (2026-10-20, 1.25.0) — la materia Combustible: 10 estaciones con
  el repaso al final. El center tank se enseña por MSN, como el steering en
  Tren: en los MSN más antiguos (hasta el 06183) tiene dos bombas; en los más
  nuevos (desde el 06286) no tiene bombas y pasa su combustible por transfer
  valves y jet pumps. La explicación de la pregunta DGAC del fuel used dice
  que vuelve a cero al arrancar el motor en tierra (la del banco decía «al
  energizar», contra su propia clave). Ninguna estación usa las 5 preguntas
  DGAC de combustible que el FCOM no respalda tal como están («2 pumps in each
  tank», la razón de «feeding segregation», «electrically held closed», «only
  on the ground» y «five minutes after the center tank is empty»). RUTA-02
  espera ahora seis materias. Mutaciones: con «al energizar eléctricamente» en
  la explicación, o con una estación que usa «2 pumps in each tank», falla.
- **REG-21** (2026-10-20, 1.24.3) — lote 009 de Codex (repaso de Eléctrico).
  Casi todo ya estaba corregido en 1.24.0 (H015 y lo principal de H016). Lo
  que quedaba: en la oral de arquitectura, «gen 1 tr 1 hot bus emer gen»
  cumplía los cuatro criterios obligatorios. Ahora piden la relación: los dos
  generadores de motor; los TR que convierten AC en DC (o «transformador
  rectificador»); las baterías unidas a su HOT BUS (relación `bat`); el EMER
  GEN con el Blue o el RAT. Las respuestas correctas dichas de otra forma
  siguen sacando nota. Mutación: con la rúbrica anterior, falla.
- **REG-20** (2026-10-20, 1.24.2) — lote 008 de Codex (Eléctrico, estaciones 9
  y 10). Los 140 kt son la mínima del procedimiento ELEC EMER CONFIG; el RAT
  puede alimentar el EMER GEN hasta unos 125 kt (PDF 6801): ya ningún texto
  dice «por eso… 140 kt» ni «para que no se detenga» (H013: alternativa,
  explicación, ficha y oral). La luz roja FAULT dice que el EMER GEN no
  alimenta; es normal durante el despliegue, pero si sigue encendida no dice
  la causa (H014: ficha, idea clave, dibujo y explicación DGAC). HF 1 se
  marca como opcional; el dibujo del RAT dice «contactor (GCU)» y el de solo
  baterías «en esta config.: sin energía». Mutación: con «condición
  transitoria» de vuelta en la explicación DGAC, falla.
- **REG-19** (2026-10-16, 1.24.1) — lotes 005 a 007 de la auditoría de Codex
  (Eléctrico, estaciones 1 a 8). Codex lee los 30 min del BCL al revés que
  REG-18 (la demora iría al final de la carga): la página PDF 2924 admite las
  dos lecturas, así que la ficha, la pregunta y el diagrama dicen solo «para
  esta carga, en tierra es inmediato; en vuelo, con una demora de 30 min» (la
  pregunta cambió de nuevo: los dos ids anteriores apuntan al nuevo). Además:
  el static inverter entrega AC monofásica de 115 V (H007, ficha y dibujo);
  las explicaciones DGAC dicen de qué situación parte la pregunta del APU GEN
  (H008), incluyen el windmilling (H009), el DC BUS Ent (H010, también en la
  estación) y que el AC ESS FEED vuelve al AC BUS 1 (H011); «sobre 50 kt» en
  los dos dibujos de respaldo; el segundo chequeo de baterías con BAT en OFF;
  N2 bajo 14 %; los 20 min son un ciclo, no carga completa; dibujos del IDG
  (energía y control de la GCU separados) y de las baterías (el contactor lo
  maneja el BCL). Mutación: sin la frase del static inverter, falla.
- **REG-18** (2026-10-13, 1.24.0) — auditoría propia de Eléctrico, elemento por
  elemento (informe en Desktop\APP\Estaciones\auditorias). Lo principal: la
  demora de 30 min del BCL es para **conectar** la batería en vuelo cuando baja
  de 26.5 V (FCOM PDF 2924, la lista «The batteries are connected… in the
  following cases»), no para desconectarla al terminar la carga; se
  corrigieron dos fichas, dos explicaciones, una pregunta (enunciado nuevo, id
  en `QID_RENAMES`, igual que «se shed» → «se corta (shed)») y el diagrama. Además: la ficha de fuentes ya no se
  contradice (DC BUS Ent), la oral de arquitectura habla de «todos los
  generadores principales» (no «ambos de motor»), con 100 kt y BAT 1, y
  penaliza generadores en paralelo, EMER GEN en las barras principales y «el
  APU GEN no puede reemplazar»; la de ELEC EMER CONFIG pide 140 kt y penaliza
  otra velocidad, G positivas, EMER GEN por el APU y «todos los equipos»; la
  alternativa del RAT dice que 140 kt es el mínimo y que alimenta hasta unos
  125 kt; la explicación DGAC de los C/B cita la regla del procedimiento; se
  quitaron causas sin fuente, «se shed», «participa en la generación» y el
  «Para saber más» de 400 Hz (conocimiento general). Diagramas: panel ELEC con
  leyendas apagadas, lógica del RAT en texto (sin compuertas), roles y carga.
  La prueba revisa los textos, la pregunta del BCL, las referencias de las
  dos orales y siete respuestas falsas. Mutación: con la desconexión a los 30
  min de vuelta en la ficha, y sin el error de G positivas, falla.
- **REG-17** (2026-10-13, 1.23.2) — cierre de la auditoría externa de
  Hidráulico. La explicación de la pregunta del diferencial de PTU decía «tiene
  500 PSI menos»; el FCOM dice que actúa cuando la diferencia supera 500 PSI,
  con el PTU pb en AUTO. Y tres textos daban una causa para los 2500 PSI del
  RAT («menor capacidad», «menos potencia») que ningún documento de la
  carpeta APP respalda: la ficha de los 3000 PSI, la explicación de la
  pregunta de presión y la de la pregunta DGAC (que se ve en el repaso). Se
  dejó solo el dato. La prueba revisa la explicación de PTU y que ninguna
  ficha, pregunta ni explicación junte los 2500 PSI con esa causa. Prueba de
  mutación: con la causa devuelta a la explicación DGAC, falla.

Comprobado que detecta regresiones: contando las preguntas DGAC y el segundo
intento en las estadísticas, fallaron RUTA-05 y RUTA-06. Con un avance de
600 px en una textura de 640 px, o sin ninguna regla de «Reducir movimiento»,
falló RUTA-08. Con un botón para pasar a la siguiente estación o con «Misión»
en el globo del mapa, falló RUTA-09; con las estaciones de pista corridas
30 px del eje o sin el tramo recto pasado el fin de pista, falló RUTA-10. Con
la regla de apertura antigua (solo por la anterior) o sin alargar las zonas,
falló RUTA-11.

## 15. PTU: enunciados corregidos sin perder el progreso (QID-01)

En la app se decía «el PTU»; el 2026-10-01 pasó a **la PTU** (la unidad), en
35 textos del banco, en Entrevista oral, en las clases y en sus diagramas. El
2026-10-05 Diego pidió decir **PTU**, sin artículo (sonaba poco neutro): se
corrigió en el banco (enunciados, alternativas, explicaciones y referencias),
en Entrevista oral, en las clases y en los diagramas. «El PTU pb» se mantiene:
es el pushbutton.

- Seis enunciados de Hidráulico cambiaron el 2026-10-01 y cinco de ellos de
  nuevo el 2026-10-05; el id de una pregunta sale de su enunciado. `QID_RENAMES` traslada al id nuevo lo que el usuario tenía en el
  id antiguo: estadísticas, guardadas, autoevaluación y Need to know (si ya
  hay datos en el id nuevo, se conservan). El mapa tiene 11 ids antiguos:
  los de las dos versiones anteriores apuntan directo al id actual. Con los
  31 de operaciones (REG-09) y el de la presión hidráulica (REG-14) son 43.
- **QID-01** comprueba el traslado de los cuatro registros, que los ids
  nuevos existan y los antiguos no, y que ningún texto del banco diga «el
  PTU» ni «la PTU» (desde 1.15.0 también revisa las referencias).

## 16. Banco DGAC: preguntas de controles de vuelo revisadas contra el manual (DGAC-02)

Al armar la materia Controles de vuelo se revisaron las preguntas DGAC del tema.
Tres no calzaban con el manual; enunciados y alternativas siguen como los
escribió la DGAC:

- **«WHICH OF THE FOLLOWING CONTROLS AND MONITORS FLAPS AND SLATS?»**: marcaba
  «ONE SFCC», con una explicación que decía que uno trabaja y el otro queda de
  reserva. Son dos SFCC y trabajan los dos a la vez (cada uno con un canal de
  slats y uno de flaps; si falla uno, todo va a media velocidad). Ahora marca
  «TWO SLAT FLAP CONTROL COMPUTER (SFCC'S)».
- **«WHEN IS ALPHA FLOOR NOT AVAILABLE?»**: la respuesta (fuera de normal law)
  era correcta, pero la explicación decía que las tres condiciones lo inhiben.
- **La de los ELAC**: la explicación decía que no controlan el THS, y sí lo
  hacen.

**DGAC-02** comprueba la respuesta de los SFCC y que las tres explicaciones
calcen con su respuesta.

## 17. Datos y lógica en módulos, para trabajar con menos contexto (2026-10-07, 1.22.0)

Cambio solo de organización: mismo contenido, mismas pantallas. Una persona o
una IA abre solo la parte que necesita (instrucciones para agentes en
`AGENTS.md`, mapa en `AI_PROJECT_MAP.md`).

- **Datos** — los bancos se dividieron por su clasificación real: alternativas
  por categoría (`data/questions/<clave>.js`, la misma clave que usa la app) y
  DGAC por `bank_section` (`data/questions/dgac/`); inglés por tipo de
  ejercicio; orales en tres grupos seguidos, sin cambiar su orden; estaciones
  por materia (lo escribe `exportar_app.js`). Cada archivo trae un elemento
  por línea. El `index.js` de cada carpeta reúne las partes en la misma
  variable de siempre (`SYSTEMS_DATA_JSON`, `ENGLISH_DATA_JSON`,
  `ORAL_VOICE_BANK`, `ESTACIONES_DATA`), así que la lógica no cambió. No hay
  copias: cada pregunta existe en un solo archivo.
- **Lógica** — `js/app.js` se dividió por sus límites ya marcados: Entrevista
  oral, Need to know, Inglés OACI y el arranque (`js/inicio.js`). Cada línea
  original quedó exactamente una vez, en el mismo orden de ejecución. La única
  línea que se movió es `appState=loadState();`, que ahora corre en
  `js/inicio.js` después de todas las partes y antes de `js/ruta.js`.
  Entre su lugar original y ese punto no corre nada que use el estado.
- **index.html** — el manifiesto y los íconos, que iban incrustados en base64
  (123 KB), pasaron a `manifest.webmanifest` y `assets/icons/`, con los
  mismos íconos byte a byte. `index.html` bajó de 145 KB a 28 KB.
- **Batería** — `tests/suite.js` se dividió por sus secciones en
  `tests/suite/`. Unidas en orden, las partes reproducen exactamente el
  archivo anterior (más una línea de comentario en cada una).
- **Integridad de datos** (`tests/data-integrity.js`, Node) — `index.html`
  carga cada archivo de `data/` una vez y antes del `index.js` de su carpeta,
  y no carga ninguno que no exista. Cada archivo registra solo lo que dice su
  nombre (una pregunta DGAC en la sección equivocada falla). Además revisa:
  - la forma de cada pregunta: enunciado, alternativas no repetidas, respuesta
    dentro del rango, y explicación y cita fuera del DGAC;
  - que los ids sean únicos, en las alternativas, las orales, el inglés y las
    estaciones;
  - las rúbricas orales;
  - que las pruebas de inglés y la ruta nombren solo elementos que existen;
  - que `data/manifest.json` esté al día.
- **Comprobación de la migración (una vez)** — contra una copia del commit
  anterior:
  - el texto del banco quedó idéntico byte a byte (1.123 preguntas, mismos ids,
    mismas respuestas correctas, huella `-me5xnl`);
  - las 53 orales, los 60 ejercicios y 4 pruebas de inglés, y las 54
    estaciones quedaron iguales al compararlas en JSON estricto;
  - `construir.js` y los dos verificadores de citas dieron la misma salida;
  - el recorrido de 14 pantallas (`tests/pantallas.js`) dio el mismo HTML,
    estilos y distribución.

  En el recorrido hubo que dejar fuera dos cosas que no dependen del código: la
  fuente web, que en el navegador sin ventana a veces alcanza a cargar y a veces
  no, y la posición de las nubes, que se mueven con el tiempo.
- **Mutaciones comprobadas** — cada una de estas fallas se detecta:
  - una respuesta fuera de rango, una pregunta duplicada, un archivo que
    `index.html` deja de cargar, una pregunta DGAC en otra sección o un
    manifiesto atrasado fallan en la integridad de datos;
  - una parte cargada después de su `index.js` falla en la integridad de datos
    y en el navegador;
  - un `?v=` atrasado, una parte que queda suelta en `window` o
    `js/inicio.js` cargado antes que `js/ingles.js` fallan en ESTRUCTURA-01.
- **Herramientas** — `tools/buscar.js` encuentra por texto o id una pregunta,
  una oral, un ejercicio de inglés o una estación y da `archivo:línea`.
  `tools/manifest.js` reescribe el manifiesto. `tools/version.js` cambia la
  versión en todas partes. `tools/cargar_datos.js` carga los datos en Node
  igual que el navegador; también lo usan `construir.js` y los verificadores
  de citas de `Escritorio\APP`.

## 18. Banco DGAC por secciones, como el examen (DGAC-03, 2026-11-18, 1.40.0)

Pedido de Diego: ordenar el banco DGAC por secciones, tal como está en el examen
original (por sistema). Al tocar «DGAC bank» se abre una lista con «All sections»
y las 11 secciones del documento, en su orden y con su número de preguntas. Cada
sección abre su ficha con Study (las preguntas en el orden del documento) y Test
(20 al azar de esa sección). Una sección usa la clave `dgac_bank|<sección>`, pero
sus preguntas conservan el mismo id del banco completo, así que el progreso y los
errores no cambian. «‹ Bank» en una sección vuelve a la lista DGAC.

**DGAC-03** revisa el orden de las 11 secciones, que sumen las 573 preguntas, que
la tarjeta abra su sección, que Study siga el orden del documento (la primera de
Landing gear es la de los cabin signs), que los ids sean los mismos, el regreso a
la lista y que el test use solo esa sección. Mutación: con Study mezclado otra
vez, DGAC-03 falla.

## 19. Reportar errores en una pregunta (DGAC-04, 2026-11-19, 1.41.0)

Pedido de Diego: una forma de marcar una pregunta con error (repetida, respuesta
equivocada…). En la pantalla de la pregunta, el botón ⚑ abre un panel con cinco
motivos (Duplicate question, Wrong answer, Wrong explanation, Wrong or confusing
wording, Other) y una nota. El reporte se guarda en el teléfono (`appState.reports`,
por id de pregunta, también en el respaldo). La portada lo cuenta en «My mistakes»,
y esa pantalla trae la sección «Reported» con el botón para copiar o compartir la
lista y pegarla en el chat. Cada reporte se puede abrir o borrar.

**DGAC-04** revisa que el panel abra, que sin motivo ni nota no se guarde, que el
reporte quede guardado y sobreviva a guardar y cargar, el conteo de la portada, la
lista, el texto para enviar (sección DGAC, id, respuesta de la app, motivo y nota) y
el borrado. Mutación: sin `reports` en `sanitizeState`, DGAC-04 falla.

## 20. Banco DGAC: Autoflight and FMS revisada contra las fuentes (DGAC-05, 2026-11-23, 1.42.0)

Regla de Diego: las respuestas destacadas del PDF las marcó una persona y pueden
estar mal. El FCOM manda, y también valen el FCTM, la DAN 121, Getting to Grips y
todos los documentos de Desktop\APP. Las alternativas no se tocan: si ninguna es
correcta, se marca la más cercana y se explica. Las 77 preguntas revisadas de la
sección tienen una explicación nueva, con su cita textual (interna) y `fcom_review`;
la del DMC ya estaba explicada por MSN. Cambian de clave D20 (autoland con un AP:
FALSE), D22 (radio position: VOR/DME and DME/DME), D39 («-FD2» = FD1 desenganchado)
y D68 (CLB y DES solo con NAV), y cada una guarda la del examen en `exam_key`. La
respuesta DGAC ya no muestra el recuadro «Technical reference» con la fuente.

**DGAC-05** revisa las cuatro claves y su `exam_key`, que todas tengan
`fcom_review`, que ninguna explicación nombre un manual y que la respuesta no
muestre la cita. Mutación: con el recuadro de vuelta, DGAC-05 falla.

## 21. Banco DGAC: Air conditioning revisada y fuente visible sin cita (DGAC-06, 2026-11-23, 1.43.0)

Las 85 preguntas de Air conditioning and pneumatic se revisaron contra las fuentes de
Desktop\APP con las mismas reglas que Autoflight (sección 20). Cambia de clave A40:
la presurización se ve en las páginas CRUISE y CAB PRESS, no en BLEED (la del examen
queda en `exam_key`). Las explicaciones por MSN de los pack controllers y del zone
controller se conservan, y la fuente indica los dos rangos.

Decisión de Diego: no mostrar citas textuales del manual, pero sí de qué parte sale la
explicación, para que se vea que no es inventada. La respuesta DGAC revisada muestra
una línea «Source» (por ejemplo «FCOM · DSC-21-20-40 · ECAM CRUISE and CAB PRESS
pages»), sin la fecha de revisión ni la nota del examen. Si no hay respaldo, no se
muestra ninguna fuente.

**DGAC-06** revisa que las 85 estén revisadas y sin manuales en la explicación, la
clave de A40 con su `exam_key`, que la respuesta muestre la línea de fuente sin fecha,
sin nota y sin cita textual, y que una pregunta sin respaldo no muestre fuente.
**DGAC-05** ahora exige que no aparezca la cita textual (antes exigía que no apareciera
ninguna fuente). Mutación: sin la línea de fuente, DGAC-06 falla.

## 22. Banco DGAC: Communications and oxygen revisada (DGAC-07, 2026-11-23, 1.44.0)

Las 51 preguntas se revisaron con las reglas de la sección 20. Ninguna cambia de
clave. Se conservan las explicaciones de la auditoría v1.31.1. Se completan las que
decían que la documentación no detallaba un punto que sí describe:
- el NAV del RMP quita la sintonía de radioayudas de los dos FMGC;
- el RMP en ELEC EMER CONFIG depende del MSN: solo el RMP 1 en los MSN 01143 a 11293,
  y el RMP 1 y el RMP 2 en los MSN 11482 a 12910;
- los dos receptores LS deben tener los mismos parámetros.

**DGAC-07** revisa que las 51 estén revisadas y sin manuales en la explicación, la
explicación por MSN del RMP en emergencia, la del NAV del RMP con su clave, y que se
conserve una explicación de la auditoría anterior. Mutación: con la explicación
anterior del RMP en emergencia (solo RMP 1), DGAC-07 falla.

## 23. Banco DGAC: Electrical revisada (DGAC-08, 2026-11-23, 1.45.0)

Las 63 preguntas se revisaron con las reglas de la sección 20. Se conservan las
explicaciones de la auditoría de Eléctrico (v1.33.0 a v1.36.0).

Una cambia de clave:
- el EMER GEN alimenta mientras el RAT no entra en stall y, en tierra, sobre 100 kt.
  La alternativa «gear up» venía de un estándar antiguo. La del examen queda en `exam_key`.

Las preguntas del tren en ELEC EMER CONFIG (luz FAULT con tren de nariz arriba, FAC 1,
DME 1 y transponder 1, NAV del RMP antes de bajar el tren) mantienen la alternativa
más cercana. La explicación dice que vienen de un estándar antiguo.

**DGAC-08** revisa:
- que las 63 estén revisadas y que ninguna explicación nombre un manual;
- la nueva clave del EMER GEN, con su `exam_key`;
- las explicaciones de estándar antiguo;
- que se conserve una explicación de la auditoría anterior.

Mutación: con la clave anterior del EMER GEN («gear up»), DGAC-08 falla.

## 24. Banco DGAC: Fire protection revisada (DGAC-09, 2026-11-23, 1.46.0)

Las 33 preguntas se revisaron con las reglas de la sección 20. Ninguna cambia de
clave. Se conservan las explicaciones de la auditoría v1.28.1 (test de fuego del APU,
botellas de las bodegas por MSN). Se agregan:
- los detectores de humo de la bodega trasera por MSN (cuatro o seis);
- que en vuelo el APU se apaga y se descarga a mano (lo automático es solo en tierra).

**DGAC-09** revisa:
- que las 33 estén revisadas, sin manuales en la explicación y sin cambios de clave;
- la explicación por MSN de los detectores de la bodega trasera;
- la del fuego del APU en vuelo;
- que se conserve una explicación de la auditoría anterior.

Mutación: con la explicación anterior de la bodega trasera (sin MSN), DGAC-09 falla.

## 25. Banco DGAC: Fuel and hydraulic revisada (DGAC-10, 2026-11-23, 1.47.0)

Las 43 preguntas se revisaron con las reglas de la sección 20. Ninguna cambia de
clave. Se conservan las explicaciones de las auditorías v1.23.2 y v1.25.1. Se agregan:
- en las preguntas de las bombas del center tank, que solo aplican hasta el MSN 06183
  (desde el MSN 06286 el center tank pasa el combustible por transfer valves);
- que la safety valve del tren corta sobre 264 kt (la cifra antigua era 260 kt).

**DGAC-10** revisa:
- que las 43 estén revisadas, sin manuales en la explicación y sin cambios de clave;
- la nota por MSN en tres preguntas del center tank;
- los 264 kt de la safety valve;
- que se conserve una explicación de la auditoría anterior.

Mutación: sin la nota por MSN en el memo CTR TK FEEDG, DGAC-10 falla.

## 26. Banco DGAC: Indicating and recording revisada (DGAC-11, 2026-11-23, 1.48.0)

Las 14 preguntas se revisaron con las reglas de la sección 20. Ninguna cambia de
clave. Se conservan las explicaciones de la auditoría v1.30.1 (EIS, ECAM y DMC por MSN,
inhibiciones, radar en el ND). Se agrega, entre otras, que sin el ECAM control panel
siguen funcionando CLR, RCL, STS, EMER CANC y ALL, porque van cableados.

**DGAC-11** revisa:
- que las 14 estén revisadas, sin manuales en la explicación y sin cambios de clave;
- la explicación de la falla del ECAM control panel;
- que se conserve una explicación de la auditoría anterior.

Mutación: con la explicación anterior de la falla del ECAM control panel, DGAC-11 falla.

## 27. Banco DGAC: APU and powerplant revisada (DGAC-12, 2026-11-24, 1.49.0)

Las 43 preguntas se revisaron con las reglas de la sección 20. Ninguna cambia de
clave. La pregunta del APU AVAIL ya tenía la clave «THE APU» y ahora guarda la del
examen («EXTERNAL POWER») en `exam_key`. El límite de arranque del APU sale del gráfico
de la envolvente: 25 000 ft solo con baterías, 41 000 ft con la energía normal.

**DGAC-12** revisa:
- que las 43 estén revisadas, sin manuales en la explicación y con una fuente real;
- que solo la pregunta del APU AVAIL tenga otra clave en el examen;
- las explicaciones del límite de arranque y de la luz FAULT del MASTER SW con fuego.

Mutación: sin los 41 000 ft en la explicación del arranque del APU, DGAC-12 falla.

## 28. Revisión al terminar, Try again y explicaciones propias (REV-01 a REV-04, 2026-11-24, 1.50.0)

Pedidos de Diego después de usar la app:

- Al terminar una prueba del banco, cada pregunta de la revisión muestra **todas** sus alternativas, con
  la letra y en el orden de la prueba, marcando la elegida y la correcta, más la explicación y la línea
  Source. Las pruebas de las estaciones tienen la misma revisión en su pantalla final.
- **Try again** repite la misma prueba (mismas preguntas y orden). Es práctica: no cambia las
  estadísticas ni el mejor resultado. **Mistakes only** también es práctica. Para preguntas nuevas, se
  sale y se empieza otra prueba.
- Las explicaciones nunca se apoyan en el examen («respuesta del examen», «la hoja marcaba») ni en «el
  avión actual»: nombran el motor, el MSN o el equipo, y cuando ninguna alternativa es exacta terminan
  con la razón propia («Se marca X porque…»). Lo que no está en los documentos se dice así.

**REV-01** revisa la revisión del banco con la pregunta DGAC de «A y B»; **REV-02**, el Try again y
Mistakes only como práctica; **REV-03**, que ninguna explicación del banco ni de las estaciones use el
examen o el avión actual como razón; **REV-04**, la revisión de la pantalla final de una estación.

Mutaciones: con la revisión anterior (solo la respuesta y la correcta), REV-01 y REV-04 fallan; con
Try again armando una prueba al azar, REV-02 falla; con una explicación que vuelve a decir «Respuesta del
examen», REV-03 falla.

## 29. Banco DGAC: Flight controls revisada (DGAC-13, 2026-11-24, 1.51.0)

Las 64 preguntas se revisaron con las reglas de la sección 20 y la redacción de la sección 28. Ninguna
cambia de clave. El trim automático se detiene bajo 50 ft (100 ft con AP) y con la protección de bank
angle activa (más de 33°), así que «A y B» es correcta. Las diferencias del grupo de MSN 11524… (flare a
100 ft, droop de 10°) son de los A321neo de la flota, según la tabla de aviones de la documentación, y
se nombran como tales, no como «depende del MSN».

**DGAC-13** revisa:
- que las 64 estén revisadas, con fuente real, sin manuales ni el examen en la explicación y sin cambios de clave;
- la pregunta del trim automático y la del flight mode (A320 frente a A321neo);
- la del flare en alternate law.

Mutación: sin la protección de bank angle en la explicación del trim automático, DGAC-13 falla.

## 30. Banco DGAC: Ice and rain protection revisada (DGAC-14, 2026-11-24, 1.52.0)

Las 27 preguntas se revisaron con las reglas de la sección 20 y la redacción de la sección 28. Ninguna
cambia de clave. Los grupos de MSN de la documentación se cruzaron con la tabla de aviones: las válvulas
del engine anti-ice que abren solas en ELEC EMER CONFIG son las de todos los aviones con CFM56 o IAE
V2500; las dos PRSOV que siguen controlables son las de todos los A320neo y A321neo (PW1100G); el
encendido continuo con el engine anti-ice es de todos los IAE V2500. Las explicaciones nombran el motor.

**DGAC-14** revisa:
- que las 27 estén revisadas, con fuente real, sin manuales ni el examen en la explicación y sin cambios de clave;
- las dos preguntas de pérdida eléctrica del engine anti-ice, explicadas por motor;
- el encendido continuo (IAE V2500) y el límite de los wipers (230 kt mientras barren).

Mutación: con la explicación anterior («A320neo», sin nombrar el PW1100G), DGAC-14 falla.

## 31. Modo estudio con revisión final y Mistakes only (REV-05, 2026-12-01, 1.53.0)

Pedido de Diego: el modo estudio del banco (y el repaso de errores o de guardadas) termina en la misma
pantalla de resultados que una prueba: porcentaje, revisión de cada pregunta con todas sus alternativas,
la elegida y la correcta, y **Mistakes only**, que repite solo las erradas como práctica (no cuenta en
las estadísticas). No hay Try again en estudio. Las respuestas del estudio se siguen contando una vez,
al contestar; terminar no las cuenta de nuevo. Una pregunta suelta (abierta desde la búsqueda o desde My
mistakes) sigue terminando con «Finish», sin pantalla de resultados.

**REV-05** recorre una sesión de estudio de tres preguntas con una errada, revisa la pantalla final,
repite la errada con Mistakes only y comprueba que la pregunta suelta no cambió.

Mutación: con el estudio terminando como antes (vuelta a la materia), REV-05 falla.

## 32. Banco DGAC sin barras invertidas sobrantes (DGAC-15, 2026-12-01, 1.54.0)

Diez preguntas DGAC mostraban una barra invertida que sobraba antes del apóstrofo («NACELLE\'S»,
«FAC\'S»), un error de formato del texto, no del examen. Se quitó en enunciados, alternativas y
citas, con el OK de Diego; el texto queda igual al del examen. Dos de esos enunciados cambian de id, así
que van en QID_RENAMES para conservar el progreso.

**DGAC-15** revisa que ningún texto del banco DGAC tenga una barra invertida, que la alternativa de
NACELLE'S quede con su apóstrofo y que los dos ids nuevos existan.

Mutación: con una barra invertida de nuevo en esa alternativa, DGAC-15 falla.

## 33. Banco DGAC: Landing gear, lights and doors revisada (DGAC-16, 2026-12-01, 1.55.0)

Las 72 preguntas se revisaron con las reglas de la sección 20 y la redacción de la sección 28. Ninguna
cambia de clave. Los grupos de MSN se cruzaron con la tabla de aviones: el steering con Green es de los
MSN 01143 al 02321 (A319 y A320 con IAE V2500); una sola botella de oxígeno de tripulación es de todos
los aviones con CFM56 o IAE V2500 (más el MSN 06286), y dos botellas de los demás A320neo y A321neo. La
explicación de la iluminación en emergencia decía «solo las dos columnas izquierdas», que es la
alternativa D, aunque la clave es la C; se corrigió. Lo que no está en los documentos (detalles de la luz
del tobogán, extintor, fin del oxígeno del PBE) se dice así.

**DGAC-16** revisa:
- que las 72 estén revisadas, con fuente real, sin manuales ni el examen en la explicación y sin cambios de clave;
- la iluminación en emergencia (la explicación no contradice la clave);
- el oxígeno de tripulación y el steering explicados por avión, y el mínimo de oxígeno como tabla.

Mutación: con la explicación anterior de la iluminación en emergencia, DGAC-16 falla.

## 34. Banco DGAC completo revisado (DGAC-17, 2026-12-01, 1.55.1)

Con la pregunta de los DMC (Autoflight and FMS), la última que quedaba con la fuente antigua, las 573
preguntas DGAC tienen revisión, explicación y una línea Source con la parte del manual. La de los DMC
depende del MSN: en los MSN 01143 al 02321 los DMC generan las imágenes; desde el MSN 02572 las generan
las pantallas.

**DGAC-17** revisa que ninguna pregunta DGAC quede sin revisión, sin explicación o con la fuente antigua
(«Examen…»), y que ninguna explicación nombre un manual. La única excepción es la del horizonte standby
(minutos con falla eléctrica total): el dato no está en los documentos de APP, la explicación lo dice y
no muestra línea Source.

Mutación: con la pregunta de los DMC sin revisión, DGAC-17 falla.

## 35. Revisión por MSN contra la tabla de aviones (MSN-01, 2026-12-01, 1.56.0)

Cada rango de MSN de las explicaciones se cruzó con la tabla de aviones del FCOM (MSN y modelo). Lo que
se corrigió:

- **Combustible:** «hasta el MSN 06183» incluía A321 (por ejemplo el 03222), que no tienen bombas en el
  center tank. Ahora: A319 y A320 hasta el MSN 06183 con bombas; A320 desde el 06286 con transfer valves;
  A321 pasan el combustible del center tank a los tanques del ala.
- **OXY ámbar:** cuatro grupos, no tres. 400 PSI hasta el 02321 y en 24 A320 con CFM56 más el MSN 06286;
  300 PSI en los demás CFM56 e IAE V2500; 200 PSI por botella en los A320neo y A321neo con dos botellas.
- **Botellas de oxígeno:** una en los CFM56 e IAE V2500 (y el MSN 06286); dos en los demás neo.
- **Detectores de la bodega trasera:** seis en los A321, cuatro en los A319 y A320.
- **Botellas de bodega:** dos en todos los A321neo, en los A320neo desde el 11629 y en cinco grupos de
  MSN anteriores; una en los demás.
- **High speed:** 40° también en los A321neo. **Back-up navigation:** ocho MSN posteriores al 03663 no la
  tienen. **Rotation mode:** en los A320neo y A321neo.
- Las fichas y los diagramas de las estaciones (Antihielo, Comunicaciones, Controles, Fuego, Autoflight)
  nombran el motor o el modelo.

**MSN-01** revisa que ninguna explicación use las formas viejas y comprueba cada caso corregido.

Mutación: con la explicación anterior del OXY ámbar, MSN-01 falla.

## 36. Los reportes llegan a la planilla del autor (REP-01, 2026-12-01, 1.57.0)

Los usuarios no pueden pegar su lista en el chat, así que cada reporte ⚑ se envía a una planilla de Google
Sheets del autor (un Google Apps Script; el código y los pasos están en «Desktop\A320 Reportes»). La
dirección va en `REPORT_ENDPOINT` en js/app.js; vacía, la app no envía nada y se comporta como antes.

- Cada reporte lleva un id propio (`u`) y queda pendiente hasta que la planilla responde `{ok:true}`
  (`k`). Se reintenta al abrir la app y al volver la conexión, con un máximo de tres rondas seguidas. Una
  edición se reenvía con el mismo id y actualiza la misma fila; borrar un reporte ya enviado lo marca
  «retirado».
- Los reportes guardados antes de esta versión no tienen id: se envían la primera vez que se abre la app.
- My mistakes muestra «Waiting to send» o «Sent for review», y el panel avisa que el reporte es anónimo.
- `node tools/reportes.js` lista los reportes nuevos; `marcar <id> <estado> "<comentario>"` los cierra.
  La clave de lectura no está en el repositorio.
- La batería deja `REPORT_ENDPOINT` vacío al empezar, para no escribir nunca en la planilla real.

**REP-01** simula la red: sin conexión el reporte queda pendiente, al volver se envía con su contenido
completo, no se reenvía, la edición conserva el id y borrar lo retira.

Mutación: si el envío no marca el reporte como enviado, REP-01 falla.

## 37. Primeros reportes de usuarios revisados (REP-02, 2026-12-02, 1.58.0)

Cuatro reportes llegaron por la planilla y se revisaron contra las fuentes:

- **Selectores de temperatura:** la clave (tres selectores, tres zonas de cockpit y cabina) se mantiene. La
  explicación agrega que en los MSN 02014, 02734, 03032, 04827 y 04860 el panel CARGO HEAT tiene dos
  selectores más, uno por bodega.
- **Box prompts:** sin cambio. La pregunta aparece dos veces en el examen oficial (con «AMBER» y sin él), y
  las preguntas DGAC se mantienen como están escritas.
- **EFIS:** las dos preguntas pasan a marcar 4 (dos PFD y dos ND). El examen marcaba 6, que son las display
  units de todo el EIS; queda en `exam_key`. La ficha y las pruebas de la estación ind-1 dicen «cuatro».
- **Standby horizon, 5 minutos:** la clave se mantiene y deja de estar «sin respaldo». El dato viene de un
  informe de accidente (AAIB 2/2008, A319 G-EUOB) y de un aviso de la FAA (SAFO 08020): el giroscopio del
  standby horizon electromecánico da actitud correcta unos cinco minutos sin energía. Diego pidió revisar
  fuera de APP para este caso. La explicación nombra los MSN con ese instrumento y los que tienen ISIS.

**REP-02** comprueba los cuatro casos. DGAC-17 ahora exige cero preguntas sin respaldo, DGAC-11 acepta
solo el cambio de clave del EFIS y REG-29 exige la clave 4.

Mutación: con la clave del EFIS de vuelta en 6, REP-02 falla.

## 38. Segundo lote de reportes de usuarios (REP-03, 2026-12-02, 1.59.0)

Nueve reportes revisados contra el FCOM:

- **RMP 2 y VHF 2:** pasa a la C. El VHF 2 se sintoniza desde otro RMP (RMP 1, o RMP 3 si existe). La B
  (FALSE) también es cierta, pero la C dice además cómo se recupera. El examen marcaba la B (`exam_key`).
- **AC ESS BUS:** pasa a la A. El AC ESS FEED Auto Switching está en todos los aviones salvo el MSN 03032 (un
  A319). La ficha de la estación ele-8 nombra ese MSN.
- **Service interphone:** sigue en FALSE, ahora con fuente: el dibujo del FCOM ubica los 7 jacks y ninguno
  está en el hydraulic compartment.
- **Radios con el tren abajo en ELEC EMER:** sigue la A. En todos los MSN, el DME 1 y el ATC 1 funcionan con el
  EMER GEN y quedan INOP solo con baterías; el VOR 1 y el DDRMI siguen.
- **Radios con el EMER GEN:** las erratas («L» por «1», «LLS» por «ILS») vienen del PDF del examen; la
  explicación lo aclara.
- **Test de fuego, transferencia de combustible, transfer valves y PFD:** misma clave, explicaciones más
  completas (por qué no la B; transferencias automáticas en vuelo por modelo y MSN; por qué no las demás;
  automático en todos los aviones).

**REP-03** comprueba cada caso. DGAC-08 sigue pidiendo «versión anterior del sistema» en la pregunta del tren.

Mutación: con la clave del AC ESS BUS de vuelta en la C, REP-03 falla.

## 39. Electrical lab: simulador de la red eléctrica (SIM-01 a SIM-09, 2026-12-02, 1.60.0)

Pantalla nueva (`js/simelec.js`, `css/simelec.css`, acceso «Systems lab · Electrical» en la portada). Un motor
puro (`SIMELEC.solve`) decide qué fuente alimenta cada bus a partir de los interruptores y las fallas, con las
reglas de las estaciones de Electrical (ele-1 a ele-10). La pantalla dibuja el resultado y los propios dibujos del esquema son los botones:
tocarlos enciende o apaga (modo Switch) o averia (modo Fail); no hay paneles de interruptores aparte. No guarda estado ni da estrellas. Archivo de la batería: `tests/suite/14-simelec.js`.

- **SIM-01** — vuelo normal: un generador por lado, BTC abiertos, AC ESS del AC BUS 1, DC BAT y DC ESS del
  TR 1, contactor DC BUS 2 – DC BAT abierto, ESS TR y baterías en reserva, SHED con energía.
- **SIM-02** — prioridad y bus tie: el APU GEN toma el lado que falla con un solo BTC; sin APU, el otro
  generador con los dos BTC y galley cortado; BUS TIE OFF deja el lado sin energía; EXT PWR en ON gana al APU GEN;
  con los dos engine generators ni EXT PWR ni APU GEN alimentan; arranque con EXT PWR; EXT PWR solo en tierra.
- **SIM-03** — falla del propio AC BUS 1: los BTC no lo alimentan; AC ESS al AC BUS 2 (Auto Switching, o ALTN
  sin él); DC ESS por el ESS TR; el DC BUS 2 sostiene DC BUS 1 y DC BAT BUS.
- **SIM-04** — un TR que falla lo reemplaza el otro y el ESS TR alimenta el DC ESS; sin los dos TR se pierden
  DC BUS 1, DC BUS 2 y DC BAT BUS.
- **SIM-05** — emergencia: EMER GEN a AC ESS y, por el ESS TR, a DC ESS (con sus SHED); en los primeros 8 s, con el
  RAT detenido o con el EMER GEN fallado, baterías y static inverter y SHED sin energía; RAT que no se despliega
  hasta MAN ON; perder un solo generador no despliega el RAT.
- **SIM-06** — solo baterías: en tierra bajo 100 kt el DC BAT BUS va a las baterías; bajo 50 kt el inverter
  alimenta solo el AC STAT INV BUS (y exige los dos BAT pb en AUTO); sobre 50 kt alimenta también el AC ESS; carga
  por el BCL y BAT FAULT con contactor abierto y HOT BUS con energía.
- **SIM-07** — coherencia entre motor y diagrama en todos los escenarios: cada nodo y conexión existe, cada nodo
  tiene estado, ningún texto nombra un manual ni dice «misión».
- **SIM-08** — pantalla: se abre desde la portada, todos los elementos están dibujados, no existen paneles de
  interruptores ni de fallas fuera del esquema, un toque en GEN 1 cambia la fuente del AC BUS 1, no hay barra fija de buses,
  los buses principales reflejan el escenario y Escape cierra.
- **SIM-09** — toque directo: Switch enciende y apaga (ENG, GEN pb, BUS TIE, AC ESS FEED); un elemento que solo
  falla (AC BUS, TR) se averia aunque el modo sea Switch; Fail cicla GEN (FAULT, IDG, normal), EMER GEN (falla, RAT
  que no se despliega, 8 s, stall), BAT (BAT FAULT, carga baja); APU y EXT PWR avanzan por etapas, el EXT PWR no existe
  en vuelo; un bus sin interruptor lo explica; el pb GALY & CAB y Reset funcionan.

Mutación: sin la comprobación de falla del TR y sin la rama del EMER GEN, SIM-04, SIM-05 y SIM-08 fallan.

## Límite explícito de esta batería

Todo lo anterior prueba que el *motor de coincidencia de palabras/frases* se
comporta como se espera para casos conocidos. Ninguno de estos casos certifica
que el motor entendió el significado de una respuesta libre no anticipada —
esa es una limitación de diseño (detector de palabras/sinónimos, no
comprensión semántica), no un bug que esta batería pueda cubrir. Ver
propuesta pendiente sobre cómo presentar el puntaje oral al usuario a la luz
de este límite.
