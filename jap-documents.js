/* JAP — Générateur de documents imprimables A3/A4
   Les documents sont produits à partir de la structure et des données du tournoi courant. */
(function(){
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const safeName = s => String(s || 'tournoi').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9_-]+/gi,'_').replace(/^_+|_+$/g,'');
  function teamName(code){
    const t = typeof resolveSeedToTeam === 'function' ? resolveSeedToTeam(code) : null;
    if(t) return getTeamName(t);
    if(!code) return 'À déterminer';
    if(code.startsWith('W:')) return 'Vainqueur ' + code.slice(2);
    if(code.startsWith('L:')) return 'Perdant ' + code.slice(2);
    if(code.startsWith('P:')) { const p=code.split(':'); return `${p[2]}e ${p[1]}`; }
    return code;
  }
  function matchScore(m){
    if(!m) return '';
    if(m.wo && m.wo !== 'NONE') return 'WO';
    return [m.scoreA,m.scoreB].filter(Boolean).join(' – ');
  }
  function dateLabel(){
    if(!state.date) return 'Date à préciser';
    const d=new Date(state.date+'T12:00:00');
    return isNaN(d) ? state.date : d.toLocaleDateString('fr-FR',{weekday:'long',day:'2-digit',month:'long',year:'numeric'});
  }
  function shell(title, subtitle, content, page){
    return `<section class="sheet ${page}"><header class="doc-head"><div class="doc-brand">JAP <span>PADEL TOURNAMENT</span></div><div class="doc-kicker">${esc(state.cat||'Tournoi')} · ${esc(state.genre||'')}</div><h1>${esc(title)}</h1><p>${esc(state.name||'Tournoi Padel')} · ${esc(dateLabel())}${subtitle?' · '+esc(subtitle):''}</p></header>${content}<footer class="doc-foot">Document généré par JAP · Christophe Coustillas</footer></section>`;
  }
  function teamList(){
    const teams=getSortedTeams().slice(0,Number(state.size)||0);
    return `<table><thead><tr><th>N°</th><th>Équipe</th><th>Joueur 1</th><th>Joueur 2</th><th>Poids de paire</th><th>Tête de série</th></tr></thead><tbody>${teams.map((t,i)=>`<tr><td>${i+1}</td><td><b>${esc(getTeamName(t))}</b></td><td>${esc(t.p1.name)}</td><td>${esc(t.p2.name)}</td><td class="num">${Number(getTeamWeight(t))}</td><td>${i+1}</td></tr>`).join('')}</tbody></table>`;
  }
  function poolSheets(struct){
    return struct.pools.map(p=>{
      const teams=p.members.map(code=>teamName(code));
      const games=struct.nodes.filter(n=>n.poolId===p.id);
      const rows=games.map((n,i)=>{const m=state.matches[n.id]||{};return `<tr><td>${i+1}</td><td>${esc(teamName(n.srcA))}</td><td class="score">${esc(matchScore(m))}</td><td>${esc(teamName(n.srcB))}</td><td></td></tr>`;}).join('');
      const rankRows=teams.map((n,i)=>`<tr><td>${i+1}</td><td>${esc(n)}</td><td></td><td></td><td></td></tr>`).join('');
      return shell(p.name,'Feuille de poule',`<div class="pool-meta"><span>${teams.length} équipes</span><span>Inscrire les scores puis établir le classement</span></div><div class="doc-columns"><div><h2>Rencontres</h2><table><thead><tr><th>#</th><th>Équipe A</th><th>Score</th><th>Équipe B</th><th>Terrain</th></tr></thead><tbody>${rows}</tbody></table></div><div><h2>Classement</h2><table><thead><tr><th>Rang</th><th>Équipe</th><th>Pts</th><th>Diff. sets</th><th>Diff. jeux</th></tr></thead><tbody>${rankRows}</tbody></table></div></div>`, 'a3land');
    }).join('');
  }
  function bracketSheet(struct){
    const knockout=struct.nodes.filter(n=>!n.poolId);
    const phase=n=>{const t=String(n.tour||'').toLowerCase();if(t.includes('quart'))return 'Quarts de finale';if(t.includes('demi'))return 'Demi-finales';if(t.includes('grande finale'))return 'Finale';if(t.includes('petite finale'))return 'Petite finale';if(t.includes('places'))return 'Matchs de classement';if(t.includes('tour 1'))return 'Tour initial';return t.split('(')[0].trim()||'Rencontres';};
    const rounds=[...new Set(knockout.map(phase))];
    const cards=rounds.map(r=>`<div class="bracket-round"><h2>${esc(r)}</h2>${knockout.filter(n=>phase(n)===r).map(n=>{const m=state.matches[n.id]||{};return `<article class="bracket-card"><div class="bracket-id">${esc(n.id)} · ${esc(n.tour)}</div><div class="bracket-team">${esc(teamName(n.srcA))}<b>${esc(m.scoreA||'')}</b></div><div class="bracket-team">${esc(teamName(n.srcB))}<b>${esc(m.scoreB||'')}</b></div>${n.rankW?`<small>Places ${n.rankW} / ${n.rankL}</small>`:''}</article>`;}).join('')}</div>`).join('');
    return shell('Tableau des rencontres','Progression et matchs de classement',`<div class="bracket-board">${cards||'<p>Aucun tableau à élimination directe dans cette configuration.</p>'}</div>`,'a3land');
  }
  function scheduleData(struct, opts){
    const courts=(state.courts||[]).filter(c=>c.active);
    if(!courts.length) courts.push({id:1,name:'Terrain 1',open:state.startTime||'09:00'});
    const free=Object.fromEntries(courts.map(c=>[String(c.id),Math.max(mins(state.startTime||'09:00'),mins(c.open||state.startTime||'09:00'))]));
    const teamFree={}; let pauseDone=false;
    const pauseAt=opts.pause?mins(opts.pauseStart):Infinity, pauseLen=opts.pause?opts.pauseDuration:0;
    const out=[];
    struct.nodes.forEach((n,idx)=>{
      const m=state.matches[n.id]||{}; const fmt=(state.formats||{})[m.format||state.defaultFormat]||{dur:45,rest:15};
      const a=String(n.srcA||''),b=String(n.srcB||'');
      let court=courts.reduce((best,c)=>free[String(c.id)]<free[String(best.id)]?c:best,courts[0]);
      let start=Math.max(free[String(court.id)],teamFree[a]||0,teamFree[b]||0);
      if(opts.pause && !pauseDone && start < pauseAt && start+Number(fmt.dur||45)>pauseAt){start=pauseAt+pauseLen;pauseDone=true;}
      if(opts.pause && !pauseDone && start>=pauseAt){start+=pauseLen;pauseDone=true;}
      const finalEnd=start+Number(fmt.dur||45);
      free[String(court.id)]=finalEnd;
      teamFree[a]=finalEnd+Number(fmt.rest||0); teamFree[b]=finalEnd+Number(fmt.rest||0);
      out.push({n,m,court,start,end:finalEnd,dur:Number(fmt.dur||45),rest:Number(fmt.rest||0)});
    });
    return out.sort((x,y)=>x.start-y.start||String(x.court.name).localeCompare(String(y.court.name)));
  }
  function mins(t){const p=String(t||'09:00').split(':').map(Number);return p[0]*60+p[1];}
  function clock(n){return `${String(Math.floor(n/60)%24).padStart(2,'0')}:${String(n%60).padStart(2,'0')}`;}
  function scheduleSheet(struct,opts){
    const rows=scheduleData(struct,opts).map((x,i)=>`<tr><td>${i+1}</td><td class="num">${clock(x.start)}</td><td class="num">${clock(x.end)}</td><td>${esc(x.court.name)}</td><td>${esc(x.n.tour)}</td><td>${esc(teamName(x.n.srcA))}</td><td>${esc(teamName(x.n.srcB))}</td></tr>`).join('');
    const pause=opts.pause?`<p class="pause-banner">PAUSE DÉJEUNER COLLECTIVE · ${esc(opts.pauseStart)} à ${esc(clock(mins(opts.pauseStart)+opts.pauseDuration))}</p>`:'';
    return shell('Planning théorique des rencontres','Horaires indicatifs · sous réserve du déroulement sportif',`${pause}<table class="schedule"><thead><tr><th>#</th><th>Début</th><th>Fin estimée</th><th>Terrain</th><th>Tour</th><th>Équipe A</th><th>Équipe B</th></tr></thead><tbody>${rows}</tbody></table><p class="doc-note">Planning calculé à partir des durées et temps de repos paramétrés dans JAP. Les horaires restent théoriques et peuvent évoluer selon les résultats, retards et durées réelles.</p>`,'a4port');
  }
  function finalRankingSheet(){
    const results=[];
    const struct=getTournamentStructure(Number(state.size));
    struct.nodes.forEach(n=>{if(n.rankW&&n.rankL){const m=state.matches[n.id];if(m&&m.winner){const win=resolveSeedToTeam(m.winner==='A'?m.srcA:m.srcB),lose=resolveSeedToTeam(m.winner==='A'?m.srcB:m.srcA);if(win)results.push({place:n.rankW,team:win});if(lose)results.push({place:n.rankL,team:lose});}}});
    const seen=new Set(results.map(r=>r.place));
    struct.pools.forEach(p=>{const ms=struct.nodes.filter(n=>n.poolId===p.id).map(n=>state.matches[n.id]);if(ms.length&&ms.every(m=>m&&(m.winner||m.wo!=='NONE'))){const rk=computePoolRanking(p.id,p.members,ms);rk.forEach((r,i)=>{let place=null;if(p.id==='PA'&&Number(state.size)===5)place=i+1;else if(p.id.startsWith('PF'))place=(Number(p.id.replace(/\D/g,''))-1)*3+i+1;if(place&&!seen.has(place)){const t=resolveSeedToTeam(r.code);if(t)results.push({place,team:t});}});}});
    results.sort((a,b)=>a.place-b.place);
    const cat=state.baremes?.[state.cat]||{}; const bar=Number(state.size)<=7?(cat.t4_7||[]):Number(state.size)<=15?(cat.t8_15||[]):(cat.t16||[]);
    const rows=Array.from({length:Number(state.size)},(_,i)=>{const r=results.find(x=>x.place===i+1);return `<tr><td class="num"><b>${i+1}</b></td><td>${r?esc(getTeamName(r.team)):'À compléter'}</td><td>${r?esc(getTeamWeight(r.team)):''}</td><td class="num">${bar[i]??''}</td></tr>`;}).join('');
    return shell('Classement final','À compléter après validation des résultats',`<table><thead><tr><th>Position</th><th>Équipe</th><th>Poids de paire</th><th>Points</th></tr></thead><tbody>${rows}</tbody></table><p class="doc-note">Les positions non déterminées restent indiquées « À compléter ». Les points utilisent le barème configuré dans JAP pour la catégorie sélectionnée.</p>`,'a4port');
  }
  function openSettings(){
    let modal=$('japDocModal'); if(modal){modal.remove();}
    modal=document.createElement('div');modal.id='japDocModal';modal.className='modal-backdrop open';
    modal.innerHTML=`<div class="modal" style="max-width:560px;width:calc(100% - 24px);padding:20px"><div style="display:flex;justify-content:space-between;align-items:center"><h3 style="margin:0">📄 Dossier imprimable JAP</h3><button class="btn btn-outline btn-sm" id="japDocClose">Fermer</button></div><p style="font-size:.84rem;color:#60758a">Génération des feuilles adaptées au format de tournoi actuel.</p><label style="display:flex;gap:8px;align-items:center;margin:12px 0"><input type="checkbox" id="japDocPause" style="width:auto" checked> Intégrer une pause déjeuner collective</label><div class="grid-2"><div><label>Début de pause</label><input type="time" id="japDocPauseStart" value="12:30"></div><div><label>Durée de pause</label><select id="japDocPauseDuration"><option value="45">45 minutes</option><option value="60" selected>1 heure</option><option value="75">1 h 15</option><option value="90">1 h 30</option><option value="120">2 heures</option></select></div></div><p class="doc-note">Les horaires sont théoriques. Vérifie le planning avant impression, notamment lorsque les rencontres dépendent de qualifications non encore connues.</p><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:16px"><button class="btn btn-outline" id="japDocSchedule">A4 · Planning</button><button class="btn btn-outline" id="japDocTeams">A4 · Équipes & poids</button><button class="btn btn-outline" id="japDocPools">A3 · Poules</button><button class="btn btn-outline" id="japDocBracket">A3 · Tableau</button><button class="btn btn-outline" id="japDocRanking">A4 · Classement final</button><button class="btn btn-primary" id="japDocAll">Générer le dossier complet</button></div></div>`;
    document.body.appendChild(modal);
    $('japDocClose').onclick=()=>modal.remove();
    const opts=()=>({pause:$('japDocPause').checked,pauseStart:$('japDocPauseStart').value||'12:30',pauseDuration:Number($('japDocPauseDuration').value)||60});
    $('japDocSchedule').onclick=()=>print([scheduleSheet(getTournamentStructure(Number(state.size)),opts())]);
    $('japDocTeams').onclick=()=>print([shell('Équipes engagées','Poids et têtes de série',teamList(),'a4port')]);
    $('japDocPools').onclick=()=>{const st=getTournamentStructure(Number(state.size));if(!st.pools.length){alert('Ce format ne comporte pas de poules.');return;}print([poolSheets(st)]);};
    $('japDocBracket').onclick=()=>print([bracketSheet(getTournamentStructure(Number(state.size)))]);
    $('japDocRanking').onclick=()=>print([finalRankingSheet()]);
    $('japDocAll').onclick=()=>{const st=getTournamentStructure(Number(state.size));const docs=[scheduleSheet(st,opts()),shell('Équipes engagées','Poids et têtes de série',teamList(),'a4port')];if(st.pools.length)docs.push(poolSheets(st));if(st.nodes.some(n=>!n.poolId))docs.push(bracketSheet(st));docs.push(finalRankingSheet());print(docs);};
  }
  function print(docs){
    const w=window.open('','_blank'); if(!w){alert('Autorise les fenêtres pop-up pour imprimer les documents JAP.');return;}
    w.document.open();w.document.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Dossier JAP · ${esc(state.name)}</title><style>
      *{box-sizing:border-box}body{margin:0;font-family:Arial,Helvetica,sans-serif;color:#243447;background:#fff}.sheet{padding:12mm;position:relative;page-break-after:always;break-after:page}.sheet:last-child{page-break-after:auto;break-after:auto}.a3land{page:a3land}.a4port{page:a4port}@page a3land{size:A3 landscape;margin:10mm}@page a4port{size:A4 portrait;margin:12mm}
      .doc-head{border-bottom:3px solid #426783;padding-bottom:8mm;margin-bottom:8mm}.doc-brand{font-size:20pt;font-weight:900;letter-spacing:.08em;color:#294a63}.doc-brand span{font-size:8pt;letter-spacing:.2em;color:#7a91a4;margin-left:8px}.doc-kicker{float:right;color:#5d7b91;font-size:9pt;font-weight:bold;text-transform:uppercase;letter-spacing:.1em}.doc-head h1{font-size:25pt;margin:7mm 0 2mm;color:#294a63}.doc-head p{margin:0;color:#6b7f90;font-size:10pt}.doc-foot{position:absolute;bottom:5mm;left:12mm;right:12mm;border-top:1px solid #d9e2e9;padding-top:3mm;color:#8193a2;font-size:8pt;text-align:right}
      h2{font-size:14pt;color:#426783;margin:0 0 4mm}table{width:100%;border-collapse:collapse;font-size:9pt;margin-bottom:6mm}th{background:#eaf0f5;color:#36566f;text-align:left;font-size:8pt;text-transform:uppercase;letter-spacing:.04em}th,td{border:1px solid #cbd7e0;padding:7px 8px;vertical-align:middle}tbody tr:nth-child(even){background:#f8fafc}.num{text-align:center;font-weight:bold}.score{text-align:center;font-weight:bold;min-width:24mm}.doc-columns{display:grid;grid-template-columns:1.35fr 1fr;gap:12mm}.pool-meta{display:flex;justify-content:space-between;color:#60788c;font-size:10pt;margin-bottom:8mm}.bracket-board{display:flex;gap:7mm;align-items:flex-start;overflow:hidden}.bracket-round{flex:1;min-width:0}.bracket-round h2{font-size:11pt;border-bottom:2px solid #9db1c1;padding-bottom:3mm}.bracket-card{border:1px solid #b9c9d6;border-left:4px solid #426783;border-radius:4px;padding:3mm;margin-bottom:5mm;break-inside:avoid}.bracket-id{font-size:7pt;text-transform:uppercase;color:#71889a;font-weight:bold;margin-bottom:2mm}.bracket-team{display:flex;justify-content:space-between;gap:3mm;font-size:8pt;padding:2mm 0;border-bottom:1px solid #e4ebf0}.bracket-team:last-of-type{border:0}.bracket-card small{display:block;color:#58738a;margin-top:2mm}.pause-banner{background:#edf4f8;border:1px solid #c8d8e3;border-left:4px solid #426783;padding:3mm 4mm;font-weight:bold;color:#36566f}.doc-note{font-size:8pt;color:#708395;line-height:1.45;margin-top:6mm}.schedule{font-size:7.5pt}.schedule th,.schedule td{padding:5px 6px}.schedule td:nth-child(6),.schedule td:nth-child(7){width:23%}
      @media screen{body{background:#e7edf2}.sheet{background:white;margin:10mm auto;box-shadow:0 5px 24px #aab8c4;max-width:420mm;min-height:290mm}}
    </style></head><body>${docs.join('')}<script>window.onload=()=>setTimeout(()=>window.print(),500);<\/script></body></html>`);w.document.close();
  }
  function install(){
    const cards=[...document.querySelectorAll('#tab-accueil .card')];
    const target=cards.find(c=>c.textContent.includes('Terrains & Documents Officiels PDF'));
    if(target&&!$('japDocLaunch')){const b=document.createElement('button');b.id='japDocLaunch';b.className='btn btn-primary';b.style.width='100%';b.style.marginTop='9px';b.textContent='📚 Dossier imprimable A3 / A4';b.onclick=openSettings;target.appendChild(b);}
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install);else install();
  setInterval(install,1500);
  window.openJAPDocuments=openSettings;
})();
