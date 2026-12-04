/* Fragmento de la batería de regresión: tests/run.ps1 une tests/suite/*.js en orden de nombre dentro de una sola función (la abre 00-arnes.js, con los ayudantes T, ok, eq, reset…, y la cierra 99-ejecucion.js). */
  /* ---------- 8. Pulido de interfaz ---------- */
  T("8 verify-badge tiene estilo definido (7764f5c)",function(){
    var s=document.createElement("span");s.className="verify-badge";s.textContent="x";
    document.body.appendChild(s);
    var cs=getComputedStyle(s);
    var border=cs.borderTopWidth,margin=cs.marginLeft;
    document.body.removeChild(s);
    ok(border!=="0px","la insignia no tiene borde (sin estilo)");
    eq(margin,"7px","margen izquierdo de la insignia");
  });
  T("8 plural y conteos en singular (fafa386)",function(){
    eq(plural(1,"pregunta","preguntas"),"pregunta");eq(plural(0,"pregunta","preguntas"),"preguntas");eq(plural(2,"pregunta","preguntas"),"preguntas");
    reset();
    var q=fcomQ(0);
    appState.stats[q._id]={a:2,c:0,w:2,last:1,streak:0,lastResult:0};
    renderHome();
    eq(byId("homeWeakCount").textContent,"1 question to review","conteo de repaso en singular");
    appState.stats[q._id]={a:2,c:1,w:1,last:1,streak:0,lastResult:0};
    showWeak();
    ok(/1 mistake · 1 correct/.test(byId("weakList").textContent),"detalle de la pregunta debil: "+byId("weakList").textContent);
  });
  T("8 resumen del test: perfecto y casi perfecto (7764f5c)",function(){
    reset();currentSystemKey=null;startQuickTest();
    for(var i=0;i<session.questions.length;i++)session.answers[i]=session.questions[i].correct;
    finishTest();
    ok(/Perfect score/.test(byId("resultSummary").textContent),"20/20: "+byId("resultSummary").textContent);
    reset();currentSystemKey=null;startQuickTest();
    for(var j=0;j<session.questions.length;j++){
      var q=session.questions[j];
      session.answers[j]=j<18?q.correct:(q.correct+1)%q.options.length;
    }
    finishTest();
    ok(/Review the few mistakes/.test(byId("resultSummary").textContent),"18/20: "+byId("resultSummary").textContent);
  });
  T("8 renderHome reutiliza la integridad calculada al arrancar (82ba29c)",function(){
    reset();
    var orig=window.bankIntegrity,calls=0;
    window.bankIntegrity=function(){calls++;return orig()};
    try{renderHome();renderHome()}finally{window.bankIntegrity=orig}
    eq(calls,0,"renderHome recalculo la integridad del banco");
  });
  T("8 la autoevaluacion no se etiqueta ORAL y el puntaje propio queda marcado (fafa386, a60dd34)",function(){
    reset();currentSystemKey=null;
    startInterview(null);
    ok(/^SELF-ASSESSMENT/.test(byId("iMeta").textContent),"etiqueta: "+byId("iMeta").textContent);
    reset();
    startScenario();
    ok(/^SCENARIO/.test(byId("iMeta").textContent),"etiqueta de escenario: "+byId("iMeta").textContent);
    revealInterview();
    rateInterview(2);
    var active=document.querySelectorAll("#rateWrap .rate.active");
    ok(active.length===1&&active[0].classList.contains("yes"),"'La sabia' debe quedar marcado");
    rateInterview(0);
    active=document.querySelectorAll("#rateWrap .rate.active");
    ok(active.length===1&&active[0].classList.contains("no"),"cambiar la nota debe mover la marca");
    nextInterview();prevInterview();
    active=document.querySelectorAll("#rateWrap .rate.active");
    ok(active.length===1&&active[0].classList.contains("no"),"la nota debe verse al volver a la pregunta");
  });

  T("8 la descripcion de Entrevista tecnica no le habla al usuario de archivos que 'subio'",function(){
    reset();
    openSystem(INTERVIEW_TECH_KEY);
    var txt=byId("detailDesc").textContent;
    ok(!/subiste/i.test(txt),"texto de desarrollo visible para el usuario: "+txt);
    ok(/93 questions/.test(txt),"la descripcion perdio el conteo: "+txt);
  });

  T("8 DGAC-03 el banco DGAC se abre por las 11 secciones del examen, en el orden del documento; Study sigue ese orden y el progreso usa los mismos ids",function(){
    reset();openDgacFolder();
    ok(!byId("dgacFolder").classList.contains("hidden"),"se ve la lista de secciones DGAC");
    var secs=dgacSections(),want=["Air conditioning and pneumatic","Autoflight and FMS","Communications and oxygen","Electrical","Fire protection","Fuel and hydraulic","Indicating and recording","APU and powerplant","Flight controls","Ice and rain protection","Landing gear, lights and doors"];
    eq(secs.join("|"),want.join("|"),"secciones en el orden del examen");
    eq(byId("dgacList").querySelectorAll("[data-dgac-section]").length,11,"una tarjeta por seccion");
    var sum=0;secs.forEach(function(s){sum+=rawPool(DGAC_KEY+"|"+s).length});eq(sum,dgacTotal(),"las secciones suman todo el banco");
    var k=DGAC_KEY+"|Landing gear, lights and doors";
    byId("dgacList").querySelector('[data-dgac-section="Landing gear, lights and doors"]').click();
    eq(currentSystemKey,k,"la tarjeta abre su seccion");eq(byId("detailTitle").textContent,"Landing gear, lights and doors","titulo de la seccion");
    currentSystemKey=k;startTechnical("study");
    var file=rawPool(k).map(function(q){return q.q}),ses=session.questions.map(function(q){return q.q});
    eq(ses.join("\n"),file.join("\n"),"Study va en el orden del documento");
    ok(/^ALL CABIN SIGNS COME ON AUTOMATICALLY/.test(ses[0]),"primera pregunta de la seccion: "+ses[0]);
    var all=rawPool(DGAC_KEY).filter(function(q){return q.bank_section==="Landing gear, lights and doors"});
    eq(session.questions[0]._id,all[0]._id,"mismo id que en el banco completo (no se pierde el progreso)");
    exitSession();openSystem(DGAC_KEY+"|Electrical");detailBack();
    ok(!byId("dgacFolder").classList.contains("hidden"),"volver desde una seccion lleva a la lista DGAC");
    currentSystemKey=DGAC_KEY+"|Electrical";startTechnical("test");
    ok(session.questions.length===20&&session.questions.every(function(q){return q.bank_section==="Electrical"}),"el test de una seccion solo usa esa seccion");
    reset();
  });
  T("8 DGAC-04 una pregunta se puede reportar (motivos y nota), queda guardada, sale en My mistakes y en el texto para enviar; se puede borrar",function(){
    reset();var id="dgac_bank:2q5dyv";startSingle(id);
    ok(byId("reportPanel").classList.contains("hidden"),"el panel parte cerrado");
    openReport();ok(!byId("reportPanel").classList.contains("hidden"),"el boton abre el panel");
    eq(byId("reportPanel").querySelectorAll(".report-chip").length,5,"cinco motivos");
    saveReport();ok(!appState.reports[id],"sin motivo ni nota no se guarda");
    byId("reportPanel").querySelector("[data-reason=\"key\"]").click();byId("reportNote").value="AVAIL del APU";saveReport();
    var r=appState.reports[id];ok(r&&r.r.join()==="key"&&r.n==="AVAIL del APU","reporte guardado: "+JSON.stringify(r));
    ok(byId("reportBtn").classList.contains("active"),"la bandera queda marcada");
    var back=sanitizeState(JSON.parse(JSON.stringify(appState)));ok(back.reports[id]&&back.reports[id].n==="AVAIL del APU","el reporte sobrevive a guardar y cargar");
    exitSession();renderHome();ok(/1 reported/.test(byId("homeWeakCount").textContent),"la portada cuenta el reporte: "+byId("homeWeakCount").textContent);
    showWeak();ok(!byId("reportsWrap").classList.contains("hidden"),"se ve la lista de reportados");
    eq(byId("reportsList").querySelectorAll(".report-item").length,1,"un reporte en la lista");
    var txt=reportsText();
    ok(txt.indexOf("DGAC · APU and powerplant · "+id)>=0&&txt.indexOf("Problem: Wrong answer")>=0&&txt.indexOf("Note: AVAIL del APU")>=0&&txt.indexOf("App answer: THE APU.")>=0,"texto para enviar: "+txt);
    byId("reportsList").querySelector(".report-del").click();
    ok(!appState.reports[id]&&byId("reportsWrap").classList.contains("hidden"),"borrar quita el reporte");
    reset();
  });
  T("8 REP-01 los reportes se envían a la planilla del autor: quedan pendientes sin conexión, se reintentan, una edición conserva su id y borrar avisa a la planilla",async function(){
    reset();var id="dgac_bank:2q5dyv",calls=[],mode="fail",realFetch=window.fetch;
    window.fetch=function(url,o){calls.push({url:url,body:JSON.parse(o.body)});if(mode==="fail")return Promise.reject(new TypeError("offline"));return Promise.resolve({ok:true,json:function(){return Promise.resolve({ok:true})}})};
    try{
      startSingle(id);openReport();ok(!byId("reportPanel").querySelector(".report-hint"),"sin dirección no se promete un envío");closeReport();
      REPORT_ENDPOINT="https://example.invalid/exec";
      openReport();ok(byId("reportPanel").querySelector(".report-hint"),"con dirección el panel avisa que el reporte se envía");
      byId("reportPanel").querySelector("[data-reason=\"key\"]").click();byId("reportNote").value="AVAIL del APU";saveReport();
      await new Promise(function(r){setTimeout(r,0)});await new Promise(function(r){setTimeout(r,0)});
      var r=appState.reports[id];ok(r&&/^[a-z0-9]{20}$/.test(r.u),"el reporte tiene id propio: "+(r&&r.u));
      eq(calls.length,1,"intentó enviarlo una vez");var b=calls[0].body;
      ok(b.action==="add"&&b.u===r.u&&b.id===id&&b.reasons==="Wrong answer"&&b.note==="AVAIL del APU"&&b.answer==="THE APU."&&/APU and powerplant/.test(b.section)&&b.version===APP_VERSION,"contenido enviado: "+JSON.stringify(b));
      ok(!r.k,"sin conexión queda pendiente");
      ok(!roundTrip(appState).reports[id].k&&roundTrip(appState).reports[id].u===r.u,"el pendiente y su id sobreviven a guardar y cargar");
      showWeak();ok(/Waiting to send/.test(byId("reportsList").textContent),"My mistakes lo muestra pendiente");
      mode="ok";await flushReports();
      ok(appState.reports[id].k===true,"al volver la conexión se envía y queda marcado");ok(/Sent for review/.test(byId("reportsList").textContent),"My mistakes lo muestra enviado");
      calls=[];await flushReports();eq(calls.length,0,"un reporte enviado no se reenvía");
      startSingle(id);openReport();byId("reportNote").value="AVAIL del APU, otra vez";saveReport();await flushReports();
      ok(calls.length>=1&&calls[calls.length-1].body.u===r.u&&calls[calls.length-1].body.note==="AVAIL del APU, otra vez"&&appState.reports[id].k,"la edición se envía con el mismo id");
      var old={};old[id]={r:["expl"],n:"viejo",q:"x",s:"y",t:1};var st=roundTrip({reports:old});ok(st.reports[id]&&!st.reports[id].u&&!st.reports[id].k,"un reporte de antes de esta versión queda pendiente");
      calls=[];exitSession();showWeak();byId("reportsList").querySelector(".report-del").click();await new Promise(function(r){setTimeout(r,0)});
      ok(calls.length===1&&calls[0].body.action==="withdraw"&&calls[0].body.u===r.u,"borrar un reporte enviado lo retira de la planilla");
    }finally{window.fetch=realFetch;REPORT_ENDPOINT="";reset()}
  });
  T("8 REP-02 primeros reportes de usuarios revisados: selectores de bodega por MSN, el EFIS tiene cuatro pantallas, el standby horizon con fuente y por MSN",function(){
    var dg=rawPool(DGAC_KEY);function by(s){return dg.filter(function(q){return q.q.indexOf(s)===0})}
    var t=by("HOW MANY TEMPERATURE SELECTORS ARE THERE")[0];ok(t&&t.correct===1&&/CARGO HEAT/.test(t.expl)&&/02014, 02734, 03032, 04827 y 04860/.test(t.expl),"selectores: B y los de bodega por MSN");
    var e=by("THE ELECTRONIC FLIGHT INSTRUMENT SYSTEM (EFIS) CONSISTS").concat(by("THE A-320 ELECTRONIC FLIGHT INSTRUMENT SYSTEM (EFIS) CONSISTS"));
    eq(e.length,2,"las dos preguntas del EFIS");e.forEach(function(q){ok(q.options[q.correct]==="4"&&q.options[q.exam_key]==="6"&&/^Cuatro/.test(q.expl),"EFIS: cuatro, el examen marcaba seis: "+q.q.slice(0,30))});
    var s=by("THE STANDBY ATTITUDE INDICATION")[0];ok(s&&s.options[s.correct]==="5"&&/01143-01903/.test(s.expl)&&/ISIS/.test(s.expl)&&/AAIB/.test(s.src)&&dgacSourceLabel(s),"standby horizon: cinco minutos, por MSN y con fuente");
    var st=RUTA.stations["ind-1"];ok(st&&st.cards.some(function(c){return /\*\*cuatro pantallas\*\*/.test(c.body)}),"la estación del EIS dice que el EFIS usa cuatro pantallas");
    var tx=[];Object.keys(RUTA.stations).forEach(function(k){RUTA.stations[k].test.forEach(function(x){if(/EFIS\) CONSISTS/.test(x.q||x.question||""))tx.push(x)})});
    ok(tx.length>0&&tx.every(function(x){return /^Cuatro/.test(x.explanation)}),"las pruebas de estación explican cuatro: "+tx.length);
  });
  T("8 REP-03 segundo lote de reportes: VHF 2 desde otro RMP (C), AC ESS FEED automático salvo el MSN 03032 (A), jacks del service interphone, DME 1 y ATC 1 solo con baterías, test de fuego, transferencias de combustible y PFD",function(){
    var dg=rawPool(DGAC_KEY);function by(s){return dg.find(function(q){return q.q.indexOf(s)===0})}
    var r=by("IN CASE OF RMP 2 FAILURE");ok(r&&r.correct===2&&r.exam_key===1&&/RMP 1/.test(r.expl),"RMP 2: marca la C, el examen la B");
    var a=by("IF THE SOURCE OF POWER FOR THE ESS AC BUS");ok(a&&a.correct===0&&a.exam_key===2&&/03032/.test(a.expl),"AC ESS FEED: automatico salvo el MSN 03032");
    var j=by("THERE ARE TWO SERVICE INTERPHONE JACKS");ok(j&&j.correct===1&&/belly fairing/.test(j.expl)&&!/no se puede confirmar/.test(j.expl)&&/DSC-23-20-30/.test(j.src),"jacks: con la ubicacion de los 7 y fuente");
    var g=by("WHICH RADIOS ARE INOPERATIVE WITH GEAR");ok(g&&g.correct===0&&/solo baterías/.test(g.expl)&&/DDRMI/.test(g.expl),"tren en ELEC EMER: DME 1 y ATC 1 se pierden solo con baterias");
    var e=by("WHICH COMMUNICATION AND NAVIGATION RADIOS ARE OPERATIONAL");ok(e&&/«LLS», «ILS»/.test(e.expl),"las erratas del examen original se aclaran");
    var f=by("IN ADDITION TO THE CRC AND RED MASTER WARN LIGHT");ok(f&&f.correct===2&&/pedestal/.test(f.expl)&&/le falta la alerta ENG FIRE/.test(f.expl),"test de fuego: por que no la B");
    var t1=by("FUEL CAN BE TRANSFERRED FROM TANK TO TANK");ok(t1&&t1.correct===0&&/outer tanks a los inner tanks/.test(t1.expl)&&/X FEED/.test(t1.expl),"transferencia: en vuelo es automatica");
    var v=by("THE WING FUEL TRANSFER VALVES ARE");ok(v&&v.correct===1&&/la D dice que se cierran con low level/.test(v.expl),"transfer valves: por que no las demas");
    var p=by("IF A PFD FAILS");ok(p&&p.correct===1&&/en todos los aviones/.test(p.expl),"PFD: automatico en todos los aviones");
    var st=RUTA.stations["ele-8"];ok(st&&st.cards.some(function(c){return /\*\*MSN 03032\*\*/.test(c.body)}),"la estacion del AC ESS FEED nombra el MSN 03032");
  });
  T("8 REP-04 tercer lote de reportes: no break power transfer definido, arranque del APU (A y D ciertas), NW STRG DISC sin pin, tren solo Green, bombas del center tank sin contradicción, cambio de controlador de presurización y autoland con un AP",function(){
    var dg=rawPool(DGAC_KEY);function by(s){return dg.find(function(q){return q.q.indexOf(s)===0})}
    var n=by("ON GROUND, THE NO BREAK POWER TRANSFER");ok(n&&n.correct===3&&/sin ningún corte de energía/.test(n.expl)&&/transitorios/.test(n.expl),"NBPT: se explica que es");
    var a=by("THE APU MAY BE STARTED UP TO WHAT ALTITUDE");ok(a&&a.correct===0&&/La A y la D son ciertas/.test(a.expl)&&/41 000 ft/.test(a.expl)&&/25 000 ft/.test(a.expl),"APU: A y D ciertas, se marca la A");
    var w=by("DURING PUSHBACK, YOU START ENGINE #2");ok(w&&w.correct===3&&/La C no aplica/.test(w.expl)&&/desaparecería/.test(w.expl),"NW STRG DISC: por que no la C");
    var g=by("WHICH HYDRAULIC SYSTEM(S) SUPPLY PRESSURE TO THE LANDING GEAR");ok(g&&g.correct===0&&/PTU/.test(g.expl)&&/gravity extension/.test(g.expl)&&/DSC-29-10-20/.test(g.src),"tren: Yellow solo via PTU");
    var c=by("WITH FUEL IN THE CENTER TANK, THE CTR TK MODE SEL");ok(c&&c.correct===2&&/^No se contradicen/.test(c.expl),"center tank: no se contradicen");
    var p=by("HOW CAN YOU CHANGE PRESSURIZATION CONTROLLERS");ok(p&&p.correct===1&&/La C no cambia de sistema/.test(p.expl)&&/LDG ELEV/.test(p.expl),"presurizacion: por que no la A ni la C");
    var l=by("FOR AUTOLAND, BOTH A/PS MUST BE CONNECTED");ok(l&&l.correct===1&&/columna 4/.test(l.expl)&&/ROLL OUT/.test(l.expl),"autoland con un AP en el FMA");
    var ok1=Object.keys(RUTA.stations).some(function(k){var s=RUTA.stations[k];return (s.test||[]).some(function(q){return /La A y la D son ciertas/.test(q.explanation||"")})});ok(ok1,"la estacion del APU usa la misma explicacion");
  });
  T("8 REP-05 cuarto lote de reportes: BAT pb marca la A y las dos preguntas de luces en emergencia usan el mismo criterio",function(){
    var dg=rawPool(DGAC_KEY);function by(s){return dg.find(function(q){return q.q.indexOf(s)===0})}
    var b=by("BAT 1 AND 2 PUSH BUTTONS DO NOT NEED");ok(b&&b.correct===0&&b.exam_key===2&&/battery line contactor/.test(b.expl)&&/APU GEN no se desenergiza/.test(b.expl),"BAT pb: la A, el examen la C");
    var l=dg.filter(function(q){return q.q.indexOf("WHAT COCKPIT LIGHTING IS AVAILABLE DURING AN EMERGENCY ELECTRICAL")===0});eq(l.length,2,"dos preguntas de luces");
    l.forEach(function(q){var k=q.options[q.correct];ok(k.indexOf("LEFT TWO COLUMNS")<0&&/RIGHT SIDE/.test(k)&&/COMPASS/.test(k)&&/DC ESS BUS/.test(q.expl)&&/mismo criterio/.test(q.expl),"luces sin limitacion de columnas: "+q.q.slice(-30))});
    ok(l.some(function(q){return q.exam_key===1}),"la de Electrical guarda la clave del examen (B)");
  });
  T("8 DGAC-05 Autoflight and FMS revisada contra las fuentes: claves corregidas (D20, D22, D39, D68), explicaciones sin nombres de manuales y sin el recuadro de referencia",function(){
    reset();var sec=rawPool(DGAC_KEY+"|Autoflight and FMS");eq(sec.length,78,"78 preguntas en la seccion");
    function by(s){return sec.find(function(q){return q.q.indexOf(s)===0})}
    var want=[["FOR AUTOLAND, BOTH A/PS","FALSE."],["HOW DOES THE FMGC COMPUTE RADIO POSITION","VOR/DME AND DME/DME."],["THE CAPTAIN","THE CAPTAIN"],["WHEN CAN MANAGED VERTICAL NAVIGATION","ONLY AFTER MANAGED LATERAL NAVIGATION HAS BEEN ENGAGED."]];
    want.forEach(function(w){var q=by(w[0]);ok(q&&q.options[q.correct].indexOf(w[1])===0&&Number.isInteger(q.exam_key)&&q.exam_key!==q.correct,"clave de «"+w[0]+"»: "+(q&&q.options[q.correct]))});
    var REF=/FCOM|FCTM|DSC-|PRO-[A-Z]|PDF|§|respuesta verificada/,mal=sec.filter(function(q){return (!q.fcom_review&&q.q.indexOf("DISPLAY MANAGEMENT COMPUTERS")<0)||REF.test(q.expl)});
    eq(mal.length,0,"sin revisar o con manual visible: "+mal.map(function(q){return q.q.slice(0,40)}).join(" | "));
    var h=answerHtml(by("FOR AUTOLAND, BOTH A/PS"),true);
    var qa=by("FOR AUTOLAND, BOTH A/PS");ok(h.indexOf("citation")<0&&h.indexOf("TECHNICAL REFERENCE")<0&&h.indexOf(qa.cite.slice(0,30))<0,"la respuesta DGAC no muestra la cita textual");
    reset();
  });  T("8 DGAC-06 Air conditioning revisada (A40: CRUISE y CAB PRESS) y la respuesta DGAC muestra de que parte del manual sale, sin cita textual ni fecha de revision",function(){
    reset();var sec=rawPool(DGAC_KEY+"|Air conditioning and pneumatic");eq(sec.length,85,"85 preguntas");
    eq(sec.filter(function(q){return !q.fcom_review}).length,0,"todas revisadas");
    var REF=/FCOM|FCTM|DSC-|PRO-[A-Z]|PDF|§|respuesta verificada/;eq(sec.filter(function(q){return REF.test(q.expl)}).length,0,"ninguna explicacion nombra un manual");
    var q=sec.find(function(x){return x.q.indexOf("PRESSURIZATION INDICATIONS ARE FOUND")===0});
    ok(q&&q.options[q.correct].indexOf("THE INFLIGHT ECAM CRUISE PAGE AND THE CAB PRESS PAGE")===0&&q.exam_key===3,"A40 marca CRUISE y CAB PRESS: "+(q&&q.options[q.correct]));
    var h=answerHtml(q,true);
    ok(/class="src-line"/.test(h)&&h.indexOf("FCOM · DSC-21-20-40")>=0,"muestra la parte del manual: "+h.slice(-200));
    ok(!/15 SEP 25|examen oficial/.test(h)&&h.indexOf(q.cite.slice(0,30))<0&&h.indexOf("blockquote")<0,"sin fecha de revision, sin nota del examen y sin cita textual");
    var sinFuente=Object.assign({},q,{src:"Examen oficial DGAC A320 (2018) · sin respaldo en Desktop\\APP"});
    ok(!/src-line/.test(answerHtml(sinFuente,true)),"sin respaldo no se inventa una fuente");
    reset();
  });  T("8 DGAC-07 Communications and oxygen revisada: todas con fuente, el RMP en ELEC EMER CONFIG por MSN y el NAV del RMP quita la sintonia de los dos FMGC",function(){
    reset();var sec=rawPool(DGAC_KEY+"|Communications and oxygen");eq(sec.length,51,"51 preguntas");
    eq(sec.filter(function(q){return !q.fcom_review}).length,0,"todas revisadas");
    eq(sec.filter(function(q){return /FCOM|FCTM|DSC-|PRO-[A-Z]|PDF|§|respuesta verificada/.test(q.expl)}).length,0,"ninguna explicacion nombra un manual");
    function by(s){return sec.find(function(q){return q.q.indexOf(s)===0})}
    var e=by("WHEN THE AIRCRAFTT IS IN THE EMERGENCY ELECTRICAL");ok(e&&/01143 al 11293/.test(e.expl)&&/11482 al 12910/.test(e.expl),"RMP en ELEC EMER CONFIG explicado por MSN");
    var n=by("WHEN SELECTING THE GUARDED RMP NAV KEY");ok(n&&/dos FMGC/.test(n.expl)&&n.options[n.correct].indexOf("FMGC AUTO TUNING IS INHIBITED")===0,"NAV del RMP: inhibe el autotuning de los dos FMGC");
    var c=by("APPROXIMATELY HOW LONG ARE THE PASSENGER OXYGEN");ok(c&&/13, 15 o 22 minutos/.test(c.expl),"la duracion depende de la instalacion (13, 15 o 22 min)");
    reset();
  });  T("8 DGAC-08 Electrical revisada: todas con fuente, el EMER GEN no depende del tren y las del estandar antiguo quedan explicadas",function(){
    reset();var sec=rawPool(DGAC_KEY+"|Electrical");eq(sec.length,63,"63 preguntas");
    eq(sec.filter(function(q){return !q.fcom_review}).length,0,"todas revisadas");
    eq(sec.filter(function(q){return /FCOM|FCTM|DSC-|PRO-[A-Z]|PDF|§|respuesta verificada/.test(q.expl)}).length,0,"ninguna explicacion nombra un manual");
    function by(s){return sec.find(function(q){return q.q.indexOf(s)===0})}
    var g=by("FOR THE A-320 THE EMERGENCY GENERATOR SUPPLIES POWER");ok(g&&g.options[g.correct].indexOf("IF THE RAT STALLS")===0&&g.exam_key===2,"EMER GEN: clave B (stall del RAT o bajo 100 kt), la del examen queda en exam_key");
    var f=by("WHEN WILL THE RAT & EMER GEN RED FAULT");ok(f&&/versión anterior del sistema/.test(f.expl)&&f.correct===0,"luz FAULT: explicada como version anterior del sistema");
    ["WHICH FLIGHT CONTROL COMPUTER WILL BE INOPERATIVE","WHICH RADIOS ARE INOPERATIVE WITH GEAR"].forEach(function(s){var q=by(s);ok(q&&/versión anterior del sistema/.test(q.expl),"tren en ELEC EMER: "+s.slice(0,30))});
    var c=by("HOW MANY TIMES CAN YOU RESET");ok(c&&/C\/B TRIPPED/.test(c.expl),"se conserva la explicacion auditada antes (v1.36.0)");
    reset();
  });  T("8 DGAC-09 Fire protection revisada: todas con fuente, detectores de la bodega trasera por MSN y APU en vuelo sin extincion automatica",function(){
    reset();var sec=rawPool(DGAC_KEY+"|Fire protection");eq(sec.length,33,"33 preguntas");
    eq(sec.filter(function(q){return !q.fcom_review}).length,0,"todas revisadas");
    eq(sec.filter(function(q){return /FCOM|FCTM|DSC-|PRO-[A-Z]|PDF|§|respuesta verificada/.test(q.expl)}).length,0,"ninguna explicacion nombra un manual");
    eq(sec.filter(function(q){return q.exam_key!==undefined}).length,0,"ninguna cambia de clave");
    function by(s){return sec.find(function(q){return q.q.indexOf(s)===0})}
    var a=by("THE AFT CARGO COMPARTMENT SMOKE DETECTION SYSTEM");ok(a&&/cuatro/.test(a.expl)&&/seis/.test(a.expl)&&/A321/.test(a.expl),"bodega trasera: cuatro detectores en los A319 y A320, seis en los A321");
    var f=by("IF THERE IS AN APU FIRE IN FLIGHT");ok(f&&/solo en tierra/.test(f.expl),"APU en vuelo: apagado y descarga manuales");
    var c=by("WILL AN APU FIRE TEST SHUT");ok(c&&/3 segundos/.test(c.expl)&&!/marcaba/.test(c.expl),"se conserva la explicacion auditada antes (v1.28.1), sin la nota del examen");
    reset();
  });  T("8 DGAC-10 Fuel and hydraulic revisada: todas con fuente, la logica del center tank por MSN y la safety valve del tren a 264 kt",function(){
    reset();var sec=rawPool(DGAC_KEY+"|Fuel and hydraulic");eq(sec.length,43,"43 preguntas");
    eq(sec.filter(function(q){return !q.fcom_review}).length,0,"todas revisadas");
    eq(sec.filter(function(q){return /FCOM|FCTM|DSC-|PRO-[A-Z]|PDF|§|respuesta verificada/.test(q.expl)}).length,0,"ninguna explicacion nombra un manual");
    eq(sec.filter(function(q){return q.exam_key!==undefined}).length,0,"ninguna cambia de clave");
    function by(s){return sec.find(function(q){return q.q.indexOf(s)===0})}
    ["AFTER ENGINE START, CENTER TANK FUEL PUMPS","THE MESSAGE CTR TK FEEDG","WHY DO THE CENTER TANK PUPS STOP"].forEach(function(s){var q=by(s);ok(q&&/06183/.test(q.expl)&&/06286/.test(q.expl),"center tank por MSN: "+s.slice(0,28))});
    var v=by("AS LONG AS THE LANDING GEAR LEVER IS UP");ok(v&&/264 kt/.test(v.expl),"safety valve del tren: 264 kt");
    var c=by("THERE ARE ________ FUEL PUMPS");ok(c&&/06183/.test(c.expl)&&/Se marca 2/.test(c.expl),"se conserva la explicacion auditada antes (v1.25.1)");
    reset();
  });  T("8 DGAC-11 Indicating and recording revisada: todas con fuente, los pb que siguen sin el ECAM control panel",function(){
    reset();var sec=rawPool(DGAC_KEY+"|Indicating and recording");eq(sec.length,14,"14 preguntas");
    eq(sec.filter(function(q){return !q.fcom_review}).length,0,"todas revisadas");
    eq(sec.filter(function(q){return /FCOM|FCTM|DSC-|PRO-[A-Z]|PDF|§|respuesta verificada/.test(q.expl)}).length,0,"ninguna explicacion nombra un manual");
    eq(sec.filter(function(q){return q.exam_key!==undefined}).map(function(q){return q.q.slice(0,40)}).join(),"THE A-320 ELECTRONIC FLIGHT INSTRUMENT S","solo cambia de clave el EFIS (REP-02)");
    function by(s){return sec.find(function(q){return q.q.indexOf(s)===0})}
    var p=by("FOLLOWING A FAILURE OF THE ECAM CONTROL PANEL");ok(p&&/EMER CANC/.test(p.expl)&&/cableados/.test(p.expl),"ECAM control panel: pb cableados que siguen funcionando");
    var c=by("THE ELECTRONIC CENTRALIZED AIRPLANE MONITORING");ok(c&&/02321/.test(c.expl),"se conserva la explicacion auditada antes (v1.30.1)");
    reset();
  });  T("8 DGAC-12 APU and powerplant revisada: todas con fuente, APU AVAIL con clave del examen guardada, arranque con baterias a 25 000 ft",function(){
    reset();var sec=rawPool(DGAC_KEY+"|APU and powerplant");eq(sec.length,43,"43 preguntas");
    eq(sec.filter(function(q){return !q.fcom_review}).length,0,"todas revisadas");
    eq(sec.filter(function(q){return /FCOM|FCTM|DSC-|PRO-[A-Z]|PDF|§|respuesta verificada|[Ee]l manual/.test(q.expl)}).length,0,"ninguna explicacion nombra un manual");
    eq(sec.filter(function(q){return /^Examen/.test(q.src)}).length,0,"ninguna fuente queda solo como examen");
    function by(s){return sec.find(function(q){return q.q.indexOf(s)===0})}
    var a=by("WITH THE ENGINES OFF, IF THE AVAIL LIGHT");ok(a&&a.options[a.correct].indexOf("THE APU")===0&&a.exam_key===3,"APU AVAIL: clave el APU, la del examen (external power) guardada");
    eq(sec.filter(function(q){return q.exam_key!==undefined}).length,2,"solo esa y la de los BAT pb (REP-05) tienen otra clave en el examen");
    var b=by("THE APU MAY BE STARTED UP TO WHAT ALTITUDE");ok(b&&/25 000 ft/.test(b.expl)&&/41 000 ft/.test(b.expl),"arranque del APU: 41 000 ft normal, 25 000 ft solo baterias");
    var f=by("FIRE ON GROUND OR IN FLIGHT WILL CAUSE");ok(f&&/en vuelo/.test(f.expl)&&/APU FIRE pb/.test(f.expl),"FAULT del MASTER SW: en vuelo el fuego no apaga el APU solo");
    reset();
  });  T("8 REV-01 revision al terminar la prueba: cada pregunta muestra todas sus alternativas con su letra, la marcada y la correcta",function(){
    reset();currentSystemKey=DGAC_KEY+"|APU and powerplant";
    var pool=rawPool(currentSystemKey),ab=pool.filter(function(q){return /^DURING AN AUTOMATIC START SEQUENCE/.test(q.q)});
    startTechnical("test",ab.concat(pool.slice(0,3)),{repeat:true});
    var q0=session.questions[0];eq(q0.options[q0.correct],"BOTH A AND B.","la pregunta de A y B");
    session.answers[0]=1;for(var i=1;i<session.questions.length;i++)session.answers[i]=session.questions[i].correct;
    finishTest();
    var d=byId("review").querySelectorAll("details");eq(d.length,session.questions.length,"una por pregunta");
    ok(d[0].open&&!d[1].open,"la errada abierta, las buenas cerradas");
    var o=d[0].querySelectorAll(".ropt");eq(o.length,4,"las 4 alternativas");
    eq([].map.call(o,function(e){return e.querySelector(".rl").textContent}).join(""),"ABCD","con su letra");
    ok(/INITIATES THE START SEQUENCE/.test(d[0].querySelector(".ropt.wrong").textContent)&&/Your answer/.test(d[0].querySelector(".ropt.wrong").textContent),"la marcada, en rojo");
    ok(/BOTH A AND B/.test(d[0].querySelector(".ropt.right").textContent),"la correcta, en verde");
    ok(/CLOSES THE PACK VALVES/.test(d[0].textContent),"se ve la alternativa A, que la respuesta nombra");
    ok(d[0].querySelector(".src-line")&&/DSC-70/.test(d[0].querySelector(".src-line").textContent),"con la linea Source");
    reset();
  });  T("8 DGAC-13 Flight controls revisada: todas con fuente, el bank sobre 33 grados si detiene el trim automatico y lo del A321neo va aparte",function(){
    reset();var sec=rawPool(DGAC_KEY+"|Flight controls");eq(sec.length,64,"64 preguntas");
    eq(sec.filter(function(q){return !q.fcom_review}).length,0,"todas revisadas");
    eq(sec.filter(function(q){return /FCOM|FCTM|DSC-|PRO-[A-Z]|PDF|§|respuesta verificada|[Ee]l manual|examen|mayor parte/.test(q.expl)}).length,0,"ninguna explicacion nombra un manual ni el examen");
    eq(sec.filter(function(q){return /^Examen/.test(q.src)}).length,0,"ninguna fuente queda solo como examen");
    eq(sec.filter(function(q){return q.exam_key!==undefined}).length,0,"ninguna cambia de clave");
    function by(s){return sec.find(function(q){return q.q.indexOf(s)===0})}
    var a=by("AUTOMATIC PITCH TRIM IS INHIBITED");ok(a&&a.options[a.correct]==="BOTH A AND B."&&/protección de bank angle/.test(a.expl),"trim automatico: A y B, por la proteccion de bank angle");
    var f=by("WHEN IS THE FLIGHT MODE ACTIVE");ok(f&&/50 ft/.test(f.expl)&&/A321neo/.test(f.expl)&&!/Depende del MSN/.test(f.expl),"flight mode: 50 ft en los A320, 100 ft en los A321neo");
    var d=by("WHEN DO YOU GET FLARE MODE IN ALTERNATE LAW");ok(d&&/direct law/.test(d.expl),"flare en alternate law: pasa a direct law con el tren abajo");
    reset();
  });  T("8 DGAC-14 Ice and rain revisada: todas con fuente, las valvulas del engine anti-ice en ELEC EMER CONFIG se explican por motor (CFM56 o IAE V2500 frente a PW1100G)",function(){
    reset();var sec=rawPool(DGAC_KEY+"|Ice and rain protection");eq(sec.length,27,"27 preguntas");
    eq(sec.filter(function(q){return !q.fcom_review}).length,0,"todas revisadas");
    eq(sec.filter(function(q){return /FCOM|FCTM|DSC-|PRO-[A-Z]|LIM-|PDF|§|respuesta verificada|[Ee]l manual|examen|mayor parte/.test(q.expl)}).length,0,"ninguna explicacion nombra un manual ni el examen");
    eq(sec.filter(function(q){return /^Examen/.test(q.src)}).length,0,"ninguna fuente queda solo como examen");
    eq(sec.filter(function(q){return q.exam_key!==undefined}).length,0,"ninguna cambia de clave");
    var el=sec.filter(function(q){return /ENGINE ANTI-ICE VALVES/.test(q.q+q.options.join())&&/ELECTRICAL POWER/.test(q.q)});eq(el.length,2,"las dos de perdida electrica");
    el.forEach(function(q){ok(/CFM56 o IAE V2500/.test(q.expl)&&/PW1100G/.test(q.expl)&&/PRSOV/.test(q.expl),"por motor: "+q.q)});
    var ig=sec.find(function(q){return q.q.indexOf("WHAT HAPPENS WHEN EITHER ENGINE ANTI-ICE IS OPEN")===0});ok(ig&&/IAE V2500/.test(ig.expl)&&/encendido continuo/.test(ig.expl),"encendido continuo solo con IAE V2500");
    var w=sec.find(function(q){return q.q.indexOf("WHAT IS THE SPEED LIMIT TO OPERATE THE WINDSCREEN WIPERS")===0});ok(w&&w.options[w.correct]==="230 KTS."&&/barriendo/.test(w.expl),"wipers 230 kt, mientras barren");
    reset();
  });  T("8 DGAC-15 ningun texto del banco DGAC muestra una barra invertida sobrante (NACELLE\'S) y los dos enunciados corregidos conservan el progreso",function(){
    var sec=rawPool(DGAC_KEY),bs=String.fromCharCode(92);
    var mal=sec.filter(function(q){return (q.q+q.options.join("|")+(q.expl||"")).indexOf(bs)>=0});
    eq(mal.length,0,"preguntas con barra invertida: "+mal.map(function(q){return q.q}).join(" | ").slice(0,200));
    var n=sec.find(function(q){return q.q.indexOf("ANTI-ICE AND THE ICING PROTECTION")===0});ok(n&&n.options[0]==="THE ENGINE NACELLE'S AND THREE OUTBOARD WING SLATS.","la alternativa queda con su apostrofo");
    ["dgac_bank:sd8kdp","dgac_bank:1r4cgua"].forEach(function(k){ok(findById(QID_RENAMES[k]),"el id nuevo existe: "+k)});
  });  T("8 DGAC-16 Landing gear, lights and doors revisada: todas con fuente, la luz de emergencia sin contradecir la clave, el oxigeno y el steering explicados por avion",function(){
    reset();var sec=rawPool(DGAC_KEY+"|Landing gear, lights and doors");eq(sec.length,72,"72 preguntas");
    eq(sec.filter(function(q){return !q.fcom_review}).length,0,"todas revisadas");
    eq(sec.filter(function(q){return /FCOM|FCTM|DSC-|PRO-[A-Z]|LIM-|PDF|§|respuesta verificada|[Ee]l manual|examen|mayor parte/.test(q.expl)}).length,0,"ninguna explicacion nombra un manual ni el examen");
    eq(sec.filter(function(q){return /^Examen/.test(q.src)}).length,0,"ninguna fuente queda solo como examen");
    eq(sec.filter(function(q){return q.exam_key!==undefined}).length,0,"ninguna cambia de clave");
    function by(s){return sec.find(function(q){return q.q.indexOf(s)===0})}
    var l=by("WHAT COCKPIT LIGHTING IS AVAILABLE");ok(l&&l.options[l.correct].indexOf("LEFT TWO COLUMNS")<0&&!/dos columnas izquierdas/.test(l.expl)&&/domo derecha/.test(l.expl),"luces en emergencia: la explicacion no contradice la clave");
    var o=by("HOW IS CREW OXYGEN PROVIDE");ok(o&&/CFM56 o IAE V2500/.test(o.expl)&&/dos botellas/.test(o.expl),"oxigeno de tripulacion: una botella o dos segun el avion");
    var s=by("WHICH HYDRAULIC SYSTEM SUPPLIES PRESSURE TO THE NOSE WHEEL STEERING");ok(s&&/02321/.test(s.expl)&&/02572/.test(s.expl),"steering: Green o Yellow segun el MSN");
    var p=by("WHAT IS CREW OXYGEN MINUMUM PRESSURE");ok(p&&/tabla/.test(p.expl)&&/temperatura/.test(p.expl),"oxigeno: 1500 psi es el recuadro, el minimo sale de la tabla");
    reset();
  });  T("8 DGAC-17 todo el banco DGAC queda revisado: cada pregunta tiene explicacion, fuente real y ninguna explicacion nombra un manual",function(){
    var all=rawPool(DGAC_KEY);eq(all.length,573,"573 preguntas DGAC");
    var sin=all.filter(function(q){var sinDoc=/sin respaldo/.test(q.src)&&/no aparece en la documentación del fabricante/.test(q.expl);return !q.fcom_review||!q.expl||(!sinDoc&&(/^Examen/.test(q.src)||!dgacSourceLabel(q)))});
    eq(all.filter(function(q){return /sin respaldo/.test(q.src)}).length,0,"ninguna queda sin respaldo (el horizonte standby se respaldó en REP-02)");
    eq(sin.length,0,"sin revisar o sin fuente: "+sin.map(function(q){return q.q}).join(" | ").slice(0,200));
    eq(all.filter(function(q){return /FCOM|FCTM|DSC-|PRO-[A-Z]|PDF|§|respuesta verificada/.test(q.expl)}).length,0,"ninguna explicacion nombra un manual");
    var d=all.find(function(q){return q.q.indexOf("THE THREE DISPLAY MANAGEMENT COMPUTERS")===0});ok(d&&/02321/.test(d.expl)&&/02572/.test(d.expl)&&/DSC-31-05-30/.test(d.src),"los DMC, la ultima revisada, por MSN y con fuente");
  });  T("8 MSN-01 las diferencias por MSN nombran bien los aviones: combustible por modelo, umbral del OXY en cuatro grupos, A321 en detectores y botellas, high speed y back-up navigation",function(){
    var corpus=[];
    Object.keys(SYSTEMS).forEach(function(k){(SYSTEMS[k].questions||[]).forEach(function(q){corpus.push(q.expl||"")})});
    Object.keys(RUTA.stations).forEach(function(k){RUTA.stations[k].test.forEach(function(x){corpus.push(x.explanation||"")})});
    var mal=corpus.filter(function(s){return /A320 con motores IAE o CFM|los aviones hasta el MSN 06183|aviones desde el MSN 06286|300 PSI desde el (MSN )?02572/.test(s)});
    eq(mal.length,0,"explicaciones con el grupo de aviones mal nombrado: "+mal.join(" | ").slice(0,300));
    var dg=rawPool(DGAC_KEY);function by(s){return dg.find(function(q){return q.q.indexOf(s)===0})}
    var c=by("THERE ARE ________ FUEL PUMPS IN EACH A-320 FUEL TANK");ok(c&&/A319 y A320 hasta el MSN 06183/.test(c.expl)&&/A321/.test(c.expl),"bombas de combustible: A319/A320 hasta el 06183 y A321 aparte");
    var o=by("WHAT DOES AN AMBER OXY ON THE ECAM DOORS MEAN");ok(o&&/06139/.test(o.expl)&&/300 PSI en los demás/.test(o.expl)&&/200 PSI/.test(o.expl),"OXY ambar: cuatro grupos");
    var d=by("THE AFT CARGO COMPARTMENT SMOKE DETECTION SYSTEM");ok(d&&/A321/.test(d.expl)&&/seis/.test(d.expl),"detectores: seis en los A321");
    var b=by("WITH REFERENCE TO CARGO COMPARTMENT FIRE EXTINGUISHING");ok(b&&/02014/.test(b.expl)&&/A321neo/.test(b.expl),"botellas de bodega: excepciones y A321neo");
    var h=SYSTEMS.flight_control.questions.find(function(q){return /bank angle máximo/.test(q.q)});ok(h&&/A321neo/.test(h.expl),"high speed: los A321neo quedan en 40");
    var n=SYSTEMS.autoflight.questions.find(function(q){return /tres modos de operación/.test(q.q)});ok(n&&/04827/.test(n.expl),"back-up navigation: los MSN sin ella");
  });






  T("8 REV-02 Try again repite la misma prueba (mismas preguntas y orden) como practica que no cuenta en las estadisticas; Mistakes only tampoco cuenta",function(){
    reset();currentSystemKey=null;startQuickTest();
    var ids=session.questions.map(function(q){return q._id});
    for(var i=0;i<session.questions.length;i++)session.answers[i]=session.questions[i].correct;
    finishTest();
    var stats=JSON.stringify(appState.stats),best=JSON.stringify(appState.best);
    retrySession();
    eq(session.questions.map(function(q){return q._id}).join(),ids.join(),"las mismas preguntas, en el mismo orden");
    ok(session.practice,"es practica");
    for(var j=0;j<session.questions.length;j++)session.answers[j]=(session.questions[j].correct+1)%session.questions[j].options.length;
    session.answers[0]=session.questions[0].correct;
    finishTest();
    eq(JSON.stringify(appState.stats),stats,"las estadisticas no cambian");eq(JSON.stringify(appState.best),best,"el mejor resultado no cambia");
    ok(/practice only/.test(byId("resultSummary").textContent),"el resumen dice que es practica");
    retryWrong();ok(session.practice,"Mistakes only es practica");
    selectOption((session.questions[0].correct+1)%session.questions[0].options.length);
    eq(JSON.stringify(appState.stats),stats,"Mistakes only no cambia las estadisticas");
    reset();currentSystemKey=null;startQuickTest();ok(!session.practice,"una prueba nueva si cuenta");
    reset();
  });
  T("8 REV-03 ninguna explicacion se apoya en el examen ni habla del avion actual: se nombra el motor, el MSN o el equipo",function(){
    var corpus=[];
    Object.keys(SYSTEMS).forEach(function(k){(SYSTEMS[k].questions||[]).forEach(function(q,i){corpus.push(k+"#"+i+": "+(q.expl||""))})});
    Object.keys(RUTA.stations).forEach(function(k){RUTA.stations[k].test.forEach(function(t){corpus.push(t.id+": "+(t.explanation||""))})});
    var mal=corpus.filter(function(s){return /respuesta del examen|hoja del examen|examen marcaba|la del examen|es la más cercana|alternativa más cercana|avión actual|documentación actual|actual del avión|estándar antiguo|(MSN|A320) más (antiguos|nuevos) \(/i.test(s)});
    eq(mal.length,0,"explicaciones que se apoyan en el examen o en el avion actual: "+mal.join(" | ").slice(0,300));
    var e=SYSTEMS[DGAC_KEY].questions.find(function(q){return /^THE NORMAL MODE TO SET THRUST IS/.test(q.q)});
    ok(/Se marca EPR/.test(e.expl)&&/CFM56 o PW1100G la respuesta sería N1/.test(e.expl),"EPR: se dice por que se marca y que con otros motores seria N1");
  });  T("8 REV-05 el modo estudio termina con la revision de correctas e incorrectas y Mistakes only repite solo las erradas, como practica",function(){
    reset();var k=Object.keys(SYSTEMS).find(function(x){return !isDgacKey(x)&&rawPool(x).length>=3});currentSystemKey=k;
    var three=rawPool(k).slice(0,3);startTechnical("study",three);
    var bad=(session.questions[0].correct+1)%session.questions[0].options.length;
    selectOption(bad);nextQuestion();selectOption(session.questions[1].correct);nextQuestion();
    eq(byId("nextBtn").textContent,"See results","la ultima dice See results");
    selectOption(session.questions[2].correct);
    var stats=JSON.stringify(appState.stats);nextQuestion();
    ok(!byId("results").classList.contains("hidden"),"se abre la pantalla de resultados");
    eq(byId("resultRaw").textContent,"2 / 3","2 de 3");
    eq(JSON.stringify(appState.stats),stats,"terminar no vuelve a contar las respuestas");
    var d=byId("review").querySelectorAll("details");eq(d.length,3,"una por pregunta");ok(d[0].open&&!d[1].open,"la errada abierta");
    ok(d[0].querySelector(".ropt.wrong")&&d[0].querySelector(".ropt.right"),"la marcada y la correcta");
    ok(byId("retrySessionBtn").classList.contains("hidden"),"sin Try again en estudio");ok(!byId("retryWrongBtn").disabled,"Mistakes only disponible");
    ok(/1 question to review/.test(byId("resultSummary").textContent),"el resumen dice cuantas revisar");
    var id0=session.questions[0]._id;retryWrong();
    eq(session.questions.length,1,"solo la errada");eq(session.questions[0]._id,id0,"la misma pregunta");ok(session.practice,"es practica");
    selectOption(session.questions[0].correct);eq(JSON.stringify(appState.stats),stats,"la repeticion no cuenta");
    nextQuestion();ok(!byId("results").classList.contains("hidden"),"tambien termina con resultados");eq(byId("resultRaw").textContent,"1 / 1","1 de 1");ok(byId("retryWrongBtn").disabled,"sin errores, Mistakes only se apaga");
    reset();startSingle(rawPool(k)[0]._id);selectOption(session.questions[0].correct);eq(byId("nextBtn").textContent,"Finish","una pregunta suelta sigue con Finish");nextQuestion();ok(byId("results").classList.contains("hidden"),"y no abre resultados");
    reset();currentSystemKey=null;startQuickTest();for(var i=0;i<session.questions.length;i++)session.answers[i]=session.questions[i].correct;finishTest();ok(!byId("retrySessionBtn").classList.contains("hidden"),"en una prueba Try again sigue visible");
    reset();
  });









