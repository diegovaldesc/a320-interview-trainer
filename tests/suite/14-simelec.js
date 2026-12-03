/* Fragmento de la batería de regresión: tests/run.ps1 une tests/suite/*.js en orden de nombre dentro de una sola función (la abre 00-arnes.js, con los ayudantes T, ok, eq, reset…, y la cierra 99-ejecucion.js). */
  /* ---------- 15. Electrical lab (simulador de la red eléctrica, js/simelec.js) ---------- */
  function sim(set){var s=Object.assign(SIMELEC.defaults(),set||{});return SIMELEC.solve(s)}
  function simOn(r){return Object.keys(r.on).filter(function(k){return r.on[k]}).sort().join(",")}
  T("15 SIM-01 vuelo normal: un generador por lado, BTC abiertos, AC ESS del AC BUS 1 y DC ESS del TR 1; ESS TR y baterías en reserva",function(){
    var r=sim();
    eq(r.from.AC1,"GEN1","AC BUS 1");eq(r.from.AC2,"GEN2","AC BUS 2");
    ok(!r.e.BTC1&&!r.e.BTC2,"los dos BTC abiertos");
    eq(r.from.ACESS,"AC1","AC ESS BUS desde el AC BUS 1");
    eq(r.from.DCBAT,"TR1","DC BAT BUS desde el TR 1");eq(r.from.DCESS,"TR1","DC ESS BUS desde el TR 1");
    ok(!r.e.DCT2,"el contactor DC BUS 2 – DC BAT BUS esta abierto");ok(r.e.TR2L&&r.e.TR1L,"cada TR alimenta su DC BUS");
    eq(r.st.ESSTR,"standby","ESS TR en reserva");eq(r.e.BC1,0,"BAT 1 desconectada del DC BAT BUS");eq(r.e.BC2,0,"BAT 2 desconectada");
    ok(r.on.HOT1&&r.on.HOT2,"los HOT BUS siempre con energia");
    ok(r.on.ACSHED&&r.on.DCSHED,"los SHED con energia");eq(r.galley,"on","galley");eq(r.alerts.length,0,"sin alertas");
  });
  T("15 SIM-02 prioridad de fuentes y bus tie: EXT PWR en ON antes que el APU GEN, el otro generador al final, BUS TIE OFF deja el lado sin energia",function(){
    var a=sim({gen2f:"trip",apuRun:true});
    eq(a.from.AC2,"APU","GEN 2 falla con APU disponible: el APU GEN toma el AC BUS 2");ok(a.e.BTC2&&!a.e.BTC1,"se cierra un solo BTC, el del lado que fallo");eq(a.galley,"on","con dos generadores el galley sigue");
    var b=sim({gen2f:"trip"});
    eq(b.from.AC2,"GEN1","sin APU, el otro generador");ok(b.e.BTC1&&b.e.BTC2,"los dos BTC cerrados");eq(b.galley,"shed","un solo generador en vuelo: galley cortado");
    var c=sim({gen2f:"trip",apuRun:true,busTie:"off"});
    ok(!c.on.AC2&&!c.e.BTC2,"BUS TIE OFF: ni el APU GEN puede tomar el lado que fallo");ok(c.notes.some(function(n){return /BUS TIE en OFF/.test(n)}),"lo explica");
    var d=sim({phase:"gnd0",eng1:false,eng2:false,extConn:true,extPb:true,apuRun:true});
    eq(d.from.AC1,"EXT","EXT PWR en ON gana al APU GEN");ok(!d.on.APU,"el APU GEN espera");
    var e=sim({phase:"gnd0",extConn:true,extPb:true,apuRun:true});
    ok(!e.on.EXT&&!e.on.APU&&!e.e.BTC1&&!e.e.BTC2,"con los dos engine generators, EXT PWR y APU GEN no alimentan nada");
    var f=sim({phase:"gnd0",eng2:false,extConn:true,extPb:true});
    eq(f.from.AC1,"GEN1","arranque: el primer engine generator toma su lado");eq(f.from.AC2,"EXT","el otro sigue con el EXT PWR por un BTC");
    eq(sim({phase:"flt",extConn:true,extPb:true,eng1:false,eng2:false}).on.EXT,false,"el EXT PWR solo existe en tierra");
  });
  T("15 SIM-03 falla del propio AC BUS 1: los BTC no lo alimentan; AC ESS pasa al AC BUS 2, DC ESS al ESS TR y el DC BUS 2 sostiene DC 1 y DC BAT",function(){
    var r=sim({ac1f:1});
    ok(!r.on.AC1&&!r.e.BTC1,"el bus con falla no recibe nada");eq(r.from.ACESS,"AC2","AC ESS BUS desde el AC BUS 2");eq(r.from.DCESS,"ESSTR","DC ESS BUS desde el ESS TR");
    ok(r.on.DC1&&r.on.DCBAT&&r.e.DCT1&&r.e.DCT2,"el TR 2 alimenta DC BUS 1 y DC BAT BUS");ok(r.alerts.indexOf("ELEC AC BUS 1 FAULT")>=0,"alerta");
    var s=sim({ac1f:1,autoSwitch:false});ok(!s.on.ACESS,"sin Auto Switching el AC ESS BUS queda sin energia");
    var t=sim({ac1f:1,autoSwitch:false,acEssFeed:"altn"});eq(t.from.ACESS,"AC2","con AC ESS FEED en ALTN se recupera");
    var u=sim({gen1f:"trip"});eq(u.from.AC1,"GEN2","en cambio, perder solo el GEN 1 si deja el AC BUS 1 con energia (por los BTC)");
  });
  T("15 SIM-04 TR: si falla uno lo reemplaza el otro y el ESS TR alimenta el DC ESS; sin los dos se pierden DC 1, DC 2 y DC BAT",function(){
    var a=sim({tr1f:1});
    eq(a.from.DC1,"TR2","DC BUS 1 por el TR 2");ok(a.e.DCT2,"se cierra el contactor DC BUS 2 – DC BAT BUS");eq(a.from.DCESS,"ESSTR","DC ESS BUS por el ESS TR");
    var b=sim({tr2f:1});eq(b.from.DC2,"TR1","DC BUS 2 por el TR 1");eq(b.from.DCESS,"ESSTR","DC ESS BUS por el ESS TR");
    var c=sim({tr1f:1,tr2f:1});
    ok(!c.on.DC1&&!c.on.DC2&&!c.on.DCBAT,"DC BUS 1, DC BUS 2 y DC BAT BUS perdidos");eq(c.from.DCESS,"ESSTR","DC ESS BUS sigue por el ESS TR");
  });
  T("15 SIM-05 emergencia: RAT y EMER GEN alimentan AC ESS y, por el ESS TR, DC ESS; primeros 8 s, RAT detenido o EMER GEN fallado dejan baterias y static inverter",function(){
    var e=sim({gen1f:"trip",gen2f:"trip"});
    eq(e.from.ACESS,"EMER","AC ESS BUS desde el EMER GEN");eq(e.from.DCESS,"ESSTR","DC ESS BUS por el ESS TR");ok(e.on.ACSHED&&e.on.DCSHED,"con el EMER GEN los SHED tienen energia");
    ok(!e.on.AC1&&!e.on.AC2&&!e.on.DC1&&!e.on.DC2&&!e.on.DCBAT,"el resto de la red sin energia");ok(e.alerts.indexOf("ELEC EMER CONFIG")>=0,"ELEC EMER CONFIG");
    [{rat8s:true},{ratStall:true},{emerF:1}].forEach(function(x){
      var r=sim(Object.assign({gen1f:"trip",gen2f:"trip"},x));
      eq(r.from.ACESS,"INV","AC ESS BUS por el static inverter: "+JSON.stringify(x));eq(r.from.DCESS,"BAT2","DC ESS BUS por la BAT 2: "+JSON.stringify(x));
      ok(!r.on.ACSHED&&!r.on.DCSHED,"con baterias los SHED nunca tienen energia: "+JSON.stringify(x));ok(r.alerts.indexOf("ELEC ESS BUSES ON BAT")>=0,"alerta ON BAT");
    });
    var m=sim({gen1f:"trip",gen2f:"trip",ratFail:true});ok(!m.on.EMER&&m.from.ACESS==="INV","sin despliegue automatico del RAT solo hay baterias");
    var n=sim({gen1f:"trip",gen2f:"trip",ratFail:true,ratMan:true});eq(n.from.ACESS,"EMER","EMER ELEC PWR MAN ON despliega el RAT");
    var g=sim({gen1f:"idg"});eq(g.from.AC1,"GEN2","un solo generador perdido no despliega el RAT");ok(!g.on.EMER,"EMER GEN en reserva");
  });
  T("15 SIM-06 solo baterias: en tierra bajo 100 kt el DC BAT va a las baterias; el static inverter da AC ESS solo sobre 50 kt; bajo 50 kt solo el AC STAT INV BUS",function(){
    var c=sim({phase:"gnd0",eng1:false,eng2:false});
    ok(c.on.DCBAT&&c.e.BC1==="dis"&&c.e.BC2==="dis","baterias al DC BAT BUS");eq(c.from.DCESS,"BAT2","DC ESS BUS por la BAT 2");
    ok(c.on.ACINV&&!c.on.ACESS,"bajo 50 kt: solo el AC STAT INV BUS; AC ESS BUS cortado");ok(c.on.HOT1&&c.on.HOT2,"HOT BUS");
    var o=sim({phase:"gnd0",eng1:false,eng2:false,bat1pb:"off"});ok(!o.on.INV&&!o.on.ACINV,"bajo 50 kt el inverter necesita los dos BAT pb en AUTO");
    var r=sim({phase:"gnd1",eng1:false,eng2:false});eq(r.from.ACESS,"INV","sobre 50 kt el inverter alimenta el AC ESS BUS");
    var f=sim({eng1:false,eng2:false,ratStall:true});ok(!f.on.DCBAT,"en vuelo, con baterias solas, el DC BAT BUS no se conecta a las baterias");
    var w=sim({bat1low:true});eq(w.e.BC1,"chg","carga: el BCL conecta la bateria con voltaje bajo");eq(w.e.BC2,0,"la otra sigue desconectada");
    var x=sim({bat1f:1,bat1low:true});eq(x.e.BC1,0,"BAT FAULT: contactor abierto");ok(x.on.HOT1,"el HOT BUS sigue con la bateria");
  });
  T("15 SIM-07 coherencia del motor con el diagrama: cada nodo y conexion que devuelve existe, en todos los escenarios, sin nombrar manuales",function(){
    var nodeIds=SIMELEC.nodes.map(function(n){return n[0]}),edgeIds=SIMELEC.edges.map(function(e){return e[0]});
    ok(SIMELEC.presets.length>=12,"escenarios");
    var REF=/\b(FCOM|FCTM|AFM|PDF)\b|DSC-\d|PRO-[A-Z]{3}|§/;
    SIMELEC.presets.forEach(function(p){
      var r=SIMELEC.solve(SIMELEC.presetState(p.id));
      Object.keys(r.on).forEach(function(k){ok(nodeIds.indexOf(k)>=0,p.id+": nodo "+k)});
      Object.keys(r.st).forEach(function(k){ok(nodeIds.indexOf(k)>=0,p.id+": estado "+k)});
      Object.keys(r.e).forEach(function(k){ok(edgeIds.indexOf(k)>=0,p.id+": conexion "+k)});
      nodeIds.forEach(function(k){ok(r.st[k],p.id+": falta el estado de "+k)});
      r.notes.concat(r.lights,r.alerts).forEach(function(t){ok(!REF.test(t),p.id+": nombra un manual: "+t)});
      ok(!/misi[oó]n/i.test(r.notes.join(" ")),p.id+": dice «mision»");
    });
    Object.keys(SIMELEC.controls).forEach(function(k){ok(k in SIMELEC.defaults(),"control sin estado: "+k)});
  });
  T("15 SIM-08 pantalla: se abre desde la portada, los dibujos del esquema son los botones (sin paneles de interruptores), un toque cambia las barras y Escape cierra",function(){
    reset();RUTA.showCover();
    var door=byId("seGoLab");ok(door,"la portada tiene el acceso al laboratorio");door.click();
    var scr=byId("seScreen");ok(!scr.hidden,"el laboratorio se abre");ok(/Electrical lab/.test(scr.textContent),"titulo");
    ok(scr.querySelectorAll(".se-n").length===SIMELEC.nodes.length,"todos los elementos estan dibujados");
    ok(!byId("seGroups")&&!byId("seFails")&&!scr.querySelector(".se-ctl"),"no hay paneles de interruptores ni de fallas fuera del esquema");
    ok(!byId("seStrip"),"no hay barra fija de buses sobre el esquema");eq(["AC1","AC2","ACESS","DC1","DC2","DCESS","DCBAT"].filter(function(k){return SIMELEC.result().on[k]}).length,7,"normal: las siete barras principales con energia");
    byId("seN_GEN1").dispatchEvent(new MouseEvent("click",{bubbles:true}));
    ok(!SIMELEC.state().gen1pb,"tocar GEN 1 en modo Switch deja el pb en OFF");eq(SIMELEC.result().from.AC1,"GEN2","el GEN 2 toma el AC BUS 1 por los BTC");
    ok(/GEN 1/.test(byId("seNode").textContent),"el texto nombra el elemento");
    ok(/AC BUS 1/.test(byId("seResult").textContent),"el resultado lo explica");
    SIMELEC.loadPreset("emer");eq(SIMELEC.result().from.ACESS,"EMER","el escenario de emergencia carga");
    eq(["AC1","AC2","DC1","DC2","DCBAT"].filter(function(k){return !SIMELEC.result().on[k]}).length,5,"emergencia: cinco barras principales sin energia");
    var sel=byId("sePreset");ok(sel.options.length===SIMELEC.presets.length+1,"el selector lista los escenarios");
    document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape"}));ok(scr.hidden,"Escape cierra el laboratorio");
    RUTA.showBank();
  });
  T("15 SIM-09 toque directo: Switch enciende y apaga, Fail averia, el APU y el EXT PWR avanzan por etapas y el EXT PWR no existe en vuelo",function(){
    reset();RUTA.showCover();byId("seGoLab").click();
    function tap(id){byId("seN_"+id).dispatchEvent(new MouseEvent("click",{bubbles:true}))}
    function btn(act,v){byId("seScreen").querySelector('[data-act="'+act+'"][data-v="'+v+'"]').click()}
    var St=function(){return SIMELEC.state()};
    tap("ENG1");ok(!St().eng1,"ENG 1 se apaga al tocarlo");eq(SIMELEC.result().from.AC1,"GEN2","sin ENG 1 el AC BUS 1 pasa al GEN 2");
    tap("ENG1");ok(St().eng1,"ENG 1 vuelve");
    tap("AC1");ok(St().ac1f===1,"un elemento que solo falla se averia aunque el modo sea Switch");tap("AC1");eq(St().ac1f,0,"el segundo toque lo repara");
    btn("mode","fail");tap("GEN1");eq(St().gen1f,"trip","Fail: GEN 1 queda en FAULT");tap("GEN1");eq(St().gen1f,"idg","Fail: segundo toque, IDG desconectado");tap("GEN1");eq(St().gen1f,0,"Fail: tercer toque, normal");
    tap("TR1");ok(St().tr1f===1,"TR 1 falla");tap("TR1");
    tap("EMER");ok(St().emerF===1,"EMER GEN fallado");tap("EMER");ok(St().ratFail&&!St().emerF,"el RAT no se despliega");tap("EMER");ok(St().rat8s,"primeros 8 s");tap("EMER");ok(St().ratStall,"RAT en stall");tap("EMER");ok(!St().emerF&&!St().ratFail&&!St().rat8s&&!St().ratStall,"vuelve a normal");
    tap("BAT1");ok(St().bat1f===1,"BAT FAULT");tap("BAT1");ok(St().bat1low,"carga baja");tap("BAT1");ok(!St().bat1f&&!St().bat1low,"batería normal");
    btn("mode","switch");
    tap("EXT");ok(!St().extConn,"en vuelo el EXT PWR no se conecta");ok(/only on the ground/.test(byId("seNode").textContent),"explica que solo existe en tierra");
    btn("phase","gnd0");tap("ENG1");tap("ENG2");
    tap("EXT");ok(St().extConn&&!St().extPb,"EXT PWR conectado en AVAIL");tap("EXT");ok(St().extPb,"EXT PWR en ON");eq(SIMELEC.result().from.AC1,"EXT","el EXT PWR alimenta el AC BUS 1");tap("EXT");ok(!St().extConn&&!St().extPb,"EXT PWR desconectado");
    tap("APU");ok(St().apuRun&&St().apuPb,"APU en marcha con su pb");eq(SIMELEC.result().from.AC1,"APU","el APU GEN alimenta el AC BUS 1");tap("APU");ok(St().apuRun&&!St().apuPb,"APU GEN pb OFF");tap("APU");ok(!St().apuRun&&St().apuPb,"APU apagado");
    tap("TIE");eq(St().busTie,"off","BUS TIE en OFF");tap("TIE");eq(St().busTie,"auto","BUS TIE en AUTO");
    tap("ACESS");eq(St().acEssFeed,"altn","AC ESS FEED en ALTN");
    tap("DC1");ok(/only receives power/.test(byId("seNode").textContent),"un bus sin interruptor lo explica");
    byId("seScreen").querySelector('.se-galley').click();eq(St().galy,"off","el pb GALY & CAB se toca desde el resultado");
    byId("seReset").click();eq(St().phase,"flt","Reset vuelve a vuelo normal");ok(St().eng1&&St().gen1pb,"Reset restaura la red");
    SIMELEC.close();RUTA.showBank();
  });
