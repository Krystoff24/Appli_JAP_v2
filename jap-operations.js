/* JAP — outils de pilotage : recherche, historique/annulation et contrôle avant lancement. */
(function(){
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const HISTORY_KEY='jap_action_history_v1';
  let restoring=false;
  const readHistory=()=>{try{return JSON.parse(localStorage.getItem(HISTORY_KEY)||'[]')}catch(_){return[]}};
  const writeHistory=h=>{try{localStorage.setItem(HISTORY_KEY,JSON.stringify(h.slice(-20)))}catch(e){console.warn('[JAP] Historique indisponible',e)}};

  function injectUI(){
    if(!$('japOperationsStyle')){
      const st=document.createElement('style'); st.id='japOperationsStyle'; st.textContent=`
      .jap-quick-tools{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}.jap-tool-btn{border:1px solid #cbd5e1;background:#fff;color:#24364b;border-radius:11px;padding:10px 13px;font-weight:700;font-size:.84rem;cursor:pointer}.jap-tool-btn.primary{background:#243f5b;color:white;border-color:#243f5b}.jap-tool-btn:focus-visible,.jap-search-input:focus-visible{outline:3px solid #7dd3fc;outline-offset:2px}
      .jap-modal-backdrop{position:fixed;inset:0;background:#0f172a99;z-index:10020;display:none;align-items:flex-start;justify-content:center;padding: min(8vh,48px) 14px 20px;overflow:auto}.jap-modal-backdrop.open{display:flex}.jap-modal-card{background:#fff;color:#17283b;border-radius:18px;width:min(680px,100%);max-height:84vh;overflow:auto;box-shadow:0 20px 70px #0004;padding:18px}.jap-modal-head{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:12px}.jap-modal-head h2{font-size:1.15rem;margin:0}.jap-modal-close{border:0;background:#edf2f7;border-radius:9px;padding:8px 11px;font-size:1rem}.jap-search-input{width:100%;border:1px solid #bdc9d6;border-radius:12px;padding:13px;font-size:1rem}.jap-search-results{display:grid;gap:7px;margin-top:12px}.jap-search-result{display:flex;flex-direction:column;text-align:left;width:100%;border:1px solid #e2e8f0;background:#f8fafc;border-radius:11px;padding:11px;color:#17283b}.jap-search-result strong{font-size:.92rem}.jap-search-result small{color:#64748b;margin-top:3px}.jap-history-row{display:flex;justify-content:space-between;gap:10px;padding:10px 0;border-bottom:1px solid #e2e8f0;font-size:.86rem}.jap-check{padding:9px 11px;border-radius:10px;margin:6px 0;background:#f8fafc}.jap-check.ok{border-left:4px solid #16a34a}.jap-check.warn{border-left:4px solid #d97706}.jap-check strong{display:block}.jap-modal-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}
      @media(max-width:600px){.jap-modal-card{padding:14px}.jap-quick-tools .jap-tool-btn{flex:1 1 42%}}
      `; document.head.appendChild(st);
    }
    if(!$('japQuickTools') && $('japDashboard')){
      const bar=document.createElement('div');bar.id='japQuickTools';bar.className='jap-quick-tools';
      bar.innerHTML='<button class="jap-tool-btn primary" type="button" id="japSearchOpen">⌕ Rechercher</button><button class="jap-tool-btn" type="button" id="japHistoryOpen">↶ Historique / Annuler</button><button class="jap-tool-btn" type="button" id="japPreflightOpen">✓ Vérifier le tournoi</button>';
      $('japDashboard').appendChild(bar);
    }
    if(!$('japSearchModal')) document.body.insertAdjacentHTML('beforeend',`<div class="jap-modal-backdrop" id="japSearchModal"><section class="jap-modal-card" role="dialog" aria-modal="true" aria-labelledby="japSearchTitle"><div class="jap-modal-head"><h2 id="japSearchTitle">Recherche dans le tournoi</h2><button class="jap-modal-close" data-close="japSearchModal">Fermer ✕</button></div><input id="japSearchInput" class="jap-search-input" type="search" placeholder="Équipe, joueur, match…" autocomplete="off"><div id="japSearchResults" class="jap-search-results"><p>Saisis au moins 2 caractères.</p></div></section></div>`);
    if(!$('japHistoryModal')) document.body.insertAdjacentHTML('beforeend',`<div class="jap-modal-backdrop" id="japHistoryModal"><section class="jap-modal-card" role="dialog" aria-modal="true"><div class="jap-modal-head"><h2>Historique des actions</h2><button class="jap-modal-close" data-close="japHistoryModal">Fermer ✕</button></div><p style="color:#64748b;font-size:.85rem">JAP conserve jusqu'à 20 états précédents sur cet appareil. L'annulation restaure le dernier état enregistré.</p><div id="japHistoryList"></div><div class="jap-modal-actions"><button class="jap-tool-btn primary" id="japUndoBtn">↶ Annuler la dernière modification</button></div></section></div>`);
    if(!$('japPreflightModal')) document.body.insertAdjacentHTML('beforeend',`<div class="jap-modal-backdrop" id="japPreflightModal"><section class="jap-modal-card" role="dialog" aria-modal="true"><div class="jap-modal-head"><h2>Contrôle avant lancement</h2><button class="jap-modal-close" data-close="japPreflightModal">Fermer ✕</button></div><p style="color:#64748b;font-size:.85rem">Cette vérification signale les points à contrôler ; elle ne modifie pas automatiquement le tournoi.</p><div id="japPreflightResults"></div><div class="jap-modal-actions"><button class="jap-tool-btn" id="japPreflightRefresh">Relancer le contrôle</button></div></section></div>`);
  }
  function open(id){$(id)?.classList.add('open')}
  function close(id){$(id)?.classList.remove('open')}
  function allTeams(){return (state.teams||[]).slice(0,Number(state.size)||0)}
  function search(q){
    const query=q.trim().toLocaleLowerCase('fr'); if(query.length<2){$('japSearchResults').innerHTML='<p>Saisis au moins 2 caractères.</p>';return}
    const out=[]; const teams=allTeams();
    teams.forEach((t,i)=>{
      const name=typeof getTeamName==='function'?getTeamName(t):`${t.p1?.name||''} / ${t.p2?.name||''}`;
      const hay=[name,t.p1?.name,t.p2?.name,t.id].join(' ').toLocaleLowerCase('fr');
      if(hay.includes(query)) out.push({title:`Paire ${i+1} · ${name}`,sub:`Équipe · Poids ${typeof getTeamWeight==='function'?getTeamWeight(t):'—'}`,tab:'teams'});
    });
    let nodes=[];try{nodes=typeof finalizeSchedule==='function'?(finalizeSchedule().nodes||[]):[]}catch(_){ }
    nodes.forEach(n=>{
      const m=state.matches?.[n.id]; if(!m)return;
      const a=typeof getLabelForCode==='function'?getLabelForCode(m.srcA):m.srcA; const b=typeof getLabelForCode==='function'?getLabelForCode(m.srcB):m.srcB;
      const hay=[n.id,a,b,m.courtName,m.winner].join(' ').toLocaleLowerCase('fr');
      if(hay.includes(query)) out.push({title:`${a} vs ${b}`,sub:`Match ${n.id} · ${m.courtName||'Terrain non attribué'} · ${m.winner?'Terminé':m.start?'En cours':'À jouer'}`,tab:'direct'});
    });
    $('japSearchResults').innerHTML=out.length?out.slice(0,30).map((r,i)=>`<button class="jap-search-result" data-result="${i}"><strong>${esc(r.title)}</strong><small>${esc(r.sub)}</small></button>`).join(''):'<p>Aucun résultat correspondant.</p>';
    $('japSearchResults')._items=out;
  }
  function renderHistory(){
    const h=readHistory();
    $('japHistoryList').innerHTML=h.length?h.slice().reverse().map((x,i)=>`<div class="jap-history-row"><span><strong>${esc(x.label||'Modification')}</strong><br><small>${esc(new Date(x.at).toLocaleString('fr-FR'))}</small></span><span>${i===0?'Dernière action':'État précédent'}</span></div>`).join(''):'<p>Aucune modification enregistrée pour le moment.</p>';
    $('japUndoBtn').disabled=!h.length; $('japUndoBtn').style.opacity=h.length?'1':'.45';
  }
  function undo(){
    const h=readHistory(); if(!h.length){alert('Aucune action à annuler.');return}
    if(!confirm('Annuler la dernière modification et restaurer l’état précédent ?'))return;
    const item=h.pop(); restoring=true;
    try{state=JSON.parse(item.before); localStorage.setItem('jap_padel_v8',JSON.stringify(state));writeHistory(h); if(typeof renderAll==='function')renderAll(); close('japHistoryModal');}
    catch(e){alert('La restauration a échoué : '+e.message)}finally{restoring=false}
  }
  function preflight(){
    const teams=allTeams(), activeCourts=(state.courts||[]).filter(c=>c.active), names=teams.flatMap(t=>[t.p1?.name,t.p2?.name]).filter(Boolean), isPlaceholder=n=>!n||/^J\d+[AB]$/i.test(String(n).trim())||/^Remp\d+[AB]$/i.test(String(n).trim()), missing=teams.filter(t=>isPlaceholder(t.p1?.name)||isPlaceholder(t.p2?.name)), duplicate=names.filter((n,i)=>!isPlaceholder(n)&&names.findIndex(x=>x.toLocaleLowerCase('fr')===n.toLocaleLowerCase('fr'))!==i);
    const nodes=(()=>{try{return typeof finalizeSchedule==='function'?(finalizeSchedule().nodes||[]):[]}catch(_){return[]}})();
    const matches=nodes.map(n=>state.matches?.[n.id]).filter(Boolean); const noFormat=matches.filter(m=>!m.format||!state.formats?.[m.format]);
    const checks=[
      {ok:teams.length===Number(state.size),title:`Équipes engagées : ${teams.length}/${state.size}`,detail:teams.length===Number(state.size)?'Le nombre d’équipes correspond au format sélectionné.':'Vérifie la configuration du nombre d’équipes.'},
      {ok:missing.length===0,title:`Composition des paires : ${missing.length?missing.length+' incomplète(s)':'complète'}`,detail:missing.length?`Paires à compléter : ${missing.map(t=>t.id).join(', ')}`:'Chaque équipe possède deux joueurs renseignés.'},
      {ok:duplicate.length===0,title:`Noms de joueurs : ${duplicate.length?'doublon(s) détecté(s)':'aucun doublon détecté'}`,detail:duplicate.length?`À vérifier : ${[...new Set(duplicate)].join(', ')}`:'Aucun nom de joueur répété.'},
      {ok:activeCourts.length>0,title:`Terrains actifs : ${activeCourts.length}`,detail:activeCourts.length?activeCourts.map(c=>c.name).join(' · '):'Active au moins un terrain dans la configuration.'},
      {ok:noFormat.length===0,title:`Formats de match : ${noFormat.length?'anomalie(s)':'cohérents'}`,detail:noFormat.length?'Certains matchs utilisent un format absent de la configuration.':'Les formats des matchs générés sont reconnus.'},
      {ok:!!state.startTime,title:`Heure de début : ${state.startTime||'non définie'}`,detail:state.startTime?'Une heure de départ est renseignée.':'Renseigne l’heure de début du tournoi.'}
    ];
    $('japPreflightResults').innerHTML=checks.map(c=>`<div class="jap-check ${c.ok?'ok':'warn'}"><strong>${c.ok?'✓':'⚠'} ${esc(c.title)}</strong><span>${esc(c.detail)}</span></div>`).join('')+`<p style="font-size:.8rem;color:#64748b;margin-top:12px">${checks.every(c=>c.ok)?'Aucune anomalie détectée dans ces contrôles de base. Pense à vérifier les horaires, les inscriptions et les règles sportives.':'Corrige les points signalés avant le lancement. Ce contrôle ne remplace pas une vérification humaine.'}</p>`;
  }
  function bind(){
    $('japSearchOpen')?.addEventListener('click',()=>{open('japSearchModal');$('japSearchInput').value='';search('');$('japSearchInput').focus()});
    $('japHistoryOpen')?.addEventListener('click',()=>{renderHistory();open('japHistoryModal')});
    $('japPreflightOpen')?.addEventListener('click',()=>{preflight();open('japPreflightModal')});
    $('japSearchInput')?.addEventListener('input',e=>search(e.target.value));
    $('japSearchResults')?.addEventListener('click',e=>{const b=e.target.closest('[data-result]');if(!b)return;const r=$('japSearchResults')._items?.[Number(b.dataset.result)];if(!r)return;close('japSearchModal');const nav=[...document.querySelectorAll('nav.bottom-nav button')].find(x=>(x.getAttribute('onclick')||'').includes(`'${r.tab}'`));if(typeof switchTab==='function')switchTab(r.tab,nav)});
    $('japUndoBtn')?.addEventListener('click',undo); $('japPreflightRefresh')?.addEventListener('click',preflight);
    document.addEventListener('click',e=>{const b=e.target.closest('[data-close]');if(b)close(b.dataset.close);if(e.target.classList.contains('jap-modal-backdrop'))close(e.target.id)});
    document.addEventListener('keydown',e=>{if(e.key==='Escape')document.querySelectorAll('.jap-modal-backdrop.open').forEach(x=>close(x.id))});
  }
  function wrapSave(){
    if(typeof window.saveState!=='function'||window.saveState.__japHistoryWrapped)return;
    const original=window.saveState;
    const wrapped=function(){
      let before='';try{before=localStorage.getItem('jap_padel_v8')||''}catch(_){}
      const result=original.apply(this,arguments);
      if(!restoring&&before){try{const after=localStorage.getItem('jap_padel_v8')||'';if(after!==before){const h=readHistory();h.push({at:new Date().toISOString(),label:'Modification du tournoi',before});writeHistory(h)}}catch(e){console.warn('[JAP] Impossible d’enregistrer l’historique',e)}}
      return result;
    };
    wrapped.__japHistoryWrapped=true;window.saveState=wrapped;
  }
  injectUI();bind();wrapSave();
  // Réattache les commandes si le panneau d'accueil est reconstruit par un rendu ultérieur.
  const observer=new MutationObserver(()=>{if(!$('japQuickTools')){injectUI();bind()}}); if($('japDashboard'))observer.observe($('japDashboard'),{childList:true,subtree:false});
  window.japRunPreflight=preflight;
})();
