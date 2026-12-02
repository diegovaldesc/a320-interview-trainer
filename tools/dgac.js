/* Revisión de preguntas DGAC (data/questions/dgac/<sección>.js; el número de pregunta es la línea).
   node tools/dgac.js ver <sección> <línea> [<línea>…]      enunciado, alternativas, clave, explicación y fuente
   node tools/dgac.js aplicar <sección> <cambios.json>       aplica una revisión
   cambios.json: { "<línea>": { "k": <índice nuevo, opcional>, "e": "<explicación>", "c": "<cita interna>", "s": "<fuente>" } }
   Marca fcom_review. Si "k" cambia la clave, guarda la del examen en exam_key. Se detiene si el enunciado
   o las alternativas cambiarían: las preguntas DGAC se mantienen como están escritas.
   Sección = nombre del archivo sin .js (por ejemplo autoflight_and_fms). */
const fs = require("fs"), path = require("path");
const DIR = path.join(__dirname, "..", "data", "questions", "dgac");
const [cmd, sec, ...rest] = process.argv.slice(2);
const secciones = fs.readdirSync(DIR).filter(f => f.endsWith(".js") && f !== "index.js").map(f => f.slice(0, -3));
if (!cmd || !sec || !secciones.includes(sec)) { console.log("Uso: ver|aplicar <sección> …\nSecciones: " + secciones.join(", ")); process.exit(1); }
const P = path.join(DIR, sec + ".js"), L = fs.readFileSync(P, "utf8").split("\n");
function leer(n) { const line = L[n - 1]; if (!line || !line.trim().startsWith("{")) throw new Error("La línea " + n + " no es una pregunta"); return JSON.parse(line.trim().replace(/,$/, "")); }
if (cmd === "ver") {
  rest.forEach(s => {
    const q = leer(+s);
    console.log("\n=== " + sec + ":" + s + "\n" + q.q);
    q.options.forEach((o, i) => console.log((i === q.correct ? " * " : "   ") + (i === q.exam_key ? "E " : "  ") + "ABCDEFG"[i] + ") " + o));
    console.log("EXPL: " + q.expl + "\nSRC:  " + q.src + (q.fcom_review ? "\nrevisada: " + q.fcom_review : "") + "\nCITE: " + String(q.cite || "").slice(0, 400));
  });
} else if (cmd === "aplicar") {
  const R = JSON.parse(fs.readFileSync(rest[0], "utf8"));
  for (const k of Object.keys(R)) {
    const i = +k - 1, comma = /,\s*$/.test(L[i]), q = leer(+k), antes = JSON.stringify([q.q, q.options]), r = R[k];
    if (r.e) q.expl = r.e; if (r.c) q.cite = r.c; if (r.s) q.src = r.s; q.fcom_review = "2026-11-23";
    if (r.k !== undefined && r.k !== q.correct) { if (q.exam_key === undefined) q.exam_key = q.correct; q.correct = r.k; if (q.exam_key === q.correct) delete q.exam_key; }
    if (JSON.stringify([q.q, q.options]) !== antes) throw new Error("La línea " + k + " cambiaría el enunciado o las alternativas");
    L[i] = JSON.stringify(q) + (comma ? "," : "");
  }
  fs.writeFileSync(P, L.join("\n"));
  console.log("Aplicadas " + Object.keys(R).length + " en " + sec + ". Después: node tools/manifest.js y la batería de pruebas.");
} else { console.log("Comando desconocido: " + cmd); process.exit(1); }
