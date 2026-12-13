(function() {
  if (typeof state === 'undefined') return;
  var extra = { A1:{label:'A1 (3 sets 6j)',dur:95,rest:30}, A2:{label:'A2 (3 sets 6j pt dec.)',dur:90,rest:30}, B1:{label:'B1 (2 sets 6j + SJD)',dur:65,rest:30}, B2:{label:'B2 (2 sets 6j pt dec)',dur:60,rest:30}, C1:{label:'C1 (2 sets 4j + SJD)',dur:45,rest:15}, C2:{label:'C2 (2 sets 4j pt dec)',dur:40,rest:15}, D1:{label:'D1 (1 set 9j)',dur:35,rest:15}, D2:{label:'D2 (1 set 9j pt dec.)',dur:30,rest:15}, E:{label:'E (1 set 10 pts)',dur:15,rest:15}, F:{label:'F (2 sets 10 pts)',dur:25,rest:15} };
  if (!state.formats) state.formats = {};
  Object.keys(extra).forEach(function(k) { if (!state.formats[k]) state.formats[k] = extra[k]; });

  var st = document.createElement('style');
  st.textContent = '.bracket-wrap{display:flex;gap:12px;overflow-x:auto;padding:8px 2px;}.bracket-round{min-width:190px;display:flex;flex-direction:column;justify-content:space-around;gap:8px;}.bracket-match{background:#fff;border:2px solid var(--primary);border-radius:8px;padding:8px;font-size:0.78rem;}';
  document.head.appendChild(st);

  function toMins(s) { var p = String(s || '09:00').split(':'); return (parseInt(p[0], 10) || 9) * 60 + (parseInt(p[1], 10) || 0); }
  function fromMins(m) { return String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }

  window.computeAllSlots = function(customStart) {
    var startM = toMins(customStart || state.startTime || '09:00');
    var courts = (state.courts || []).filter(function(c) { return c.open; });
    if (!courts.length) courts = [{ id: 1, name: 'Terrain 1', open: true }];
    var cNext = {}, tNext = {}, maxEnd = startM, map = {};
    courts.forEach(function(c) { cNext[String(c.id)] = startM; });
    var nodes = (typeof finalizeSchedule === 'function') ? (finalizeSchedule().nodes || []) : [];
    nodes.forEach(function(n) {
      var m = state.matches[n.id]; if (!m) return;
      var fmt = state.formats[m.format || state.defFormat || 'C1'] || { dur: 45, rest: 15 };
      var cId = String(m.court || '');
      if (!cId || cId === 'auto' || cNext[cId] === undefined) {
        cId = String(courts[0].id);
        courts.forEach(function(c) { if (cNext[String(c.id)] < cNext[cId]) cId = String(c.id); });
      }
      var slot = Math.max(startM, cNext[cId], m.srcA ? (tNext[m.srcA] || startM) : startM, m.srcB ? (tNext[m.srcB] || startM) : startM);
      map[n.id] = fromMins(slot); m.schedTime = map[n.id];
      var end = slot + (Number(fmt.dur) || 45);
      if (end > maxEnd) maxEnd = end;
      cNext[cId] = end;
      if (m.srcA) tNext[m.srcA] = end + (Number(fmt.rest) || 15);
      if (m.srcB) tNext[m.srcB] = end + (Number(fmt.rest) || 15);
    });
    return { dur: Math.max(0, maxEnd - startM), endM: maxEnd, map: map, nodes: nodes };
  };

   window.calcReverseStart = function(silent) {
    var limIn = document.getElementById('cfgEndLimit');
    var lim = limIn ? limIn.value : state.endLimit;
    if (!lim) { state.endLimit = ''; return; }
    state.endLimit = lim;
    var sim = computeAllSlots('08:00');
    var ideal = Math.max(360, toMins(lim) - sim.dur);
    state.startTime = fromMins(ideal);
    var cfgSt = document.getElementById('cfgStart'); if (cfgSt) cfgSt.value = state.startTime;
    var msg = document.getElementById('revMsg');
    if (msg) msg.textContent = 'Début auto à ' + state.startTime + ' pour libérer les terrains à ' + lim + ' (durée : ' + Math.floor(sim.dur / 60) + 'h' + String(sim.dur % 60).padStart(2, '0') + ').';
    if (!silent && typeof saveState === 'function') { saveState(); if (typeof renderAll === 'function') renderAll(); }
  };


  document.addEventListener('click', function(e) {
    var b = e.target.closest('button'); if (!b) return;
    var oc = b.getAttribute('onclick') || '';
    if (oc.indexOf('(') !== -1) {
      var m = oc.match(/\(['"]([^'"]+)['"]\)/);
      if (m && state.matches && state.matches[m[1]]) window._lastOpenedMatchId = m[1];
    }
    var t = (b.textContent || '').toLowerCase();
    if (t.indexOf('pay') !== -1 || t.indexOf('encais') !== -1 || t.indexOf('valid') !== -1) {
      setTimeout(function() { if (typeof renderAll === 'function') renderAll(); }, 60);
    }
  }, true);

  document.addEventListener('change', function(e) {
    if (e.target && (e.target.id === 'cfgFormat' || e.target.id === 'cfgEpreuve' || e.target.id === 'cfgEndLimit')) {
      if (state.endLimit) calcReverseStart(false);
    }
  });


  setInterval(function() {
    var hdr = document.querySelector('header');
    if (hdr && !document.getElementById('japExtBar')) {
      var bar = document.createElement('div'); bar.id = 'japExtBar';
      bar.style.cssText = 'display:flex;gap:4px;align-items:center;justify-content:center;padding:0 2px;background:transparent;flex-wrap:wrap;';
      bar.innerHTML = '<label for="dualTourneySwitch" style="font-size:.7rem;font-weight:800;color:#dce7ef;margin:0">Tableau</label><select id="dualTourneySwitch" style="padding:4px 8px;border-radius:8px;font-size:0.75rem;font-weight:800;max-width:110px"><option value="1">Tableau 1</option><option value="2">Tableau 2</option><option value="3">Tableau 3</option></select>';
      var headerActions = hdr.querySelector(':scope > div:last-child');
      (headerActions || hdr).appendChild(bar);
      var sw = document.getElementById('dualTourneySwitch'); sw.value = localStorage.getItem('jap_active_slot') || '1';
      sw.onchange = function() {
        var cur = localStorage.getItem('jap_active_slot') || '1';
        if(window.japCanSwitchTable && !window.japCanSwitchTable()){sw.value=cur;return;}
        localStorage.setItem('jap_slot_' + cur, JSON.stringify(state));
        localStorage.setItem('jap_active_slot', sw.value);
        var nxt = localStorage.getItem('jap_slot_' + sw.value);
        if (nxt) state = JSON.parse(nxt); else if(sw.value==='3'){state=makeFreshTournament();state.name='Tableau 3';} else { state = JSON.parse(JSON.stringify(state)); state.name = 'Tableau ' + sw.value; state.matches = {}; }
        if (typeof saveState === 'function') saveState(); if (typeof renderAll === 'function') renderAll();
        if(window.japAfterSwitchTable)window.japAfterSwitchTable();
      };
    }

    var startIn = document.getElementById('cfgStart');
    if (startIn && !document.getElementById('extConfigBoxes')) {
      var wrap = document.createElement('div'); wrap.id = 'extConfigBoxes';
      wrap.innerHTML = '<div style="margin-top:8px;padding:8px;background:#fefce8;border:1px solid #fde047;border-radius:8px;font-size:0.78rem;"><label style="color:#854d0e;font-weight:800;">Rétro-planning : Heure limite rendu terrains</label><div style="display:flex;gap:6px;margin-top:4px;"><input type="time" id="cfgEndLimit" value="' + (state.endLimit || '') + '" onchange="calcReverseStart()"><button type="button" class="btn btn-warning btn-sm" onclick="calcReverseStart()">Calculer début</button></div><div id="revMsg" style="margin-top:4px;font-weight:700;color:#854d0e;"></div></div>';
      startIn.parentElement.parentElement.after(wrap);
    }

        var cfgTab = document.getElementById('tab-config');
    if (cfgTab && !document.getElementById('copyrightFooter')) {
      var f = document.createElement('div'); f.id = 'copyrightFooter';
      f.style.cssText = 'text-align:center;font-size:0.72rem;color:var(--muted);margin:14px 0 6px;padding:8px;border-top:1px solid var(--border);';
      f.innerHTML = '© 2026 <strong>Christophe COUSTILLAS</strong> — Tous droits réservés';
      cfgTab.appendChild(f);
    }

    var plan = computeAllSlots(state.startTime), nodes = plan.nodes, total = nodes.length;
    var done = nodes.filter(function(n) { return state.matches[n.id] && (state.matches[n.id].winner || state.matches[n.id].wo !== 'NONE'); }).length;
    var pct = total ? Math.round((done / total) * 100) : 0;

    var dTab = document.getElementById('tab-direct');
    if (dTab && !document.body.classList.contains('tv-mode')) {
      var pCard = document.getElementById('tourneyProgressCard');
      if (!pCard) { pCard = document.createElement('div'); pCard.id = 'tourneyProgressCard'; dTab.prepend(pCard); }
      pCard.innerHTML = '<div class="card" style="padding:10px 12px;margin-bottom:8px;"><div style="display:flex;justify-content:space-between;font-size:0.78rem;font-weight:800;"><span>Avancement : ' + done + ' / ' + total + ' matchs (' + pct + ' %)</span><span>Fin estimée : ' + fromMins(plan.endM) + '</span></div><div style="background:#e2e8f0;border-radius:99px;height:10px;overflow:hidden;margin-top:6px;"><div style="background:var(--success);height:100%;width:' + pct + '%;"></div></div></div>';
    }

        window.fixDirectTimes = function() {
      var plan = computeAllSlots(state.startTime), nodes = plan.nodes, idxCard = 0;
      document.querySelectorAll('#tab-direct span, #tab-direct div').forEach(function(el) {
        if (el.children.length === 0 && /^(Prêt|Attente qualifiés)\s*\(\d{2}:\d{2}\)/.test(el.textContent.trim())) {
          var n = nodes[idxCard++];
          var tStr = (n && plan.map[n.id]) || state.startTime || '09:00';
          var nextTxt = el.textContent.replace(/\(\d{2}:\d{2}\)/, '(' + tStr + ')');
          if (el.textContent !== nextTxt) el.textContent = nextTxt;
        }
      });
    };
    fixDirectTimes();
    var dTabObs = document.getElementById('tab-direct');
    if (dTabObs && !dTabObs._obsAttached) {
      dTabObs._obsAttached = true;
      new MutationObserver(function() { fixDirectTimes(); }).observe(dTabObs, { childList: true, subtree: true, characterData: true });
    }


       var modal = document.getElementById('matchModal');
    if (modal && modal.classList.contains('open')) {
      var curId = window._lastOpenedMatchId;
      var mObj = curId && state.matches ? state.matches[curId] : null;
      if (curId && modal.dataset.lastInitId !== curId) {
        modal.dataset.lastInitId = curId;
        if (document.getElementById('padA')) document.getElementById('padA').value = '';
        if (document.getElementById('padB')) document.getElementById('padB').value = '';
      }
      if (!document.getElementById('modalActionBarExt')) {
        var bar2 = document.createElement('div'); bar2.id = 'modalActionBarExt';
        bar2.style.cssText = 'display:flex;gap:8px;margin-bottom:10px;flex-wrap:wrap;';
        var sb = document.createElement('button'); sb.id = 'btnStopTimerModal'; sb.type = 'button'; sb.className = 'btn btn-danger';
        sb.style.cssText = 'flex:1;padding:10px 12px;font-size:0.88rem;font-weight:800;'; sb.innerHTML = '⏹️ Stopper chrono';
        sb.onclick = function() { var id = window._lastOpenedMatchId; if (id && state.matches[id]) { state.matches[id].start = null; if (typeof saveState === 'function') saveState(); if (typeof renderAll === 'function') renderAll(); modal.classList.remove('open'); } };
        var lk = document.createElement('button'); lk.id = 'btnLockMatchModal'; lk.type = 'button'; lk.className = 'btn btn-outline';
        lk.style.cssText = 'flex:1;padding:10px 12px;font-size:0.88rem;font-weight:800;border-width:2px;';
        lk.onclick = function() { var id = window._lastOpenedMatchId; if (id && state.matches[id]) { state.matches[id].locked = !state.matches[id].locked; if (typeof saveState === 'function') saveState(); } };
        bar2.appendChild(sb); bar2.appendChild(lk);



        var firstSel = modal.querySelector('select');
        if (firstSel && firstSel.parentElement) firstSel.parentElement.before(bar2);
      }
      var sb2 = document.getElementById('btnStopTimerModal'), lk2 = document.getElementById('btnLockMatchModal');
      if (sb2) sb2.style.display = (mObj && mObj.start) ? 'inline-flex' : 'none';
      if (lk2 && mObj) {
        lk2.innerHTML = mObj.locked ? '🔒 Déverrouiller' : '🔓 Verrouiller';
        lk2.style.borderColor = mObj.locked ? 'var(--danger)' : 'var(--primary)';
        lk2.style.color = mObj.locked ? 'var(--danger)' : 'var(--primary)';
        modal.querySelectorAll('input, select').forEach(function(el) { el.disabled = !!mObj.locked; });
      }
    }
  }, 800);
})();
 