/* Electrical lab: simulador interactivo de la red eléctrica del A320.
   Motor (solve) + pantalla. Las reglas son las de las estaciones de la materia Electrical
   (ele-1 a ele-10): prioridad de fuentes, BTC, AC ESS FEED, TR y ESS TR, baterías y BCL, RAT y EMER GEN,
   static inverter y SHED. Sin estado guardado: es un laboratorio, no suma estrellas.
   Todo vive en window.SIMELEC; el motor no toca el DOM. Prefijo de CSS: se- (css/simelec.css). */
(function(){
  'use strict';

  var NAME = { ENG1:'ENG 1', ENG2:'ENG 2', GEN1:'GEN 1', GEN2:'GEN 2', APU:'APU GEN', EXT:'EXT PWR', EMER:'EMER GEN', INV:'STAT INV',
    AC1:'AC BUS 1', AC2:'AC BUS 2', TIE:'Bus tie', ACESS:'AC ESS BUS', ACSHED:'AC ESS SHED', ACINV:'AC STAT INV BUS',
    TR1:'TR 1', TR2:'TR 2', ESSTR:'ESS TR', DC1:'DC BUS 1', DC2:'DC BUS 2', DCBAT:'DC BAT BUS', DCESS:'DC ESS BUS',
    DCSHED:'DC ESS SHED', BAT1:'BAT 1', BAT2:'BAT 2', HOT1:'HOT BUS 1', HOT2:'HOT BUS 2', BAT:'las baterías' };

  function defaults(){
    return {
      phase:'flt', eng1:true, eng2:true, gen1pb:true, gen2pb:true, gen1f:0, gen2f:0,
      apuRun:false, apuPb:true, apuF:0, extConn:false, extPb:false,
      busTie:'auto', acEssFeed:'norm', autoSwitch:true, galy:'auto',
      ac1f:0, ac2f:0, tr1f:0, tr2f:0, esstrf:0, emerF:0, invF:0,
      ratMan:false, ratFail:false, ratStall:false, rat8s:false,
      bat1pb:'auto', bat2pb:'auto', bat1f:0, bat2f:0, bat1low:false, bat2low:false
    };
  }

  /* ------------------------------------------------------------------ motor */
  function core(S){
    var gnd = S.phase !== 'flt', above50 = S.phase !== 'gnd0', above100 = S.phase === 'flt';
    var g1 = !!(S.eng1 && S.gen1pb && !S.gen1f), g2 = !!(S.eng2 && S.gen2pb && !S.gen2f);
    var apu = !!(S.apuRun && S.apuPb && !S.apuF), ext = !!(gnd && S.extConn && S.extPb);
    var T = ext ? 'EXT' : (apu ? 'APU' : null);          // EXT PWR en ON gana al APU GEN
    var tieAuto = S.busTie === 'auto';

    /* AC BUS 1 y 2: engine generator propio, luego EXT PWR, luego APU GEN y, al final, el generador del otro lado.
       Un bus con falla propia no recibe nada y no sirve de puente. */
    var ac1 = null, ac2 = null;
    if (!S.ac1f){ if (g1) ac1 = 'GEN1'; else if (tieAuto) ac1 = T || ((g2 && !S.ac2f) ? 'GEN2' : null); }
    if (!S.ac2f){ if (g2) ac2 = 'GEN2'; else if (tieAuto) ac2 = T || ((g1 && !S.ac1f) ? 'GEN1' : null); }
    var btc1 = ac1 === 'EXT' || ac1 === 'APU' || ac1 === 'GEN2' || ac2 === 'GEN1';
    var btc2 = ac2 === 'EXT' || ac2 === 'APU' || ac2 === 'GEN1' || ac1 === 'GEN2';
    var p1 = !!ac1, p2 = !!ac2, both0 = !p1 && !p2;

    /* AC ESS BUS: AC BUS 1; si falta, AC BUS 2 (ALTN, o solo con Auto Switching); luego EMER GEN; al final BAT 1 por el inverter. */
    var acess = null;
    var useAlt = S.acEssFeed === 'altn' || (S.autoSwitch && !p1);
    if (useAlt){ if (p2) acess = 'AC2'; } else if (p1) acess = 'AC1';
    var emerRuns = both0 && above100 && (!S.ratFail || S.ratMan) && !S.ratStall && !S.rat8s && !S.emerF;
    if (!acess && emerRuns) acess = 'EMER';
    var inv = both0 && !emerRuns && !S.invF && (above50 || (S.bat1pb === 'auto' && S.bat2pb === 'auto'));
    if (inv && above50) acess = 'INV';
    var acShed = acess === 'AC1' || acess === 'AC2' || acess === 'EMER';

    /* DC: TR 1 → DC 1, DC BAT y DC ESS; TR 2 → DC 2 (su contactor al DC BAT está abierto en normal). */
    var tr1 = p1 && !S.tr1f, tr2 = p2 && !S.tr2f, dcmain = tr1 || tr2;
    var esstr = acShed && !S.esstrf;
    var b1ok = S.bat1pb === 'auto' && !S.bat1f, b2ok = S.bat2pb === 'auto' && !S.bat2f;
    var batEmer = both0 && !above100 && !emerRuns;       // sin AC 1 ni 2, bajo 100 kt y sin EMER GEN: baterías al DC BAT
    var dcBat = dcmain ? (tr1 ? 'TR1' : 'TR2') : null;
    var bc1 = 0, bc2 = 0;
    if (!dcBat && batEmer){ if (b1ok) bc1 = 'dis'; if (b2ok) bc2 = 'dis'; if (bc1 || bc2) dcBat = 'BAT'; }
    if (dcmain){ if (S.bat1low && b1ok) bc1 = 'chg'; if (S.bat2low && b2ok) bc2 = 'chg'; }

    var dcess = null;
    if (tr1 && tr2) dcess = 'TR1';
    else if (esstr) dcess = 'ESSTR';
    else if (dcmain) dcess = 'DCBAT';
    else if (b2ok) dcess = 'BAT2';
    else if (dcBat === 'BAT') dcess = 'DCBAT';
    var dcShed = dcess === 'TR1' || dcess === 'ESSTR' || (dcess === 'DCBAT' && dcBat !== 'BAT');

    return { S:S, gnd:gnd, above50:above50, above100:above100, g1:g1, g2:g2, apu:apu, ext:ext, T:T, tieAuto:tieAuto,
      ac1:ac1, ac2:ac2, btc1:btc1, btc2:btc2, p1:p1, p2:p2, both0:both0, acess:acess, emerRuns:emerRuns, inv:inv, acShed:acShed,
      tr1:tr1, tr2:tr2, dcmain:dcmain, esstr:esstr, batEmer:batEmer, dcBat:dcBat, bc1:bc1, bc2:bc2, dcess:dcess, dcShed:dcShed,
      b1ok:b1ok, b2ok:b2ok };
  }

  function solve(S){
    var c = core(S), R = { on:{}, st:{}, sub:{}, e:{}, from:{}, alerts:[], notes:[], lights:[], galley:'off', core:c };

    var tieOn = c.btc1 || c.btc2;
    var delivering = { GEN1: c.g1 && !S.ac1f, GEN2: c.g2 && !S.ac2f, APU: c.T === 'APU' && tieOn, EXT: c.T === 'EXT' && tieOn };

    /* Potencia de cada nodo (true = con energía) */
    R.on = { ENG1:!!S.eng1, ENG2:!!S.eng2, GEN1:delivering.GEN1, GEN2:delivering.GEN2, APU:delivering.APU, EXT:delivering.EXT, EMER:c.acess === 'EMER',
      INV:c.inv, BAT1:true, BAT2:true, AC1:c.p1, AC2:c.p2, TIE:tieOn, ACESS:!!c.acess, ACSHED:c.acShed, ACINV:c.inv,
      TR1:c.tr1, TR2:c.tr2, ESSTR:c.dcess === 'ESSTR', DC1:c.dcmain, DC2:c.dcmain, DCBAT:!!c.dcBat, DCESS:!!c.dcess,
      DCSHED:c.dcShed, HOT1:true, HOT2:true };

    /* Conexiones: true = contactor cerrado y con energía; 'chg'/'dis' en las baterías. */
    var e = R.e;
    e.ENG1L = !!S.eng1; e.ENG2L = !!S.eng2; e.GLC1 = delivering.GEN1; e.GLC2 = delivering.GEN2; e.EPC = delivering.EXT; e.APUGLC = delivering.APU;
    e.BTC1 = c.btc1; e.BTC2 = c.btc2;
    e.TR1in = c.p1 && !S.tr1f; e.TR2in = c.p2 && !S.tr2f; e.TR1L = c.tr1; e.TR2L = c.tr2;
    e.FEED1 = c.acess === 'AC1'; e.FEED2 = c.acess === 'AC2'; e.EMERL = c.acess === 'EMER'; e.INVL = c.acess === 'INV';
    e.BAT1INV = c.inv; e.INVBUS = c.inv; e.ACSHL = c.acShed;
    e.ESSTRIN = c.esstr; e.ESSTRL = c.dcess === 'ESSTR';
    e.DCT1 = c.dcmain; e.DCT2 = c.dcmain && !(c.tr1 && c.tr2);
    e.DCBL = c.dcess === 'TR1' || c.dcess === 'DCBAT'; e.BAT2ESS = c.dcess === 'BAT2'; e.DCSHL = c.dcShed;
    e.BC1 = c.bc1; e.BC2 = c.bc2; e.H1 = true; e.H2 = true;

    /* Quién alimenta a quién (para el panel y para «qué cambió») */
    var f = R.from;
    f.AC1 = c.ac1; f.AC2 = c.ac2; f.ACESS = c.acess; f.DCESS = c.dcess; f.DCBAT = c.dcBat;
    f.DC1 = c.dcmain ? (c.tr1 ? 'TR1' : 'TR2') : null; f.DC2 = c.dcmain ? (c.tr2 ? 'TR2' : 'TR1') : null;
    f.ACSHED = c.acShed ? c.acess : null; f.DCSHED = c.dcShed ? c.dcess : null; f.ACINV = c.inv ? 'INV' : null;

    /* Estado visual: on (verde), off (ámbar, sin energía), standby, fault, idle (gris) */
    var st = R.st, sub = R.sub;
    function setSt(id, s, t){ st[id] = s; if (t != null) sub[id] = t; }
    function gen(id, eng, pb, flt){
      if (!eng) setSt(id, 'idle', 'ENG OFF');
      else if (flt === 'idg') setSt(id, 'fault', 'IDG DISC');
      else if (flt) setSt(id, 'fault', 'FAULT');
      else if (!pb) setSt(id, 'idle', 'OFF');
      else if (delivering[id]) setSt(id, 'on', 'ON LINE');
      else setSt(id, 'standby', 'STBY');
    }
    setSt('ENG1', S.eng1 ? 'on' : 'idle', S.eng1 ? 'RUNNING' : 'SHUT DOWN'); setSt('ENG2', S.eng2 ? 'on' : 'idle', S.eng2 ? 'RUNNING' : 'SHUT DOWN');
    gen('GEN1', S.eng1, S.gen1pb, S.gen1f); gen('GEN2', S.eng2, S.gen2pb, S.gen2f);
    if (!S.apuRun) setSt('APU', 'idle', 'APU OFF');
    else if (S.apuF) setSt('APU', 'fault', 'FAULT');
    else if (!S.apuPb) setSt('APU', 'idle', 'PB OFF');
    else setSt('APU', delivering.APU ? 'on' : 'standby', delivering.APU ? 'ON LINE' : 'STBY');
    if (!c.gnd || !S.extConn) setSt('EXT', 'idle', c.gnd ? 'NOT CONN' : 'GND ONLY');
    else if (!S.extPb) setSt('EXT', 'standby', 'AVAIL');
    else setSt('EXT', delivering.EXT ? 'on' : 'standby', delivering.EXT ? 'ON' : 'ON · STBY');
    if (S.emerF) setSt('EMER', 'fault', 'FAULT');
    else if (c.emerRuns) setSt('EMER', 'on', 'ON LINE');
    else if (c.both0 && c.above100) setSt('EMER', 'fault', S.rat8s ? 'COUPLING' : 'NO POWER');
    else setSt('EMER', 'standby', 'STOWED');
    setSt('INV', S.invF ? 'fault' : (c.inv ? 'on' : 'standby'), S.invF ? 'FAULT' : (c.inv ? 'ACTIVE' : 'STBY'));
    ['AC1', 'AC2'].forEach(function(id, i){ setSt(id, (i ? S.ac2f : S.ac1f) ? 'fault' : (R.on[id] ? 'on' : 'off')); });
    setSt('TIE', tieOn ? 'on' : 'idle', S.busTie === 'auto' ? 'AUTO' : 'OFF'); setSt('ACESS', R.on.ACESS ? 'on' : 'off', S.acEssFeed === 'altn' ? 'ALTN' : 'NORM'); setSt('ACSHED', R.on.ACSHED ? 'on' : 'off');
    setSt('ACINV', R.on.ACINV ? 'on' : 'off');
    setSt('TR1', S.tr1f ? 'fault' : (c.tr1 ? 'on' : 'off')); setSt('TR2', S.tr2f ? 'fault' : (c.tr2 ? 'on' : 'off'));
    setSt('ESSTR', S.esstrf ? 'fault' : (c.dcess === 'ESSTR' ? 'on' : (c.esstr ? 'standby' : 'off')));
    ['DC1', 'DC2', 'DCBAT', 'DCESS', 'DCSHED'].forEach(function(id){ setSt(id, R.on[id] ? 'on' : 'off'); });
    function bat(id, flt, bc, ok){
      if (flt) setSt(id, 'fault', 'BAT FAULT');
      else if (bc === 'chg') setSt(id, 'on', 'CHARGING');
      else if (bc === 'dis') setSt(id, 'on', 'DISCHARGE');
      else setSt(id, 'standby', ok ? 'DISCONN' : 'PB OFF');
    }
    bat('BAT1', S.bat1f, c.bc1, c.b1ok); bat('BAT2', S.bat2f, c.bc2, c.b2ok);
    setSt('HOT1', 'on'); setSt('HOT2', 'on');

    /* Galley (main galley, in-seat power, IFE): se corta con un solo generador en vuelo o un solo engine generator en tierra */
    var srcs = {}; [c.ac1, c.ac2].forEach(function(s){ if (s) srcs[s] = 1; });
    var n = Object.keys(srcs).length, onlyEng = n === 1 && (srcs.GEN1 || srcs.GEN2);
    if (!c.p1 && !c.p2) R.galley = 'off';
    else if (S.galy === 'off') R.galley = 'off';
    else if (c.gnd ? onlyEng : n === 1) R.galley = 'shed';
    else R.galley = 'on';

    /* Alertas (ECAM) */
    var A = R.alerts, flt = c.above100;
    if (S.eng1 && S.gen1pb && S.gen1f) A.push('ELEC GEN 1 FAULT');
    if (S.eng2 && S.gen2pb && S.gen2f) A.push('ELEC GEN 2 FAULT');
    if (S.apuRun && S.apuPb && S.apuF) A.push('ELEC APU GEN FAULT');
    if (S.ac1f) A.push('ELEC AC BUS 1 FAULT');
    if (S.ac2f) A.push('ELEC AC BUS 2 FAULT');
    if (flt && c.both0) A.push('ELEC EMER CONFIG');
    if (flt && c.both0 && !c.emerRuns && c.acess === 'INV') A.push('ELEC ESS BUSES ON BAT');
    if (flt && !c.acess) A.push('ELEC AC ESS BUS FAULT');
    if (flt && !c.dcess) A.push('ELEC DC ESS BUS FAULT');
    if (R.galley === 'shed') R.lights.push('GALLEY SHED (página ELEC)');
    if (c.both0 && !c.emerRuns && flt) R.lights.push('RAT & EMER GEN FAULT (roja): el EMER GEN no alimenta');
    if (S.bat1f) R.lights.push('BAT 1 FAULT'); if (S.bat2f) R.lights.push('BAT 2 FAULT');

    notes(R, c, S);
    return R;
  }

  /* Explicaciones en español: cada una describe lo que el motor acaba de decidir. */
  function notes(R, c, S){
    var N = R.notes;
    function nm(x){ return NAME[x] || x; }
    function side(bus, own, label){
      var src = c['ac' + bus];
      if (S['ac' + bus + 'f']) return;
      if (src && src !== own) N.push(label + ' sin su engine generator: lo alimenta ' + nm(src) + (src === 'GEN1' || src === 'GEN2' ? ' a través de los bus tie contactors (es el último recurso: antes entran el EXT PWR en ON y el APU GEN).' : ' por un bus tie contactor.'));
      else if (!src) N.push(label + ' sin energía: no hay ninguna fuente que pueda tomarlo' + (!c.tieAuto ? ' (BUS TIE en OFF: los BTC están abiertos).' : '.'));
    }
    side(1, 'GEN1', 'AC BUS 1'); side(2, 'GEN2', 'AC BUS 2');
    if (!c.tieAuto && (S.busTie === 'off')){
      var alt = core(Object.assign({}, S, { busTie:'auto' }));
      if (alt.p1 !== c.p1 || alt.p2 !== c.p2) N.push('Con el BUS TIE en OFF los BTC quedan abiertos: ni el APU GEN, ni el EXT PWR ni el otro generador pueden tomar el lado que falló. En AUTO se habrían cerrado solos.');
      else N.push('BUS TIE en OFF: los BTC quedan abiertos. Ahora no cambia nada, pero ya no se podría alimentar un lado desde el otro.');
    }
    if (S.ac1f) N.push('Falla del propio AC BUS 1: los bus tie contactors no se cierran para alimentar un bus con falla. ' + (c.acess === 'AC2' ? 'El AC ESS BUS pasa al AC BUS 2 (AC ESS FEED) y el DC ESS BUS queda por el ESS TR; a los 5 s el DC BUS 2 alimenta el DC BUS 1 y el DC BAT BUS.' : 'Se pierden AC ESS y DC ESS salvo que el AC ESS FEED pase al AC BUS 2.'));
    if (S.ac2f) N.push('Falla del propio AC BUS 2: los BTC no se cierran para alimentarlo; el TR 2 y el DC BUS 2 los cubre el TR 1.');
    if (S.ac1f && !c.acess && !S.autoSwitch && S.acEssFeed === 'norm') N.push('Sin Auto Switching (por ejemplo el MSN 03032) la tripulación debe seleccionar AC ESS FEED en ALTN.');
    if (c.T && c.g1 && c.g2) N.push((c.T === 'EXT' ? 'EXT PWR' : 'APU GEN') + ' disponible, pero los engine generators tienen prioridad: queda en espera' + (c.T === 'EXT' ? ' (la luz ON sigue encendida: qué fuente alimenta cada bus se ve en la página ELEC).' : '.'));
    if (S.extPb && S.extConn && c.gnd && c.apu && c.T === 'EXT' && !(c.g1 && c.g2)) N.push('EXT PWR en ON gana al APU GEN. Para pasar al APU GEN se presiona el EXT PWR pb.');
    if (S.tr1f && S.tr2f) N.push('Sin TR 1 ni TR 2 se pierden DC BUS 1, DC BUS 2 y DC BAT BUS. El DC ESS BUS sigue por el ESS TR, que convierte la AC del AC ESS BUS.');
    else if ((S.tr1f && c.tr2) || (S.tr2f && c.tr1)) N.push('El ' + (S.tr1f ? 'TR 2' : 'TR 1') + ' reemplaza al TR ' + (S.tr1f ? '1' : '2') + ' (se cierra el contactor entre DC BUS 2 y DC BAT BUS) y el ESS TR alimenta el DC ESS BUS.');
    var distinct = Object.keys((function(){ var o = {}; [c.ac1, c.ac2].forEach(function(s){ if (s) o[s] = 1; }); return o; })());
    if (R.galley === 'shed') N.push('Un solo generador sostiene la red (los BTC se cierran) y el main galley, el in-seat power y el IFE se cortan solos.');
    if (distinct.length === 1 && c.p1 && c.p2 && R.galley !== 'shed' && c.gnd) N.push((c.T === 'EXT' ? 'EXT PWR' : 'APU GEN') + ' alimenta toda la red por los dos BTC: en tierra, con el APU GEN o el EXT PWR, todos los galleys funcionan.');
    if (S.gen1f === 'idg' || S.gen2f === 'idg') N.push('IDG desconectado: ese generador no vuelve a funcionar en vuelo; solo mantenimiento lo reconecta.');
    if (S.gen1f === 'trip' || S.gen2f === 'trip') N.push('GEN FAULT: el procedimiento es GEN OFF y luego ON; si no se recupera, queda en OFF. Toca el GEN para apagarlo y volver a encenderlo.');

    /* Emergencia y baterías */
    if (c.both0){
      if (c.emerRuns) N.push('Sin AC BUS 1 ni 2 sobre 100 kt: el RAT se desplegó, presuriza el Blue y este mueve el EMER GEN (5 KVA). Alimenta el AC ESS BUS (y su SHED) y, por el ESS TR, el DC ESS BUS (y su SHED). AC BUS 1 y 2, DC BUS 1 y 2 y DC BAT BUS quedan sin energía. Velocidad mínima del RAT: 140 kt.');
      else if (c.above100){
        if (S.rat8s) N.push('Primeros ~8 s, mientras el RAT se despliega y el EMER GEN se acopla: las baterías sostienen la red de emergencia (BAT 1 → static inverter → AC ESS; BAT 2 → DC ESS). Los SHED esperan al EMER GEN. No es un apagón.');
        else if (S.ratStall) N.push('El RAT se detuvo (stall): el Blue pierde presión y el EMER GEN deja de alimentar. La red pasa sola a las baterías y al static inverter, y se cortan AC ESS SHED y DC ESS SHED.');
        else if (S.ratFail && !S.ratMan) N.push('El RAT no se desplegó solo. EMER ELEC PWR MAN ON lo despliega; mientras tanto, solo baterías.');
        else if (S.emerF) N.push('El EMER GEN no alimenta. Quedan baterías: BAT 1 → static inverter → AC ESS BUS (sobre 50 kt) y BAT 2 → DC ESS BUS. Con la alerta ELEC ESS BUSES ON BAT: LAND ASAP y EMER ELEC PWR MAN ON.');
        else N.push('Solo baterías en vuelo: BAT 1 → static inverter → AC ESS BUS y BAT 2 → DC ESS BUS. Los SHED nunca tienen energía con baterías solas, para reducir su carga.');
      } else {
        N.push('Sin generadores en tierra (solo baterías): bajo 100 kt el DC BAT BUS se conecta a las baterías; BAT 2 alimenta el DC ESS BUS.');
        if (c.inv) N.push(c.above50 ? 'Sobre 50 kt el static inverter (BAT 1, 1 KVA) alimenta el AC STAT INV BUS y también el AC ESS BUS.' : 'Bajo 50 kt el static inverter alimenta solo el AC STAT INV BUS: el AC ESS BUS se corta y se pierden todas las pantallas.');
        else N.push('Con el inverter apagado (BAT pb en OFF bajo 50 kt, o falla) no hay AC ESS BUS ni pantallas.');
      }
    }
    if (c.dcmain && (S.bat1low || S.bat2low)) N.push('El BCL conectó la batería al DC BAT BUS para cargarla (voltaje bajo 26.5 V): flecha verde en la página ELEC. En tierra es inmediato; en vuelo, con una demora de 30 min.');
    if (S.bat1f || S.bat2f) N.push('BAT FAULT: el BCL abre el battery contactor y la batería queda fuera del DC BAT BUS; sigue unida a su HOT BUS. Sin ella no hay arranque del APU con baterías.');
    if (!R.on.AC1 && !R.on.AC2 && !R.on.DCBAT && !R.on.DCESS && !c.inv) N.push('Red totalmente apagada: solo los HOT BUS mantienen energía de las baterías.');
  }

  /* ------------------------------------------------------------------ controles */
  var T_F = [[false, 'OFF'], [true, 'ON']];
  var CONTROLS = {
    phase:   { label:'Situation', opts:[['gnd0', 'Ground · below 50 kt'], ['gnd1', 'Ground · 50–100 kt'], ['flt', 'Flight · above 100 kt']] },
    eng1:    { label:'ENG 1', opts:[[false, 'Shut down'], [true, 'Running']] },
    eng2:    { label:'ENG 2', opts:[[false, 'Shut down'], [true, 'Running']] },
    gen1pb:  { label:'GEN 1 pb', opts:T_F }, gen2pb: { label:'GEN 2 pb', opts:T_F },
    apuRun:  { label:'APU', opts:[[false, 'Off'], [true, 'Running']] },
    apuPb:   { label:'APU GEN pb', opts:T_F },
    extConn: { label:'External power', opts:[[false, 'Not connected'], [true, 'Connected']], ground:true },
    extPb:   { label:'EXT PWR pb', opts:[[false, 'AVAIL'], [true, 'ON']], ground:true },
    busTie:  { label:'BUS TIE pb', opts:[['auto', 'AUTO'], ['off', 'OFF']] },
    acEssFeed:{ label:'AC ESS FEED pb', opts:[['norm', 'NORM'], ['altn', 'ALTN']] },
    galy:    { label:'GALY & CAB pb', opts:[['auto', 'AUTO'], ['off', 'OFF']] },
    bat1pb:  { label:'BAT 1 pb', opts:[['auto', 'AUTO'], ['off', 'OFF']] },
    bat2pb:  { label:'BAT 2 pb', opts:[['auto', 'AUTO'], ['off', 'OFF']] },
    ratMan:  { label:'EMER ELEC PWR MAN ON', opts:[[false, 'Off'], [true, 'Pressed']] },
    gen1f:   { label:'GEN 1', opts:[[0, 'Normal'], ['trip', 'FAULT (trip)'], ['idg', 'IDG disconnected']] },
    gen2f:   { label:'GEN 2', opts:[[0, 'Normal'], ['trip', 'FAULT (trip)'], ['idg', 'IDG disconnected']] },
    apuF:    { label:'APU GEN', opts:[[0, 'Normal'], [1, 'FAULT']] },
    ac1f:    { label:'AC BUS 1', opts:[[0, 'Normal'], [1, 'Bus fault']] },
    ac2f:    { label:'AC BUS 2', opts:[[0, 'Normal'], [1, 'Bus fault']] },
    tr1f:    { label:'TR 1', opts:[[0, 'Normal'], [1, 'Failed']] },
    tr2f:    { label:'TR 2', opts:[[0, 'Normal'], [1, 'Failed']] },
    esstrf:  { label:'ESS TR', opts:[[0, 'Normal'], [1, 'Failed']] },
    emerF:   { label:'EMER GEN', opts:[[0, 'Normal'], [1, 'Failed']] },
    invF:    { label:'Static inverter', opts:[[0, 'Normal'], [1, 'Failed']] },
    ratFail: { label:'RAT deployment', opts:[[false, 'Automatic'], [true, 'Does not deploy']] },
    rat8s:   { label:'EMER GEN coupling', opts:[[false, 'Done'], [true, 'First ~8 s']] },
    ratStall:{ label:'RAT speed', opts:[[false, 'Turning'], [true, 'Stalled']] },
    autoSwitch:{ label:'AC ESS FEED Auto Switching', opts:[[true, 'Yes'], [false, 'No (MSN 03032)']] },
    bat1f:   { label:'BAT 1', opts:[[0, 'Normal'], [1, 'BAT FAULT']] },
    bat2f:   { label:'BAT 2', opts:[[0, 'Normal'], [1, 'BAT FAULT']] },
    bat1low: { label:'BAT 1 charge', opts:[[false, 'Charged'], [true, 'Low (<26.5 V)']] },
    bat2low: { label:'BAT 2 charge', opts:[[false, 'Charged'], [true, 'Low (<26.5 V)']] }
  };

  var PRESETS = [
    { id:'normal',  title:'Normal flight', set:{} },
    { id:'cold',    title:'Cold and dark (batteries only)', set:{ phase:'gnd0', eng1:false, eng2:false } },
    { id:'ext',     title:'Ground · external power', set:{ phase:'gnd0', eng1:false, eng2:false, extConn:true, extPb:true } },
    { id:'apu',     title:'Ground · APU GEN', set:{ phase:'gnd0', eng1:false, eng2:false, apuRun:true } },
    { id:'start',   title:'Engine start: ENG 1 running, EXT PWR', set:{ phase:'gnd0', eng2:false, extConn:true, extPb:true } },
    { id:'gen2apu', title:'GEN 2 fails, APU available', set:{ gen2f:'trip', apuRun:true } },
    { id:'gen2',    title:'GEN 2 fails, no APU', set:{ gen2f:'trip' } },
    { id:'gen1apu', title:'GEN 1 + APU (GEN 2 OFF)', set:{ gen2pb:false, apuRun:true } },
    { id:'ac1',     title:'AC BUS 1 fault', set:{ ac1f:1 } },
    { id:'tr1',     title:'TR 1 fails', set:{ tr1f:1 } },
    { id:'tr12',    title:'TR 1 and TR 2 fail', set:{ tr1f:1, tr2f:1 } },
    { id:'emer',    title:'Both generators lost: EMER GEN', set:{ gen1f:'trip', gen2f:'trip' } },
    { id:'emer8',   title:'Both generators lost: first 8 s', set:{ gen1f:'trip', gen2f:'trip', rat8s:true } },
    { id:'stall',   title:'RAT stalls: batteries only in flight', set:{ gen1f:'trip', gen2f:'trip', ratStall:true } },
    { id:'roll',    title:'Landing roll on batteries (50–100 kt)', set:{ phase:'gnd1', gen1f:'trip', gen2f:'trip', ratStall:true } }
  ];
  function presetState(id){
    var p = PRESETS.filter(function(x){ return x.id === id; })[0];
    return Object.assign(defaults(), p ? p.set : {});
  }

  /* Un cambio de control puede arrastrar otros: GEN OFF resetea el FAULT (no el IDG), el EXT PWR solo existe en tierra. */
  function applyChange(S, key, val){
    var n = Object.assign({}, S); n[key] = val;
    if (key === 'gen1pb' && val === false && n.gen1f === 'trip') n.gen1f = 0;
    if (key === 'gen2pb' && val === false && n.gen2f === 'trip') n.gen2f = 0;
    if (key === 'apuPb' && val === false) n.apuF = 0;
    if (key === 'phase' && val === 'flt'){ n.extConn = false; n.extPb = false; }
    if (key === 'extConn' && val === false) n.extPb = false;
    if (key === 'extConn' && val === true && n.phase === 'flt') n.extConn = false;
    return n;
  }

  /* ------------------------------------------------------------------ diagrama */
  /* [id, x, y, w, h, tipo]: tipo src (fuente, 2 líneas), bus (1 línea) */
  var NODES = [
    ['ENG1', 6, -40, 76, 34, 'src'], ['ENG2', 278, -40, 76, 34, 'src'], ['GEN1', 6, 6, 76, 34, 'src'], ['EXT', 92, 6, 76, 34, 'src'], ['APU', 192, 6, 76, 34, 'src'], ['GEN2', 278, 6, 76, 34, 'src'],
    ['AC1', 6, 66, 134, 26, 'bus'], ['TIE', 152, 62, 56, 34, 'src'], ['AC2', 220, 66, 134, 26, 'bus'],
    ['TR1', 6, 112, 64, 24, 'bus'], ['ACESS', 112, 106, 136, 34, 'src'], ['TR2', 290, 112, 64, 24, 'bus'],
    ['ACSHED', 112, 146, 70, 22, 'bus'], ['ESSTR', 192, 146, 56, 22, 'bus'], ['EMER', 266, 148, 64, 30, 'src'],
    ['DC1', 6, 214, 70, 24, 'bus'], ['DCESS', 112, 214, 136, 24, 'bus'], ['DC2', 284, 214, 70, 24, 'bus'],
    ['DCSHED', 112, 252, 76, 22, 'bus'], ['DCBAT', 112, 296, 136, 26, 'bus'],
    ['INV', 6, 350, 64, 30, 'src'], ['BAT1', 94, 350, 64, 30, 'src'], ['BAT2', 202, 350, 64, 30, 'src'],
    ['ACINV', 6, 392, 64, 22, 'bus'], ['HOT1', 94, 392, 64, 22, 'bus'], ['HOT2', 202, 392, 64, 22, 'bus']
  ];
  var LABEL = { TIE:'TIE', ACSHED:'AC ESS SHED', DCSHED:'DC ESS SHED', ACINV:'AC STAT INV', ESSTR:'ESS TR', HOT1:'HOT BUS 1', HOT2:'HOT BUS 2' };
  /* [clave, trazado] */
  var EDGES = [
    ['GLC1', 'M44 40V66'], ['GLC2', 'M316 40V66'], ['EPC', 'M130 40V52H166V66'], ['APUGLC', 'M230 40V52H194V66'],
    ['BTC1', 'M140 79H152'], ['BTC2', 'M208 79H220'], ['ENG1L', 'M44 -6V6'], ['ENG2L', 'M316 -6V6'],
    ['TR1in', 'M16 92V112'], ['TR2in', 'M344 92V112'], ['FEED1', 'M124 92V106'], ['FEED2', 'M236 92V106'],
    ['EMERL', 'M266 163H256V121H248'], ['INVL', 'M62 350V328H100V121H112'], ['BAT1INV', 'M94 365H70'], ['INVBUS', 'M38 380V392'],
    ['ACSHL', 'M130 140V146'], ['ESSTRIN', 'M232 140V146'], ['ESSTRL', 'M220 168V214'],
    ['TR1L', 'M16 136V214'], ['TR2L', 'M344 136V214'],
    ['DCT1', 'M30 238V309H112'], ['DCT2', 'M330 238V309H248'], ['DCBL', 'M236 296V238'], ['BAT2ESS', 'M266 365H274V226H248'], ['DCSHL', 'M130 238V252'],
    ['BC1', 'M126 350V322'], ['BC2', 'M234 350V322'], ['H1', 'M126 380V392'], ['H2', 'M234 380V392']
  ];
  var CONTACTORS = [['BTC1', 146, 79], ['BTC2', 214, 79], ['DCT2', 290, 309], ['DCT1', 70, 309]];

  /* Texto de cada elemento: qué es y qué lo alimenta. Controles que se muestran al tocarlo. */
  var INFO = {
    ENG1:{ role:'Engine 1. Mueve el IDG del GEN 1. Apagado, el GEN 1 deja de generar.' },
    ENG2:{ role:'Engine 2. Mueve el IDG del GEN 2. Apagado, el GEN 2 deja de generar.' },
    GEN1:{ role:'Engine generator de 90 KVA, movido por su IDG. Alimenta el AC BUS 1 por el GLC 1, que la GCU cierra solo si la salida es normal.' },
    GEN2:{ role:'Engine generator de 90 KVA, movido por su IDG. Alimenta el AC BUS 2 por el GLC 2.' },
    APU:{ role:'APU GEN de 90 KVA: igual a un engine generator y puede reemplazar a uno o a los dos. Toma la red solo si ningún engine generator ni el EXT PWR en ON la ocupan.' },
    EXT:{ role:'External power de 90 KVA, solo en tierra. En ON gana al APU GEN, pero los engine generators tienen prioridad sobre él.' },
    EMER:{ role:'Emergency generator de 5 KVA. Lo mueve el hidráulico Blue, que presuriza el RAT. Alimenta el AC ESS BUS y, por el ESS TR, el DC ESS BUS.' },
    INV:{ role:'Static inverter de 1 KVA: convierte la DC de la BAT 1 en AC monofásica de 115 V. Alimenta el AC STAT INV BUS y, sobre 50 kt, el AC ESS BUS.' },
    AC1:{ role:'AC BUS 1: alimenta el AC ESS BUS (y su SHED) y el TR 1.' },
    AC2:{ role:'AC BUS 2: alimenta el TR 2 y respalda al AC ESS BUS por el AC ESS FEED.' },
    TIE:{ role:'Los bus tie contactors (BTC) unen los dos lados. Con el BUS TIE pb en AUTO se abren y cierran solos para que ambos AC BUS tengan energía: ninguno, uno o los dos, según las fuentes.' },
    ACESS:{ role:'AC ESS BUS, bus esencial. Orden: AC BUS 1, luego AC BUS 2 (AC ESS FEED), luego EMER GEN y al final la BAT 1 por el static inverter (sobre 50 kt).' },
    ACSHED:{ role:'AC ESS SHED BUS: cuelga del AC ESS BUS y se corta solo para reducir la carga. Con baterías solas nunca tiene energía.' },
    ACINV:{ role:'AC STAT INV BUS: la alimenta el static inverter cuando solo hay baterías.' },
    TR1:{ role:'TR 1 convierte la AC del AC BUS 1 en DC para DC BUS 1, DC BAT BUS y DC ESS BUS. Si falla, lo reemplaza el TR 2.' },
    TR2:{ role:'TR 2 convierte la AC del AC BUS 2 en DC para el DC BUS 2. Su contactor hacia el DC BAT BUS está abierto en normal.' },
    ESSTR:{ role:'ESS TR convierte la AC del AC ESS BUS en DC para el DC ESS BUS. Entra si falla un TR o con el EMER GEN.' },
    DC1:{ role:'DC BUS 1: lo alimenta el TR 1 (o el TR 2 por el DC BAT BUS si el TR 1 falla).' },
    DC2:{ role:'DC BUS 2: lo alimenta el TR 2 (o el TR 1 por el DC BAT BUS si el TR 2 falla).' },
    DCBAT:{ role:'DC BAT BUS: en normal lo alimenta el TR 1. Las baterías se conectan para arrancar el APU, para cargarse o en emergencia bajo 100 kt sin EMER GEN.' },
    DCESS:{ role:'DC ESS BUS, bus esencial. Orden: TR 1 por el DC BAT BUS, luego el ESS TR y al final la BAT 2.' },
    DCSHED:{ role:'DC ESS SHED BUS: cuelga del DC ESS BUS y se corta solo para reducir la carga. Con baterías solas nunca tiene energía.' },
    BAT1:{ role:'Batería de 23 Ah, siempre unida a su HOT BUS. El BCL la conecta al DC BAT BUS solo cuando hace falta. Alimenta el static inverter.' },
    BAT2:{ role:'Batería de 23 Ah, siempre unida a su HOT BUS. En emergencia alimenta el DC ESS BUS.' },
    HOT1:{ role:'HOT BUS 1: siempre unido a la BAT 1, aun con el BAT pb en OFF.' },
    HOT2:{ role:'HOT BUS 2: siempre unido a la BAT 2, aun con el BAT pb en OFF.' }
  };

  /* ------------------------------------------------------------------ pantalla */
  var S = defaults(), R = solve(S), prev = null, sel = null, built = false, lastChange = [];
  var $ = function(id){ return document.getElementById(id); };
  function esc(s){ return String(s).replace(/[&<>"]/g, function(ch){ return { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[ch]; }); }
  var mode = 'switch', lastMsg = '';
  function nodeSvg(n){
    var id = n[0], x = n[1], y = n[2], w = n[3], h = n[4], src = n[5] === 'src', label = LABEL[id] || NAME[id];
    var t = src
      ? '<text class="se-t1" x="' + (x + w / 2) + '" y="' + (y + 14) + '">' + esc(label) + '</text><text class="se-t2" id="seS_' + id + '" x="' + (x + w / 2) + '" y="' + (y + 26) + '"></text>'
      : '<text class="se-t1" x="' + (x + w / 2) + '" y="' + (y + h / 2 + 4) + '">' + esc(label) + '</text>';
    return '<g class="se-n" id="seN_' + id + '" data-id="' + id + '" tabindex="0" role="button" aria-label="' + esc(NAME[id]) + '"><rect class="se-hit" x="' + (x - 4) + '" y="' + (y - 4) + '" width="' + (w + 8) + '" height="' + (h + 8) + '"/><rect class="se-box" x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="5"/>' + t + '</g>';
  }
  function svgHtml(){
    var defs = '<defs><marker id="seArrG" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M1 1L9 5L1 9z" fill="#2E9D5B"/></marker>'
      + '<marker id="seArrA" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M1 1L9 5L1 9z" fill="#C98500"/></marker></defs>';
    var edges = EDGES.map(function(e){ return '<path class="se-e" id="seE_' + e[0] + '" d="' + e[1] + '"/>'; }).join('');
    var ks = CONTACTORS.map(function(k){ return '<rect class="se-k" id="seK_' + k[0] + '" x="' + (k[1] - 3) + '" y="' + (k[2] - 3) + '" width="6" height="6"/>'; }).join('');
    return '<svg class="se-svg" viewBox="0 0 360 464" role="group" aria-label="A320 electrical network diagram">' + defs + '<g transform="translate(0,44)">' + edges + ks + NODES.map(nodeSvg).join('') + '</g></svg>';
  }
  function optIndex(key){ var o = CONTROLS[key].opts; for (var i = 0; i < o.length; i++) if (o[i][0] === S[key]) return i; return 0; }
  var PHASES = [['gnd0', 'Ground · < 50 kt'], ['gnd1', 'Ground · 50–100 kt'], ['flt', 'Flight · > 100 kt']];
  function barHtml(){
    return '<div class="se-bar"><div class="se-seg" role="group" aria-label="Tap mode">'
      + [['switch', 'Switch'], ['fail', 'Fail']].map(function(m){ return '<button type="button" class="se-opt se-m-' + m[0] + (mode === m[0] ? ' se-sel' : '') + '" data-act="mode" data-v="' + m[0] + '">' + m[1] + '</button>'; }).join('')
      + '</div><div class="se-seg" role="group" aria-label="Aircraft situation">'
      + PHASES.map(function(p){ return '<button type="button" class="se-opt' + (S.phase === p[0] ? ' se-sel' : '') + '" data-act="phase" data-v="' + p[0] + '">' + p[1] + '</button>'; }).join('')
      + '</div></div>';
  }
  function build(){
    var root = $('seScreen');
    root.innerHTML =
      '<div class="se-in">'
      + '<div class="se-head"><button class="se-back" id="seBack" type="button">&#8249; Home</button><h1>Electrical lab</h1><button class="se-reset" id="seReset" type="button">Reset</button></div>'
      + '<p class="se-lead">Tap any box in the diagram. In <b>Switch</b> mode it turns on or off; in <b>Fail</b> mode it breaks. Watch which buses keep power.</p>'
      + '<label class="se-pick"><span>Scenario</span><select id="sePreset"><option value="">Choose a scenario…</option>' + PRESETS.map(function(p){ return '<option value="' + p.id + '">' + esc(p.title) + '</option>'; }).join('') + '</select></label>'
      + '<div class="se-card se-diagram" id="seDiagram"><div id="seBar"></div>' + svgHtml()
      + '<div class="se-legend"><span><i class="se-lg se-lg-on"></i>Powered</span><span><i class="se-lg se-lg-off"></i>No power</span><span><i class="se-lg se-lg-stby"></i>Standby</span><span><i class="se-lg se-lg-fault"></i>Failed</span></div></div>'
      + '<div class="se-card" id="seNode" aria-live="polite"></div>'
      + '<div class="se-card" id="seResult" aria-live="polite"></div>'
      + '</div>';
    built = true;
    root.addEventListener('click', onClick);
    root.addEventListener('keydown', function(ev){ if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.closest && ev.target.closest('.se-n')){ ev.preventDefault(); tap(ev.target.closest('.se-n').getAttribute('data-id')); } });
    $('sePreset').addEventListener('change', function(ev){ if (ev.target.value){ loadPreset(ev.target.value); } });
  }
  function onClick(ev){
    var t = ev.target;
    if (!t.closest) return;
    var b = t.closest('[data-act]');
    if (b){
      var act = b.getAttribute('data-act'), v = b.getAttribute('data-v');
      if (act === 'mode'){ mode = v; render(); }
      else if (act === 'phase'){ apply([['phase', v]], 'Situation: ' + PHASES.filter(function(p){ return p[0] === v; })[0][1]); }
      else if (act === 'galy'){ apply([['galy', S.galy === 'auto' ? 'off' : 'auto']], 'GALY & CAB pb: ' + (S.galy === 'auto' ? 'OFF' : 'AUTO')); }
      return;
    }
    var n = t.closest('.se-n'); if (n){ tap(n.getAttribute('data-id')); return; }
    if (t.closest('#seBack')){ close(); return; }
    if (t.closest('#seReset')){ $('sePreset').value = ''; set(defaults()); lastChange = []; lastMsg = ''; mode = 'switch'; render(); }
  }

  /* Cada elemento del esquema es un botón. sw = interruptor (enciende o apaga), fail = falla.
     Cada acción devuelve los cambios [[clave, valor]…] y el texto que se muestra. */
  function next(key, label){ var o = CONTROLS[key].opts, i = (optIndex(key) + 1) % o.length; return { set:[[key, o[i][0]]], msg:label + ': ' + o[i][1] }; }
  function nx(key, label){ return function(){ return next(key, label); }; }
  function batFail(n){
    var f = 'bat' + n + 'f', l = 'bat' + n + 'low';
    return function(){ var i = ((S[f] ? 1 : S[l] ? 2 : 0) + 1) % 3; return { set:[[f, i === 1 ? 1 : 0], [l, i === 2]], msg:'BAT ' + n + ': ' + ['normal', 'BAT FAULT', 'low charge (< 26.5 V)'][i] }; };
  }
  function emerFail(){
    var i = ((S.emerF ? 1 : S.ratFail ? 2 : S.rat8s ? 3 : S.ratStall ? 4 : 0) + 1) % 5;
    return { set:[['emerF', i === 1 ? 1 : 0], ['ratFail', i === 2], ['rat8s', i === 3], ['ratStall', i === 4]],
      msg:'EMER GEN: ' + ['normal', 'failed', 'RAT does not deploy', 'first ~8 s of the RAT deployment', 'RAT stalled'][i] };
  }
  function apuSw(){
    if (!S.apuRun) return { set:[['apuRun', true], ['apuPb', true]], msg:'APU running · APU GEN pb ON' };
    if (S.apuPb) return { set:[['apuPb', false]], msg:'APU GEN pb → OFF' };
    return { set:[['apuRun', false], ['apuPb', true]], msg:'APU shut down' };
  }
  function extSw(){
    if (S.phase === 'flt') return { set:[], msg:'External power exists only on the ground.' };
    if (!S.extConn) return { set:[['extConn', true]], msg:'External power connected · AVAIL' };
    if (!S.extPb) return { set:[['extPb', true]], msg:'EXT PWR pb → ON' };
    return { set:[['extConn', false]], msg:'External power disconnected' };
  }
  var ACT = {
    ENG1:{ sw:nx('eng1', 'ENG 1') }, ENG2:{ sw:nx('eng2', 'ENG 2') },
    GEN1:{ sw:nx('gen1pb', 'GEN 1 pb'), fail:nx('gen1f', 'GEN 1') }, GEN2:{ sw:nx('gen2pb', 'GEN 2 pb'), fail:nx('gen2f', 'GEN 2') },
    APU:{ sw:apuSw, fail:nx('apuF', 'APU GEN') }, EXT:{ sw:extSw },
    TIE:{ sw:nx('busTie', 'BUS TIE pb') },
    ACESS:{ sw:nx('acEssFeed', 'AC ESS FEED pb'), fail:nx('autoSwitch', 'AC ESS FEED Auto Switching') },
    AC1:{ fail:nx('ac1f', 'AC BUS 1') }, AC2:{ fail:nx('ac2f', 'AC BUS 2') },
    TR1:{ fail:nx('tr1f', 'TR 1') }, TR2:{ fail:nx('tr2f', 'TR 2') }, ESSTR:{ fail:nx('esstrf', 'ESS TR') }, INV:{ fail:nx('invF', 'Static inverter') },
    EMER:{ sw:nx('ratMan', 'EMER ELEC PWR MAN ON'), fail:emerFail },
    BAT1:{ sw:nx('bat1pb', 'BAT 1 pb'), fail:batFail(1) }, BAT2:{ sw:nx('bat2pb', 'BAT 2 pb'), fail:batFail(2) }
  };
  function tap(id){
    var a = ACT[id], f = a && (mode === 'fail' ? (a.fail || a.sw) : (a.sw || a.fail));
    sel = id;
    if (!f){ lastMsg = NAME[id] + ': nothing to switch here, it only receives power.'; render(); return; }
    var r = f();
    apply(r.set, r.msg);
  }
  function apply(pairs, msg){
    var ns = S; pairs.forEach(function(p){ ns = applyChange(ns, p[0], p[1]); });
    set(ns); lastMsg = msg; $('sePreset').value = ''; render();
  }
  function selectNode(id){ sel = id; render(); }

  function change(key, val){ apply([[key, val]], NAME[key] || key); }
  function loadPreset(id){ set(presetState(id)); lastChange = []; prev = null; lastMsg = ''; render(); }
  function set(ns){ prev = R; S = ns; R = solve(S); lastChange = diff(prev, R); }

  var BUSES = ['AC1', 'AC2', 'ACESS', 'ACSHED', 'DC1', 'DC2', 'DCBAT', 'DCESS', 'DCSHED'];
  function srcOf(r, id){ return r.on[id] ? (r.from[id] || 'on') : null; }
  function diff(a, b){
    if (!a) return [];
    var out = [];
    BUSES.forEach(function(id){
      var x = srcOf(a, id), y = srcOf(b, id);
      if (x === y) return;
      if (!x) out.push({ k:'up', t:NAME[id] + ': recupera energía' + (y !== 'on' ? ' (' + (NAME[y] || y) + ')' : '') });
      else if (!y) out.push({ k:'down', t:NAME[id] + ': pierde energía' });
      else out.push({ k:'swap', t:NAME[id] + ': ' + (NAME[x] || x) + ' → ' + (NAME[y] || y) });
    });
    return out;
  }

  function paint(){
    NODES.forEach(function(n){
      var id = n[0], g = $('seN_' + id); if (!g) return;
      g.setAttribute('class', 'se-n se-' + R.st[id] + (id === sel ? ' se-cur' : ''));
      var s = $('seS_' + id); if (s) s.textContent = R.sub[id] || '';
      g.setAttribute('aria-label', NAME[id] + ': ' + (R.sub[id] || (R.on[id] ? 'powered' : 'no power')));
    });
    EDGES.forEach(function(e){
      var p = $('seE_' + e[0]), v = R.e[e[0]], cls = 'se-e'; p.removeAttribute('marker-start'); p.removeAttribute('marker-end');
      if (v){ cls += ' se-eon'; if (v === 'dis'){ cls += ' se-edis'; p.setAttribute('marker-end', 'url(#seArrA)'); } else if (v === 'chg'){ p.setAttribute('marker-start', 'url(#seArrG)'); } }
      p.setAttribute('class', cls);
    });
    CONTACTORS.forEach(function(k){ $('seK_' + k[0]).setAttribute('class', 'se-k' + (R.e[k[0]] ? ' se-kon' : '')); });
  }
  function renderNode(){
    var el = $('seNode');
    if (!sel){ el.innerHTML = '<p class="se-muted">Tap a box in the diagram.</p>'; return; }
    var info = INFO[sel], from = R.from[sel], on = R.on[sel];
    var stateTxt = on ? 'Powered' : (R.st[sel] === 'idle' || R.st[sel] === 'standby' ? 'Not supplying' : (R.st[sel] === 'fault' ? 'Failed' : 'No power'));
    var feeds = from && from !== 'on' ? ' · from ' + esc(NAME[from] || from) : '';
    el.innerHTML = (lastMsg ? '<p class="se-msg">' + esc(lastMsg) + '</p>' : '') + '<h2>' + esc(NAME[sel]) + '</h2><p class="se-state se-' + R.st[sel] + '">' + stateTxt + feeds + (R.sub[sel] ? ' · ' + esc(R.sub[sel]) : '') + '</p><p>' + esc(info.role) + '</p>';
  }
  function renderResult(){
    var h = '<h2>What the system did</h2>';
    h += R.alerts.length ? '<ul class="se-alerts">' + R.alerts.map(function(a){ return '<li>' + esc(a) + '</li>'; }).join('') + '</ul>' : '<p class="se-muted">No ECAM alert.</p>';
    if (R.lights.length) h += '<p class="se-lights">' + R.lights.map(esc).join(' · ') + '</p>';
    if (lastChange.length) h += '<h3>What changed</h3><ul class="se-diff">' + lastChange.map(function(d){ return '<li class="se-d-' + d.k + '">' + esc(d.t) + '</li>'; }).join('') + '</ul>';
    h += '<h3>Why</h3><ul class="se-notes">' + (R.notes.length ? R.notes.map(function(x){ return '<li>' + esc(x) + '</li>'; }).join('') : '<li>Cada generador alimenta su lado, los BTC están abiertos y las baterías se desconectan cuando están cargadas.</li>') + '</ul>';
    h += '<button type="button" class="se-galley se-g-' + R.galley + '" data-act="galy">Main galley: ' + (R.galley === 'on' ? 'powered' : R.galley === 'shed' ? 'shed' : 'no power') + ' · GALY &amp; CAB pb ' + (S.galy === 'auto' ? 'AUTO' : 'OFF') + '</button>';
    $('seResult').innerHTML = h;
  }
  function render(){ paint(); $('seBar').innerHTML = barHtml(); $('seDiagram').setAttribute('data-mode', mode); renderNode(); renderResult(); }

  function open(){
    var root = $('seScreen'); if (!root) return;
    if (!built) build();
    S = defaults(); R = solve(S); prev = null; sel = null; lastChange = []; lastMsg = ''; mode = 'switch';
    root.hidden = false; render(); root.scrollTop = 0;
    document.addEventListener('keydown', onKey);
  }
  function close(){
    var root = $('seScreen'); if (root) root.hidden = true;
    document.removeEventListener('keydown', onKey);
  }
  function onKey(ev){ if (ev.key === 'Escape') close(); }

  window.SIMELEC = { solve:solve, defaults:defaults, presets:PRESETS, presetState:presetState, applyChange:applyChange, controls:CONTROLS,
    open:open, close:close, state:function(){ return S; }, result:function(){ return R; }, change:change, loadPreset:loadPreset, select:selectNode, nodes:NODES, edges:EDGES, names:NAME };

  var door = document.getElementById('seGoLab');
  if (door) door.addEventListener('click', open);
})();
