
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
  }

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
