/* JAP Mobile — publication d'un instantané public et QR joueurs. */
(function(){
  'use strict';
  const KEY='jap_mobile_sync_config_v1', LAST='jap_mobile_last_snapshot_v1';
  const configKey=()=>KEY+'_'+(localStorage.getItem('jap_active_slot')||'1');
  const $=id=>document.getElementById(id);
  const load=()=>{try{return JSON.parse(localStorage.getItem(configKey())||'{}')}catch(e){return {}}};
  const save=c=>localStorage.setItem(configKey(),JSON.stringify(c));
  function roomCode(){const bytes=new Uint8Array(8);crypto.getRandomValues(bytes);return [...bytes].map(x=>(x%36).toString(36)).join('').toUpperCase();}
  function snapshot(){
    if(typeof state==='undefined'||typeof finalizeSchedule!=='function')return null;
    const struct=finalizeSchedule(), teams=(state.teams||[]).slice(0,state.size).map((t,i)=>({id:t.id||`T${i+1}`,name:getTeamName(t),players:[t.p1?.name||'',t.p2?.name||'']}));
    const matches=struct.nodes.map(n=>{const m=state.matches[n.id];if(!m)return null;const a=resolveSeedToTeam(m.srcA),b=resolveSeedToTeam(m.srcB);const done=!!(m.winner||m.wo!=='NONE');return {id:m.id||n.id,tour:m.tour||n.tour||'',teamA:a?{id:a.id,name:getTeamName(a)}:{id:null,name:getLabelForCode(m.srcA)},teamB:b?{id:b.id,name:getTeamName(b)}:{id:null,name:getLabelForCode(m.srcB)},court:m.courtName||`Terrain ${m.court||''}`,time:m.estTime||m.start||'',start:m.start||'',end:m.end||'',scoreA:m.scoreA||'',scoreB:m.scoreB||'',winner:m.winner||'',wo:m.wo||'NONE',done,live:!!m.start&&!done,format:(state.formats[m.format]||{}).label||m.format||'',rankW:m.rankW||null,rankL:m.rankL||null};}).filter(Boolean);
    const ranking=typeof getRankingData==='function'?getRankingData().map(r=>({place:r.place,name:r.name,note:r.note,points:r.pts})):[];
    const standings=struct.pools.map(p=>({name:p.name,done:!!p.allDone,rows:(p.liveRanking||[]).map((r,i)=>({place:i+1,name:(resolveSeedToTeam(r.code)?getTeamName(resolveSeedToTeam(r.code)):getLabelForCode(r.code)),played:r.played,points:r.pts,sets:r.setsDiff,games:r.gamesDiff}))}));
    return {name:state.name||'Tournoi JAP',date:state.date||'',category:state.cat||'',genre:state.genre||'',updatedAt:Date.now(),teams,matches,ranking,standings,announcements:(state.japAnnouncements||[]).slice(-10)};
  }
  let publishTimer=null;
  async function publish(force=false){
    const cfg=load();if(!cfg.endpoint||!cfg.secret||!cfg.room)return;
    const data=snapshot();if(!data)return;
    const lastKey=LAST+'_'+cfg.room;
    const previous=(()=>{try{return JSON.parse(localStorage.getItem(lastKey)||'{}')}catch(e){return {}}})();
    const events=Array.isArray(previous.events)?previous.events:[];
    const oldMatches=previous.matches||{};
    data.matches.forEach(m=>{
      if(m.done&&!oldMatches[m.id]?.done){
        const next=data.matches.filter(n=>!n.done&&!n.live&&n.court===m.court&&n.id!==m.id).sort((a,b)=>(a.time||'').localeCompare(b.time||''))[0];
        if(next){events.push({id:`${m.id}-${data.updatedAt}`,createdAt:data.updatedAt,teams:[next.teamA.id,next.teamB.id].filter(Boolean),title:'Prochain match appelé',message:`${next.teamA.name} / ${next.teamB.name} : rendez-vous ${next.court}${next.time?' vers '+next.time:''}.`,matchId:next.id});}
      }
    });
    data.events=events.slice(-30);
    const compact={...data};
    const fingerprint=JSON.stringify({...compact,updatedAt:0});
    if(!force && localStorage.getItem('jap_mobile_fingerprint_'+cfg.room)===fingerprint)return;
    if(force && $('japMobileSyncStatus')) $('japMobileSyncStatus').textContent='Publication en cours…';
    try{
      const res=await fetch((cfg.endpoint||'').replace(/\/$/,'')+'/api/room/'+encodeURIComponent(cfg.room),{method:'PUT',headers:{'Content-Type':'application/json','Authorization':'Bearer '+cfg.secret},body:JSON.stringify(compact)});
      if(!res.ok)throw new Error('HTTP '+res.status);
      localStorage.setItem(lastKey,JSON.stringify({matches:Object.fromEntries(data.matches.map(m=>[m.id,{done:m.done}])),events:data.events}));
      localStorage.setItem('jap_mobile_fingerprint_'+cfg.room,fingerprint);
      if($('japMobileSyncStatus'))$('japMobileSyncStatus').textContent='Espace joueurs synchronisé · '+new Date().toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'});
          if(force){const check=await fetch(cfg.endpoint.replace(/\/$/,'')+'/api/room/'+encodeURIComponent(cfg.room),{cache:'no-store'});if(!check.ok)throw new Error('Lecture HTTP '+check.status);const remote=await check.json();const verified=remote.updatedAt===data.updatedAt;const message=verified?'Publication confirmée par lecture du serveur.':'Envoi accepté, mais le serveur renvoie une autre version. Réessayer après quelques instants.';if($('japMobileSyncStatus'))$('japMobileSyncStatus').textContent=message;alert(message);}
    }catch(e){if(force)alert('Publication ou vérification impossible : '+e.message);if($('japMobileSyncStatus'))$('japMobileSyncStatus').textContent='Synchronisation indisponible · vérifier la configuration';console.warn('[JAP Mobile]',e);}
  }
  function schedulePublish(){clearTimeout(publishTimer);publishTimer=setTimeout(publish,700);}
  function openSetup(){
    setTimeout(()=>{const message=lastPrivateStatus||localStorage.getItem('jap_dev_auto_intent_v1_status');if(message)privateStatus(message);},0);
    let modal=$('playerPortalModal');if(!modal){modal=document.createElement('div');modal.id='playerPortalModal';modal.className='modal-backdrop';modal.innerHTML=`<div class="modal"><h3>📱 Espace joueurs JAP</h3><p style="font-size:.82rem;color:var(--muted)">Configure la passerelle directement depuis cet appareil, téléphone ou ordinateur. La clé administrateur reste privée sur cet appareil ; le QR des joueurs ne contient qu’un identifiant de consultation.</p><label>Adresse du service JAP (Cloudflare Worker)</label><input id="japMobileEndpoint" type="url" placeholder="https://jap-sync.exemple.workers.dev" autocomplete="url" inputmode="url"><label>Clé administrateur</label><input id="japMobileSecret" type="password" placeholder="Clé définie dans le service" autocomplete="off"><label>Code du tournoi</label><div style="display:flex;gap:6px"><input id="japMobileRoom" type="text" placeholder="Généré automatiquement"><button class="btn btn-outline" type="button" onclick="regeneratePlayerRoom()">Nouveau code</button></div><div id="japMobileSyncStatus" class="score-entry-hint">Configuration utilisable sur téléphone. Les données joueurs publiées excluent téléphones, licences et paiements.</div><div id="japMobileQr" style="display:flex;justify-content:center;margin:12px 0"></div><button class="btn btn-outline" type="button" style="width:100%;margin-bottom:10px" onclick="printPlayerPortalQR()">🖨️ Imprimer le QR code</button><div style="border-top:1px solid var(--border);margin-top:14px;padding-top:12px"><strong>☁️ Sauvegarde privée de l’organisateur</strong><div id="japPrivateStatusCard"></div><p style="font-size:.8rem;color:var(--muted)">Transfère le tournoi complet entre tes appareils. Ces données restent privées et ne sont jamais publiées dans le QR joueurs.</p><div class="grid-2"><button class="btn btn-outline" type="button" onclick="japPrivateUpload()">⬆️ Envoyer le tournoi</button><button class="btn btn-outline" type="button" onclick="japPrivateDownload()">⬇️ Récupérer le tournoi</button></div><button class="btn btn-outline" style="width:100%;margin-top:8px" id="japAutoToggle" role="switch" aria-checked="false" onclick="japEnableAutoPilot()"><span class="jap-auto-copy"><strong id="japAutoTitle">Sauvegarde automatique inactive</strong><small id="japAutoHint">Activer la synchronisation</small></span><span class="jap-auto-track" aria-hidden="true"></span></button><details id="japConflictTools" hidden style="margin-top:10px"><summary style="font-weight:600;cursor:pointer">Résoudre un conflit</summary><button class="btn btn-outline" style="width:100%;margin-top:8px" onclick="japCompareConflict()">Comparer le conflit (DEV)</button><button class="btn btn-outline" style="width:100%;margin-top:8px" onclick="japMergeNames()">Fusionner les noms (DEV)</button><button class="btn btn-outline" style="width:100%;margin-top:8px" onclick="japMergeQuarterScores()">Fusionner / arbitrer les quarts (DEV)</button></details><div id="japConflictCard" hidden></div><pre hidden id="japConflictReport" style="white-space:pre-wrap;overflow-wrap:anywhere;max-height:45vh;overflow:auto;font-size:.8rem"></pre><div hidden id="japPrivateSyncStatus" class="score-entry-hint" style="margin-top:6px">Synchronisation privée non lancée sur cet appareil.</div></div><label style="display:block;border-top:1px solid var(--border);margin-top:16px;padding-top:14px">Annonce à diffuser aux joueurs</label><textarea id="japAnnouncementText" rows="2" placeholder="Pause déjeuner, changement de terrain, remise des prix…"></textarea><button class="btn btn-outline" style="width:100%;margin-top:6px" onclick="publishPlayerAnnouncement()">📣 Publier l’annonce</button><div class="grid-2"><button class="btn btn-outline" onclick="document.getElementById('playerPortalModal').classList.remove('open')">Fermer</button><button class="btn btn-primary" onclick="savePlayerPortalSetup()">Enregistrer & créer le QR</button></div><button class="btn btn-outline" style="width:100%;margin-top:8px" onclick="publishPlayerPortalNow()">🔄 Publier maintenant</button></div>`;document.body.appendChild(modal);const report=$('japConflictReport');if(report)new MutationObserver(decorateSyncReport).observe(report,{childList:true,characterData:true,subtree:true});}
    const cfg=load();$('japMobileEndpoint').value=cfg.endpoint||'';$('japMobileSecret').value=cfg.secret||'';$('japMobileRoom').value=cfg.room||roomCode();modal.classList.add('open');drawQR();privateStatus(lastPrivateStatus||'Synchronisation privée non lancée sur cet appareil.');decorateSyncReport();
  }
  function drawQR(){
    const cfg=load(),host=$('japMobileQr');if(!host)return;host.innerHTML='';
    const say=(message)=>{const p=document.createElement('p');p.className='score-entry-hint';p.style.textAlign='center';p.style.margin='4px';p.textContent=message;host.appendChild(p);};
    if(location.protocol!=='https:'){
      say('Pour créer un QR code utilisable par les téléphones des joueurs, JAP doit être publié sur une adresse HTTPS. Un fichier ouvert directement depuis l’ordinateur ne peut pas fournir un lien accessible aux autres appareils.');return;
    }
    if(!cfg.endpoint||!cfg.room){say('QR code en attente : renseigne l’adresse HTTPS du service JAP et le code du tournoi, puis enregistre.');return;}
    if(!window.QRCode){say('Le générateur QR n’a pas pu être chargé. Vérifie que qrcode.min.js est présent à côté de index.html.');return;}
    try{
      const url=new URL('joueurs.html',location.href);url.searchParams.set('room',cfg.room);url.searchParams.set('api',cfg.endpoint.replace(/\/$/,''));
      new QRCode(host,{text:url.href,width:220,height:220,correctLevel:QRCode.CorrectLevel.M});
      const note=document.createElement('p');note.className='score-entry-hint';note.style.textAlign='center';note.textContent='QR code de consultation · '+cfg.room;host.appendChild(note);
    }catch(e){say('Impossible de générer le QR code : vérifie l’adresse du service et l’hébergement HTTPS.');console.warn('[JAP QR]',e);}
  }
  window.openPlayerPortalSetup=openSetup;
  window.regeneratePlayerRoom=function(){if($('japMobileRoom'))$('japMobileRoom').value=roomCode();};
  window.printPlayerPortalQR=function(){
 const host=$('japMobileQr'),canvas=host?.querySelector('canvas'),img=host?.querySelector('img');if(!canvas&&!img)return alert('Crée d’abord le QR code.');
 const src=canvas?canvas.toDataURL('image/png'):img.src;
 document.getElementById('japPosterPreview')?.remove();
 const overlay=document.createElement('div');overlay.id='japPosterPreview';
 overlay.innerHTML=`<style>
 #japPosterPreview{position:fixed;inset:0;z-index:2147483647;background:#e2e8f0;overflow:auto;color:#102b42;font-family:Arial,sans-serif}
 #japPosterControls{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;padding:12px;background:white;position:sticky;top:0;z-index:2}
 #japPosterControls button{padding:10px;border:1px solid #94a3b8;border-radius:8px;background:white;color:#102b42;font-weight:bold}
 #japPosterSheet{box-sizing:border-box;width:min(100%,190mm);margin:12px auto;background:white;text-align:center;padding:8mm;--ink:#103650;--accent:#008b91;--pale:#e5f3f5;color:var(--ink);border:2px solid var(--ink)}
 #japPosterSheet.mono{--ink:#111;--accent:#111;--pale:#fff}
 #japPosterSheet h1{font-size:clamp(24px,5vw,42px);line-height:1.05;margin:12px 0;font-weight:900}
 #japPosterSheet .posterBrand{font-size:24px;font-weight:900;letter-spacing:1px;border-bottom:5px solid var(--accent);padding:12px}
 #japPosterSheet .posterScan{background:var(--pale);border:2px solid var(--accent);padding:10px;border-radius:12px;font-weight:bold}
 #japPosterSheet img{display:block;width: min(100%,90mm);height:auto;aspect-ratio:1;margin:8mm auto;padding:5mm;box-sizing:border-box;background:white;border:2px solid var(--accent);border-radius:12px;image-rendering:pixelated}
 #japPosterSheet .posterGrid{display:grid;grid-template-columns:1fr 1fr;gap:8px}
 #japPosterSheet .posterGrid div{border:1px solid var(--accent);border-radius:10px;background:var(--pale);padding:14px 5px;font-weight:bold}
 #japPosterSheet .posterFoot{border-top:5px solid var(--accent);margin-top:20px;padding:16px;font-weight:bold;font-size:20px}
 #japPosterSheet{--coral:#fa735f;padding:6mm;overflow:hidden}
 #japPosterSheet.mono{--coral:#111}
 #japPosterSheet .posterBrand{display:flex;align-items:center;justify-content:center;gap:14px;background:var(--ink);color:white;padding:12px 8px;border-bottom:6px solid var(--accent);font-style:italic}
 #japPosterSheet .posterBrand svg{width:46px;height:46px;flex:none}
 #japPosterSheet .posterBrand b{color:var(--coral)}
 #japPosterSheet h1{font-style:italic;letter-spacing:-.7px;margin:12px 0 6px}
 #japPosterSheet h2{margin:6px 0;font-size:21px}
 #japPosterDate{margin:4px 0 12px}
 #japPosterSheet .posterScan{background:var(--accent);color:white;border:0}
 #japPosterSheet .posterArena{position:relative;isolation:isolate;overflow:hidden;background:linear-gradient(155deg,transparent 58%,var(--pale) 58%,var(--pale) 63%,transparent 63%);margin:4mm 0}
 #japPosterSheet .posterCourt{position:absolute;inset:0;width:100%;height:100%;z-index:-1;color:var(--accent);opacity:.22}
 #japPosterSheet img{width:min(100%,86mm);margin:3mm auto;padding:5mm;border:3px solid var(--accent)}
 #japPosterSheet .posterGrid div{display:flex;align-items:center;justify-content:flex-start;text-align:left;gap:10px;padding:10px;font-size:15px}
 #japPosterSheet .posterGrid svg{width:30px;height:30px;flex:none;color:var(--accent)}
 #japPosterSheet .posterFoot{background:var(--ink);color:white;border-top:5px solid var(--coral);margin-top:12px;padding:12px;font-style:italic}
 #japPosterSheet.mono .posterBrand,#japPosterSheet.mono .posterFoot,#japPosterSheet.mono .posterScan{background:white;color:#111;border:2px solid #111}
 #japPosterSheet.mono .posterArena{background:white}
 #japPosterSheet.mono .posterCourt{opacity:.13}
 @media print{@page{size:A4 portrait;margin:10mm}body:has(#japPosterPreview)>*:not(#japPosterPreview){display:none!important}#japPosterPreview{position:static!important;overflow:visible!important;background:white!important}#japPosterControls{display:none!important}#japPosterSheet{width:190mm!important;margin:0!important;break-inside:avoid;print-color-adjust:exact;-webkit-print-color-adjust:exact}#japPosterSheet h1{font-size:36px}}
 </style><div id="japPosterControls"><button data-mode="color">Couleur</button><button data-mode="mono">Noir et blanc</button><button id="japPosterPrint" disabled>Imprimer / PDF</button><button id="japPosterClose">Fermer</button></div><article id="japPosterSheet"><div class="posterBrand"><svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><ellipse cx="19" cy="12" rx="9" ry="11" transform="rotate(35 19 12)"/><path d="M12 20L5 29"/><path d="M16 8h.1M22 8h.1M13 13h.1M19 13h.1M24 13h.1M17 18h.1"/></svg><span>JAP PADEL <b>PRO</b></span></div><h1>SUIVEZ VOTRE TOURNOI</h1><h2 id="japPosterName"></h2><p id="japPosterDate"></p><div class="posterScan">Scannez avec votre téléphone</div><div class="posterArena"><svg class="posterCourt" viewBox="0 0 400 200" preserveAspectRatio="none" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2"><path d="M0 180L110 40H290L400 180ZM55 110H345M200 40V180M0 180V60L110 10H290L400 60V180M0 60H400"/><path d="M20 50V180M40 40V155M60 30V130M340 30V130M360 40V155M380 50V180"/></svg><img id="japPosterQR" alt="QR code de l’espace joueurs"></div><div class="posterGrid"><div><svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="7" width="24" height="22" rx="3"/><path d="M4 13H28M10 3V10M22 3V10M10 19H13M19 19H22M10 24H13"/></svg><span>Horaires des matchs</span></div><div><svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5H28V27H4ZM4 16H28M16 5V27M9 5V27M23 5V27"/></svg><span>Attribution des terrains</span></div><div><svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 4H22V13Q22 21 16 21Q10 21 10 13ZM10 7H4V12Q4 17 10 17M22 7H28V12Q28 17 22 17M16 21V27M9 28H23"/></svg><span>Résultats et classements</span></div><div><svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12H12L26 5V25L12 18H4ZM9 18L12 28H17L14 19M29 10V20"/></svg><span>Annonces du JAP</span></div></div><div class="posterFoot">Bon tournoi à toutes et à tous !</div></article>`;
 document.body.appendChild(overlay);const sheet=$('japPosterSheet'),qr=$('japPosterQR'),print=$('japPosterPrint');$('japPosterName').textContent=state.name||'Tournoi JAP';$('japPosterDate').textContent=[state.category,(/^\d{4}-\d{2}-\d{2}$/.test(state.date||'')?new Date(state.date+'T12:00:00').toLocaleDateString('fr-FR',{day:'numeric',month:'long',year:'numeric'}):state.date)].filter(Boolean).join(' · ');overlay.querySelectorAll('[data-mode]').forEach(btn=>btn.onclick=()=>sheet.classList.toggle('mono',btn.dataset.mode==='mono'));$('japPosterClose').onclick=()=>overlay.remove();print.onclick=()=>window.print();qr.onload=()=>{print.disabled=false;};qr.onerror=()=>alert('Impossible de charger le QR code.');qr.src=src;if(qr.complete&&qr.naturalWidth)print.disabled=false;
 };
 window.savePlayerPortalSetup=function(){const cfg={endpoint:$('japMobileEndpoint').value.trim(),secret:$('japMobileSecret').value.trim(),room:$('japMobileRoom').value.trim().toUpperCase()};if(!cfg.endpoint||!cfg.secret||!cfg.room){alert('Renseigne l’adresse du service, la clé administrateur et le code du tournoi.');return;}try{new URL(cfg.endpoint)}catch(e){alert('Adresse du service invalide.');return;}save(cfg);drawQR();publish();};
  window.publishPlayerPortalNow=()=>publish(true);

  // Synchronisation privée explicite : aucune donnée complète n'est envoyée automatiquement.
  const privateRevisionKey=room=>'jap_private_revision_v1_'+room;
  const privateDeviceKey=room=>'jap_private_device_v1_'+room;
  function compactSync(message){const m=message.match(/révision (\d+)(?: · (\d\d:\d\d:\d\d))?/);if(/^(Synchronisé|Tournoi actualisé|Sauvegarde automatique réussie)/.test(message)&&m)return ' · R'+m[1]+(m[2]?' '+m[2]:'');if(/^Conflit/.test(message))return ' · Conflit sync';if(/non activée/.test(message))return ' · Sync inactive';if(/Hors connexion|Réseau indisponible/.test(message))return ' · Hors ligne';return ' · Sync : '+(/arrêtée|refusée|impossible|Conflit/.test(message)?'alerte':'en attente');} let lastPrivateStatus=''; function privateStatus(message){lastPrivateStatus=message;const toggle=$('japAutoToggle');if(toggle){toggle.setAttribute('aria-checked',String(!!autoSession));const offline=/Hors connexion|Réseau indisponible/i.test(message),bad=/Conflit|refus|impossible|erreur|échou/i.test(message);toggle.dataset.tone=bad?'bad':autoSession?(offline?'warn':'ok'):'off';const title=$('japAutoTitle'),hint=$('japAutoHint');if(title)title.textContent=bad?'Synchronisation en alerte':autoSession?'Sauvegarde automatique active':'Sauvegarde automatique inactive';if(hint)hint.textContent=bad?'Intervention nécessaire':offline&&autoSession?'Hors connexion · sauvegarde locale':autoSession?'Synchronisation activée':'Activer la synchronisation';}const tools=$('japConflictTools');if(tools){let active=false;try{const cfg=load(),slot=localStorage.getItem('jap_active_slot')||'1',saved=JSON.parse(localStorage.getItem('jap_dev_conflict_'+slot)||'null');active=!!(!autoSession&&saved&&saved.room===cfg.room&&saved.endpoint===cfg.endpoint&&saved.slot===slot);}catch(e){}tools.hidden=!active;if(!active)tools.open=false;}const el=$('japPrivateSyncStatus');if(el&&el.textContent!==message)el.textContent=message;const card=$('japPrivateStatusCard');if(card){const bad=/Conflit|refus|impossible|arrêtée/.test(message),offline=/Hors connexion|Réseau indisponible/.test(message),ok=/Synchronisé|réussie|actualisé|activée/.test(message)&&!/désactivée/i.test(message)&&!bad&&!offline;syncCard(card,bad?'Synchronisation interrompue':offline?'Hors connexion':ok?'Synchronisation réussie':'Synchronisation privée',message,bad?'bad':offline?'warn':ok?'ok':'info');}const badge=$('japSyncIndicator');if(badge&&badge.textContent!==message){badge.textContent=message;badge.title=message;const host=$('headerSub');if(host){host.dataset.japSync=compactSync(message);host.title=message;}}}
  function syncCard(host,title,body,tone,detail=''){
    if(!host)return;host.replaceChildren();host.className='jap-sync-card '+tone;
    const h=document.createElement('strong');h.textContent=({ok:'✓',warn:'⚠',bad:'⚠',info:'ⓘ'})[tone]+'  '+title;host.appendChild(h);
    const p=document.createElement('div');p.textContent=body;host.appendChild(p);
    if(detail){const d=document.createElement('details'),summary=document.createElement('summary'),pre=document.createElement('pre');summary.textContent='Détails techniques';pre.textContent=detail;d.append(summary,pre);host.appendChild(d);}
  }
  function decorateSyncReport(){
    const raw=$('japConflictReport'),host=$('japConflictCard');if(!raw||!host)return;
    const value=raw.textContent||'';if(!value){host.hidden=true;return;}host.hidden=false;
    const bad=value.includes('CONFLIT SPORTIF'),ok=/Fusion (scores|noms).*réussie|Conflit résolu/.test(value);
    const counts=value.match(/Conflits : (\d+)/),sport=value.split('\n').filter(x=>/^(Local → Cloud|Cloud → Local)/.test(x));
    const body=bad?(sport.join('\n')||value.split('CONFLIT SPORTIF')[1].trim()):value.split('\n')[0];
    syncCard(host,bad?'Conflit sportif — fusion interdite':ok?'Opération réussie':'Comparaison des versions',body,bad?'bad':ok?'ok':'info',value);
    if(counts){const p=document.createElement('div');p.textContent='Conflits de données : '+counts[1]+' · Alertes sportives : '+sport.length;host.insertBefore(p,host.querySelector('details'));}
  }
  function archiveResolvedConflict(session){
    const key='jap_dev_conflict_'+session.slot;
    try{const raw=localStorage.getItem(key);if(!raw)return;const saved=JSON.parse(raw);
      if(saved.room!==session.room||saved.endpoint!==session.endpoint||saved.slot!==session.slot||saved.revision>=session.revision)return;
      localStorage.setItem('jap_dev_resolved_conflict_'+session.slot+'_'+Date.now(),raw);localStorage.removeItem(key);
      const out=$('japConflictReport');if(out)out.textContent='Conflit résolu · R'+session.revision;
    }catch(e){console.warn('Archivage du conflit impossible',e);}
  }
  function privateConfig(){const cfg=load();if(!cfg.endpoint||!cfg.secret||!cfg.room)throw new Error('Configure d’abord l’adresse du service, la clé et le code du tournoi.');return cfg;}
  function privateUrl(cfg){return cfg.endpoint.replace(/\/$/,'')+'/api/private/'+encodeURIComponent(cfg.room);}
  function validPrivateState(x){return !!(x&&Array.isArray(x.teams)&&x.teams.length>=5&&x.teams.length<=16&&Number.isInteger(Number(x.size))&&Number(x.size)>=5&&Number(x.size)<=16&&x.matches&&typeof x.matches==='object'&&!Array.isArray(x.matches)&&x.formats&&typeof x.formats==='object'&&x.baremes&&typeof x.baremes==='object'&&x.teams.every(t=>t&&t.p1&&t.p2));}
  function privateDeviceId(room){const key=privateDeviceKey(room);let id=localStorage.getItem(key);if(!id){id=crypto.randomUUID?crypto.randomUUID():roomCode()+'-'+Date.now().toString(36);localStorage.setItem(key,id);}return id;}
  async function privateRequest(cfg,method,body){const response=await fetch(privateUrl(cfg),{method,headers:{'Content-Type':'application/json','Authorization':'Bearer '+cfg.secret},...(body?{body:JSON.stringify(body)}:{})});let data={};try{data=await response.json();}catch(e){}return {response,data};}

  // DEV pilot: explicit activation for the dedicated fictitious room only.
  let autoSession=null,autoBusy=false,autoTimer=null,manualBusy=false;
  const autoKey='jap_dev_auto_intent_v1';
  function autoStop(message){if(autoSession&&/^Conflit/.test(message)){const a=autoSession;try{localStorage.setItem('jap_dev_conflict_'+a.slot,JSON.stringify({room:a.room,endpoint:a.endpoint,slot:a.slot,revision:a.revision,last:a.last,local:JSON.stringify(state),uncertain:a.uncertain||null,at:new Date().toISOString()}));}catch(e){message+=' — référence non enregistrée (stockage indisponible).';}}autoSession=null;clearTimeout(autoTimer);localStorage.removeItem(autoKey);localStorage.setItem(autoKey+'_status',message);privateStatus(message);}
  function rememberAuto(session){localStorage.removeItem(autoKey+'_status');localStorage.setItem(autoKey,JSON.stringify({room:session.room,endpoint:session.endpoint,slot:session.slot,revision:session.revision,last:session.last,uncertain:session.uncertain||null}));}
  function autoSchedule(){clearTimeout(autoTimer);if(autoSession)autoTimer=setTimeout(autoTick,2500);}
  async function autoTick(){
    const session=autoSession;if(!session)return;if(autoBusy||manualBusy){autoSchedule();return;}
    const cfg=load();
    if(cfg.room!==session.room||cfg.endpoint!==session.endpoint||cfg.secret!==session.secret||state.name!==session.name||state.teams!==session.teams||(localStorage.getItem('jap_active_slot')||'1')!==session.slot){autoStop('Sauvegarde automatique désactivée : tournoi ou configuration modifié.');return;}
    if(!validPrivateState(state))return;
    const payload=JSON.stringify(state);const clean=samePrivatePayload(payload,session.last)&&!session.uncertain;
    if(!navigator.onLine){privateStatus(clean?'Hors connexion · données locales conservées':'Hors connexion · modifications locales en attente');autoTimer=setTimeout(autoTick,10000);return;}
    autoBusy=true;if(!clean)privateStatus('Sauvegarde automatique en cours…');
    try{
      if(session.uncertain||session.verify||clean){
        const check=await privateRequest(cfg,'GET');
        if(!check.response.ok){autoStop('Reprise refusée : lecture cloud HTTP '+check.response.status);return;}
        if(autoSession!==session||state.teams!==session.teams||JSON.stringify(load())!==JSON.stringify(cfg)||(localStorage.getItem('jap_active_slot')||'1')!==session.slot)return;
        if(clean&&check.data.revision>session.revision){
          if(!validPrivateState(check.data.state)||check.data.state.name!==session.name||!Number.isInteger(check.data.revision)||!samePrivatePayload(JSON.stringify(state),session.last)){autoStop('Conflit : données locales conservées.');return;}
          const active=document.activeElement;if(active&&(/^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName)||active.isContentEditable)){privateStatus('Nouvelle révision disponible · saisie en cours');return;}
          localStorage.setItem('jap_dev_before_pull_'+session.slot,JSON.stringify(state));
          state=check.data.state;session.teams=state.teams;session.last=JSON.stringify(state);session.revision=check.data.revision;session.verify=false;rememberAuto(session);localStorage.setItem(privateRevisionKey(cfg.room),String(session.revision));saveState();renderAll();privateStatus('Tournoi actualisé · révision '+session.revision+' · '+new Date().toLocaleTimeString('fr-FR'));return;
        }
        const comparable=x=>{const copy=JSON.parse(JSON.stringify(x));for(const m of Object.values(copy.matches||{})){if(m&&typeof m==='object'){delete m.estStartMin;delete m.estTime;delete m.isResting;}}return copy;};
        const equal=(a,b)=>validPrivateState(a)&&validPrivateState(b)&&JSON.stringify(canonicalPrivate(comparable(a)))===JSON.stringify(canonicalPrivate(comparable(b)));
        if(session.uncertain&&check.data.revision===session.revision+1&&equal(check.data.state,JSON.parse(session.uncertain))){
          session.revision=check.data.revision;session.last=session.uncertain;rememberAuto(session);
          localStorage.setItem(privateRevisionKey(cfg.room),String(session.revision));
        }else if(check.data.revision!==session.revision||(session.verify&&!equal(check.data.state,JSON.parse(session.last)))){autoStop('Conflit au retour réseau : données locales conservées.');return;}
        session.uncertain=null;session.verify=false;rememberAuto(session);
        if(samePrivatePayload(payload,session.last)){archiveResolvedConflict(session);privateStatus('Synchronisé · révision '+session.revision+' · '+new Date().toLocaleTimeString('fr-FR'));return;}
      }
      session.uncertain=payload;
      rememberAuto(session);
      const result=await privateRequest(cfg,'PUT',{expectedRevision:session.revision,deviceId:privateDeviceId(cfg.room),state:JSON.parse(payload)});
      if(result.response.status===409){autoStop('Conflit : sauvegarde automatique arrêtée. Données locales conservées.');return;}
      if(!result.response.ok)throw Error(result.data.error||('HTTP '+result.response.status));
      session.revision=result.data.revision;session.last=payload;session.uncertain=null;rememberAuto(session);
      localStorage.setItem(privateRevisionKey(cfg.room),String(session.revision));
      privateStatus('Sauvegarde automatique réussie · révision '+session.revision);
    }catch(e){if(e instanceof TypeError||!navigator.onLine){privateStatus('Réseau indisponible · modifications locales en attente');clearTimeout(autoTimer);autoTimer=setTimeout(autoTick,10000);}else autoStop('Sauvegarde automatique arrêtée : '+e.message+' — données locales conservées.');}
    finally{autoBusy=false;if(autoSession===session&&JSON.stringify(state)!==payload)autoSchedule();}
  }
  function samePrivatePayload(a,b){
    const normalize=raw=>{const copy=JSON.parse(raw);for(const m of Object.values(copy.matches||{})){if(m&&typeof m==='object'){delete m.estStartMin;delete m.estTime;delete m.isResting;}}return JSON.stringify(canonicalPrivate(copy));};
    return normalize(a)===normalize(b);
  }
  function canonicalPrivate(value){if(Array.isArray(value))return value.map(canonicalPrivate);if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonicalPrivate(value[k])]));return value;}
  async function enableAutoPilot(resume=false){
    if(autoBusy||manualBusy)return;
    if(autoSession){if(!resume)autoStop('Sauvegarde automatique désactivée.');return;}
    const cfg=load();
    if(cfg.room!=='TEST-SYNC-AUTO'||state.name!=='TEST-SYNC-AUTO'||cfg.endpoint.replace(/\/$/,'')!=='https://jap-tournoi-api-dev.ch-coustillas.workers.dev'){privateStatus('Essai automatique réservé à TEST-SYNC-AUTO sur DEV.');return;}
    if(resume){
      let saved;try{saved=JSON.parse(localStorage.getItem(autoKey)||'null');}catch(e){}
      if(saved&&typeof saved.last==='string'){
        const slot=localStorage.getItem('jap_active_slot')||'1';
        if(saved.room!==cfg.room||saved.endpoint!==cfg.endpoint||saved.slot!==slot||!Number.isInteger(saved.revision)||saved.revision<1||!validPrivateState(state)){autoStop('Reprise automatique refusée : configuration différente. Données locales conservées.');return;}
        try{
          if(!validPrivateState(JSON.parse(saved.last))||(saved.uncertain&&!validPrivateState(JSON.parse(saved.uncertain))))throw Error('invalid');
        }catch(e){autoStop('Reprise refusée : référence locale invalide. Données locales conservées.');return;}
        autoSession={...cfg,name:state.name,teams:state.teams,slot,revision:saved.revision,last:saved.last,uncertain:saved.uncertain||null,verify:true};
        privateStatus(navigator.onLine?'Vérification de la reprise automatique…':'Hors connexion · reprise locale, vérification cloud en attente');
        autoSchedule();return;
      }
      autoStop('Reprise V14 refusée : référence locale absente ou incomplète. Données locales conservées.');return;
    }
    manualBusy=true;
    try{
      const payload=JSON.stringify(state),teams=state.teams;
      const {response,data}=await privateRequest(cfg,'GET');
      const comparable=x=>{const copy=JSON.parse(JSON.stringify(x));for(const m of Object.values(copy.matches||{})){if(m&&typeof m==='object'){delete m.estStartMin;delete m.estTime;delete m.isResting;}}return copy;};
      const local=comparable(JSON.parse(payload));
      if(resume){let saved;try{saved=JSON.parse(localStorage.getItem(autoKey)||'null');}catch(e){}if(!saved||saved.room!==cfg.room||saved.endpoint!==cfg.endpoint||saved.slot!==(localStorage.getItem('jap_active_slot')||'1')||saved.revision!==data.revision){autoStop('Reprise automatique refusée : révision ou configuration différente. Données locales conservées.');return;}}
      if(!response.ok){privateStatus('Activation refusée : lecture cloud HTTP '+response.status);return;}
      if(JSON.stringify(state)!==payload||state.teams!==teams){privateStatus('Activation refusée : état local modifié pendant la lecture.');return;}
      if(JSON.stringify(load())!==JSON.stringify(cfg)){privateStatus('Activation refusée : configuration modifiée pendant la lecture.');return;}
      if(!validPrivateState(data.state)||!Number.isInteger(data.revision)||data.revision<1){privateStatus('Activation refusée : sauvegarde cloud invalide.');return;}
      const remote=comparable(data.state);
      const different=[...new Set([...Object.keys(local),...Object.keys(remote)])].filter(k=>JSON.stringify(canonicalPrivate(local[k]))!==JSON.stringify(canonicalPrivate(remote[k])));
      if(different.length){const fields=new Set();if(different.includes('matches')){for(const id of new Set([...Object.keys(local.matches||{}),...Object.keys(data.state?.matches||{})])){const a=local.matches?.[id]||{},b=data.state?.matches?.[id]||{};for(const k of new Set([...Object.keys(a),...Object.keys(b)])){if(JSON.stringify(canonicalPrivate(a[k]))!==JSON.stringify(canonicalPrivate(b[k])))fields.add(k);}}}privateStatus('Activation refusée : champs différents — '+different.join(', ')+(fields.size?' ; détails rencontres : '+[...fields].join(', '):''));return;}
      autoSession={...cfg,name:state.name,teams,slot:localStorage.getItem('jap_active_slot')||'1',revision:data.revision,last:payload};
      rememberAuto(autoSession);archiveResolvedConflict(autoSession);
      privateStatus((resume?'Sauvegarde automatique réactivée':'Sauvegarde automatique activée')+' · révision '+data.revision);
    }catch(e){privateStatus('Activation impossible : '+e.message);}
    finally{manualBusy=false;if(resume&&!autoSession)localStorage.removeItem(autoKey);}
  }
  window.addEventListener('online',()=>{if(autoSession)autoSchedule();});
  setInterval(()=>{if(autoSession&&!autoBusy&&!manualBusy&&!document.hidden)autoTick();},15000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&autoSession)autoSchedule();});
  window.addEventListener('load',()=>{if(load().room!=='TEST-SYNC-AUTO')return;const el=document.createElement('div');el.id='japSyncIndicator';el.setAttribute('role','status');el.style.cssText='font-size:.70rem;line-height:1.3;margin-top:3px;color:#fff;height:2.6em;overflow:hidden;overflow-wrap:anywhere;font-variant-numeric:tabular-nums;';el.textContent=lastPrivateStatus||'Synchronisation automatique DEV non activée';const host=$('headerSub');if(host){el.style.display='none';document.body.appendChild(el);host.dataset.japSync=compactSync(el.textContent);host.title=el.textContent;const css=document.createElement('style');css.textContent='#headerSub[data-jap-sync]{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-variant-numeric:tabular-nums} #headerSub[data-jap-sync]::after{content:attr(data-jap-sync);color:#fff;font-size:.68rem} header>div:first-child{min-width:0} #japExtBar label{color:#dce7ef!important} @media(max-width:600px){header:has(#headerSub[data-jap-sync]){display:grid!important;grid-template-columns:minmax(0,1fr);gap:6px!important} header:has(#headerSub[data-jap-sync])>div:first-child{width:100%} header:has(#headerSub[data-jap-sync])>div:last-child{justify-content:space-between!important;flex-wrap:nowrap!important;width:100%} header:has(#headerSub[data-jap-sync]) #headerTitle{white-space:nowrap;overflow:hidden;text-overflow:ellipsis} header #headerSub[data-jap-sync]{display:block!important;font-size:.65rem!important} #japExtBar{flex-wrap:nowrap!important} #japExtBar label{display:none} #japExtBar select{max-width:100px!important}}';document.head.appendChild(css);}},{once:true});
  function sportingDependencies(base,local,remote){
    const warnings=new Set();
    const ids=Object.keys(base.matches||{});
    const played=m=>m&&(m.start||m.startTs||m.end||m.endTs||m.winner||m.scoreA||m.scoreB||(m.wo&&m.wo!=='NONE'));
    const depends=(id,target,seen=new Set())=>{
      if(seen.has(id))return false;seen.add(id);
      const m=base.matches[id];if(!m)return false;
      return [m.srcA,m.srcB].some(code=>typeof code==='string'&&/^[WL]:/.test(code)&&(code.slice(2)===target||depends(code.slice(2),target,seen)));
    };
    for(const [a,b,label] of [[local,remote,'Local → Cloud'],[remote,local,'Cloud → Local']]){
      for(const id of ids){
        const old=base.matches[id],next=a.matches[id];
        if(!next||old.winner===next.winner)continue;
        for(const child of ids)if(child!==id&&played(b.matches[child])&&depends(child,id))warnings.add(label+' : '+id+' modifie la qualification de '+child+' déjà joué ou commencé.');
      }
    }
    return [...warnings];
  }
  window.addEventListener('load',()=>{const css=document.createElement('style');css.textContent='#japAutoToggle{display:flex;align-items:center;justify-content:space-between;gap:12px;text-align:left;padding:12px;--auto-tone:#64748b}#japAutoToggle[data-tone=ok]{--auto-tone:#087443}#japAutoToggle[data-tone=warn]{--auto-tone:#a65b00}#japAutoToggle[data-tone=bad]{--auto-tone:#b91c1c}#japAutoToggle .jap-auto-copy{display:flex;flex-direction:column;gap:4px;min-width:0}#japAutoTitle{color:var(--auto-tone);font-size:.88rem}#japAutoHint{color:var(--muted);font-size:.75rem;font-weight:400}#japAutoToggle .jap-auto-track{width:46px;height:26px;border-radius:20px;background:var(--auto-tone);position:relative;flex:none}#japAutoToggle .jap-auto-track::after{content:"";position:absolute;left:4px;top:4px;width:18px;height:18px;background:white;border-radius:50%}#japAutoToggle[aria-checked=true] .jap-auto-track::after{left:24px}.jap-sync-card{border:1px solid #cbd5e1;border-radius:12px;padding:12px;margin:8px 0;background:#f8fafc;color:#243647;font-size:.86rem;overflow-wrap:anywhere;white-space:pre-line}.jap-sync-card strong{display:block;font-size:1rem;margin-bottom:6px;color:#245b91}.jap-sync-card.ok strong{color:#087443}.jap-sync-card.warn strong{color:#925300}.jap-sync-card.bad{border-color:#dc2626}.jap-sync-card.bad strong{color:#b91c1c;font-size:1.08rem}.jap-sync-card details{margin-top:8px}.jap-sync-card summary{cursor:pointer;color:#475569}.jap-sync-card pre{white-space:pre-wrap;overflow-wrap:anywhere;max-height:35vh;overflow:auto;font-size:.76rem}#japConflictReport[hidden],#japPrivateSyncStatus[hidden]{display:none!important}';document.head.appendChild(css);},{once:true});
  window.addEventListener('load',()=>{const h=$('headerTitle');if(h){const v=document.createElement('span');v.textContent='DEV V36';v.style.cssText='display:inline-block;margin-left:6px;font-size:10px;font-weight:600;color:#fff;vertical-align:middle';h.after(v);}},{once:true});
  window.japCompareConflict=async()=>{
    const out=$('japConflictReport');if(!out)return;
    const cfg=load(),slot=localStorage.getItem('jap_active_slot')||'1';
    out.textContent='Lecture des versions…';
    try{
      if(cfg.room!=='TEST-SYNC-AUTO'||state.name!==cfg.room||cfg.endpoint.replace(/\/$/,'')!=='https://jap-tournoi-api-dev.ch-coustillas.workers.dev')throw Error('Comparaison réservée au test DEV.');
      const saved=JSON.parse(localStorage.getItem('jap_dev_conflict_'+slot)||'null');
      if(!saved||saved.room!==cfg.room||saved.endpoint!==cfg.endpoint||saved.slot!==slot)throw Error('Aucune référence de conflit disponible.');
      const base=JSON.parse(saved.last),local=JSON.parse(JSON.stringify(state));
      const {response,data}=await privateRequest(cfg,'GET');
      if(!response.ok||!validPrivateState(data.state)||data.state.name!==cfg.room||!Number.isInteger(data.revision)||data.revision<saved.revision)throw Error('Version cloud invalide.');
      if(JSON.stringify(load())!==JSON.stringify(cfg)||(localStorage.getItem('jap_active_slot')||'1')!==slot||!samePrivatePayload(JSON.stringify(state),JSON.stringify(local)))throw Error('Contexte modifié, relancer la comparaison.');
      if(!validPrivateState(base)||base.name!==cfg.room)throw Error('Référence commune invalide.');
      const normalize=x=>{for(const m of Object.values(x.matches||{})){if(m&&typeof m==='object'){delete m.estStartMin;delete m.estTime;delete m.isResting;}}return x;};
      const equal=(a,b)=>JSON.stringify(canonicalPrivate(a))===JSON.stringify(canonicalPrivate(b));
      const lines=[],counts=[0,0,0,0];
      const show=x=>x===undefined?'(absent)':JSON.stringify(x);
      function walk(a,b,c,p){
        if(equal(a,b)&&equal(a,c))return;
        const values=[a,b,c];
        if(values.every(x=>x&&typeof x==='object'&&!Array.isArray(x))||values.every(Array.isArray)&&a.length===b.length&&a.length===c.length){
          for(const k of new Set(values.flatMap(Object.keys)))walk(a[k],b[k],c[k],p.concat(k));return;
        }
        const n=equal(b,c)?3:equal(a,c)?0:equal(a,b)?1:2;counts[n]++;
        lines.push(['LOCAL','CLOUD','CONFLIT','IDENTIQUE'][n]+' · '+p.join(' / ')+'\n  R'+saved.revision+' : '+show(a)+'\n  Local : '+show(b)+'\n  Cloud : '+show(c));
      }
      const sporting=sportingDependencies(base,local,data.state);
      walk(normalize(base),normalize(local),normalize(data.state),[]);
      out.textContent='DEV V36 · Référence R'+saved.revision+' · Cloud R'+data.revision+'\nLocal : '+counts[0]+' | Cloud : '+counts[1]+' | Conflits : '+counts[2]+' | Identiques : '+counts[3]+'\n\n'+(sporting.length?'CONFLIT SPORTIF — fusion interdite\n'+sporting.join('\n')+'\n\n':'')+(lines.join('\n\n')||'Aucune différence.');
    }catch(e){out.textContent='Comparaison impossible : '+e.message;}
  };
  window.japMergeNames=async()=>{
    const out=$('japConflictReport');if(!out||manualBusy||autoBusy||autoSession)return;
    manualBusy=true;
    try{
      const cfg=load(),slot=localStorage.getItem('jap_active_slot')||'1',raw=JSON.stringify(state);
      const stable=()=>JSON.stringify(load())===JSON.stringify(cfg)&&(localStorage.getItem('jap_active_slot')||'1')===slot&&samePrivatePayload(JSON.stringify(state),raw);
      if(cfg.room!=='TEST-SYNC-AUTO'||state.name!==cfg.room||cfg.endpoint.replace(/\/$/,'')!=='https://jap-tournoi-api-dev.ch-coustillas.workers.dev')throw Error('DEV uniquement.');
      const saved=JSON.parse(localStorage.getItem('jap_dev_conflict_'+slot)||'null');
      if(!saved||saved.room!==cfg.room||saved.endpoint!==cfg.endpoint||saved.slot!==slot)throw Error('Référence absente.');
      const base=JSON.parse(saved.last),local=JSON.parse(raw);
      const {response,data}=await privateRequest(cfg,'GET');
      if(!response.ok||!validPrivateState(base)||!validPrivateState(local)||!validPrivateState(data.state)||base.name!==cfg.room||data.state.name!==cfg.room||!Number.isInteger(data.revision)||data.revision<=saved.revision||!stable())throw Error('Contexte ou révision invalide.');
      const remote=data.state,merged=JSON.parse(JSON.stringify(remote));
      const strip=x=>{const y=JSON.parse(JSON.stringify(x));for(const t of y.teams)for(const p of ['p1','p2'])delete t[p].name;return JSON.stringify(y);};
      if(!samePrivatePayload(strip(base),strip(local))||!samePrivatePayload(strip(base),strip(remote)))throw Error('Autres modifications détectées : fusion refusée.');
      const changes=[];
      for(let i=0;i<base.teams.length;i++)for(const p of ['p1','p2']){
        const a=base.teams[i][p].name,b=local.teams[i][p].name,c=remote.teams[i][p].name;
        if(![a,b,c].every(x=>typeof x==='string'))throw Error('Nom invalide.');
        let v=b!==a?b:c;
        if(b!==a&&c!==a&&b!==c){const choice=prompt('Équipe '+(i+1)+' '+p+' — conflit de nom\nRéférence : '+a+'\n1 = Local : '+b+'\n2 = Cloud : '+c+'\nSaisir 1 ou 2. Annuler pour ne rien modifier.');if(choice!=='1'&&choice!=='2')throw Error('Arbitrage annulé : aucune écriture.');v=choice==='1'?b:c;}merged.teams[i][p].name=v;
        if(v!==a||v!==b||v!==c)changes.push('Équipe '+(i+1)+' '+p+' : '+a+' → '+v);
      }
      if(!changes.length)throw Error('Aucune modification à fusionner.');
      if(!confirm('Fusion des noms uniquement · Cloud R'+data.revision+'\n'+changes.join('\n')+'\nConfirmer ?'))return;
      if(!stable())throw Error('État local modifié.');
      const backupKey='jap_dev_merge_backup_'+slot+'_'+Date.now();
      localStorage.setItem(backupKey,JSON.stringify({base,local,remote,merged,revision:data.revision,room:cfg.room}));
      const result=await privateRequest(cfg,'PUT',{expectedRevision:data.revision,deviceId:privateDeviceId(cfg.room),state:merged});
      if(!result.response.ok||result.data.revision!==data.revision+1)throw Error('Fusion non confirmée. Ne pas réessayer avant comparaison.');
      if(!stable())throw Error('Cloud fusionné mais contexte local modifié. Sauvegardes conservées.');
      state=merged;saveState();renderAll();localStorage.setItem(privateRevisionKey(cfg.room),String(result.data.revision));
      out.textContent='Fusion réussie · R'+result.data.revision+'\n'+changes.join('\n');
      privateStatus('Tournoi actualisé · révision '+result.data.revision);
    }catch(e){out.textContent='Fusion : '+e.message;}
    finally{manualBusy=false;}
  };
  window.japMergeQuarterScores=async()=>{
    const out=$('japConflictReport');if(!out||manualBusy||autoBusy||autoSession)return;
    manualBusy=true;
    try{
      const cfg=load(),slot=localStorage.getItem('jap_active_slot')||'1',raw=JSON.stringify(state);
      const stable=()=>JSON.stringify(load())===JSON.stringify(cfg)&&(localStorage.getItem('jap_active_slot')||'1')===slot&&samePrivatePayload(JSON.stringify(state),raw);
      if(cfg.room!=='TEST-SYNC-AUTO'||state.name!==cfg.room||cfg.endpoint.replace(/\/$/,'')!=='https://jap-tournoi-api-dev.ch-coustillas.workers.dev')throw Error('DEV uniquement.');
      const saved=JSON.parse(localStorage.getItem('jap_dev_conflict_'+slot)||'null');
      if(!saved||saved.room!==cfg.room||saved.endpoint!==cfg.endpoint||saved.slot!==slot)throw Error('Référence absente.');
      const base=JSON.parse(saved.last),local=JSON.parse(raw);
      const {response,data}=await privateRequest(cfg,'GET');
      const remote=data.state;
      if(!response.ok||![base,local,remote].every(x=>validPrivateState(x)&&x.name===cfg.room&&Number(x.size)===8)||!Number.isInteger(data.revision)||data.revision<=saved.revision||!stable())throw Error('Contexte invalide.');
      const sporting=sportingDependencies(base,local,remote);if(sporting.length)throw Error('CONFLIT SPORTIF — fusion interdite. '+sporting.join(' ')+' Aucune écriture.');
      const resultKeys=['scoreA','scoreB','winner','end','endTs'];
      const derived=['estStartMin','estTime','court','courtName','restEndMin','isResting','schedTime'];
      const blank=m=>m&&m.wo==='NONE'&&!m.start&&!m.startTs&&!m.end&&!m.endTs&&!m.winner&&!m.scoreA&&!m.scoreB&&!m.autoGeneralWO;
      if(Object.values(base.matches).some(m=>m.start&&!m.end||m.wo!=='NONE'))throw Error('Match en cours ou forfait : essai refusé.');
      const equal=(a,b)=>JSON.stringify(canonicalPrivate(a))===JSON.stringify(canonicalPrivate(b));
      const ids=Object.keys(base.matches);
      const inspect=x=>{
        if(!equal(Object.keys(x.matches).sort(),ids.slice().sort()))throw Error('Structure modifiée.');
        const changed=[];
        for(const id of ids){
          const m=x.matches[id],a=base.matches[id];
          if(!blank(a)){if(!equal(m,a)){const clean=q=>{const z={...q};for(const k of ['estStartMin','estTime','schedTime'])delete z[k];return z;};if(!equal(clean(m),clean(a)))throw Error('Rencontre déjà terminée modifiée : '+id);}continue;}if(blank(m))continue;
          if(!/^Q[1-4]$/.test(id)||m.wo!=='NONE'||m.start||m.startTs||m.autoGeneralWO||!m.end||!Number.isFinite(m.endTs)||!['A','B'].includes(m.winner)||!['D1','D2'].includes(m.format)||!(/^\d+$/.test(m.scoreA)&&/^\d+$/.test(m.scoreB))||Math.max(Number(m.scoreA),Number(m.scoreB))!==9||Math.min(Number(m.scoreA),Number(m.scoreB))>8||(Number(m.scoreA)>Number(m.scoreB)?'A':'B')!==m.winner||m.court!==a.court||m.courtName!==a.courtName)throw Error('Résultat hors périmètre : '+id);
          changed.push(id);
        }
        const strip=y=>{const z=JSON.parse(JSON.stringify(y));for(const m of Object.values(z.matches)){for(const k of derived.concat(resultKeys))delete m[k];}return z;};
        if(!equal(strip(base),strip(x)))throw Error('Autres données modifiées.');
        return changed;
      };
      const l=inspect(local),c=inspect(remote);
      if(saved.uncertain){
        const attempted=JSON.parse(saved.uncertain);
        if(!validPrivateState(attempted)||attempted.name!==cfg.room)throw Error('Tentative précédente invalide.');
        const u=inspect(attempted);
        if(u.length!==1||u[0]!==l[0]||!resultKeys.every(k=>equal(attempted.matches[u[0]][k],local.matches[l[0]][k])))throw Error('Tentative précédente non résolue.');
      }
      if(l.length!==1||c.length!==1)throw Error('Un quart modifié par appareil requis.');
      const same=l[0]===c[0], merged=JSON.parse(JSON.stringify(remote));
      let useLocal=true;
      if(same){
        const id=l[0],a=local.matches[id],b=remote.matches[id];
        const choice=prompt(id+' — arbitrage du résultat complet\n1 = Téléphone : '+a.scoreA+' - '+a.scoreB+' (fin '+a.end+')\n2 = Cloud : '+b.scoreA+' - '+b.scoreB+' (fin '+b.end+')\nSaisir 1 ou 2. Annuler pour ne rien modifier.');
        if(choice!=='1'&&choice!=='2')throw Error('Arbitrage annulé : aucune écriture.');
        useLocal=choice==='1';
      }
      if(useLocal)merged.matches[l[0]]=JSON.parse(JSON.stringify(local.matches[l[0]]));
      const selected=[...new Set([...l,...c])].sort();
      const previous=state;
      try{
        state=merged;
        const teams=selected.flatMap(id=>[resolveSeedToTeam(merged.matches[id].srcA),resolveSeedToTeam(merged.matches[id].srcB)]);
        if(teams.some(t=>!t||t.id==null)||new Set(teams.map(t=>t.id)).size!==selected.length*2)throw Error('Rencontres non indépendantes.');
        computeAllSlots();
        for(const id of selected){const source=id===l[0]&&useLocal?local:remote;for(const k of resultKeys.concat(['court','courtName','forcedCourt']))if(!equal(merged.matches[id][k],source.matches[id][k]))throw Error('Recalcul a modifié un résultat.');}
      }finally{state=previous;}
      const summary=selected.map(id=>id+' : '+merged.matches[id].scoreA+' - '+merged.matches[id].scoreB+' ('+(id===l[0]&&useLocal?'téléphone':'cloud')+')').join('\n');
      if(!confirm((same?'Arbitrage du quart · Cloud R':'Fusion de deux quarts indépendants · Cloud R')+data.revision+'\n'+summary+'\nPlanning recalculé. Confirmer ?'))return;
      if(!stable())throw Error('État local modifié.');
      localStorage.setItem('jap_dev_score_merge_backup_'+slot+'_'+Date.now(),JSON.stringify({base,local,remote,merged,revision:data.revision,room:cfg.room}));
      const result=await privateRequest(cfg,'PUT',{expectedRevision:data.revision,deviceId:privateDeviceId(cfg.room),state:merged});
      if(!result.response.ok||result.data.revision!==data.revision+1)throw Error('Écriture non confirmée. Ne pas réessayer avant comparaison.');
      if(!stable())throw Error('Cloud fusionné mais contexte local modifié. Sauvegardes conservées.');
      state=merged;saveState();renderAll();localStorage.setItem(privateRevisionKey(cfg.room),String(result.data.revision));
      out.textContent='Fusion scores réussie · R'+result.data.revision+'\n'+summary;
      privateStatus('Tournoi actualisé · révision '+result.data.revision);
    }catch(e){out.textContent='Fusion scores : '+e.message;}
    finally{manualBusy=false;}
  };
  window.japEnableAutoPilot=()=>enableAutoPilot(false);
  window.addEventListener('load',()=>{if(localStorage.getItem(autoKey))enableAutoPilot(true);},{once:true});
  window.japPrivateDownload=async function(){
    if(autoBusy||manualBusy)return alert('Synchronisation en cours. Réessaie dans un instant.');
    if(autoSession||localStorage.getItem(autoKey))autoStop('Sauvegarde automatique désactivée avant transfert manuel.');
    let cfg;try{cfg=privateConfig();}catch(e){alert(e.message);return;}
    privateStatus('Lecture de la sauvegarde privée…');
    try{
      const {response,data}=await privateRequest(cfg,'GET');
      if(response.status===404){privateStatus('Aucune sauvegarde privée trouvée pour ce code.');alert('Aucune sauvegarde privée n’existe encore pour ce tournoi.');return;}
      if(!response.ok)throw new Error(data.error||('HTTP '+response.status));
      if(!validPrivateState(data.state))throw new Error('La sauvegarde distante ne correspond pas à un tournoi JAP valide.');
      const label=data.state.name||'Tournoi sans nom';
      if(!confirm('Récupérer « '+label+' » depuis le cloud (révision '+data.revision+') ?\n\nLe tournoi actuellement ouvert sera remplacé. Une sauvegarde JSON de sécurité sera téléchargée avant le remplacement.')){privateStatus('Récupération annulée.');return;}
      exportBackupJSON();
      state=data.state;saveState();renderAll();
      localStorage.setItem(privateRevisionKey(cfg.room),String(data.revision));
      privateStatus('Tournoi récupéré · révision '+data.revision+' · '+new Date(data.updatedAt).toLocaleString('fr-FR'));
      alert('Tournoi récupéré. Une sauvegarde de sécurité de la version précédente a été téléchargée.');
    }catch(e){privateStatus('Récupération impossible : '+e.message);alert('Récupération impossible : '+e.message);}
  };

  window.japPrivateUpload=async function(){
    if(autoBusy||manualBusy)return alert('Synchronisation en cours.');
    if(autoSession||localStorage.getItem(autoKey))autoStop('Sauvegarde automatique désactivée avant transfert manuel.');
    let cfg;try{cfg=privateConfig();}catch(e){alert(e.message);return;}
    if(!validPrivateState(state)){alert('Le tournoi local ne semble pas valide. Aucun envoi effectué.');return;}
    let revisionRaw=localStorage.getItem(privateRevisionKey(cfg.room)),expectedRevision;
    try{
      if(revisionRaw===null){
        privateStatus('Vérification de la version cloud avant le premier envoi…');
        const check=await privateRequest(cfg,'GET');
        if(check.response.ok){privateStatus('Une sauvegarde existe déjà. Récupère-la d’abord pour associer cet appareil à sa révision.');alert('Une sauvegarde cloud existe déjà. Pour éviter tout écrasement, récupère-la d’abord sur cet appareil. Aucun envoi effectué.');return;}
        if(check.response.status!==404)throw new Error(check.data.error||('HTTP '+check.response.status));
        expectedRevision=0;
        if(!confirm('Aucune sauvegarde cloud n’existe encore. Envoyer le tournoi actuellement ouvert comme première sauvegarde privée ?')){privateStatus('Envoi annulé.');return;}
      }else expectedRevision=Number(revisionRaw);
      if(!Number.isInteger(expectedRevision)||expectedRevision<0)throw new Error('Révision locale invalide. Récupère la sauvegarde cloud avant de continuer.');
      privateStatus('Envoi sécurisé du tournoi complet…');
      const result=await privateRequest(cfg,'PUT',{expectedRevision,deviceId:privateDeviceId(cfg.room),state});
      if(result.response.status===409){exportBackupJSON();privateStatus('Conflit détecté : copie locale téléchargée, version cloud inchangée.');alert('Une version plus récente du tournoi existe déjà dans le cloud. Ton envoi a été refusé pour protéger les données. Une copie JSON de ton tournoi local vient d’être téléchargée. Tu peux ensuite récupérer la version cloud sans perdre cette copie.');return;}
      if(!result.response.ok)throw new Error(result.data.error||('HTTP '+result.response.status));
      localStorage.setItem(privateRevisionKey(cfg.room),String(result.data.revision));
      privateStatus('Sauvegarde envoyée · révision '+result.data.revision+' · '+new Date(result.data.updatedAt).toLocaleTimeString('fr-FR'));
      alert('Sauvegarde privée envoyée avec succès (révision '+result.data.revision+').');
    }catch(e){privateStatus('Envoi impossible : '+e.message);alert('Envoi impossible : '+e.message);}
  };
  window.publishPlayerAnnouncement=function(){const text=$('japAnnouncementText')?.value.trim();if(!text)return alert('Saisis une annonce.');state.japAnnouncements=Array.isArray(state.japAnnouncements)?state.japAnnouncements:[];state.japAnnouncements.push({text,at:Date.now()});state.japAnnouncements=state.japAnnouncements.slice(-10);saveState();publish();$('japAnnouncementText').value='';alert('Annonce ajoutée. Elle sera visible après synchronisation avec le service.');};
  const original=window.saveState;if(typeof original==='function'&&!original.__japMobileWrapped){const wrapped=function(){const r=original.apply(this,arguments);schedulePublish();autoSchedule();return r;};wrapped.__japMobileWrapped=true;window.saveState=wrapped;}
  window.addEventListener('beforeunload',()=>{if(publishTimer){clearTimeout(publishTimer);publish();}});
  // Publier périodiquement pour les horaires calculés et l'état de progression.
  setInterval(()=>{const cfg=load();if(cfg.endpoint&&cfg.secret&&cfg.room)publish();},60000);
})();
