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
    return `<section class="sheet ${page} ${/^(Tableau principal|Tableaux de classement|Tableaux de progression)/.test(title)?"":"sport-sheet"}" style="--team-count:${Number(state.size)||6}"><header class="doc-head"><div class="doc-brand">JAP <span>PADEL PRO</span><svg viewBox="0 0 64 80" class="brand-racket" aria-hidden="true"><g transform="rotate(32 32 40)" fill="none" stroke="currentColor" stroke-width="3"><ellipse cx="32" cy="27" rx="22" ry="25"/><path d="M28 52v23h8V52"/>${[16,26,36].flatMap(y=>[22,32,42].map(x=>'<circle cx="'+x+'" cy="'+y+'" r="1.5"/>')).join('')}</g></svg></div><div class="doc-center"><h1>${esc(title)}</h1><p>${esc(subtitle||'Tournoi padel')}</p></div><div class="doc-kicker"><div>${esc(dateLabel())}</div><div>${esc(state.name||'Tournoi Padel')}</div><div>${esc(state.cat||'Tournoi')} · ${esc(state.genre||'')}</div></div></header>${content}<footer class="doc-foot">Document généré par JAP · Christophe Coustillas</footer></section>`;
  }
  function teamSheets(){
    const teams=getSortedTeams().slice(0,Number(state.size)||0), pools=getTournamentStructure(Number(state.size)).pools||[], qr=window.japPublicPrintQR?.()||'';
    const rows=teams.map((t,i)=>{const pool=pools.find(p=>p.members.some(c=>resolveSeedToTeam(c)?.id===t.id));return `<tr><td class="num">${i+1}</td><td class="roster-pair">${esc(t.p1.name)}</td><td class="roster-pair">${esc(t.p2.name)}</td><td class="num">${esc(getTeamWeight(t))}</td>${pools.length?'<td>'+esc(pool?.name||'—')+'</td>':''}</tr>`;}).join('');
    return [shell('Équipes engagées','Poids et têtes de série',`<div class="compact-roster">${qr?'<img class="head-qr" src="'+esc(qr)+'" alt="QR joueurs">':''}<table class="roster-table"><thead><tr><th>TS</th><th>Joueur 1</th><th>Joueur 2</th><th>Poids</th>${pools.length?'<th>Poule</th>':''}</tr></thead><tbody>${rows}</tbody></table></div>`,'a4land')];
  }
    function poolSheets(struct){
    const pools=struct.pools||[];
    if(!pools.length) return '';
    if(pools.length===2&&pools.every(p=>p.members.length===3)){
      const finals=struct.nodes.filter(n=>!n.poolId).sort((a,b)=>a.rankW-b.rankW);
      const format=n=>state.matches[n.id]?.format||n.format||state.defaultFormat||'D2';
      const count=n=>/^[ABC]/.test(format(n))?3:1;
      const marker=n=>{const m=state.matches[n.id]||{};return `<span class="wall-marker">${esc(n.tour||n.id)} <span class="wall-check">${m.start||m.winner||m.end?'✓':''}</span></span>`;};
      const score=(n,side,k)=>{const m=state.matches[n.id]||{};return String(m[side]??'').trim().split(/[\s/,-]+/)[k]||'';};
      const pair=c=>esc(teamName(c)).replace(' / ','<br> / ');
      const cards=finals.map((n,j)=>{const k=count(n),m=state.matches[n.id]||{},label=['Grande finale','Petite finale','Match de classement'][j]||n.tour;
        return `<article class="wall-final wall-f${j}"><h2>${j===0?'🏆 ':''}${esc(label)} ${marker(n)} <small>Places ${esc(n.rankW)}–${esc(n.rankL)}</small></h2><table><thead><tr><th>Équipe qualifiée</th>${Array.from({length:k},(_,x)=>`<th>${k===1?'Score':x===2?(/^A/.test(format(n))?'Set 3':'STB'):'Set '+(x+1)}</th>`).join('')}</tr></thead><tbody>${['A','B'].map(side=>{const c=n['src'+side],t=resolveSeedToTeam(c);return `<tr><td><small>${esc(teamName(c.startsWith('P:')?c:'' )=== 'À déterminer'?'':c.startsWith('P:')?c.split(':')[2]+'e poule '+c.split(':')[1].replace(/^P/,''):'')}</small>${t?pair(c):'<div class="wall-write"></div>'}</td>${Array.from({length:k},(_,x)=>`<td>${esc(m.wo&&m.wo!=='NONE'?(x===0?'WO':''):score(n,'score'+side,x))}</td>`).join('')}</tr>`;}).join('')}</tbody></table><div class="wall-format">Format ${esc(format(n))}</div></article>`;}).join('');
      const panels=pools.map((p,j)=>{const games=struct.nodes.filter(n=>n.poolId===p.id);
        return `<article class="wall-pool wall-p${j}"><h2>${esc(p.name)} <small>${p.members.length} équipes · ${games.length} matchs</small></h2><table><colgroup><col style="width:29%"><col><col><col></colgroup><thead><tr><th>Équipes</th>${p.members.map(c=>`<th>${pair(c)}</th>`).join('')}</tr></thead><tbody>${p.members.map((c,a)=>`<tr><th>${pair(c)}</th>${p.members.map((other,b)=>{if(a===b)return '<td class="wall-na">—</td>';const n=games.find(n=>(n.srcA===c&&n.srcB===other)||(n.srcB===c&&n.srcA===other));if(!n)return '<td></td>';const m=state.matches[n.id]||{},v=m.wo&&m.wo!=='NONE'?'WO':m.scoreA!==undefined&&m.scoreA!==''&&m.scoreB!==undefined&&m.scoreB!==''?[m[n.srcA===c?'scoreA':'scoreB'],m[n.srcA===c?'scoreB':'scoreA']].join(' – '):'';return `<td class="wall-cell">${marker(n)}<div class="wall-score">${v?esc(v):'<span></span> – <span></span>'}</div></td>`;}).join('')}</tr>`).join('')}</tbody></table></article>`;}).join('');
      const qr=window.japPublicPrintQR?.()||'';
      const formats=[...new Set(struct.nodes.map(format))];
      const details=formats.length===1&&formats[0]==='D2'?'<div><b>9 jeux</b><span>1 set</span></div><div><b>Tie-break</b><span>À 8–8</span></div><div><b>Point décisif</b><span>À 40–40</span></div>':formats.map(f=>`<div><b>${esc(f==="D2"?"9 jeux":f==="B2"?"Super tie-break":state.formats[f]?.label||f)}</b><span>${esc(f==='D2'?'9 jeux · TB à 8–8 · point décisif':f==='B2'?'2 sets de 6 jeux · STB à 10 points · point décisif':state.formats[f]?.label||f)}</span></div>`).join('');
      return shell("Tournoi padel","6 équipes – 2 poules de 3",`<div class="wall-board wall-v62"><div class="wall-section">RENCONTRES DE CLASSEMENT</div><div class="wall-finals">${cards}</div><div class="wall-pools">${panels}</div><div class="wall-bottom"><div class="format-strip"><b>FORMATS<br>DES MATCHS</b><div class="format-cards">${details}</div><small>□ Match lancé · Scores dans le sens de la ligne</small></div><div class="wall-qr">${qr?`<img src="${esc(qr)}" alt="QR joueurs">`:'<div class="wall-qr-empty">QR à configurer</div>'}<div><b>SUIVEZ LE TOURNOI</b><small>Résultats, prochains matchs, classement…</small></div></div></div></div>`,"a3land");
    }
    const cols=pools.length>=4?2:pools.length===3?3:Math.max(1,pools.length);
    const roster=`<div class="pool-roster">${pools.map(p=>`<div class="roster-pool"><b>${esc(p.name)}</b><span>${p.members.map((code,i)=>`${i+1}. ${esc(teamName(code))}`).join(' · ')}</span></div>`).join('')}</div>`;
    const panels=pools.map(p=>{
      const teams=p.members.map(code=>teamName(code));
      const games=struct.nodes.filter(n=>n.poolId===p.id);
      const matrixHead=teams.map(t=>`<th>${esc(t)}</th>`).join('');
      const matrixRows=teams.map((team,i)=>`<tr><th>${esc(team)}</th>${teams.map((other,j)=>{
        if(i===j)return '<td class="matrix-na">—</td>';
        if(j<i)return '<td class="matrix-na"></td>';
        const n=games.find(x=>[teamName(x.srcA),teamName(x.srcB)].includes(team)&&[teamName(x.srcA),teamName(x.srcB)].includes(other));
        return `<td class="matrix-match">${n?esc(n.tour||n.id):''}</td>`;
      }).join('')}</tr>`).join('');
      const rankRows=teams.map((t,i)=>`<tr><td>${i+1}</td><td>${esc(t)}</td><td></td><td></td></tr>`).join('');
      const matchRows=games.map(n=>`<tr><td>${esc(n.tour||n.id)}</td><td>${esc(teamName(n.srcA))}</td><td class="score">${esc(matchScore(state.matches[n.id]||{}))}</td><td>${esc(teamName(n.srcB))}</td></tr>`).join('');
      return `<article class="pool-panel"><h2>${esc(p.name)}</h2><div class="pool-panel-grid"><div><h3>Grille des rencontres</h3><table class="pool-matrix"><thead><tr><th></th>${matrixHead}</tr></thead><tbody>${matrixRows}</tbody></table><h3>Matchs de la poule</h3><table class="pool-games"><thead><tr><th>#</th><th>Équipe A</th><th>Score</th><th>Équipe B</th></tr></thead><tbody>${matchRows}</tbody></table></div><div><h3>Classement</h3><table class="pool-rank"><thead><tr><th>Rang</th><th>Équipe</th><th>Pts</th><th>Diff.</th></tr></thead><tbody>${rankRows}</tbody></table></div></div></article>`;
    }).join('');
    return shell('Phase de poules','Répartition, rencontres et classements',`${roster}<div class="pools-grid" style="--pool-cols:${cols}">${panels}</div><p class="doc-note">Inscrire les scores dans les grilles de rencontres, puis reporter les résultats et le classement de chaque poule.</p>`,'a3land');
  }
  function bracketGroup(n){
    const label=String(n.tour||'').toLowerCase();
    if(n.rankW&&n.rankL&&Math.max(n.rankW,n.rankL)<=4) return {key:'main',title:'Tableau principal · places 1 à 4',order:0};
    let range=label.match(/(?:clt|places?)\s*(\d+)\s*[-/]\s*(\d+)/i);
    if(!range&&n.rankW&&n.rankL) range=[null,Math.min(n.rankW,n.rankL),Math.max(n.rankW,n.rankL)];
    if(range){const a=Math.min(Number(range[1]),Number(range[2])),b=Math.max(Number(range[1]),Number(range[2]));return {key:`clt-${a}-${b}`,title:`Tableau de classement · places ${a} à ${b}`,order:a};}
    if(/clt|classement|places/.test(label)) return {key:'clt-autre',title:'Tableau de classement',order:5};
    return {key:'main',title:'Tableau principal · places 1 à 4',order:0};
  }
  function bracketSheet(struct){
    const nodes=struct.nodes.filter(n=>!n.poolId);
    if(!nodes.length) return shell('Tableaux de progression','Aucun tableau à élimination directe dans cette configuration','<p>Ce tournoi utilise un format en poules. Les feuilles de poules et les classements sont disponibles séparément.</p>','a3land');
    const groups=new Map();
    nodes.forEach(n=>{const g=bracketGroup(n);if(!groups.has(g.key))groups.set(g.key,{...g,nodes:[]});groups.get(g.key).nodes.push(n);});
    const ordered=[...groups.values()].sort((a,b)=>a.order-b.order);
    function renderTree(g, compact=false){
      const ids=new Set(g.nodes.map(n=>n.id));
      const parents=n=>[n.srcA,n.srcB].map(code=>{const m=String(code||'').match(/^[WL]:(.+)$/);return m&&ids.has(m[1])?m[1]:null;}).filter(Boolean);
      const depthCache=new Map(),yCache=new Map();let leaf=0;
      function depth(id){if(depthCache.has(id))return depthCache.get(id);const n=g.nodes.find(x=>x.id===id);const d=Math.max(-1,...parents(n).map(depth))+1;depthCache.set(id,d);return d;}
      function y(id){if(yCache.has(id))return yCache.get(id);const kids=g.nodes.filter(n=>parents(n).includes(id));let v;if(!kids.length)v=leaf++*29+17;else v=kids.map(k=>y(k.id)).reduce((a,b)=>a+b,0)/kids.length;yCache.set(id,v);return v;}
      g.nodes.forEach(n=>depth(n.id));
      const maxDepth=Math.max(...g.nodes.map(n=>depth(n.id))),maxY=Math.max(...g.nodes.map(n=>y(n.id)),17);
      const cardW=compact?54:58,cardH=23,gap=compact?12:24,step=cardW+gap,boardW=(maxDepth+1)*step-gap,boardH=maxY+22;
      const pos=new Map(g.nodes.map(n=>[n.id,{x:depth(n.id)*step,y:y(n.id)}]));
      const paths=[];
      g.nodes.forEach(n=>parents(n).forEach(pid=>{const a=pos.get(pid),b=pos.get(n.id),mx=a.x+cardW+(b.x-a.x-cardW)/2;paths.push(`<path d="M ${a.x+cardW} ${a.y} H ${mx} V ${b.y} H ${b.x}"/>`);}));
      const cards=g.nodes.map(n=>{const q=pos.get(n.id),m=state.matches[n.id]||{},a=teamName(n.srcA),b=teamName(n.srcB);return `<article class="bracket-card-tree" style="left:${q.x}mm;top:${q.y-11.5}mm;width:${cardW}mm"><div class="bracket-card-title">${esc(n.tour||n.id)}</div><div class="bracket-team-tree"><span>${esc(a)}</span><b>${esc(m.scoreA||'')}</b></div><div class="bracket-team-tree"><span>${esc(b)}</span><b>${esc(m.scoreB||'')}</b></div></article>`;}).join('');
      const headings=Array.from({length:maxDepth+1},(_,d)=>{const ns=g.nodes.filter(n=>depth(n.id)===d);const label=ns[0]?.tour||`Étape ${d+1}`;return `<div class="bracket-column-label" style="left:${d*step}mm;width:${cardW}mm">${esc(label.replace(/\s*\(.*?\)/,''))}</div>`;}).join('');
      const svg=`<svg class="bracket-lines" width="${boardW}mm" height="${boardH}mm" viewBox="0 0 ${boardW} ${boardH}" aria-hidden="true">${paths.join('')}</svg>`;
      const maxW=compact?178:392,maxH=compact?104:220;
      const scale=Math.min(1,maxW/boardW,maxH/(boardH+13));
      return `<div class="bracket-tree-wrap"><div class="bracket-tree" style="width:${boardW*scale}mm;height:${(boardH+13)*scale}mm"><div style="position:absolute;left:0;top:0;width:${boardW}mm;height:${boardH+13}mm;transform:scale(${scale});transform-origin:top left">${headings}${svg}${cards}</div></div></div>`;
    }
    const main=ordered.filter(g=>g.key==='main');
    const classification=ordered.filter(g=>g.key!=='main');
    const docs=[];
    if(main.length){
      const content=main.map(g=>renderTree(g,false)).join('');
      docs.push(shell('Tableau principal','Progression vers la finale · de gauche à droite',content,'a3land'));
    }
    // Regrouper les petits arbres de classement : quatre tableaux par page au lieu d'une page par match.
    for(let i=0;i<classification.length;i+=4){
      const batch=classification.slice(i,i+4);
      const cards=batch.map(g=>`<article class="classification-card"><h2>${esc(g.title)}</h2>${renderTree(g,true)}</article>`).join('');
      docs.push(shell('Tableaux de classement',`Progression des places · ${i+1} à ${i+batch.length}`,`<div class="classification-grid">${cards}</div><p class="doc-note">Chaque arbre indique les rencontres nécessaires pour déterminer les places concernées. Les équipes et les scores se complètent au fil du tournoi.</p>`,'a3land'));
    }
    return docs.join('');
  }
  function scheduleData(struct, opts){
    const courts=(state.courts||[]).filter(c=>c.active);
    if(!courts.length) courts.push({id:1,name:'Terrain 1',open:state.startTime||'09:00'});
    const free=Object.fromEntries(courts.map(c=>[String(c.id),Math.max(mins(state.startTime||'09:00'),mins(c.open||state.startTime||'09:00'))]));
    const teamFree={},done=new Map(),pending=struct.nodes.slice();
    const pauseAt=opts.pause?mins(opts.pauseStart):Infinity,pauseLen=opts.pause?opts.pauseDuration:0;
    const out=[];
    const deps=n=>[...new Set([n.srcA,n.srcB].flatMap(c=>{const p=String(c||'').split(':');return p[0]==='P'?struct.nodes.filter(x=>x.poolId===p[1]).map(x=>x.id):['W','L'].includes(p[0])?[p[1]]:[];}))];
    while(pending.length){
      const idx=pending.findIndex(n=>deps(n).every(id=>done.has(id)));
      if(idx<0)throw Error('Planning impossible : dépendances non résolues.');
      const n=pending.splice(idx,1)[0],m=state.matches[n.id]||{},fmt=(state.formats||{})[m.format||state.defaultFormat]||{dur:45,rest:15};
      const a=String(n.srcA||''),b=String(n.srcB||''),dur=Number(fmt.dur||45),rest=Number(fmt.rest||0);
      const ready=Math.max(0,...deps(n).map(id=>done.get(id)));
      const startOn=c=>{let t=Math.max(free[String(c.id)],teamFree[a]||0,teamFree[b]||0,ready);if(opts.pause&&t<pauseAt+pauseLen&&t+dur>pauseAt)t=pauseAt+pauseLen;return t;};
      const court=courts.reduce((best,c)=>startOn(c)<startOn(best)?c:best,courts[0]),start=startOn(court),end=start+dur;
      free[String(court.id)]=end;teamFree[a]=end+rest;teamFree[b]=end+rest;done.set(n.id,end+rest);out.push({n,m,court,start,end,dur,rest});
    }
    return out.sort((x,y)=>x.start-y.start||String(x.court.name).localeCompare(String(y.court.name)));
  }
  function mins(t){const p=String(t||'09:00').split(':').map(Number);return p[0]*60+p[1];}
  function clock(n){return `${String(Math.floor(n/60)%24).padStart(2,'0')}:${String(n%60).padStart(2,'0')}`;}
  function scheduleSheet(struct,opts){
    const games=scheduleData(struct,opts),courts=[...new Set(games.map(x=>x.court.name))],times=[...new Set(games.map(x=>x.start))];
    const pauseAt=mins(opts.pauseStart), pauseEnd=pauseAt+opts.pauseDuration;
    const rows=times.map(t=>({t,html:`<tr><td class="num">${clock(t)}</td>${courts.map(c=>{const x=games.find(g=>g.start===t&&g.court.name===c);return x?`<td class="schedule-game"><strong>${esc(x.n.tour)}</strong><span>${esc(teamName(x.n.srcA))}<br>contre<br>${esc(teamName(x.n.srcB))}</span><small>Fin estimée : ${clock(x.end)}</small></td>`:'<td>—</td>';}).join("")}</tr>`}));
    if(opts.pause)rows.push({t:pauseAt,html:`<tr class="lunch-row"><td colspan="${courts.length+1}">Pause déjeuner · ${clock(pauseAt)} – ${clock(pauseEnd)}</td></tr>`});
    rows.sort((a,b)=>a.t-b.t);const pages=[];const perPage=6;for(let i=0;i<rows.length;i+=perPage)pages.push(shell("Planning prévisionnel","Horaires indicatifs · "+(i/perPage+1)+"/"+Math.ceil(rows.length/perPage),`<table class="schedule schedule-courts"><thead><tr><th>Heure</th>${courts.map(c=>`<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${rows.slice(i,i+perPage).map(r=>r.html).join("")}</tbody></table>`,"a4land"));return pages.join("");
  }
  function finalRankingSheet(){
    const bar=getActiveBaremeArray()||[];
    const rows=Array.from({length:Number(state.size)},(_,i)=>`<tr><td class="num"><span class="medal medal-${i}">${i+1}</span></td><td></td><td class="num">${esc(bar[i]??"")}</td></tr>`).join("");
    return shell("Classement final","À compléter après validation des résultats",`<table class="ranking-table"><thead><tr><th>Rang</th><th>Équipe</th><th>Points</th></tr></thead><tbody>${rows}</tbody></table>`,"a4land");
  }
  function openSettings(){
    let modal=$('japDocModal'); if(modal) modal.remove();
    modal=document.createElement('div');modal.id='japDocModal';modal.className='modal-backdrop open';
    modal.innerHTML=`<div class="modal" style="max-width:580px;width:calc(100% - 24px);padding:20px"><div style="display:flex;justify-content:space-between;align-items:center"><h3 style="margin:0">📄 Dossier imprimable JAP</h3><button class="btn btn-outline btn-sm" id="japDocClose">Fermer</button></div><p style="font-size:.84rem;color:#60758a">Documents adaptés au format du tournoi. Les tableaux de progression sont générés en branches, avec les tableaux de classement séparés.</p><div style="margin:12px 0"><label for="japDocStyle">Rendu d'impression</label><select id="japDocStyle" style="width:100%"><option value="color">Couleur · identité JAP</option><option value="gray">Noir et blanc · dégradés de gris</option></select></div><label style="display:flex;gap:8px;align-items:center;margin:12px 0"><input type="checkbox" id="japDocPause" style="width:auto"> Intégrer une pause déjeuner collective</label><div class="grid-2"><div><label>Début de pause</label><input type="time" id="japDocPauseStart" value="12:30"></div><div><label>Durée de pause</label><select id="japDocPauseDuration"><option value="45">45 minutes</option><option value="60" selected>1 heure</option><option value="75">1 h 15</option><option value="90">1 h 30</option><option value="120">2 heures</option></select></div></div><p class="doc-note">A3 paysage pour les tableaux et les poules ; A4 paysage pour les équipes et le classement. Les horaires restent indicatifs.</p><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:16px"><button class="btn btn-outline" id="japDocSchedule">A4 · Planning</button><button class="btn btn-outline" id="japDocTeams">A4 · Équipes & poids</button><button class="btn btn-outline" id="japDocPools">A3 · Poules</button><button class="btn btn-outline" id="japDocBracket">A3 · Tableaux en branches</button><button class="btn btn-outline" id="japDocRanking">A4 · Classement final</button><button class="btn btn-primary" id="japDocAll">Générer le dossier complet</button></div></div>`;
    document.body.appendChild(modal);
    $('japDocClose').onclick=()=>modal.remove();
    const pauseFields=()=>{for(const id of ["japDocPauseStart","japDocPauseDuration"])$(id).disabled=!$("japDocPause").checked;};$("japDocPause").onchange=pauseFields;pauseFields();
    const opts=()=>({pause:$('japDocPause').checked,pauseStart:$('japDocPauseStart').value||'12:30',pauseDuration:Number($('japDocPauseDuration').value)||60});
    const style=()=> $('japDocStyle').value||'color';
    $('japDocSchedule').onclick=()=>print([scheduleSheet(getTournamentStructure(Number(state.size)),opts())],style());
    $('japDocTeams').onclick=()=>print(teamSheets(),style());
    $('japDocPools').onclick=()=>{const st=getTournamentStructure(Number(state.size));if(!st.pools.length){alert('Ce format ne comporte pas de poules.');return;}print([poolSheets(st)],style());};
    $('japDocBracket').onclick=()=>{const st=getTournamentStructure(Number(state.size));print([bracketSheet(st)],style());};
    $('japDocRanking').onclick=()=>print([finalRankingSheet()],style());
    $('japDocAll').onclick=()=>{const st=getTournamentStructure(Number(state.size));const docs=[scheduleSheet(st,opts()),...teamSheets()];if(st.pools.length)docs.push(poolSheets(st));if(st.nodes.some(n=>!n.poolId))docs.push(bracketSheet(st));docs.push(finalRankingSheet());print(docs,style());};
  }
  function print(docs,style){
    const w=window.open('','_blank'); if(!w){alert('Autorise les fenêtres pop-up pour imprimer les documents JAP.');return;}
    const onlyPortrait=docs.every(x=>x.includes('class="sheet a4port'));const onlyA4=docs.every(x=>x.includes('class="sheet a4land'));const onlyA3=docs.every(x=>x.includes('class="sheet a3land'));if(!onlyA4&&!onlyA3&&!onlyPortrait){w.close();alert("Pour respecter les formats papier, imprimez séparément les documents A4 et A3 avec leurs boutons dédiés.");return;}
    const art=new URL(style==="gray"?"jap-theme-mono.png.png":"jap-theme-color.png.png",location.href).href;
    w.document.open();w.document.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Dossier JAP · ${esc(state.name)}</title><style>
      *{box-sizing:border-box} @page{size:${onlyA3?"A3":"A4"} ${onlyPortrait?"portrait":"landscape"};margin:${onlyA3?8:9}mm} @page a3land{size:A3 landscape;margin:8mm} @page a4land{size:A4 landscape;margin:9mm} body{margin:0;font-family:Arial,Helvetica,sans-serif;color:#243447;background:#fff}.sheet{padding:8mm 9mm 13mm;position:relative;min-height:280mm;page-break-after:always;break-after:page}.sheet:last-child{page-break-after:auto;break-after:auto}.a3land{page:a3land}.a4land{page:a4land}.a4port{page:a4port}@page a4port{size:A4 portrait;margin:12mm}
      .doc-head{border-bottom:3px solid #426783;padding-bottom:5mm;margin-bottom:6mm}.doc-brand{font-size:20pt;font-weight:900;letter-spacing:.08em;color:#294a63}.doc-brand span{font-size:8pt;letter-spacing:.2em;color:#7a91a4;margin-left:8px}.doc-kicker{float:right;color:#5d7b91;font-size:9pt;font-weight:bold;text-transform:uppercase;letter-spacing:.1em}.doc-head h1{font-size:23pt;margin:5mm 0 2mm;color:#294a63}.doc-head p{margin:0;color:#6b7f90;font-size:10pt}.doc-foot{position:absolute;bottom:4mm;left:9mm;right:9mm;border-top:1px solid #d9e2e9;padding-top:2mm;color:#8193a2;font-size:8pt;text-align:right}
      .classification-grid{display:grid;grid-template-columns:1fr 1fr;grid-template-rows:repeat(2,minmax(0,1fr));gap:5mm 8mm;align-items:start}.classification-card{border:1px solid #d2dce4;border-top:3px solid #426783;border-radius:2mm;padding:3mm;min-height:0;break-inside:avoid}.classification-card h2{font-size:11pt;margin:0 0 2mm}.roster-table,.ranking-table{table-layout:fixed;margin-bottom:3mm}.roster-table th,.roster-table td,.ranking-table th,.ranking-table td{padding:5px 7px;line-height:1.15}.roster-table tbody tr,.ranking-table tbody tr{break-inside:avoid;page-break-inside:avoid}h2{font-size:14pt;color:#426783;margin:0 0 4mm}table{width:100%;border-collapse:collapse;font-size:9pt;margin-bottom:6mm}th{background:#eaf0f5;color:#36566f;text-align:left;font-size:8pt;text-transform:uppercase;letter-spacing:.04em}th,td{border:1px solid #cbd7e0;padding:9px 10px;vertical-align:middle}tbody tr:nth-child(even){background:#f8fafc}.num{text-align:center;font-weight:bold}.score{text-align:center;font-weight:bold;min-width:24mm}.doc-columns{display:grid;grid-template-columns:1.35fr 1fr;gap:12mm}.pools-grid{display:grid;grid-template-columns:repeat(var(--pool-cols),minmax(0,1fr));gap:5mm;align-items:start}.pool-roster{display:grid;grid-template-columns:repeat(var(--pool-cols),minmax(0,1fr));gap:3mm;margin-bottom:5mm}.roster-pool{border:1px solid #cbd7e0;background:#f7f9fb;padding:3mm;font-size:8pt;display:flex;flex-direction:column;gap:2mm}.pool-panel{border:1px solid #cbd7e0;border-top:3px solid #426783;padding:3mm;break-inside:avoid}.pool-panel h2{font-size:13pt;margin:0 0 3mm;border-bottom:1px solid #d5e0e8;padding-bottom:2mm}.pool-panel h3{font-size:8pt;text-transform:uppercase;letter-spacing:.04em;margin:2mm 0;color:#5d778d}.pool-panel table{font-size:7pt;margin-bottom:3mm}.pool-panel th,.pool-panel td{padding:2mm 1.5mm}.pool-matrix th,.pool-matrix td{text-align:center}.matrix-na{background:#e8edf1}.matrix-match{font-weight:800;color:#315d7a}.pool-games td:nth-child(2),.pool-games td:nth-child(4){font-size:6.5pt}.pool-rank td:nth-child(2){font-size:6.5pt}.pool-meta{display:flex;justify-content:space-between;color:#60788c;font-size:10pt;margin-bottom:8mm}.bracket-tree-wrap{width:100%;overflow:visible}.bracket-tree{position:relative;margin:0 auto 4mm}.bracket-lines{position:absolute;left:0;top:0;overflow:visible}.bracket-lines path{fill:none;stroke:#71899c;stroke-width:.65;stroke-linecap:round;stroke-linejoin:round}.bracket-column-label{position:absolute;top:0;text-align:center;font-size:7pt;font-weight:800;text-transform:uppercase;color:#5d778d;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;border-bottom:1px solid #cbd7e0;padding-bottom:1.5mm}.bracket-card-tree{position:absolute;border:1px solid #aebfcd;border-left:3px solid #426783;border-radius:2mm;background:#fff;padding:1.4mm 2mm;min-height:22mm;z-index:2;break-inside:avoid}.bracket-card-title{font-size:6.5pt;font-weight:800;text-transform:uppercase;color:#48677f;border-bottom:1px solid #dce5eb;padding-bottom:1mm;margin-bottom:1mm;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.bracket-team-tree{display:flex;justify-content:space-between;gap:1mm;font-size:6.5pt;line-height:1.35;min-height:5mm}.bracket-team-tree span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:43mm}.bracket-team-tree b{min-width:5mm;text-align:right}.pause-banner{background:#edf4f8;border:1px solid #c8d8e3;border-left:4px solid #426783;padding:3mm 4mm;font-weight:bold;color:#36566f}.doc-note{font-size:8pt;color:#708395;line-height:1.45;margin-top:5mm}.schedule{font-size:7.5pt}.schedule th,.schedule td{padding:5px 6px}.schedule td:nth-child(6),.schedule td:nth-child(7){width:23%}
      body.print-gray{color:#222}.print-gray .doc-head{border-color:#555}.print-gray .doc-brand,.print-gray .doc-head h1,.print-gray h2{color:#222}.print-gray .doc-brand span,.print-gray .doc-kicker,.print-gray .doc-head p{color:#555}.print-gray th{background:#d9d9d9;color:#222}.print-gray tbody tr:nth-child(even){background:#f0f0f0}.print-gray .bracket-lines path{stroke:#555}.print-gray .bracket-column-label{color:#333;border-color:#999}.print-gray .bracket-card-tree{border-color:#777;border-left-color:#444;background:linear-gradient(90deg,#f1f1f1,#fff)}.print-gray .bracket-card-title{color:#333;border-color:#aaa}.print-gray .pause-banner{background:#eee;border-color:#999;border-left-color:#555;color:#222}
      @media screen{body{background:#e7edf2}.sheet{background:white;margin:10mm auto;box-shadow:0 5px 24px #aab8c4;max-width:420mm;min-height:280mm}}@media print{.sheet{min-height:0;height:281mm;overflow:hidden}.a4land{height:192mm;min-height:192mm}.pool-panel,.classification-card{break-inside:avoid;page-break-inside:avoid}.doc-note{margin-top:3mm}.roster-table,.ranking-table{break-inside:avoid;page-break-inside:avoid}}
      .doc-brand{background:#19364e url("${esc(art)}") center top/100% auto no-repeat;color:transparent;height:20mm;margin-bottom:3mm;print-color-adjust:exact;-webkit-print-color-adjust:exact}.doc-brand span{color:transparent}.print-gray .doc-brand,.print-gray .doc-brand span{color:transparent;background-color:white}.doc-kicker{float:none;text-align:right}.doc-head{padding-bottom:2mm;margin-bottom:3mm}.doc-head h1{margin:2mm 0;font-size:20pt}.pool-large{border-radius:3mm;padding:4mm}.pool-large h2{background:#147d83;color:white;padding:3mm;font-size:19pt;print-color-adjust:exact;-webkit-print-color-adjust:exact}.pool-large.pool-1 h2{background:#b95242}.pool-large h3{font-size:12pt}.pool-large ol{font-size:13pt;line-height:1.6;margin:2mm 0 4mm}.pool-large table{font-size:12pt;table-layout:fixed}.pool-large th{font-size:10pt}.pool-large td{height:13mm;overflow-wrap:anywhere}.pool-large th:nth-child(2){width:35%}.print-gray .pool-large h2{background:#eee;color:#222;border:1px solid #555}.print-gray .pool-large{border-color:#777}
      .sport-sheet{background:#092f45 url("${esc(art)}") center/100% 100% no-repeat;color:white;display:flex;flex-direction:column;padding:5mm 7mm 8mm;border-radius:2mm;print-color-adjust:exact;-webkit-print-color-adjust:exact}.sport-sheet .doc-head{position:relative;min-height:32mm;border:0;text-align:center;padding:0 20%;margin:0 0 3mm}.sport-sheet .doc-brand{position:absolute;left:0;top:0;width:22%;height:25mm;background:none;color:transparent}.sport-sheet .doc-kicker{color:white;font-size:8pt;text-align:center}.sport-sheet .doc-head h1{color:white;background:#087f89;border-radius:2mm;padding:2mm;font-size:19pt;text-transform:uppercase;margin:2mm 0}.sport-sheet .doc-head p{color:white;font-size:10pt}.sport-sheet .doc-foot{color:white;border:0;bottom:2mm;left:7mm;right:7mm}.sport-sheet table{background:#fff;color:#102b40;border-radius:2mm;overflow:hidden;border-collapse:separate;border-spacing:0;margin:0;table-layout:fixed}.sport-sheet th{background:#07566a;color:white;font-size:10pt;text-align:center}.sport-sheet td{font-size:11pt;text-align:center;overflow-wrap:anywhere;padding:2mm}.sport-sheet tbody tr:nth-child(even){background:#edf1ef}.sport-sheet>.roster-table,.sport-sheet>.ranking-table,.sport-sheet>.schedule-courts{flex:1;min-height:0}.sport-sheet .roster-table td,.sport-sheet .ranking-table td{height:clamp(5mm,calc(125mm / var(--team-count)),21mm)}.sport-sheet .ranking-table th:first-child{width:17%}.sport-sheet .ranking-table th:last-child{width:23%}.sport-sheet .medal{display:inline-grid;place-items:center;width:9mm;height:9mm;border-radius:50%;font-weight:900;font-size:15pt}.sport-sheet .medal-0{background:#f5ca58;color:#573900}.sport-sheet .medal-1{background:#b9c9d2;color:#263b50}.sport-sheet .medal-2{background:#c77a4e;color:white}.sport-sheet .pools-grid{flex:1;min-height:0;align-items:stretch;gap:4mm}.sport-sheet .pool-large{background:white;color:#102b40;border:2px solid #21b7ba;border-radius:4mm;padding:3mm;display:flex;flex-direction:column;gap:1mm}.sport-sheet .pool-1{border-color:#e87962}.sport-sheet .pool-large h2{margin:0;background:#087f89;color:white;border-radius:2mm;text-align:center;font-size:20pt}.sport-sheet .pool-1 h2{background:#b95242}.sport-sheet .pool-large h3{margin:1mm 0 0;background:#07566a;color:white;padding:2mm;font-size:12pt}.sport-sheet .pool-large table{flex:1;margin:0}.sport-sheet .pool-large td{height:9mm;font-size:12pt}.sport-sheet .pool-teams td:first-child{width:18%;background:#087f89;color:white;font-weight:bold}.sport-sheet .pool-1 .pool-teams td:first-child{background:#b95242}.sport-sheet .pool-rank th:nth-child(2){width:34%}.sport-sheet .pool-results th:first-child{width:13%}.sport-sheet .pool-results th:last-child{width:45%}.write-score{display:inline-block;width:12mm;height:7mm;border:1px solid #68879a;vertical-align:middle;border-radius:1mm}.sport-sheet .schedule-courts th:first-child{width:15%}.sport-sheet .schedule-game span,.sport-sheet .schedule-game small{display:block}.sport-sheet .schedule-game small{font-size:8pt;color:#42596b}.sport-sheet .lunch-row td{background:#f5d2b8;font-weight:bold}.sport-sheet .doc-note{color:white}.print-gray .sport-sheet{background-color:white;color:#222}.print-gray .sport-sheet .doc-head h1,.print-gray .sport-sheet .doc-kicker,.print-gray .sport-sheet .doc-head p,.print-gray .sport-sheet .doc-foot{color:#222;background:#eee}.print-gray .sport-sheet th,.print-gray .sport-sheet .pool-large h2,.print-gray .sport-sheet .pool-large h3,.print-gray .sport-sheet .pool-teams td:first-child,.print-gray .sport-sheet .medal,.print-gray .sport-sheet .lunch-row td{background:#e5e5e5;color:#222}.print-gray .sport-sheet .pool-large{border-color:#777}.print-gray .sport-sheet tbody tr:nth-child(even){background:#f1f1f1}@media print{.sport-sheet.a4land{height:192mm;min-height:192mm}.sport-sheet.a3land{height:281mm;min-height:281mm}.sport-sheet{overflow:visible}} 
      .sport-sheet:has(.ranking-table) .doc-head h1{background:#b95242}.sport-sheet:has(.ranking-table) .doc-head{padding:0 25%}.sport-sheet .ranking-table th:first-child{width:12%}.sport-sheet .ranking-table th:last-child{width:17%}.sport-sheet .ranking-table td{font-size:16pt}.sport-sheet .ranking-table .medal-0,.sport-sheet .ranking-table .medal-1,.sport-sheet .ranking-table .medal-2{position:relative;border:1mm double currentColor;width:12mm;height:12mm;box-shadow:0 1mm 0 #0002}.sport-sheet .ranking-table .medal-0:after,.sport-sheet .ranking-table .medal-1:after,.sport-sheet .ranking-table .medal-2:after{content:"";position:absolute;top:95%;left:25%;width:50%;height:4mm;background:inherit;clip-path:polygon(0 0,100% 0,100% 100%,50% 65%,0 100%)}.print-gray .sport-sheet:has(.ranking-table) .doc-head h1{background:#eee;color:#222}
      .wall-board{flex:1;min-height:0;display:grid;grid-template-rows:76mm 1fr;gap:5mm}.wall-finals,.wall-pools{display:grid;gap:4mm;min-height:0}.wall-finals{grid-template-columns:repeat(3,minmax(0,1fr))}.wall-pools{grid-template-columns:repeat(2,minmax(0,1fr))}.wall-final,.wall-pool{background:#fff;color:#183448;border:1mm solid #24aeb4;border-radius:4mm;padding:2mm;display:flex;flex-direction:column;min-width:0;min-height:0}.wall-f0{border-color:#e3b94e}.wall-f2,.wall-p1{border-color:#e57e69}.wall-board h2{margin:0 0 2mm;padding:2mm;border-radius:2mm;background:#087f89;color:white;text-align:center;font-size:15pt}.wall-f0 h2{background:#ad7921}.wall-f2 h2,.wall-p1 h2{background:#b95242}.wall-board h2 small{display:block;font-size:9pt}.wall-board table{flex:1;height:100%;margin:0;table-layout:fixed}.wall-final th:first-child{width:64%}.wall-final td:first-child{text-align:left}.wall-final td{height:15mm}.wall-final td small{display:block;font-size:9pt;color:#536777}.wall-write{height:7mm;border-bottom:1px dotted #9caeb7}.wall-format{text-align:right;font-size:9pt;padding-top:1mm}.wall-pool h2{font-size:21pt}.wall-pool th{font-size:10pt;line-height:1.25;overflow-wrap:anywhere;letter-spacing:0;text-transform:none;padding:2mm}.wall-pool td{font-size:19pt;background:white;height:24mm}.wall-pool .wall-na{background:#c9d3d8;color:#73848d}.wall-p1 th{background:#994537}.print-gray .sport-sheet:has(.wall-board){background:white}.print-gray .wall-board article{border-color:#777}.print-gray .wall-board h2,.print-gray .wall-board th{background:#eee;color:#222}.print-gray .wall-board .wall-na{background:#ddd;color:#555}
      .sport-sheet:has(.wall-v62){background:radial-gradient(ellipse at 50% 40%,#104f65,#041b30 75%);padding:5mm 6mm 7mm}.sport-sheet:has(.wall-v62) .doc-head{min-height:32mm;padding:0 20%;margin-bottom:2mm}.sport-sheet:has(.wall-v62) .doc-brand{color:white;font-style:italic;font-size:30pt;line-height:1;letter-spacing:0;text-align:left;width:20%;height:auto}.sport-sheet:has(.wall-v62) .doc-brand span{display:block;color:#36dce7;font-size:12pt;letter-spacing:0;margin:1mm 0}.sport-sheet:has(.wall-v62) .doc-head h1{background:none;font-style:italic;font-size:27pt}.wall-v62{grid-template-rows:8mm 62mm minmax(0,1fr) 34mm;gap:3mm}.wall-section{border:1px solid #50d7e9;border-radius:4mm;text-align:center;font-size:15pt;font-weight:bold;font-style:italic;background:#073b52;padding:1mm}.wall-v62 article{background:#082c43;border:0.7mm solid #59dce9;padding:2mm;box-shadow:0 0 2mm #24aeb4}.wall-v62 .wall-f0{border-color:#f7d775;box-shadow:0 0 2mm #d3a344}.wall-v62 .wall-p1{border-color:#ff9b80;box-shadow:0 0 2mm #d66b51}.wall-v62 h2{background:linear-gradient(110deg,#16b6bf,#07556c);font-style:italic}.wall-v62 .wall-f0 h2{background:linear-gradient(110deg,#ac7922,#51401c)}.wall-v62 .wall-f2 h2{background:linear-gradient(110deg,#16b6bf,#07556c)}.wall-v62 .wall-p1 h2{background:linear-gradient(110deg,#ed7654,#803c38)}.wall-v62 .wall-format{color:white}.wall-v62 .wall-final td{height:11mm}.wall-v62 .wall-final th:first-child{width:53%}.wall-v62 .wall-final h2{font-size:13pt}.wall-marker{display:flex;justify-content:space-between;align-items:center;gap:1mm;font-size:8pt;font-weight:bold;line-height:1.1}.wall-final h2 .wall-marker{font-size:7pt;justify-content:center}.wall-check{display:inline-grid;place-items:center;width:4mm;height:4mm;border:1px solid currentColor;border-radius:.5mm;flex:none}.wall-cell{vertical-align:middle}.wall-score{display:flex;align-items:center;justify-content:center;gap:1mm;font-size:12pt;margin-top:2mm}.wall-score span{width:12mm;height:9mm;border:1px solid #72899b;border-radius:1mm}.wall-v62 .wall-na{background:repeating-linear-gradient(135deg,#a4b4bf 0,#a4b4bf 1mm,#c6d1d8 1mm,#c6d1d8 1.4mm)}.wall-v62 .wall-pool td{height:auto}.wall-bottom{display:grid;grid-template-columns:3fr 1fr;gap:3mm;color:white;font-size:10pt}.wall-bottom>div{border:1px solid #51c6d6;border-radius:3mm;padding:2mm;display:flex;flex-direction:column;justify-content:center;gap:1mm}.wall-bottom small{font-size:8pt}.wall-bottom .wall-qr{flex-direction:row;align-items:center;text-align:center}.wall-qr img,.wall-qr-empty{width:27mm;height:27mm;background:white;padding:2mm;color:#222;object-fit:contain;image-rendering:pixelated}.wall-qr-empty{display:grid;place-items:center;font-size:9pt}.print-gray .sport-sheet:has(.wall-v62),.print-gray .wall-v62 article,.print-gray .wall-section,.print-gray .wall-bottom>div{background:white!important;color:#111!important;box-shadow:none;border-color:#555}.print-gray .wall-v62 h2,.print-gray .wall-v62 th{background:#eee!important;color:#111!important}.print-gray .wall-v62 .wall-format,.print-gray .wall-bottom,.print-gray .sport-sheet:has(.wall-v62) .doc-brand,.print-gray .sport-sheet:has(.wall-v62) .doc-brand span{color:#111}.print-gray .wall-v62 .wall-na{background:repeating-linear-gradient(135deg,#fff 0,#fff 1mm,#bbb 1mm,#bbb 1.2mm)}.print-gray .sport-sheet{background-image:none!important;background-color:white!important}
      .roster-v63{flex:1;min-height:0;display:flex;flex-direction:column;gap:2mm}.sport-sheet .roster-v63 table{flex:1;height:auto;margin:0}.sport-sheet .roster-v63 th{background:#164e78;font-size:10pt;text-align:center}.sport-sheet .roster-v63 td{font-size:13pt;text-align:center;padding:2mm}.sport-sheet .roster-v63 .roster-pair{text-align:left;font-weight:bold;font-size:14pt;line-height:1.2;padding-left:5mm}.roster-ts,.roster-pool{display:inline-grid;place-items:center;min-width:9mm;height:9mm;border-radius:2mm;background:#164e78;color:white;font-weight:bold}.roster-pool{background:#147d85}.roster-b{background:#b34f3e}.roster-bottom{display:flex;align-items:center;justify-content:space-between;gap:3mm;font-size:10pt;min-height:12mm}.roster-bottom img{width:18mm;height:18mm;background:white;padding:1.5mm;image-rendering:pixelated}.print-gray .sport-sheet .doc-brand{color:#111!important;background:none!important;font-size:22pt;font-weight:bold;font-style:italic;line-height:1;text-align:left}.print-gray .sport-sheet .doc-brand span{color:#111!important;display:block;font-size:10pt}.print-gray .roster-ts,.print-gray .roster-pool{background:white;color:#111;border:1px solid #444}.print-gray .roster-bottom{color:#111}.print-gray .sport-sheet .roster-v63 th{background:#eee;color:#111}.wall-v62 .wall-pool th{font-size:12pt}.wall-v62 .wall-final h2{font-size:15pt}.wall-v62 .wall-final table{height:auto;min-height:0}.wall-v62 .wall-format{font-size:10pt}.wall-v62 .wall-bottom{font-size:13pt}.wall-v62 .wall-bottom small{font-size:10pt}.sport-sheet:has(.wall-v62) .doc-brand{font-size:36pt}.sport-sheet:has(.wall-v62) .doc-brand span{font-size:14pt}.sport-sheet:has(.wall-v62) .doc-head h1{font-size:30pt}.sport-sheet:has(.wall-v62) .doc-head p{font-size:12pt}
    
      /* JAP identity: shared print rules, physical dimensions */
      .sheet{min-height:0;padding:5mm 6mm 8mm;background:#061e30;color:white;print-color-adjust:exact;-webkit-print-color-adjust:exact}
      .sheet .doc-head{position:relative;min-height:25mm;padding:0 24%;text-align:center;border-bottom:1px solid #20dde8;margin:0 0 3mm}
      .sheet .doc-brand{position:absolute;left:0;top:0;width:23%;height:auto;background:none;color:white;font-size:23pt;font-style:italic;line-height:1;text-align:left;letter-spacing:0}
      .sheet .doc-brand span{display:block;color:#20dde8;font-size:9pt;margin:1mm 0;letter-spacing:0}
      .sheet .doc-head h1{background:none;color:white;font-style:italic;font-size:18pt;margin:1mm 0;padding:0}
      .sheet .doc-kicker,.sheet .doc-head p,.sheet .doc-foot{color:white}
      .sheet table{background:white;color:#102b40;table-layout:fixed;margin:0}
      .sheet th{background:#07566a;color:white}
      .sheet .doc-foot{bottom:2mm;border:0}
      .a4port{width:186mm;height:273mm;min-height:0}
      .a4port .doc-head{padding:0 22%;min-height:28mm}
      .head-qr{position:absolute;right:6mm;top:5mm;width:23mm;height:23mm;background:white;padding:2mm;object-fit:contain}
      .compact-roster .roster-table th:first-child{width:10%}
      .compact-roster .roster-table th:nth-child(2){width:60%}
      .compact-roster .roster-table td{height:12mm;padding:1mm 2mm;font-size:10pt;line-height:1.15}
      .compact-roster .roster-pair{text-align:left}
      .a4port .ranking-table td{height:12mm;padding:1mm;font-size:12pt}
      .a4port .ranking-table .medal{width:8mm;height:8mm;font-size:11pt}
      .a4port .ranking-table .medal:after{display:none}
      .sheet .schedule-courts{flex:none;width:100%}
      .sheet .schedule-courts th:first-child{width:12%}
      .sheet .schedule-courts td{font-size:9pt;padding:1.5mm;line-height:1.15}
      .sheet .schedule-courts td small{font-size:7pt}
      .sheet tr{break-inside:avoid}
      .print-gray .sheet{background:white!important;color:#111}
      .print-gray .sheet .doc-brand,.print-gray .sheet .doc-brand span,.print-gray .sheet .doc-head h1,.print-gray .sheet .doc-kicker,.print-gray .sheet .doc-head p,.print-gray .sheet .doc-foot{color:#111!important;background:none}
      .print-gray .sheet th{background:#eee;color:#111}
      @media print{.sheet.a4port{height:272mm;min-height:0;width:auto}.sheet.a4land{height:191mm;min-height:0}.sheet.a3land{height:280mm;min-height:0}.sheet{overflow:visible}}
     
      .sheet:has(.wall-v62){background:radial-gradient(ellipse at 50% 45%,#104f65,#041b30 80%);padding:5mm 6mm 7mm}
      .sheet:has(.wall-v62) .doc-head{min-height:30mm;padding:0 23%;border-bottom:1px solid #20dde8}
      .sheet:has(.wall-v62) .doc-brand{font-size:34pt;width:22%;text-shadow:0 1mm 2mm #0008}
      .sheet:has(.wall-v62) .doc-brand span{font-size:13pt;color:#20dde8}
      .wall-v62{grid-template-rows:8mm 60mm minmax(0,1fr) 32mm;gap:3mm}
      .wall-v62 .wall-pool h2{display:flex;align-items:center;justify-content:space-between;font-size:23pt}
      .wall-v62 .wall-pool h2 small{font-size:11pt}
      .wall-v62 .wall-pool table{height:100%;flex:1}
      .wall-v62 .wall-pool th{font-size:11pt}
      .wall-v62 .wall-pool td{padding:1.5mm}
      .wall-v62 .wall-score span{width:13mm;height:10mm}
      .wall-v62 .wall-final th{font-size:9pt}
      .wall-v62 .wall-final td{font-size:11pt}
      .wall-v62 .wall-final td:first-child{overflow-wrap:anywhere}
      .wall-v62 .wall-final h2{font-size:14pt}
      .wall-v62 .wall-bottom{font-size:11pt}
      .wall-v62 .wall-bottom small{font-size:9pt}
      .print-gray .sheet:has(.wall-v62){background:white!important}
    
.sheet.a4land .compact-roster .roster-table th:first-child{width:8%}
.sheet.a4land .compact-roster .roster-table th:nth-child(2),.sheet.a4land .compact-roster .roster-table th:nth-child(3){width:34%}
.sheet.a4land .compact-roster .roster-table td,.sheet.a4land .ranking-table td{height:clamp(7mm,calc(125mm / var(--team-count)),20mm);padding:1mm 2mm;font-size:11pt}
.sheet.a4land .ranking-table .medal{width:7mm;height:7mm;font-size:11pt}
.sheet.a4land .ranking-table .medal:after{display:none}
.sheet.a4land .ranking-table{flex:none}
.sheet.a4land .compact-roster .roster-table th{font-size:10pt}

.sheet .doc-head,.sheet:has(.wall-v62) .doc-head{display:grid;grid-template-columns:24% 1fr 29%;align-items:center;gap:2mm;padding:2mm 3mm;min-height:27mm;border:1px solid #35c9de;border-radius:3mm;background:radial-gradient(ellipse at 10% 110%,#b4d834 0,transparent 12%),repeating-linear-gradient(45deg,transparent 0 8mm,#0d78951c 8mm 8.5mm),linear-gradient(110deg,#082438,#0b4358,#061e30);box-shadow:inset 0 -1mm 3mm #18a5c955;text-align:center}
.sheet .doc-head .doc-brand{position:relative;width:auto;left:auto;top:auto;font-size:26pt;padding-right:10mm;white-space:nowrap}
.brand-racket{position:absolute;right:0;top:0;width:13mm;height:17mm;color:#20dde8}
.sheet .doc-head .doc-kicker{float:none;text-align:left;border:1px solid #43b9ce;border-radius:2mm;padding:2mm;font-size:8pt;letter-spacing:0;text-transform:none;line-height:1.35}
.sheet .doc-head .doc-center h1{font-size:19pt;background:none;margin:0 0 1mm;color:white}
.sheet .doc-head .doc-center p{border:1px solid #36b9cf;border-radius:5mm;padding:1mm;font-size:9pt}
.sheet:has(.wall-v62) .doc-head .doc-center h1{font-size:29pt}
.sheet:has(.wall-v62) .doc-head .doc-brand{font-size:34pt}
.sheet:has(.wall-v62) .doc-head .doc-kicker{font-size:11pt}
.wall-bottom .format-strip{display:grid;grid-template-columns:30mm 1fr;align-items:center;background:linear-gradient(110deg,#09283e,#10465a);box-shadow:inset 0 0 3mm #159bb755}
.format-strip small{grid-column:1/-1}
.format-cards{display:flex;gap:2mm;align-items:stretch}
.format-cards>div{flex:1;border:1px solid #52bfd0;border-radius:2mm;padding:2mm;text-align:center}
.format-cards b{display:block;color:#f5d86b;margin-bottom:1mm}
.wall-bottom .wall-qr small{display:block;margin-top:1mm}
.print-gray .sheet .doc-head,.print-gray .wall-bottom .format-strip{background:white!important;box-shadow:none;border-color:#555}
.print-gray .sheet .doc-head .doc-center h1,.print-gray .format-cards b,.print-gray .brand-racket{color:#111!important}

.sheet .doc-head,.sheet:has(.wall-v62) .doc-head{background:radial-gradient(circle at 1% 105%,#e8ff70 0,#b8d72a 3%,#678b12 5%,transparent 5.5%),radial-gradient(ellipse at 30% 100%,#6afaff 0,transparent 4%),linear-gradient(115deg,#041727,#0a425a 55%,#031927);border:1px solid #35d7ef;box-shadow:inset 0 -2mm 3mm #08b9d34a;min-height:29mm}
.sheet .doc-head .doc-brand{font-weight:900;letter-spacing:-.04em;text-shadow:0 1px 2px #000}
.sheet .doc-head .doc-brand span{font-weight:900;font-style:italic;letter-spacing:0}
.sheet .doc-head .doc-center h1{text-transform:uppercase;font-weight:900;letter-spacing:-.025em}
.sheet .doc-head .doc-center p{background:linear-gradient(#10465b,#052637);font-weight:bold;font-style:italic;box-shadow:inset 0 0 2mm #27d9f455}
.sheet .doc-head .doc-kicker{background:#052638;border-color:#27cce5;box-shadow:inset 0 0 2mm #27d9f444}
.wall-bottom>div{border:1px solid #48e2ef;box-shadow:inset 0 0 3mm #19c7e044;background:linear-gradient(115deg,#061d30,#10445a,#061d30)}
.format-cards>div{background:linear-gradient(#12566a,#062538);border-color:#57e2f0}
.format-cards b{font-style:italic;color:white}
.format-cards b:before{content:"● ";color:#e5ef35}
.print-gray .sheet .doc-head,.print-gray .sheet .doc-head .doc-center p,.print-gray .sheet .doc-head .doc-kicker,.print-gray .wall-bottom>div,.print-gray .format-cards>div{background:white!important;box-shadow:none!important;color:#111!important;border-color:#555}
.print-gray .format-cards b:before{color:#555}
.sheet:has(.compact-roster) .head-qr{position:static;float:right;width:20mm;height:20mm;margin:0 0 2mm 2mm}
.sheet:has(.compact-roster) .compact-roster:after{content:"";display:block;clear:both}

body:not(.print-gray) .sheet .doc-head{display:block;position:relative;aspect-ratio:2048/255;height:auto;min-height:0;padding:0;border:0;border-radius:0;background:#061e30 url("${new URL('jap-header.webp',location.href).href}") center/100% 100% no-repeat;box-shadow:none}
body:not(.print-gray) .doc-head .doc-brand{visibility:hidden}
body:not(.print-gray) .sheet .doc-head .doc-center{position:absolute;left:31%;width:36%;top:6%;height:80%;display:flex;flex-direction:column;justify-content:space-between}
body:not(.print-gray) .sheet .doc-head .doc-center h1{font-size:clamp(10pt,2.1vw,24pt);line-height:1.05;margin:0;padding:0;white-space:normal}
body:not(.print-gray) .sheet .doc-head .doc-center p{font-size:10pt;line-height:1.05;margin:0;padding:0 2mm;background:none;border:0;box-shadow:none}
body:not(.print-gray) .sheet .doc-head .doc-kicker{position:absolute;left:82%;right:2%;top:12%;bottom:8%;display:flex;flex-direction:column;justify-content:space-around;font-size:8pt;line-height:1.05;background:none;border:0;box-shadow:none;padding:0}
body:not(.print-gray) .a3land .doc-head .doc-center h1{font-size:29pt}
body:not(.print-gray) .a3land .doc-head .doc-center p{font-size:13pt}
body:not(.print-gray) .a3land .doc-head .doc-kicker{font-size:11pt}
body:not(.print-gray) .wall-v62 .wall-bottom{position:relative;display:block;background:url("${new URL('jap-footer.webp',location.href).href}") center/100% 100% no-repeat;min-height:0}
body:not(.print-gray) .wall-bottom .format-strip{position:absolute;left:24.5%;width:46%;top:23%;height:51%;display:block;padding:0;background:none;border:0;box-shadow:none}
body:not(.print-gray) .format-strip>b,body:not(.print-gray) .format-strip>small{display:none}
body:not(.print-gray) .format-cards{display:grid;grid-template-columns:28% 34% 36%;gap:1%;height:100%}
body:not(.print-gray) .format-cards>div{background:none;border:0;box-shadow:none;padding:0 1mm;display:flex;flex-direction:column;justify-content:space-around;font-size:9pt;line-height:1.1}
body:not(.print-gray) .format-cards b{margin:0;font-size:11pt}
body:not(.print-gray) .wall-bottom .wall-qr{position:absolute;left:73%;top:19%;width:8.5%;height:62%;padding:0;border:0;background:white;box-shadow:none;border-radius:0}
body:not(.print-gray) .wall-qr img,body:not(.print-gray) .wall-qr-empty{width:100%;height:100%;object-fit:contain;padding:1mm}
body:not(.print-gray) .wall-qr>div:not(.wall-qr-empty){display:none}
body:not(.print-gray) .wall-v62{grid-template-rows:8mm 55mm minmax(0,1fr) 39mm}

body:not(.print-gray) .sheet .doc-head .doc-center{top:0;height:100%;display:block}
body:not(.print-gray) .sheet .doc-head .doc-center h1{position:absolute;top:8%;width:100%;font-size:20pt}
body:not(.print-gray) .sheet .doc-head .doc-center p{position:absolute;top:65%;transform:translateY(-50%);width:100%;line-height:1.15}
body:not(.print-gray) .a3land .doc-head .doc-center h1{font-size:29pt}
body:not(.print-gray) .sheet .doc-head .doc-kicker{left:83.5%;right:1.8%;top:10%;bottom:10%}
body:not(.print-gray) .wall-v62 .wall-bottom{border-radius:3mm;overflow:hidden;background-color:#061e30}
body:not(.print-gray) .wall-bottom .wall-qr{left:73%;top:18%;width:8.5%;height:64%;border-radius:1mm;overflow:hidden}
body:not(.print-gray) .wall-bottom .format-cards>div{justify-content:center;gap:2mm;text-align:center}
.sheet:has(.compact-roster) .compact-roster{position:relative;padding-right:25mm}
.sheet:has(.compact-roster) .head-qr{position:absolute;right:0;top:0;float:none;margin:0;width:23mm;height:23mm}
.sheet:has(.compact-roster) .roster-table{width:100%}
.sheet.a4land .ranking-table td{height:clamp(7mm,calc(135mm / var(--team-count)),22mm)}
.sheet.a4land .schedule-courts td{padding:3mm 1.5mm}

.wall-v62 .wall-final{overflow:hidden;padding:1.5mm;gap:0}
.wall-v62 .wall-final h2{flex:none;margin:0 0 1mm;padding:1mm;font-size:13pt;line-height:1.05}
.wall-v62 .wall-final table{flex:1 1 0;min-height:0;height:100%;border-radius:1.5mm;overflow:hidden}
.wall-v62 .wall-final th{padding:1mm;line-height:1.05}
.wall-v62 .wall-final td{height:auto;padding:1mm 1.5mm;line-height:1.1}
.wall-v62 .wall-final .wall-write{height:4mm}
.wall-v62 .wall-final .wall-format{flex:none;font-size:8pt;line-height:1;margin:1mm 0 0}
body:not(.print-gray) .wall-bottom .format-cards>div{display:grid;grid-template-rows:1fr 1fr;align-items:center;justify-items:center;gap:0;padding:0 1mm;height:100%}
body:not(.print-gray) .wall-bottom .format-cards b,body:not(.print-gray) .wall-bottom .format-cards span{margin:0;line-height:1.1}
body:not(.print-gray) .sheet.a4land .doc-head .doc-center h1{font-size:17pt;white-space:nowrap;letter-spacing:-.04em}
</style></head><body class="${style==='gray'?'print-gray':''}">${docs.join('')}<script>window.onload=()=>{const img=new Image();img.onload=img.onerror=()=>setTimeout(()=>window.print(),200);img.src=${JSON.stringify(art)};};<\/script></body></html>`);w.document.close();
  }
  function install(){
    const cards=[...document.querySelectorAll('#tab-accueil .card')];
    const target=cards.find(c=>c.textContent.includes('Terrains & Documents Officiels PDF'));
    if(target&&!$('japDocLaunch')){const b=document.createElement('button');b.id='japDocLaunch';b.className='btn btn-primary';b.style.width='100%';b.style.marginTop='9px';b.textContent='📚 Dossier imprimable A3 / A4';b.onclick=openSettings;target.appendChild(b);}
    // Le lanceur PDF flottant est volontairement supprimé sur mobile :
    // l'accès aux documents reste dans la carte « Terrains & Documents Officiels PDF » de l'accueil.
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install);else install();
  setInterval(install,1500);
  window.openJAPDocuments=openSettings;
})();
