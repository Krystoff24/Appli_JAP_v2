/* JAP — fonctions complémentaires de gestion et ergonomie. */
(function(){
  'use strict';
  if (typeof state === 'undefined') return;
  const $ = id => document.getElementById(id);
  const safeName = t => typeof getTeamName === 'function' ? getTeamName(t) : `${t.p1?.name||'J1'} / ${t.p2?.name||'J2'}`;
  const htmlEsc = v => String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  window.seedTeamsFFT = function(){
    if (!state.teams || state.teams.length < 2) return;
    state.teams.sort((a,b)=>(Number(a.p1?.rank)||99999)+(Number(a.p2?.rank)||99999)-(Number(b.p1?.rank)||99999)-(Number(b.p2?.rank)||99999));
    if(typeof saveState==='function')saveState(); if(typeof renderAll==='function')renderAll();
  };
  window.addGlobalDelay = function(mins){
    const p=String(state.startTime||'09:00').split(':'); const total=(Number(p[0])||9)*60+(Number(p[1])||0)+Number(mins||0);
    state.startTime=String(Math.floor(total/60)%24).padStart(2,'0')+':'+String(total%60).padStart(2,'0');
    if($('cfgStart'))$('cfgStart').value=state.startTime; saveState();renderAll();
  };
  function nextMatchForTeam(team){
    const struct=finalizeSchedule();
    return struct.nodes.map(n=>state.matches[n.id]).filter(m=>m && !m.start && !m.end && !m.winner && m.wo==='NONE')
      .filter(m=>{const a=resolveSeedToTeam(m.srcA),b=resolveSeedToTeam(m.srcB);return (a&&a.id===team.id)||(b&&b.id===team.id);})
      .sort((a,b)=>(a.estStartMin||0)-(b.estStartMin||0))[0];
  }
  window.sendConvocation = function(idx){
    const t=state.teams[idx]; if(!t)return;
    const m=nextMatchForTeam(t); const time=m?.estTime||state.startTime||'09:00'; const court=m?.courtName||'les terrains';
    const msg=`Bonjour ${safeName(t)}, votre prochain match du tournoi ${state.name||'JAP'} est prévu vers ${time} sur ${court}. Merci de vous tenir prêts.`;
    const rawPhone=t.p1?.tel||t.p2?.tel||''; const phone=typeof formatPhoneIntl==='function'?formatPhoneIntl(rawPhone):String(rawPhone).replace(/\D/g,'').replace(/^0/,'33');
    window.open(phone?`https://wa.me/${phone}?text=${encodeURIComponent(msg)}`:`sms:?body=${encodeURIComponent(msg)}`,'_blank');
  };
  window.exportTourneyJSON = function(){const blob=new Blob([JSON.stringify(state,null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=(state.name||'tournoi-padel').replace(/\s+/g,'_')+'.json';a.click();URL.revokeObjectURL(a.href);};
  window.exportResultsCSV = function(){const rows=[['Match','Horaire','Equipe A','Equipe B','Score','Vainqueur']];Object.keys(state.matches||{}).forEach(k=>{const m=state.matches[k];rows.push([m.tour||k,m.estTime||m.start||'',getLabelForCode(m.srcA),getLabelForCode(m.srcB),`${m.scoreA||''} / ${m.scoreB||''}`,m.winner||'']);});const csv='\ufeff'+rows.map(r=>r.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(';')).join('\r\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));a.download='resultats-jap.csv';a.click();URL.revokeObjectURL(a.href);};
  function renderCheckin(){
    const host=$('proTeamsList'); if(!host||!state.teams)return;
    host.innerHTML=state.teams.slice(0,state.size).map((t,i)=>{
      const tel1=t.p1?.tel||'',tel2=t.p2?.tel||'';
      return `<div class="pro-checkin-row"><button type="button" class="btn btn-sm ${t.arrived?'btn-success':'btn-outline'}" onclick="state.teams[${i}].arrived=!state.teams[${i}].arrived;saveState();renderAll();">${t.arrived?'✓ Arrivée':'À pointer'}</button><div class="pro-checkin-name"><strong>${htmlEsc(safeName(t))}</strong><small>J1 : ${htmlEsc(t.p1?.name||'—')} · J2 : ${htmlEsc(t.p2?.name||'—')}</small></div><div class="pro-checkin-phones"><input type="tel" aria-label="Téléphone joueur 1 équipe ${i+1}" placeholder="Tél. J1" value="${htmlEsc(tel1)}" onchange="state.teams[${i}].p1.tel=this.value;saveState();"><input type="tel" aria-label="Téléphone joueur 2 équipe ${i+1}" placeholder="Tél. J2" value="${htmlEsc(tel2)}" onchange="state.teams[${i}].p2.tel=this.value;saveState();"></div><button type="button" class="btn btn-outline btn-sm" onclick="sendConvocation(${i})">💬 Appeler</button></div>`;
    }).join('');
  }
  function installCheckin(){
    if(!$('proTeamsTools')){
      const anchor=$('proTeamsInsertionPoint'); if(!anchor)return;
      const box=document.createElement('section');box.id='proTeamsTools';box.className='card';box.innerHTML='<div class="card-title"><span>📋 Pointage & convocations</span><button type="button" class="btn btn-primary btn-sm" onclick="seedTeamsFFT()">⚖️ Trier par classement FFT</button></div><div id="proTeamsList"></div>';
      anchor.replaceWith(box);
    }
    renderCheckin();
  }
  const style=document.createElement('style');style.textContent=`
    .pro-checkin-row{display:grid;grid-template-columns:auto minmax(140px,1fr) minmax(180px,1.2fr) auto;gap:9px;align-items:center;padding:9px 0;border-bottom:1px solid var(--border);}
    .pro-checkin-name{min-width:0;display:flex;flex-direction:column;gap:3px}.pro-checkin-name strong{font-size:.82rem}.pro-checkin-name small{font-size:.68rem;color:var(--muted)}
    .pro-checkin-phones{display:grid;grid-template-columns:1fr 1fr;gap:5px}.pro-checkin-phones input{min-width:0;font-size:.72rem!important;min-height:34px!important;padding:5px 7px!important}
    @media(max-width:650px){.pro-checkin-row{grid-template-columns:auto 1fr;gap:7px}.pro-checkin-phones{grid-column:1/-1}.pro-checkin-row>button:last-child{grid-column:2;justify-self:end}}
  `;document.head.appendChild(style);
  const oldRender=window.renderAll; if(typeof oldRender==='function'&&!oldRender.__proWrapped){const wrapped=function(){const r=oldRender.apply(this,arguments);try{installCheckin();}catch(e){console.warn('[JAP pointage]',e)}return r;};wrapped.__proWrapped=true;window.renderAll=wrapped;}
  try{installCheckin();}catch(e){console.warn('[JAP pointage]',e)}
  // Panneau de terrains sur PC : deux ascenseurs réellement indépendants.
  function setupDesktopSplit(){
    let pane=$('pcSplitRightPane');
    if(!pane){pane=document.createElement('aside');pane.id='pcSplitRightPane';document.body.appendChild(pane);}
    if(!$('jap-responsive-courts-style')){
      const css=document.createElement('style');css.id='jap-responsive-courts-style';css.textContent=`
        #pcSplitRightPane{display:none}
        @media(min-width:1100px){
          html,body{height:100%;overflow:hidden!important}
          header{position:fixed!important;top:0;left:104px;right:calc(40% + 18px);height:74px;z-index:90}
          body:not(.tv-mode) .container{position:fixed!important;top:74px;bottom:0;left:104px;right:calc(40% + 18px);width:auto!important;max-width:none!important;margin:0!important;padding:20px 26px 34px!important;overflow-y:auto!important;overflow-x:hidden!important;overscroll-behavior:contain}
          #pcSplitRightPane{display:block!important;position:fixed!important;top:16px!important;right:16px!important;bottom:16px!important;width:calc(40% - 18px)!important;max-height:none!important;height:auto!important;overflow-y:auto!important;overflow-x:hidden!important;overscroll-behavior:contain;box-sizing:border-box!important;padding:0 6px 16px 0!important;z-index:80!important;background:transparent!important}
          nav.bottom-nav{left:0;top:0;bottom:0;right:auto;width:88px;flex-direction:column;justify-content:flex-start;gap:8px;padding:100px 8px 20px;border-top:0;border-right:1px solid var(--border)}
          nav.bottom-nav button{flex:0 0 auto;min-height:65px;width:100%;border-radius:12px;gap:5px;font-size:.66rem}
        }
        body.tv-mode{overflow:auto!important}body.tv-mode header{position:relative!important;left:auto;right:auto;height:auto}body.tv-mode .container{position:relative!important;top:auto;bottom:auto;left:auto;right:auto;overflow:visible!important;margin:0 auto!important;padding:22px 30px!important}
        @media(max-width:1099px){html,body{height:auto;overflow:auto!important}#pcSplitRightPane{display:none!important}header{position:sticky!important;left:auto;right:auto;height:auto}body:not(.tv-mode) .container{position:static!important;height:auto!important;overflow:visible!important;margin:0 auto!important;padding:16px!important}nav.bottom-nav{left:0;top:auto;bottom:0;right:0;width:auto;flex-direction:row;padding:7px 4px calc(7px + env(safe-area-inset-bottom));border-right:0}}
        #pcSplitRightPane .court-board-grid{display:grid!important;grid-template-columns:minmax(0,1fr)!important;gap:12px!important;margin:0!important}
        #pcSplitRightPane .court-board{min-height:clamp(170px,19vw,245px)!important;aspect-ratio:2.15/1!important;border-radius:14px!important}
        #pcSplitRightPane #pcSplitRightTitle{position:sticky;top:0;z-index:3;padding:12px;margin:0 0 10px;border:1px solid var(--border);border-radius:13px;background:rgba(255,255,255,.96);color:#365f7d;font-weight:900;box-shadow:0 4px 14px rgba(38,59,80,.07)}
        @media(max-width:1099px){#pcSplitRightPane{display:none!important}}
      `;document.head.appendChild(css);
    }
    const courtHost=$('courtBoards');const tv=document.body.classList.contains('tv-mode');const desktop=window.innerWidth>=1100&&!tv;
    if(desktop){pane.style.display='block';if(!$('pcSplitRightTitle')){const t=document.createElement('div');t.id='pcSplitRightTitle';pane.appendChild(t);} $('pcSplitRightTitle').textContent='🎾 Terrains en direct';if(courtHost&&courtHost.parentElement!==pane)pane.appendChild(courtHost);if(courtHost)courtHost.style.display='grid';}
    else{if(courtHost){const direct=$('tab-direct'),stand=$('poolsStandingsBox');if(direct&&courtHost.parentElement!==direct)direct.insertBefore(courtHost,stand||direct.firstChild);courtHost.style.display=tv?'grid':'none';}pane.style.display='none';pane.innerHTML='';}
  }
  window.addEventListener('resize',setupDesktopSplit);setInterval(setupDesktopSplit,1800);setupDesktopSplit();
})();
