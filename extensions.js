(function() {
  if (typeof state === 'undefined') return;
  var extra = { A1:{label:'A1 (3 sets 6j)',dur:95,rest:30}, A2:{label:'A2 (3 sets 6j pt dec.)',dur:90,rest:30}, B1:{label:'B1 (2 sets 6j + SJD)',dur:65,rest:30}, B2:{label:'B2 (2 sets 6j pt dec)',dur:60,rest:30}, C1:{label:'C1 (2 sets 4j + SJD)',dur:45,rest:15}, C2:{label:'C2 (2 sets 4j pt dec)',dur:40,rest:15}, D1:{label:'D1 (1 set 9j)',dur:35,rest:15}, D2:{label:'D2 (1 set 9j pt dec.)',dur:30,rest:15}, E:{label:'E (1 set 10 pts)',dur:15,rest:15}, F:{label:'F (2 sets 10 pts)',dur:25,rest:15} };
  if (!state.formats) state.formats = {};
  Object.keys(extra).forEach(function(k) { if (!state.formats[k]) state.formats[k] = extra[k]; });

  var st = document.createElement('style');
  st.textContent = 'body.sun-mode{background:#fff!important;color:#000!important;}body.sun-mode .card{border:2px solid #000!important;}body.night-mode{background:#0f172a!important;color:#f1f5f9!important;}body.night-mode .card{background:#1e293b!important;border-color:#334155!important;color:#f1f5f9!important;}.bracket-wrap{display:flex;gap:12px;overflow-x:auto;padding:8px 2px;}.bracket-round{min-width:190px;display:flex;flex-direction:column;justify-content:space-around;gap:8px;}.bracket-match{background:#fff;border:2px solid var(--primary);border-radius:8px;padding:8px;font-size:0.78rem;}';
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

  window.syncPad = function() {
    var modal = document.getElementById('matchModal'); if (!modal) return;
    var a = document.getElementById('padA').value, b = document.getElementById('padB').value;
    var sc = modal.querySelector('input[type="text"]');
    if (sc && a !== '' && b !== '') { sc.value = a + '/' + b; sc.dispatchEvent(new Event('input', { bubbles: true })); }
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

    document.addEventListener('input', function(e) {
    var modal = document.getElementById('matchModal');
    if (!modal || !modal.classList.contains('open')) return;
    if (e.target && e.target.tagName === 'INPUT' && e.target.type === 'text') {
      var curId = window._lastOpenedMatchId;
      var mObj = curId && state.matches ? state.matches[curId] : null;
      var fmtSel = Array.from(modal.querySelectorAll('select')).find(function(s) { return Array.from(s.options).some(function(o) { return o.value === 'B2' || o.value === 'C1'; }); });
      var fmt = (fmtSel && fmtSel.value) || (mObj && mObj.format) || state.defFormat || 'C1';
      var setsNeeded = (fmt === 'D1' || fmt === 'D2' || fmt === 'E') ? 1 : 2;
      var sets = e.target.value.trim().split(/[\s,;]+/).filter(Boolean), sA = 0, sB = 0;
      sets.forEach(function(st) {
        var m = st.match(/^(\d+)\s*[\/\-:]\s*(\d+)$/);
        if (m) { var a = parseInt(m[1], 10), b = parseInt(m[2], 10); if (a > b) sA++; else if (b > a) sB++; }
      });
      var winSel = Array.from(modal.querySelectorAll('select')).find(function(s) { return Array.from(s.options).some(function(o) { return o.value === 'A'; }); });
      if (winSel) {
        if (sA >= setsNeeded && sA > sB) winSel.value = 'A';
        else if (sB >= setsNeeded && sB > sA) winSel.value = 'B';
        else winSel.value = '';
        winSel.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }
  }, true);

  setInterval(function() {
    var hdr = document.querySelector('header');
    if (hdr && !document.getElementById('japExtBar')) {
      var bar = document.createElement('div'); bar.id = 'japExtBar';
      bar.style.cssText = 'display:flex;gap:6px;align-items:center;justify-content:center;padding:4px 8px;background:rgba(0,0,0,0.18);flex-wrap:wrap;';
      bar.innerHTML = '<select id="dualTourneySwitch" style="padding:2px 6px;border-radius:6px;font-size:0.75rem;font-weight:800;"><option value="1">Tableau 1</option><option value="2">Tableau 2</option></select><button type="button" class="btn btn-sm" style="background:rgba(255,255,255,0.2);color:#fff;" onclick="document.body.classList.toggle(\'sun-mode\')">Soleil</button><button type="button" class="btn btn-sm" style="background:rgba(255,255,255,0.2);color:#fff;" onclick="document.body.classList.toggle(\'night-mode\')">Nuit</button>';
      hdr.appendChild(bar);
      var sw = document.getElementById('dualTourneySwitch'); sw.value = localStorage.getItem('jap_active_slot') || '1';
      sw.onchange = function() {
        var cur = localStorage.getItem('jap_active_slot') || '1';
        localStorage.setItem('jap_slot_' + cur, JSON.stringify(state));
        localStorage.setItem('jap_active_slot', sw.value);
        var nxt = localStorage.getItem('jap_slot_' + sw.value);
        if (nxt) state = JSON.parse(nxt); else { state = JSON.parse(JSON.stringify(state)); state.name = 'Tableau ' + sw.value; state.matches = {}; }
        if (typeof saveState === 'function') saveState(); if (typeof renderAll === 'function') renderAll();
      };
    }

    var startIn = document.getElementById('cfgStart');
    if (startIn && !document.getElementById('extConfigBoxes')) {
      var wrap = document.createElement('div'); wrap.id = 'extConfigBoxes';
      wrap.innerHTML = '<div style="margin-top:8px;padding:8px;background:#fefce8;border:1px solid #fde047;border-radius:8px;font-size:0.78rem;"><label style="color:#854d0e;font-weight:800;">Rétro-planning : Heure limite rendu terrains</label><div style="display:flex;gap:6px;margin-top:4px;"><input type="time" id="cfgEndLimit" value="' + (state.endLimit || '') + '" onchange="calcReverseStart()"><button type="button" class="btn btn-warning btn-sm" onclick="calcReverseStart()">Calculer début</button></div><div id="revMsg" style="margin-top:4px;font-weight:700;color:#854d0e;"></div></div><div style="margin-top:8px;padding:8px;background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;font-size:0.78rem;"><label style="color:var(--primary);font-weight:800;">Liaison TV Club-House (Code Canal)</label><input type="text" id="cfgLiveRoom" placeholder="Ex: PADEL24" value="' + (state.liveRoom || '') + '" oninput="state.liveRoom=this.value"></div>';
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

    var cTab = document.getElementById('tab-classement') || document.getElementById('tab-standings') || document.getElementById('tab-rank') || Array.from(document.querySelectorAll('.tab-content, section, div[id^="tab-"]')).find(function(el) { return el.textContent.indexOf('Classement & Points FFT') !== -1 && el.id !== 'tab-direct'; });
    if (cTab && nodes.length) {
      var bBox = document.getElementById('visualBracketBox');
      if (!bBox) { bBox = document.createElement('div'); bBox.id = 'visualBracketBox'; cTab.appendChild(bBox); }
      var rounds = {};
      nodes.forEach(function(n) {
        var m = state.matches[n.id]; if (!m) return;
        var r = m.round || (String(m.label || '').match(/^(Poule [A-Z]|Quart|Demi|Finale|Place|Clt|Barrage)/i) || ['Tableau'])[0];
        if (!rounds[r]) rounds[r] = [];
        rounds[r].push(m);
      });
      bBox.innerHTML = '<div class="card" style="margin-top:12px;"><h3 style="margin:0 0 8px;font-size:0.95rem;">🌳 Progression & Arbre du Tableau</h3><div class="bracket-wrap">' + Object.keys(rounds).map(function(r) {
        return '<div class="bracket-round"><div style="font-weight:800;font-size:0.75rem;text-align:center;color:var(--primary);text-transform:uppercase;">' + r + '</div>' + rounds[r].map(function(m) {
          var lA = typeof getLabelForCode === 'function' ? getLabelForCode(m.srcA) : (m.srcA || 'À déterminer');
          var lB = typeof getLabelForCode === 'function' ? getLabelForCode(m.srcB) : (m.srcB || 'À déterminer');
          return '<div class="bracket-match"><div style="font-size:0.68rem;color:var(--muted);">' + (m.label || '') + ' (' + (m.schedTime || '') + ')</div><div style="font-weight:' + (m.winner === 'A' ? '900' : '600') + ';color:' + (m.winner === 'A' ? 'var(--success)' : 'inherit') + ';">' + lA + '</div><div style="font-weight:' + (m.winner === 'B' ? '900' : '600') + ';color:' + (m.winner === 'B' ? 'var(--success)' : 'inherit') + ';">' + lB + '</div>' + (m.score ? '<div style="font-size:0.72rem;font-weight:800;color:var(--primary);margin-top:2px;">' + m.score + '</div>' : '') + '</div>';
        }).join('') + '</div>';
      }).join('') + '</div></div>';
    }

       var modal = document.getElementById('matchModal');
    if (modal && modal.classList.contains('open')) {
      var curId = window._lastOpenedMatchId;
      var mObj = curId && state.matches ? state.matches[curId] : null;
      if (curId && modal.dataset.lastInitId !== curId) {
        modal.dataset.lastInitId = curId;
        var scBox = modal.querySelector('input[type="text"]');
        if (scBox && mObj) scBox.value = mObj.score || '';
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

        var pad = document.createElement('div'); pad.id = 'tactileScorePad';
        pad.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:8px 0;padding:8px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;text-align:center;';
        pad.innerHTML = '<div><div style="font-size:0.75rem;font-weight:800;">Équipe A</div><div style="display:flex;gap:4px;justify-content:center;margin:4px 0;"><button type="button" class="btn btn-outline btn-sm" onclick="document.getElementById(\'padA\').value=9;syncPad()">9</button><button type="button" class="btn btn-outline btn-sm" onclick="document.getElementById(\'padA\').value=8;syncPad()">8</button><button type="button" class="btn btn-outline btn-sm" onclick="document.getElementById(\'padA\').value=7;syncPad()">7</button><button type="button" class="btn btn-outline btn-sm" onclick="document.getElementById(\'padA\').value=6;syncPad()">6</button></div><input type="number" id="padA" style="width:56px;height:40px;font-size:1.3rem;font-weight:900;text-align:center;" oninput="syncPad()"></div><div><div style="font-size:0.75rem;font-weight:800;">Équipe B</div><div style="display:flex;gap:4px;justify-content:center;margin:4px 0;"><button type="button" class="btn btn-outline btn-sm" onclick="document.getElementById(\'padB\').value=9;syncPad()">9</button><button type="button" class="btn btn-outline btn-sm" onclick="document.getElementById(\'padB\').value=8;syncPad()">8</button><button type="button" class="btn btn-outline btn-sm" onclick="document.getElementById(\'padB\').value=7;syncPad()">7</button><button type="button" class="btn btn-outline btn-sm" onclick="document.getElementById(\'padB\').value=6;syncPad()">6</button></div><input type="number" id="padB" style="width:56px;height:40px;font-size:1.3rem;font-weight:900;text-align:center;" oninput="syncPad()"></div>';

        var firstSel = modal.querySelector('select');
        if (firstSel && firstSel.parentElement) { firstSel.parentElement.before(bar2); firstSel.parentElement.before(pad); }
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
 