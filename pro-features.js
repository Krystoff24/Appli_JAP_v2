(function() {
  if (typeof state === 'undefined') return;
  var st = document.createElement('style');
  st.textContent = '.padel-courts-grid{display:flex;gap:10px;overflow-x:auto;padding:6px 2px 10px;scroll-snap-type:x mandatory;}.padel-court{min-width:280px;min-height:165px;flex:1;scroll-snap-align:start;background:#1d4ed8 url("https://github.io") center/cover no-repeat;border:3px solid #0f172a;border-radius:12px;padding:10px;color:#fff;position:relative;box-shadow:0 6px 14px rgba(0,0,0,0.3);display:flex;flex-direction:column;justify-content:space-between;overflow:hidden;}.padel-court.ocre{background-color:#c2410c;background-image:url("https://github.io");}.padel-court.warn{border-color:#f59e0b;box-shadow:0 0 14px #f59e0b;}.padel-court.over{border-color:#ef4444;box-shadow:0 0 16px #ef4444;}.padel-field-row{display:grid;grid-template-columns:1fr auto 1fr;gap:8px;align-items:center;flex:1;margin-top:4px;position:relative;z-index:2;}.padel-net-v{width:2px;height:95px;border-left:2px dashed rgba(255,255,255,0.85);display:flex;align-items:center;justify-content:center;}.padel-net-v span{background:rgba(15,23,42,0.9);color:#38bdf8;border:1px solid #38bdf8;font-size:0.7rem;font-weight:900;padding:2px 7px;border-radius:99px;white-space:nowrap;}.padel-side{background:rgba(15,23,42,0.72);backdrop-filter:blur(2px);border-radius:8px;padding:6px;font-size:0.75rem;font-weight:800;text-align:center;min-height:50px;display:flex;align-items:center;justify-content:center;border:1px solid rgba(255,255,255,0.35);}';
  document.head.appendChild(st);

  window.seedTeamsFFT = function() {
    if (!state.teams || state.teams.length < 2) return;
    state.teams.sort(function(a, b) {
      var wA = (Number(a.r1) || 99999) + (Number(a.r2) || 99999);
      var wB = (Number(b.r1) || 99999) + (Number(b.r2) || 99999);
      return wA - wB;
    });
    if (typeof saveState === 'function') saveState();
    if (typeof renderAll === 'function') renderAll();
  };

  window.addGlobalDelay = function(mins) {
    var p = String(state.startTime || '09:00').split(':');
    var tot = (parseInt(p[0], 10) || 9) * 60 + (parseInt(p[1], 10) || 0) + mins;
    state.startTime = String(Math.floor(tot / 60) % 24).padStart(2, '0') + ':' + String(tot % 60).padStart(2, '0');
    var cfgSt = document.getElementById('cfgStart'); if (cfgSt) cfgSt.value = state.startTime;
    if (typeof saveState === 'function') saveState();
    if (typeof renderAll === 'function') renderAll();
  };

  window.sendConvocation = function(idx) {
    var t = state.teams[idx]; if (!t) return;
    var nodes = (typeof finalizeSchedule === 'function') ? (finalizeSchedule().nodes || []) : [];
    var firstM = nodes.map(function(n) { return state.matches[n.id]; }).find(function(m) {
      return m && (String(m.srcA).indexOf(String(idx + 1)) !== -1 || String(m.srcB).indexOf(String(idx + 1)) !== -1);
    });
    var h = (firstM && firstM.schedTime) || state.startTime || '09:00';
    var cName = firstM && firstM.court ? ('Terrain ' + firstM.court) : 'les pistes';
    var txt = 'Bonjour ' + (t.name || 'Équipe ' + (idx + 1)) + ', votre 1er match au tournoi ' + (state.name || 'Padel') + ' est prévu à ' + h + ' sur ' + cName + '. Merci d\'arriver 15 min avant !';
    var tel = String(t.phone || '').replace(/[^0-9+]/g, '');
        window.open(tel ? ('https://wa.me/' + tel.replace(/^0/, '33') + '?text=' + encodeURIComponent(txt)) : ('sms:?body=' + encodeURIComponent(txt)), '_blank');
};

  window.exportTourneyJSON = function() {
    var blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = (state.name || 'tournoi-padel').replace(/\s+/g, '_') + '.json'; a.click();
  };

  window.exportResultsCSV = function() {
    var rows = ['Match;Horaire;Equipe A;Equipe B;Score;Vainqueur'];
    Object.keys(state.matches || {}).forEach(function(k) {
      var m = state.matches[k];
      var lA = typeof getLabelForCode === 'function' ? getLabelForCode(m.srcA) : m.srcA;
      var lB = typeof getLabelForCode === 'function' ? getLabelForCode(m.srcB) : m.srcB;
      rows.push([m.label || k, m.schedTime || '', lA, lB, m.score || '', m.winner || ''].join(';'));
    });
    var blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = 'resultats-fft.csv'; a.click();
  };

  var lastSyncHash = '';
  setInterval(function() {
    var room = (state.liveRoom || '').trim().toUpperCase();
    if (!room) return;
    var url = 'https://firebasedatabase.app' + encodeURIComponent(room) + '.json';
    var curHash = JSON.stringify({ m: state.matches, s: state.startTime, t: state.teams });
    if (document.body.classList.contains('tv-mode') || state.isReceiver) {
      fetch(url).then(function(r) { return r.json(); }).then(function(data) {
        if (data && data.payload && JSON.stringify(data.payload) !== curHash) {
          state.matches = data.payload.m || state.matches;
          state.startTime = data.payload.s || state.startTime;
          state.teams = data.payload.t || state.teams;
          if (typeof saveState === 'function') saveState();
          if (typeof renderAll === 'function') renderAll();
        }
      }).catch(function() {});
    } else if (curHash !== lastSyncHash) {
      lastSyncHash = curHash;
      fetch(url, { method: 'PUT', body: JSON.stringify({ updated: Date.now(), payload: { m: state.matches, s: state.startTime, t: state.teams } }) }).catch(function() {});
    }
  }, 4000);

  setInterval(function() {
    // Les anciennes cartes bleues injectees dans l'onglet Direct sont desactivees.
    // Le seul affichage des terrains est desormais celui de #courtBoards (index.html).
    var legacyBoards = document.getElementById('padelCourtsView');
    if (legacyBoards) { legacyBoards.style.display = 'none'; legacyBoards.innerHTML = ''; }

    var tTab = document.getElementById('tab-teams') || document.getElementById('tab-equipes');
    if (tTab && !document.getElementById('proTeamsTools')) {
      var box = document.createElement('div'); box.id = 'proTeamsTools'; box.className = 'card'; box.style.marginTop = '10px';
      box.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;"><strong style="font-size:0.85rem;">Pointage & Convocations Joueurs</strong><button type="button" class="btn btn-primary btn-sm" onclick="seedTeamsFFT()">⚖️ Répartir têtes de série</button></div><div id="proTeamsList"></div>';
      tTab.appendChild(box);
    }
    var pList = document.getElementById('proTeamsList');
    if (pList && state.teams) {
      pList.innerHTML = state.teams.map(function(t, i) {
        return '<div style="display:flex;gap:6px;align-items:center;padding:6px 0;border-bottom:1px solid var(--border);flex-wrap:wrap;"><button type="button" class="btn btn-sm" style="background:' + (t.arrived ? '#dcfce7' : '#fee2e2') + ';color:' + (t.arrived ? '#15803d' : '#b91c1c') + ';" onclick="state.teams[' + i + '].arrived=!state.teams[' + i + '].arrived;saveState();">' + (t.arrived ? '🟢 Arrivé' : '🔴 Attendu') + '</button><span style="font-weight:800;font-size:0.8rem;flex:1;">' + (t.name || 'Équipe ' + (i + 1)) + '</span><input type="tel" placeholder="06..." value="' + (t.phone || '') + '" style="width:105px;padding:3px 6px;font-size:0.78rem;" onchange="state.teams[' + i + '].phone=this.value;saveState();"><button type="button" class="btn btn-outline btn-sm" onclick="sendConvocation(' + i + ')">💬 Convoc.</button></div>';
      }).join('');
    }

    var extCfg = document.getElementById('extConfigBoxes');
    if (extCfg && !document.getElementById('proBackupBar')) {
      var bDiv = document.createElement('div'); bDiv.id = 'proBackupBar'; bDiv.style.cssText = 'display:flex;gap:6px;margin-top:8px;flex-wrap:wrap;';
      bDiv.innerHTML = '<button type="button" class="btn btn-outline btn-sm" onclick="exportTourneyJSON()">💾 Sauvegarde (.json)</button><button type="button" class="btn btn-outline btn-sm" onclick="exportResultsCSV()">📊 Export FFT (.csv)</button><label style="display:inline-flex;align-items:center;gap:4px;font-size:0.75rem;font-weight:700;"><input type="checkbox" ' + (state.isReceiver ? 'checked' : '') + ' onchange="state.isReceiver=this.checked;saveState();"> Mode Récepteur PC/TV</label>';
      extCfg.appendChild(bDiv);
    }

      var splitPane = document.getElementById('pcSplitRightPane');
    if (!splitPane) {
      var spStyle = document.createElement('style');
      spStyle.id = 'jap-responsive-courts-style';
      spStyle.textContent = `
        #pcSplitRightPane{display:none;}
        #padelCourtsView{display:none!important;}
        /* Grand écran : vraie grille à deux colonnes, après la navigation latérale. */
        @media(min-width:1100px){
          body:not(.tv-mode) .container{
            box-sizing:border-box!important;
            width:auto!important;
            max-width:none!important;
            margin-left:104px!important;
            margin-right:calc(40% + 34px)!important;
            padding-left:28px!important;
            padding-right:22px!important;
          }
          body:not(.tv-mode) header{padding-left:124px!important;}
          #pcSplitRightPane{
            display:block!important;
            position:absolute!important;
            top:112px!important;
            right:18px!important;
            bottom:auto!important;
            width:calc(40% - 18px)!important;
            max-height:none!important;
            height:auto!important;
            overflow:visible!important;
            box-sizing:border-box!important;
            background:transparent!important;
            border:0!important;
            border-radius:0!important;
            padding:0 10px 24px 0!important;
            box-shadow:none!important;
            z-index:2!important;
          }
          #pcSplitRightPane #pcSplitRightTitle{
            position:relative!important;
            padding:10px 12px!important;
            margin:0 0 10px!important;
            border:1px solid #294158!important;
            border-radius:13px!important;
            background:linear-gradient(145deg,#14263a,#0d1b2b)!important;
            color:#9beefa!important;
          }
        }
        @media(max-width:1099px){
          #pcSplitRightPane{display:none!important;}
          body:not(.tv-mode) .container{width:auto!important;margin-left:auto!important;margin-right:auto!important;}
        }
        #pcSplitRightPane .court-board-grid{display:grid!important;grid-template-columns:minmax(0,1fr)!important;gap:12px!important;margin:0!important;}
        #pcSplitRightPane .court-board{min-height:clamp(170px,19vw,245px)!important;aspect-ratio:2.15/1!important;border-radius:14px!important;}
        #pcSplitRightPane .court-board-top{padding:8px 10px!important;}
        #pcSplitRightPane .court-board-clock{font-size:.76rem!important;padding:4px 9px!important;}
        #pcSplitRightPane .court-board-bottom{left:7px!important;right:7px!important;bottom:7px!important;gap:6px!important;}
        #pcSplitRightPane .court-board-match{padding:6px 7px!important;}
        #pcSplitRightPane .court-board-match-label{font-size:.58rem!important;margin-bottom:3px!important;}
        #pcSplitRightPane .court-board-teams{font-size:.69rem!important;}
        #pcSplitRightPane .court-board-sub{font-size:.58rem!important;}
        /* Un seul défilement vertical : celui du document, jamais celui du panneau terrains. */
        html,body{overflow-y:auto!important;}
        #pcSplitRightPane{overflow:visible!important;overscroll-behavior:initial!important;}
      `;
      document.head.appendChild(spStyle);
      splitPane = document.createElement('aside');
      splitPane.id = 'pcSplitRightPane';
      document.body.appendChild(splitPane);
    }

    var courtHost = document.getElementById('courtBoards');
    var desktopSplit = window.innerWidth >= 1100 && !document.body.classList.contains('tv-mode');
    var activeCourtsCount = (state.courts || []).filter(function(c) { return c.active; }).length;

    if (desktopSplit) {
      splitPane.style.display = 'block';
      var splitTitle = document.getElementById('pcSplitRightTitle');
      if (!splitTitle) {
        splitTitle = document.createElement('div');
        splitTitle.id = 'pcSplitRightTitle';
        splitTitle.style.cssText = 'font-weight:900;font-size:.95rem;color:var(--primary);margin:0 0 10px;display:flex;justify-content:space-between;align-items:center;';
        splitTitle.innerHTML = '<span>🎾 Pistes en direct</span><span style="font-size:.7rem;color:#64748b;font-weight:700;">Vue JAP</span>';
        splitPane.appendChild(splitTitle);
      }
      splitTitle.firstElementChild.textContent = '🎾 Pistes en direct (' + activeCourtsCount + ')';
      if (courtHost && courtHost.parentElement !== splitPane) splitPane.appendChild(courtHost);
      if (courtHost) {
        courtHost.style.display = 'grid';
        courtHost.style.gridTemplateColumns = 'minmax(0,1fr)';
        courtHost.style.gap = '10px';
        courtHost.style.margin = '0';
      }
    } else {
      // Fenetre reduite / mobile / mode TV : aucune colonne photo ni ancien panneau bleu.
      if (courtHost) {
        var directTab = document.getElementById('tab-direct');
        var standings = document.getElementById('poolsStandingsBox');
        if (directTab && courtHost.parentElement !== directTab) directTab.insertBefore(courtHost, standings || directTab.firstChild);
        courtHost.style.display = 'none';
      }
      if (splitPane) { splitPane.style.display = 'none'; splitPane.innerHTML = ''; }
    }



  }, 1500);
})();