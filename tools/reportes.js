/* Lee y marca los reportes ⚑ que los usuarios envían a la planilla del autor (REP-01).
   La dirección sale de REPORT_ENDPOINT en js/app.js. La clave de lectura NO está en el repositorio:
   vive en «Desktop\A320 Reportes\clave.txt» (o en el archivo que indique REPORTES_CLAVE).

   node tools/reportes.js                         reportes nuevos (pendientes de revisar)
   node tools/reportes.js todos                   todos, con su estado
   node tools/reportes.js marcar <id> <estado> "<comentario>"
                                                  estado: corregido | sin cambio | duplicado
   Cada reporte trae «Pregunta ID»: búscalo con node tools/buscar.js <Pregunta ID>. */
const fs = require("fs"), path = require("path"), os = require("os");
const app = fs.readFileSync(path.join(__dirname, "..", "js", "app.js"), "utf8");
const m = app.match(/let REPORT_ENDPOINT="([^"]*)"/);
const URL_ = m && m[1];
if (!URL_) { console.error("REPORT_ENDPOINT está vacío en js/app.js: la planilla todavía no está conectada."); process.exit(1); }
const claveArchivo = process.env.REPORTES_CLAVE || path.join(os.homedir(), "Desktop", "A320 Reportes", "clave.txt");
let clave;
try { clave = fs.readFileSync(claveArchivo, "utf8").trim(); } catch (e) { console.error("No encuentro la clave en " + claveArchivo); process.exit(1); }

async function pedir(cuerpo) {
  const r = await fetch(URL_, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(Object.assign({ key: clave }, cuerpo)) });
  const j = await r.json().catch(() => null);
  if (!j || !j.ok) throw new Error("La planilla respondió: " + JSON.stringify(j));
  return j;
}

(async () => {
  const [cmd, u, estado, comentario] = process.argv.slice(2);
  if (cmd === "marcar") {
    if (!u || !estado) { console.error('Uso: node tools/reportes.js marcar <id> <estado> "<comentario>"'); process.exit(1); }
    await pedir({ action: "resolve", u, status: estado, comment: comentario || "" });
    console.log("Marcado " + u + " como «" + estado + "».");
    return;
  }
  const j = await pedir({ action: "list" });
  const H = j.head, filas = j.rows.map(f => Object.fromEntries(H.map((h, i) => [h, f[i]])));
  const lista = cmd === "todos" ? filas : filas.filter(f => f.Estado === "nuevo");
  const cuenta = {};
  filas.forEach(f => { cuenta[f.Estado] = (cuenta[f.Estado] || 0) + 1; });
  console.log("Reportes: " + filas.length + " en total · " + Object.entries(cuenta).map(([k, v]) => v + " " + k).join(" · "));
  lista.forEach((f, i) => {
    console.log("\n" + (i + 1) + ". [" + f.Estado + "] " + f["ID reporte"] + " · " + String(f.Actualizado || f.Recibido).slice(0, 10) + " · v" + f["Versión"]);
    console.log("   " + f["Sección"] + " · " + f["Pregunta ID"]);
    console.log("   Q: " + f.Pregunta);
    if (f["Respuesta de la app"]) console.log("   App answer: " + f["Respuesta de la app"]);
    if (f.Problema) console.log("   Problem: " + f.Problema);
    if (f.Nota) console.log("   Note: " + f.Nota);
    if (f["Revisión"]) console.log("   Revisión: " + f["Revisión"]);
  });
})().catch(e => { console.error(e.message); process.exit(1); });
