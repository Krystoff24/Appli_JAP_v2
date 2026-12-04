
/* JAP — améliorations transversales. Les fonctions métier d'origine restent la référence. */
(function(){
  'use strict';
  const $ = id => document.getElementById(id);
  const safe = fn => { try { fn(); } catch(err) { console.warn('[JAP]', err); } };

  window.japGoDirect = function(){
    const btn = Array.from(document.querySelectorAll('nav.bottom-nav button')).find(b => (b.getAttribute('onclick')||'').includes("'direct'"));
    if (typeof window.switchTab === 'function') window.switchTab('direct', btn || null);
    window.scrollTo({top:0,behavior:'smooth'});
  };

  function updateDashboard(){
    if (typeof state === 'undefined') return;
    const activeTeams = Number(state.size)||0;
    let nodes=[], matches=[];
    try {
      const structure = typeof finalizeSchedule === 'function' ? finalizeSchedule() : null;
      nodes = structure && structure.nodes ? structure.nodes : [];
      matches = nodes.map(n => state.matches && state.matches[n.id]).filter(Boolean);
    } catch(e) { matches = Object.values(state.matches||{}); }
    const done = matches.filter(m => m.winner || (m.wo && m.wo !== 'NONE')).length;
    const live = matches.filter(m => m.start && !m.winner && (!m.wo || m.wo === 'NONE')).length;
    const courts = (state.courts||[]).filter(c => c.active || c.open === true).length;
    const total = matches.length;
    const pct = total ? Math.round(done/total*100) : 0;
    if ($('japDashName')) $('japDashName').textContent = state.name || 'Votre tournoi';
    if ($('japDashSub')) {
      const date = state.date ? new Date(state.date+'T12:00:00').toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long',year:'numeric'}) : '';
      $('japDashSub').textContent = [state.genre || 'Tournoi de padel', state.cat || '', date].filter(Boolean).join(' · ');
    }
    if ($('japKpiTeams')) $('japKpiTeams').textContent = activeTeams;
    if ($('japKpiMatches')) $('japKpiMatches').textContent = total;
    if ($('japKpiLive')) $('japKpiLive').textContent = live;
    if ($('japKpiCourts')) $('japKpiCourts').textContent = courts;
    if ($('japProgressBar')) $('japProgressBar').style.width = pct+'%';
    if ($('japProgressText')) $('japProgressText').textContent = total ? `Progression du tournoi : ${done}/${total} rencontres terminées · ${pct}%` : 'Les rencontres apparaîtront après la configuration du tournoi.';
    safe(updateOpsPanel);
  }



  // Assistant opérationnel : vue des matchs restants et estimation de la prochaine
  // rencontre d'une équipe. Les horaires proviennent du moteur de planification JAP.
  function ensureOpsPanel(){
    if ($('japOpsPanel') || !$('japDashboard')) return;
    const panel=document.createElement('section');
    panel.id='japOpsPanel'; panel.className='jap-ops-panel';
    panel.innerHTML=`
      <div class="jap-ops-head"><div><div class="jap-ops-eyebrow">JAP · Assistant de tournoi</div><h3>Le tournoi en un coup d’œil</h3><p>Ce qu’il reste à jouer, les points de vigilance et la prochaine échéance d’une équipe.</p></div><div class="jap-ops-live"><i></i> Actualisé en direct</div></div>
      <div class="jap-ops-stats">
        <div><strong id="japOpsRemaining">—</strong><span>Matchs à terminer</span></div>
        <div><strong id="japOpsLive">—</strong><span>Sur les terrains</span></div>
        <div><strong id="japOpsReady">—</strong><span>Prêts à jouer</span></div>
        <div><strong id="japOpsBlocked">—</strong><span>En attente de qualifiés</span></div>
      </div>
      <div class="jap-ops-bottom">
        <div class="jap-ops-watch"><div class="jap-ops-label">À surveiller</div><div id="japOpsAlerts" class="jap-ops-alerts">Les alertes apparaîtront ici.</div></div>
        <div class="jap-ops-team">
          <label for="japOpsTeamSelect">Une équipe veut savoir quand elle rejoue ?</label>
          <select id="japOpsTeamSelect"><option value="">Choisir une équipe…</option></select>
          <div id="japOpsTeamAnswer" class="jap-ops-answer">Choisis une équipe pour connaître son prochain match et sa fenêtre de repos.</div>
          <div class="jap-ops-place-block">
            <label for="japOpsPlaceSelect">Une équipe veut savoir quelle place elle joue ?</label>
            <select id="japOpsPlaceSelect"><option value="">Choisir une équipe…</option></select>
            <div id="japOpsPlaceAnswer" class="jap-ops-answer">Choisis une équipe pour connaître son prochain match de classement et la place en jeu.</div>
          </div>
        </div>
      </div>`;
    $('japDashboard').insertAdjacentElement('afterend',panel);
    $('japOpsTeamSelect').addEventListener('change',()=>updateOpsPanel());
    $('japOpsPlaceSelect').addEventListener('change',()=>updateOpsPanel());
  }
  const escHtml = value => String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function updateOpsPanel(){
    if (typeof state==='undefined') return;
    ensureOpsPanel(); if (!$('japOpsPanel')) return;
    let structure; try { structure=typeof finalizeSchedule==='function'?finalizeSchedule():null; } catch(e){ structure=null; }
    const nodes=structure?.nodes||[];
    const rows=nodes.map(n=>({node:n,match:state.matches?.[n.id]})).filter(x=>x.match);
    const done=x=>!!(x.match.winner||(x.match.wo&&x.match.wo!=='NONE'));
    const live=rows.filter(x=>x.match.start&&!done(x));
    const pending=rows.filter(x=>!done(x));
    const ready=pending.filter(x=>resolveReady(x.match));
    const blocked=pending.filter(x=>!resolveReady(x.match));
    const put=(id,v)=>{if($(id))$(id).textContent=v;};
    put('japOpsRemaining',pending.length); put('japOpsLive',live.length); put('japOpsReady',ready.length); put('japOpsBlocked',blocked.length);
    const now=typeof timeToMin==='function'?timeToMin(nowTimeStr()):0;
    const overdue=live.filter(x=>{const f=state.formats?.[x.match.format]||{dur:45};return now-timeToMin(x.match.start)>Number(f.dur||45)+10;});
    const alerts=[];
    if(overdue.length) alerts.push(`<span class="jap-ops-alert warn">⚠ ${overdue.length} match(s) dépassent la durée prévue</span>`);
    if(blocked.length) alerts.push(`<span class="jap-ops-alert neutral">⏳ ${blocked.length} match(s) attendent leurs qualifiés</span>`);
    if(!overdue.length&&!blocked.length&&pending.length) alerts.push(`<span class="jap-ops-alert good">✓ Aucun blocage détecté</span>`);
    if(!pending.length) alerts.push(`<span class="jap-ops-alert good">🏁 Tous les matchs sont terminés</span>`);
    $('japOpsAlerts').innerHTML=alerts.join(' ')||'Configure le tournoi pour afficher les alertes.';
    const teams=(state.teams||[]).slice(0,Number(state.size)||0);
    const signature=teams.map(t=>t.id+':'+(t.p1?.name||'')+':'+(t.p2?.name||'')).join('|');
    ['japOpsTeamSelect','japOpsPlaceSelect'].forEach(id=>{
      const sel=$(id); if(!sel) return;
      const selected=sel.value;
      if(sel.dataset.signature!==signature){
        sel.innerHTML='<option value="">Choisir une équipe…</option>'+teams.map((t,i)=>`<option value="${escHtml(t.id)}">Paire ${i+1} · ${escHtml(getTeamName(t))}</option>`).join('');
        sel.dataset.signature=signature;
        if(teams.some(t=>t.id===selected)) sel.value=selected;
      }
    });
    const select=$('japOpsTeamSelect');
    const team=teams.find(t=>t.id===select.value);
    if(!team){$('japOpsTeamAnswer').innerHTML='Choisis une équipe pour connaître son prochain match et sa fenêtre de repos.';updatePlaceAnswer(teams, rows, pending);return;}
    const teamRows=pending.filter(x=>{
      const a=resolveSeedToTeam(x.match.srcA),b=resolveSeedToTeam(x.match.srcB);
      return (a&&a.id===team.id)||(b&&b.id===team.id);
    }).sort((a,b)=>(a.match.estStartMin??9999)-(b.match.estStartMin??9999));
    if(!teamRows.length){
      $('japOpsTeamAnswer').innerHTML='<strong>Pas de prochain match identifié.</strong><br>Cette équipe a terminé ses rencontres connues ou attend la suite de son tableau.';return;
    }
    const next=teamRows[0], m=next.match, when=m.estTime||'À déterminer';
    const wait=Math.max(0,(m.estStartMin??now)-now);
    const place=next.node.rankW&&next.node.rankL?`Places ${next.node.rankW} / ${next.node.rankL}`:(next.node.tour||'Prochaine rencontre');
    let pause=wait>=45?'<span class="jap-ops-pause good">🍺 Pause possible — tu as de la marge</span>':wait>=20?'<span class="jap-ops-pause warn">☕ Reste dans les parages</span>':'<span class="jap-ops-pause urgent">🎾 Prépare-toi, le match approche</span>';
    if(wait===0) pause='<span class="jap-ops-pause urgent">🎾 Match à appeler / à lancer</span>';
    const safeCodeLabel = code => {
      const resolved=resolveSeedToTeam(code);
      if(resolved) return `${escHtml(getTeamName(resolved))} <span class="jap-ops-weight">(${escHtml(getTeamWeight(resolved))})</span>`;
      return escHtml(code && code.startsWith('W:')?'Vainqueur '+code.slice(2):code && code.startsWith('L:')?'Perdant '+code.slice(2):code && code.startsWith('P:')?`${code.split(':')[2]}e ${code.split(':')[1]}`:code||'À déterminer');
    };
    $('japOpsTeamAnswer').innerHTML=`<div class="jap-ops-next"><div><small>PROCHAIN MATCH ESTIMÉ</small><strong>${escHtml(when)}</strong></div><div class="jap-ops-court">${escHtml(m.courtName||'Terrain à confirmer')}</div></div><div class="jap-ops-matchinfo">${escHtml(place)} · ${safeCodeLabel(m.srcA)} <b>vs</b> ${safeCodeLabel(m.srcB)}</div><div class="jap-ops-wait">${wait>=60?`Environ ${Math.floor(wait/60)} h ${wait%60} min d’attente`:`Environ ${wait} min d’attente`}</div>${pause}<small class="jap-ops-disclaimer">Estimation indicative : elle évolue avec la durée réelle des matchs et les résultats enregistrés.</small>`;
    updatePlaceAnswer(teams, rows, pending);
  }
  function updatePlaceAnswer(teams, rows, pending){
    const sel=$('japOpsPlaceSelect'), out=$('japOpsPlaceAnswer');
    if(!sel||!out) return;
    const team=teams.find(t=>t.id===sel.value);
    if(!team){out.textContent='Choisis une équipe pour connaître son prochain match de classement et la place en jeu.';return;}
    const relevant=rows.filter(x=>{
      const a=resolveSeedToTeam(x.match.srcA),b=resolveSeedToTeam(x.match.srcB);
      return (a&&a.id===team.id)||(b&&b.id===team.id);
    });
    const upcoming=relevant.filter(x=>!x.match.winner&&(!x.match.wo||x.match.wo==='NONE'))
      .sort((a,b)=>(a.match.estStartMin??9999)-(b.match.estStartMin??9999));
    const rankMatch=upcoming.find(x=>x.node.rankW||x.node.rankL);
    if(rankMatch){
      const n=rankMatch.node;
      const places=n.rankW&&n.rankL?`Places ${n.rankW} et ${n.rankL}`:n.rankW?`Place ${n.rankW} en cas de victoire`:`Place ${n.rankL} en cas de défaite`;
      out.innerHTML=`<strong>${escHtml(places)}</strong><br>${escHtml(n.tour||'Match de classement')} · ${escHtml(rankMatch.match.estTime||'Horaire à déterminer')} · ${escHtml(rankMatch.match.courtName||'Terrain à confirmer')}`;
      return;
    }
    const completed=relevant.filter(x=>x.match.winner||(x.match.wo&&x.match.wo!=='NONE')).sort((a,b)=>(b.match.estStartMin??0)-(a.match.estStartMin??0));
    const last=completed.at(-1);
    if(last&&last.node.rankW&&last.node.rankL){
      const won=last.match.winner==='A'?resolveSeedToTeam(last.match.srcA):last.match.winner==='B'?resolveSeedToTeam(last.match.srcB):null;
      const place=won&&won.id===team.id?last.node.rankW:last.node.rankL;
      out.innerHTML=`<strong>Place ${escHtml(place)}</strong><br>Classement déterminé par ${escHtml(last.node.tour||'le dernier match')}.`;
      return;
    }
    out.textContent='La place finale n’est pas encore déterminée. Le tableau actualisera cette information après les prochains résultats.';
  }
  function resolveReady(match){ return !!(resolveSeedToTeam(match.srcA)&&resolveSeedToTeam(match.srcB)); }


  // Sauvegarde de sécurité locale, en complément du système de sauvegarde JAP existant.
  const backupKey='jap_padel_safety_snapshot_v1';
  try {
    const originalSave = window.saveState;
    if (typeof originalSave === 'function' && !originalSave.__japWrapped) {
      const wrapped = function(){
        const result = originalSave.apply(this, arguments);
        try {
          const raw = localStorage.getItem('jap_padel_v8');
          if (raw) {
            localStorage.setItem(backupKey, raw);
            localStorage.setItem('jap_padel_safety_snapshot_time', new Date().toISOString());
          }
          if ($('japSaveStatus')) $('japSaveStatus').textContent='Sauvegarde locale à jour';
        } catch(e) {
          if ($('japSaveStatus')) $('japSaveStatus').textContent='Stockage local saturé — export conseillé';
        }
        return result;
      };
      wrapped.__japWrapped=true;
      window.saveState=wrapped;
    }
  } catch(e){ console.warn('[JAP] Sauvegarde de sécurité indisponible',e); }

  // En cas d'absence de données principales, proposer une récupération du dernier instantané.
  safe(function(){
    const main=localStorage.getItem('jap_padel_v8');
    const snap=localStorage.getItem(backupKey);
    if (!main && snap && confirm('JAP a retrouvé une sauvegarde locale de sécurité. Souhaites-tu la restaurer ?')) {
      localStorage.setItem('jap_padel_v8',snap);
      location.reload();
    }
  });

  // Mode TV : agrandir l'affichage si le navigateur autorise le plein écran.
  const oldTv = window.toggleTvMode;
  if (typeof oldTv === 'function') {
    window.toggleTvMode=function(){
      const was=document.body.classList.contains('tv-mode');
      oldTv.apply(this,arguments);
      const now=document.body.classList.contains('tv-mode');
      if (now && !was && document.documentElement.requestFullscreen) {
        const p=document.documentElement.requestFullscreen();
        if (p && p.catch) p.catch(()=>{});
      } else if (!now && document.fullscreenElement && document.exitFullscreen) {
        const p=document.exitFullscreen(); if (p && p.catch) p.catch(()=>{});
      }
    };
  }
  document.addEventListener('fullscreenchange',function(){
    if (!document.fullscreenElement && document.body.classList.contains('tv-mode')) {
      // Ne pas quitter le mode TV automatiquement : certains appareils refusent le plein écran.
    }
  });

  // Indicateur d’état local. Seul le module JAP Mobile peut publier un instantané public limité, après configuration explicite.
  safe(updateDashboard);
  document.addEventListener('click',function(e){
    if (e.target.closest('button')) setTimeout(()=>safe(updateDashboard),80);
  });
  document.addEventListener('change',function(e){
    if (e.target.matches('input,select,textarea')) setTimeout(()=>safe(updateDashboard),80);
  });
  setInterval(()=>safe(updateDashboard),5000);
  window.addEventListener('online',()=>{ if($('japSaveStatus')) $('japSaveStatus').textContent='Connexion rétablie · données conservées localement'; });
  window.addEventListener('offline',()=>{ if($('japSaveStatus')) $('japSaveStatus').textContent='Hors connexion · données conservées localement'; });
})();
