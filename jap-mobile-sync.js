/* JAP Mobile — publication d'un instantané public et QR joueurs. */
(function(){
  'use strict';
  const KEY='jap_mobile_sync_config_v1', LAST='jap_mobile_last_snapshot_v1';
  const configKey=()=>KEY+'_'+(localStorage.getItem('jap_active_slot')||'1');
  const $=id=>document.getElementById(id);
  const load=()=>{try{return JSON.parse(localStorage.getItem(configKey())||'{}')}catch(e){return {}}};
  const save=c=>localStorage.setItem(configKey(),JSON.stringify(c));
  function roomCode(){const bytes=new Uint8Array(8);crypto.getRandomValues(bytes);return [...bytes].map(x=>(x%36).toString(36)).join('').toUpperCase();}
  function publicPlayer(p){if(p?.minor===false&&p?.ageConfirmed===true){const full=String(p.name||'').trim();if(/^\p{L}+(?:[ '’\-]+\p{L}+)+$/u.test(full))return full;}if(p?.firstName&&p?.lastName){const first=String(p.firstName).trim().split(/\s+/)[0],last=String(p.lastName).trim();if(/^\p{Lu}\p{Ll}+(?:[-'’]\p{Lu}?\p{Ll}+)*$/u.test(first)&&/^\p{L}/u.test(last))return first+' '+last[0].toUpperCase()+'.';return 'Joueur';}const words=String(p?.name||'').trim().split(/\s+/).filter(Boolean);if(words.length<2)return 'Joueur';if(words.length===2&&/^\p{L}\.?$/u.test(words[1])&&/^\p{Lu}\p{Ll}+(?:[-']\p{Lu}?\p{Ll}+)*$/u.test(words[0]))return words[0]+' '+words[1][0].toUpperCase()+'.';const last=words.at(-1);const surname=words.slice(0,-1);if(surname.every(w=>/^\p{Lu}[\p{Lu}'’-]+$/u.test(w))&&/^\p{Lu}\p{Ll}+(?:[-'’]\p{Lu}?\p{Ll}+)*$/u.test(last))return last+' '+surname[0][0]+'.';return 'Joueur';}
  window.japPublicPlayerLabel=publicPlayer;
  function publicPair(t){const n=(state.teams||[]).findIndex(x=>x.id===t.id)+1;return 'Paire '+(n||'?')+' · '+publicPlayer(t.p1)+' / '+publicPlayer(t.p2);}
  function publicSeed(code){const m=/^P:P([A-Z]):([1-9][0-9]*)$/.exec(String(code));return m?m[2]+'e poule '+m[1]:'À déterminer';}
  window.japTestPublicNames=function(){alert('Test fictif : '+publicPlayer({name:'DUPONT Jean'})+' / '+publicPlayer({name:'MARTIN Paul'})+'\nNom seul : '+publicPlayer({name:'Alpha'}));};
  function snapshot(){
    if(typeof state==='undefined'||typeof finalizeSchedule!=='function')return null;
    const struct=finalizeSchedule(), teams=(state.teams||[]).slice(0,state.size).map((t,i)=>({id:t.id||`T${i+1}`,name:publicPair(t),players:[publicPlayer(t.p1),publicPlayer(t.p2)],adultConfirmed:[t.p1.minor===false&&t.p1.ageConfirmed===true,t.p2.minor===false&&t.p2.ageConfirmed===true]}));
    const matches=struct.nodes.map(n=>{const m=state.matches[n.id];if(!m)return null;const a=resolveSeedToTeam(m.srcA),b=resolveSeedToTeam(m.srcB);const done=!!(m.winner||m.wo!=='NONE');return {id:m.id||n.id,tour:m.tour||n.tour||'',teamA:a?{id:a.id,name:publicPair(a)}:{id:null,name:publicSeed(m.srcA)},teamB:b?{id:b.id,name:publicPair(b)}:{id:null,name:publicSeed(m.srcB)},court:m.courtName||`Terrain ${m.court||''}`,time:m.estTime||m.start||'',start:m.start||'',end:m.end||'',scoreA:m.scoreA||'',scoreB:m.scoreB||'',winner:m.winner||'',wo:m.wo||'NONE',done,live:!!m.start&&!done,format:(state.formats[m.format]||{}).label||m.format||'',rankW:m.rankW||null,rankL:m.rankL||null};}).filter(Boolean);
    const ranking=typeof getRankingData==='function'?getRankingData().map(r=>({place:r.place,name:teams.find(t=>t.id===(state.teams||[]).find(x=>getTeamName(x)===r.name)?.id)?.name||'En attente',note:'',points:r.pts})):[];
    const standings=struct.pools.map(p=>({name:p.name,done:!!p.allDone,rows:(p.liveRanking||[]).map((r,i)=>({place:i+1,name:(resolveSeedToTeam(r.code)?publicPair(resolveSeedToTeam(r.code)):publicSeed(r.code)),played:r.played,points:r.pts,sets:r.setsDiff,games:r.gamesDiff}))}));
    return {name:state.name||'Tournoi JAP',date:state.date||'',category:state.cat||'',genre:state.genre||'',updatedAt:Date.now(),teams,matches,ranking,standings,announcements:[]};
  }
  let publishTimer=null;
  async function publish(force=false){
    const cfg=load();if(!cfg.endpoint||!cfg.secret||!cfg.room)return;
    if(localStorage.getItem('jap_public_closed_'+cfg.room)==='1')return;
    const data=snapshot();if(!data)return;
    // Close only after every scheduled match and every final ranking slot is resolved.
    const finalRows=typeof getRankingData==='function'?getRankingData():[];
    const finalNames=new Set((state.teams||[]).slice(0,state.size).map(t=>getTeamName(t)));
    const finished=data.matches.length>0 && data.matches.every(m=>m.done && !!m.winner) &&
      finalRows.length===state.size && finalRows.every(r=>finalNames.has(r.name)) &&
      new Set(finalRows.map(r=>r.name)).size===state.size &&
      data.standings.every(p=>p.done);
    const finishKey='jap_public_finish_'+cfg.room;
    if(!finished)localStorage.removeItem(finishKey);
    else {
      const since=Number(localStorage.getItem(finishKey))||Date.now();
      localStorage.setItem(finishKey,String(since));
      if(Date.now()-since>=60*60*1000){
        try {
          const url=cfg.endpoint.replace(/\/$/,'')+'/api/room/'+encodeURIComponent(cfg.room);
          const res=await fetch(url,{method:'DELETE',headers:{Authorization:'Bearer '+cfg.secret}});
          if(!res.ok)throw Error('HTTP '+res.status);
          const check=await fetch(url,{cache:'no-store'});
          if(check.status!==410)throw Error('Clôture non confirmée');
          localStorage.setItem('jap_public_closed_'+cfg.room,'1');
          localStorage.removeItem(finishKey);
          if($('japMobileSyncStatus'))$('japMobileSyncStatus').textContent='Espace public fermé automatiquement.';
        }catch(e){if($('japMobileSyncStatus'))$('japMobileSyncStatus').textContent='Clôture automatique en attente de connexion.';}
        return;
      }
    }

    const lastKey=LAST+'_'+cfg.room;
    const previous=(()=>{try{return JSON.parse(localStorage.getItem(lastKey)||'{}')}catch(e){return {}}})();
    const events=Array.isArray(previous.events)?previous.events.filter(e=>Date.now()-e.createdAt<3600000&&data.matches.some(m=>m.id===e.matchId&&!m.done&&!m.live)):[];
    const oldMatches=previous.matches||{};
    data.matches.forEach(m=>{
      if(m.done&&!oldMatches[m.id]?.done){
        const next=data.matches.filter(n=>!n.done&&!n.live&&n.court===m.court&&n.id!==m.id&&n.teamA.id&&n.teamB.id).sort((a,b)=>(a.time||'').localeCompare(b.time||''))[0];
        if(next&&!events.some(e=>e.matchId===next.id)){events.push({id:`${m.id}-${data.updatedAt}`,createdAt:data.updatedAt,teams:[next.teamA.id,next.teamB.id].filter(Boolean),title:'Prochain match appelé',message:`${next.teamA.name} / ${next.teamB.name} : rendez-vous ${next.court}${next.time?' vers '+next.time:''}.`,matchId:next.id});}
      }
    });
    data.events=events.slice(-30);
    const compact={...data};
    const fingerprint=JSON.stringify({...compact,updatedAt:0});
    if(!force && localStorage.getItem('jap_mobile_fingerprint_'+cfg.room)===fingerprint)return;
    if(force && $('japMobileSyncStatus')) $('japMobileSyncStatus').textContent='Publication en cours…';
    try{
      const res=await fetch((cfg.endpoint||'').replace(/\/$/,'')+'/api/room/'+encodeURIComponent(cfg.room),{method:'PUT',headers:{'Content-Type':'application/json','Authorization':'Bearer '+cfg.secret},body:JSON.stringify(compact)});
      if(res.status===410){localStorage.setItem('jap_public_closed_'+cfg.room,'1');if($('japMobileSyncStatus'))$('japMobileSyncStatus').textContent='Espace public fermé définitivement.';return;}
      if(!res.ok)throw new Error('HTTP '+res.status);
      localStorage.setItem(lastKey,JSON.stringify({matches:Object.fromEntries(data.matches.map(m=>[m.id,{done:m.done}])),events:data.events}));
      localStorage.setItem('jap_mobile_fingerprint_'+cfg.room,fingerprint);
      if($('japMobileSyncStatus'))$('japMobileSyncStatus').textContent='Espace joueurs synchronisé · '+new Date().toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'});
          if(force){const check=await fetch(cfg.endpoint.replace(/\/$/,'')+'/api/room/'+encodeURIComponent(cfg.room),{cache:'no-store'});if(!check.ok)throw new Error('Lecture HTTP '+check.status);const remote=await check.json();const verified=remote.updatedAt===data.updatedAt;const message=verified?'Publication confirmée par lecture du serveur.':'Envoi accepté, mais le serveur renvoie une autre version. Réessayer après quelques instants.';if($('japMobileSyncStatus'))$('japMobileSyncStatus').textContent=message;alert(message);}
    }catch(e){if(force)alert('Publication ou vérification impossible : '+e.message);if($('japMobileSyncStatus'))$('japMobileSyncStatus').textContent='Synchronisation indisponible · vérifier la configuration';console.warn('[JAP Mobile]',e);}
  }
  function schedulePublish(){clearTimeout(publishTimer);const key=configKey(),current=state;publishTimer=setTimeout(()=>{if(configKey()===key&&state===current)publish();},700);}
  function openSetup(){
    setTimeout(()=>{const message=lastPrivateStatus||localStorage.getItem(autoKey()+'_status');if(message)privateStatus(message);},0);
    let modal=$('playerPortalModal');if(!modal){modal=document.createElement('div');modal.id='playerPortalModal';modal.className='modal-backdrop';modal.innerHTML=`<div class="modal"><h3>📱 Espace joueurs JAP</h3><p style="font-size:.82rem;color:var(--muted)">Configure la passerelle directement depuis cet appareil, téléphone ou ordinateur. La clé administrateur reste privée sur cet appareil ; le QR des joueurs ne contient qu’un identifiant de consultation.</p><label>Adresse du service JAP (Cloudflare Worker)</label><input id="japMobileEndpoint" type="url" placeholder="https://jap-sync.exemple.workers.dev" autocomplete="url" inputmode="url"><label>Clé administrateur</label><input id="japMobileSecret" type="password" placeholder="Clé définie dans le service" autocomplete="off"><label>Code du tournoi</label><div style="display:flex;gap:6px"><input id="japMobileRoom" type="text" placeholder="Généré automatiquement"><button class="btn btn-outline" type="button" onclick="regeneratePlayerRoom()">Nouveau code</button></div><div id="japMobileSyncStatus" class="score-entry-hint">Configuration utilisable sur téléphone. Les données joueurs publiées excluent téléphones, licences et paiements.</div><button class="btn btn-outline" type="button" onclick="japTestPublicNames()">Tester les identités fictives</button><div id="japMobileQr" style="display:flex;justify-content:center;margin:12px 0"></div><button class="btn btn-outline" type="button" style="width:100%;margin-bottom:10px" onclick="printPlayerPortalQR()">🖨️ Imprimer le QR code</button><div style="border-top:1px solid var(--border);margin-top:14px;padding-top:12px"><strong>☁️ Sauvegarde privée de l’organisateur</strong><div id="japPrivateStatusCard"></div><p style="font-size:.8rem;color:var(--muted)">Transfère le tournoi complet entre tes appareils. Ces données restent privées et ne sont jamais publiées dans le QR joueurs.</p><div class="grid-2"><button class="btn btn-outline" type="button" onclick="japPrivateUpload()">⬆️ Envoyer le tournoi</button><button class="btn btn-outline" type="button" onclick="japPrivateDownload()">⬇️ Récupérer le tournoi</button></div><button class="btn btn-outline" style="width:100%;margin-top:8px" id="japAutoToggle" role="switch" aria-checked="false" onclick="japEnableAutoPilot()"><span class="jap-auto-copy"><strong id="japAutoTitle">Sauvegarde automatique inactive</strong><small id="japAutoHint">Activer la synchronisation</small></span><span class="jap-auto-track" aria-hidden="true"></span></button><details id="japConflictTools" hidden style="margin-top:10px"><summary style="font-weight:600;cursor:pointer">Résoudre un conflit</summary><button class="btn btn-outline" style="width:100%;margin-top:8px" onclick="japCompareConflict()">1 · Examiner les différences</button></details><div id="japConflictCard" hidden></div><pre hidden id="japConflictReport" style="white-space:pre-wrap;overflow-wrap:anywhere;max-height:45vh;overflow:auto;font-size:.8rem"></pre><div hidden id="japPrivateSyncStatus" class="score-entry-hint" style="margin-top:6px">Synchronisation privée non lancée sur cet appareil.</div></div><label style="display:block;border-top:1px solid var(--border);margin-top:16px;padding-top:14px">Annonce à diffuser aux joueurs</label><textarea id="japAnnouncementText" rows="2" placeholder="Pause déjeuner, changement de terrain, remise des prix…"></textarea><button class="btn btn-outline" style="width:100%;margin-top:6px" onclick="publishPlayerAnnouncement()">📣 Publier l’annonce</button><div class="grid-2"><button class="btn btn-outline" onclick="document.getElementById('playerPortalModal').classList.remove('open')">Fermer</button><button class="btn btn-primary" onclick="savePlayerPortalSetup()">Enregistrer & créer le QR (sans publier)</button></div><button class="btn btn-outline" style="width:100%;margin-top:8px" onclick="publishPlayerPortalNow()">🔄 Publier maintenant</button><button class="btn btn-outline" style="width:100%;margin-top:8px" onclick="japClosePublicPortal()">🔒 Clôturer l’espace public</button></div>`;document.body.appendChild(modal);const report=$('japConflictReport');if(report)new MutationObserver(decorateSyncReport).observe(report,{childList:true,characterData:true,subtree:true});}
    const cfg=load();$('japMobileEndpoint').value=cfg.endpoint|| ((location.hostname==='krystoff24.github.io'||location.hostname==='appli-jap-v2.pages.dev')?'https://jap-tournoi-api.ch-coustillas.workers.dev':'');$('japMobileSecret').value=cfg.secret||'';$('japMobileRoom').value=cfg.room||roomCode();modal.classList.add('open');drawQR();privateStatus(lastPrivateStatus||'Synchronisation privée non lancée sur cet appareil.');decorateSyncReport();
  }
  window.japPublicPrintQR=function(){try{const cfg=load();if(location.protocol!=='https:'||!cfg.endpoint||!cfg.room||!window.QRCode)return '';const api=new URL(cfg.endpoint);if(api.protocol!=='https:'||api.username||api.password||api.search||api.hash)return '';const url=new URL('joueurs.html',location.href);url.searchParams.set('room',cfg.room);url.searchParams.set('api',cfg.endpoint.replace(/\/$/,''));const host=document.createElement('div');new QRCode(host,{text:url.href,width:256,height:256,correctLevel:QRCode.CorrectLevel.M});return host.querySelector('canvas')?.toDataURL('image/png')||'';}catch(e){return '';}};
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
 #japPosterSheet{position:relative;width:min(100%,190mm);aspect-ratio:1024/1447;margin:12px auto;background:white;overflow:hidden}
 #japPosterArt{position:absolute;inset:0;width:100%;height:100%;display:block}
 #japPosterQR{position:absolute;left:32.7%;top:39%;width:34.6%;height:23.9%;object-fit:contain;box-sizing:border-box;padding:2.5%;background:white;image-rendering:pixelated}
 #japPosterSheet.mono #japPosterQR{left:29.5%;top:29.5%;width:41%;height:28%;padding:3%}
 #japPosterMeta{position:absolute;left:10%;width:80%;top:64.9%;height:1.35%;display:flex;align-items:center;justify-content:center;text-align:center;background:white;color:#103650;font-weight:bold;font-size:clamp(7px,1.8vw,13px);white-space:nowrap;overflow:hidden}
 #japPosterSheet.mono #japPosterMeta{top:60%;color:black}
 #japPosterSheet:not(.ready) #japPosterArt{visibility:hidden}
 @media print{@page{size:A4 portrait;margin:10mm}body:has(#japPosterPreview)>*:not(#japPosterPreview){display:none!important}#japPosterPreview{position:static!important;overflow:visible!important;background:white!important}#japPosterControls{display:none!important}#japPosterSheet{width:190mm!important;margin:0 auto!important;break-inside:avoid;print-color-adjust:exact;-webkit-print-color-adjust:exact}#japPosterMeta{font-size:10pt}}
 </style><div id="japPosterControls"><button data-mode="color">Couleur</button><button data-mode="mono">Noir et blanc</button><button id="japPosterPrint" disabled>Imprimer / PDF</button><button id="japPosterClose">Fermer</button><span id="japPosterMessage"></span></div><article id="japPosterSheet"><img id="japPosterArt" alt="Affiche JAP Padel Pro"><img id="japPosterQR" alt="QR code de l’espace joueurs"><div id="japPosterMeta"></div></article>`;
 document.body.appendChild(overlay);const sheet=$('japPosterSheet'),qr=$('japPosterQR'),art=$('japPosterArt'),print=$('japPosterPrint'),msg=$('japPosterMessage');
 const date=/^\d{4}-\d{2}-\d{2}$/.test(state.date||'')?new Date(state.date+'T12:00:00').toLocaleDateString('fr-FR'):state.date;
 $('japPosterMeta').textContent=[state.name,state.category,date].filter(Boolean).join(' · ');
 let seq=0,artReady=false,qrReady=false;const ready=()=>{print.disabled=!(artReady&&qrReady);sheet.classList.toggle('ready',artReady&&qrReady);if(artReady&&qrReady)msg.textContent='';};
 const mode=async mono=>{const token=++seq;artReady=false;ready();msg.textContent='Chargement de l’affiche…';sheet.classList.toggle('mono',mono);const file=mono?'a_clean_black_and_white_graphic_poster_a4_ish_wi.png':'a_polished_poster_flyer_design_for_a_padel_tournam.png';try{art.src=new URL(file,location.href).href;await art.decode();if(token!==seq)return;artReady=true;ready();}catch(e){if(token===seq)msg.textContent='Affiche indisponible. Réessayez en ligne.';}};
 overlay.querySelectorAll('[data-mode]').forEach(btn=>btn.onclick=()=>mode(btn.dataset.mode==='mono'));$('japPosterClose').onclick=()=>overlay.remove();print.onclick=()=>{if(artReady&&qrReady)window.print();};qr.onload=()=>{qrReady=true;ready();};qr.onerror=()=>{qrReady=false;ready();msg.textContent='QR code indisponible.';};qr.src=src;if(qr.complete&&qr.naturalWidth)qrReady=true;mode(false);
 };
 window.savePlayerPortalSetup=async function(){const cfg={endpoint:$('japMobileEndpoint').value.trim(),secret:$('japMobileSecret').value.trim(),room:$('japMobileRoom').value.trim().toUpperCase()};if(!cfg.endpoint||!cfg.secret||!cfg.room){alert('Renseigne l’adresse du service, la clé administrateur et le code du tournoi.');return;}try{new URL(cfg.endpoint)}catch(e){alert('Adresse du service invalide.');return;}save(cfg);drawQR();if(!autoSession&&confirm('Activer la sauvegarde privée automatique pour ce tournoi ?')){await enableAutoPilot(false,true);} };
  window.publishPlayerPortalNow=()=>publish(true);
  window.japClosePublicPortal=async function(){
    const cfg=load();if(!cfg.endpoint||!cfg.secret||!cfg.room)return alert('Configure d’abord le portail.');
    if(!confirm('Fermer définitivement cet espace public ? La sauvegarde privée reste disponible.'))return;
    try{
      const url=cfg.endpoint.replace(/\/$/,'')+'/api/room/'+encodeURIComponent(cfg.room);
      const response=await fetch(url,{method:'DELETE',headers:{Authorization:'Bearer '+cfg.secret}});
      if(!response.ok)throw Error('HTTP '+response.status);
      const check=await fetch(url,{cache:'no-store'});
      if(check.status!==410)throw Error('Fermeture non confirmée');
      localStorage.setItem('jap_public_closed_'+cfg.room,'1');
      if($('japMobileSyncStatus'))$('japMobileSyncStatus').textContent='Espace public fermé définitivement.';
      alert('Fermeture confirmée par le serveur.');
    }catch(e){alert('Fermeture non confirmée : '+e.message);}
  };

  // Synchronisation privée explicite : aucune donnée complète n'est envoyée automatiquement.
  const privateRevisionKey=room=>'jap_private_revision_v1_'+room;
  const privateDeviceKey=room=>'jap_private_device_v1_'+room;
  function knownRevision(){try{const cfg=load();if(!cfg.room)return '';const r=localStorage.getItem(privateRevisionKey(cfg.room));return r!==null&&/^\d+$/.test(r)?'R'+r:'';}catch(e){return '';}}
  function headerTone(message){if(/Conflit|refus|impossible|erreur|échou|arrêtée/i.test(message))return 'bad';if(!autoSession)return 'off';return /^(Synchronisé|Tournoi actualisé|Sauvegarde finale réussie|Sauvegarde automatique réussie|Sauvegarde automatique activée|Sauvegarde automatique réactivée)/.test(message)?'ok':'warn';}
  function compactSync(message){const m=message.match(/révision (\d+)(?: · (\d\d:\d\d:\d\d))?/);if(/^(Synchronisé|Tournoi actualisé|Sauvegarde automatique réussie)/.test(message)&&m)return ' · R'+m[1]+(m[2]?' '+m[2]:'');const r=knownRevision(),prefix=' · '+(r?r+' · ':'');if(/^Sauvegarde finale réussie/.test(message)&&m)return ' · R'+m[1]+' · Finale OK';if(/^Conflit/.test(message))return prefix+'Conflit sync';if(/non activée|désactivée|inactive/i.test(message))return prefix+'Sync inactive';if(/Hors connexion|Réseau indisponible/.test(message))return prefix+'Hors ligne';return prefix+'Sync : '+(/arrêtée|refusée|impossible|Conflit/.test(message)?'alerte':'en attente');} let lastPrivateStatus=''; function pendingConflict(){try{const cfg=load(),slot=localStorage.getItem('jap_active_slot')||'1',saved=JSON.parse(localStorage.getItem('jap_dev_conflict_'+slot)||'null');return !!(saved&&saved.room===cfg.room&&saved.endpoint===cfg.endpoint&&saved.slot===slot&&((cfg.room==='TEST-SYNC-AUTO'&&state.name==='TEST-SYNC-AUTO')||(cfg.room==='TEST-SYNC-JEUNES'&&state.name==='TEST TOURNOI JEUNES')));}catch(e){return false;}}
  function privateStatus(message){if(!autoSession&&pendingConflict()&&!/Conflit|refus|impossible|erreur|échou/i.test(message))message='Conflit en attente de vérification · '+message;lastPrivateStatus=message;const toggle=$('japAutoToggle');if(toggle){toggle.setAttribute('aria-checked',String(!!autoSession));const offline=/Hors connexion|Réseau indisponible/i.test(message),bad=/Conflit|refus|impossible|erreur|échou/i.test(message);toggle.dataset.tone=bad?'bad':autoSession?(offline?'warn':'ok'):'off';const title=$('japAutoTitle'),hint=$('japAutoHint');if(title)title.textContent=bad?'Synchronisation en alerte':autoSession?'Sauvegarde automatique active':'Sauvegarde automatique inactive';if(hint)hint.textContent=(knownRevision()?knownRevision()+' · Dernière révision connue · ':'')+(bad?'Intervention nécessaire':offline&&autoSession?'Hors connexion · sauvegarde locale':autoSession?'Synchronisation activée':'Activer la synchronisation');}const tools=$('japConflictTools');if(tools){let active=false;try{const cfg=load(),slot=localStorage.getItem('jap_active_slot')||'1',saved=JSON.parse(localStorage.getItem('jap_dev_conflict_'+slot)||'null');active=!!(!autoSession&&saved&&saved.room===cfg.room&&saved.endpoint===cfg.endpoint&&saved.slot===slot);}catch(e){}tools.hidden=!active;if(!active)tools.open=false;}const el=$('japPrivateSyncStatus');if(el&&el.textContent!==message)el.textContent=message;const card=$('japPrivateStatusCard');if(card){const bad=/Conflit|refus|impossible|arrêtée/.test(message),offline=/Hors connexion|Réseau indisponible/.test(message),ok=/Synchronisé|réussie|actualisé|activée/.test(message)&&!/désactivée/i.test(message)&&!bad&&!offline;syncCard(card,bad?'Synchronisation interrompue':offline?'Hors connexion':ok?'Synchronisation réussie':'Synchronisation privée',message,bad?'bad':offline?'warn':ok?'ok':'info');}const badge=$('japSyncIndicator');if(badge&&badge.textContent!==message){badge.textContent=message;badge.title=message;const host=$('headerSub');if(host){host.dataset.japSync=compactSync(message);host.dataset.japTone=headerTone(message);host.title=message;}}}
  function syncCard(host,title,body,tone,detail=''){
    if(!host)return;host.replaceChildren();host.className='jap-sync-card '+tone;
    const h=document.createElement('strong');h.textContent=({ok:'✓',warn:'⚠',bad:'⚠',info:'ⓘ'})[tone]+'  '+title;host.appendChild(h);
    const p=document.createElement('div');p.textContent=body;host.appendChild(p);
    if(detail){const d=document.createElement('details'),summary=document.createElement('summary'),pre=document.createElement('pre');summary.textContent='Détails techniques';pre.textContent=detail;d.append(summary,pre);host.appendChild(d);}
  }
  let scoreReport=null;
  function decorateSyncReport(){
    const raw=$('japConflictReport'),host=$('japConflictCard');if(!raw||!host)return;
    const value=raw.textContent||'';if(!value){host.hidden=true;return;}host.hidden=false;
    const bad=value.includes('CONFLIT SPORTIF'),ok=/Fusion (scores|noms).*réussie|Conflit résolu/.test(value);
    const counts=value.match(/Conflits : (\d+)/),sport=value.split('\n').filter(x=>/^(Local → Cloud|Cloud → Local)/.test(x));
    const poolWarning=bad&&/correction de poule|match de classement/.test(value);
    const body=bad?(poolWarning?'Un résultat de poule a été corrigé alors qu’un match de classement a déjà commencé ou est terminé. Cette correction pourrait modifier les équipes qualifiées. Par sécurité, les deux versions sont conservées et aucune fusion n’est autorisée.':'Une modification pourrait changer les participants d’un match déjà commencé ou terminé. Par sécurité, aucune fusion n’est autorisée.'):value.split('\n')[0];
    syncCard(host,bad?'Conflit sportif — fusion interdite':ok?'Opération réussie':'Comparaison des versions',body,bad?'bad':ok?'ok':'info',value);
    if(scoreReport&&scoreReport.text===value){
      const detail=host.querySelector('details');
      for(const row of scoreReport.rows){
        const section=document.createElement('div');section.style.cssText='border-top:1px solid #cbd5e1;margin-top:10px;padding-top:10px';
        const add=(parent,tag,txt,css='')=>{const el=document.createElement(tag);el.textContent=txt;el.style.cssText=css;parent.appendChild(el);return el;};
        add(section,'strong',state.matches[row.id]?.tour||('Match '+row.id));
        add(section,'div','A : '+row.names[0]+'\nB : '+row.names[1],'white-space:pre-line;overflow-wrap:anywhere;font-weight:600');
        const grid=add(section,'div','','display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;margin:10px 0');
        for(const [label,score] of [['Référence R'+scoreReport.base,row.scores[0]],['Cet appareil',row.scores[1]],['Cloud R'+scoreReport.remote,row.scores[2]]]){
          const cell=add(grid,'div','','text-align:center;background:#e2e8f0;border-radius:8px;padding:8px 3px;overflow-wrap:anywhere');
          add(cell,'div',label,'font-size:.72rem');add(cell,'div',score,'font-size:1.25rem;font-weight:bold');
        }
        host.insertBefore(section,detail);
      }
      const note=document.createElement('div');note.style.cssText='margin:8px 0;font-weight:600;color:'+(bad?'#b91c1c':'#245b91');note.textContent=bad?'Aucun résultat n’a été fusionné. Vérifiez les scores avant de récupérer la version correcte.':'Aucune alerte sportive détectée par les contrôles actuels. La résolution reste soumise aux vérifications du moteur.';host.insertBefore(note,detail);
    }
    if(scoreReport&&scoreReport.text===value&&!bad&&scoreReport.action){
      const button=document.createElement('button');button.type='button';button.className='btn btn-primary';button.style.cssText='width:100%;min-height:48px;margin:10px 0';button.textContent=scoreReport.action==='names'?'Résoudre les noms':'Résoudre les scores';button.onclick=()=>scoreReport.action==='names'?window.japMergeNames():window.japMergeQuarterScores();host.insertBefore(button,host.querySelector('details'));
    }else if(scoreReport&&scoreReport.text===value&&!bad&&!scoreReport.action){
      const p=document.createElement('div');p.textContent='Aucune résolution automatique proposée pour ces différences. Conservez les deux versions avant toute récupération.';p.style.cssText='margin:10px 0;color:#925300';host.insertBefore(p,host.querySelector('details'));
    }
    if(counts&&!bad){const p=document.createElement('div');p.textContent='Conflits de données : '+counts[1]+' · Alertes sportives : '+sport.length;host.insertBefore(p,host.querySelector('details'));}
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
  const autoKey=()=> 'jap_dev_auto_intent_v1_'+(localStorage.getItem('jap_active_slot')||'1');
  window.japCanSwitchTable=()=>{
    try{
      if(autoBusy||manualBusy){alert('Une synchronisation est en cours. Patientez quelques secondes avant de changer de tableau.');return false;}
      if(pendingConflict()){alert('Un conflit reste à résoudre sur ce tournoi. Résolvez-le avant de changer de tableau.');return false;}
      const saved=JSON.parse(localStorage.getItem(autoKey())||'null');
      const a=autoSession||saved;
      if(a){
        const cfg=load(),slot=localStorage.getItem('jap_active_slot')||'1';
        if(a.room!==cfg.room||a.endpoint!==cfg.endpoint||a.slot!==slot||a.uncertain||!samePrivatePayload(JSON.stringify(state),a.last)){alert('Des modifications restent à vérifier ou à sauvegarder. Attendez la synchronisation avant de changer de tableau.');return false;}
        if(autoSession){rememberAuto(autoSession);autoSession=null;clearTimeout(autoTimer);}
      }
      return true;
    }catch(e){alert('Impossible de vérifier la sauvegarde du tournoi. Le tableau actuel est conservé.');return false;}
  };
  window.japAfterSwitchTable=()=>{
    lastPrivateStatus='';scoreReport=null;const out=$('japConflictReport');if(out)out.textContent='';
    $('playerPortalModal')?.classList.remove('open');
    privateStatus('Synchronisation automatique DEV non activée');
    if(!pendingConflict()&&localStorage.getItem(autoKey()))enableAutoPilot(true);
  };
  function autoStop(message){if(autoSession&&/^Conflit/.test(message)){const a=autoSession;try{localStorage.setItem('jap_dev_conflict_'+a.slot,JSON.stringify({room:a.room,endpoint:a.endpoint,slot:a.slot,revision:a.revision,last:a.last,local:JSON.stringify(state),uncertain:a.uncertain||null,at:new Date().toISOString()}));}catch(e){message+=' — référence non enregistrée (stockage indisponible).';}}autoSession=null;clearTimeout(autoTimer);localStorage.removeItem(autoKey());localStorage.setItem(autoKey()+'_status',message);privateStatus(message);}
  function rememberAuto(session){localStorage.removeItem(autoKey()+'_status');localStorage.setItem(autoKey(),JSON.stringify({room:session.room,endpoint:session.endpoint,slot:session.slot,revision:session.revision,last:session.last,uncertain:session.uncertain||null}));}
  function privateTournamentFinished(){try{const data=snapshot();const rows=getRankingData();const names=new Set(state.teams.slice(0,state.size).map(t=>getTeamName(t)));return !!(data&&data.matches.length&&data.matches.every(m=>m.done&&!!m.winner)&&rows.length===state.size&&rows.every(r=>names.has(r.name))&&new Set(rows.map(r=>r.name)).size===state.size&&data.standings.every(p=>p.done));}catch(e){return false;}}
  function autoSchedule(){clearTimeout(autoTimer);if(autoSession){const final=privateTournamentFinished();if(final&&!samePrivatePayload(JSON.stringify(state),autoSession.last))privateStatus(navigator.onLine?'Sauvegarde finale en attente…':'Hors connexion · sauvegarde finale en attente');autoTimer=setTimeout(autoTick,final?0:2500);}}
  async function autoTick(){
    const session=autoSession;if(!session)return;if(autoBusy||manualBusy){autoSchedule();return;}
    const cfg=load();
    if(cfg.room!==session.room||cfg.endpoint!==session.endpoint||cfg.secret!==session.secret||state.name!==session.name||state.teams!==session.teams||(localStorage.getItem('jap_active_slot')||'1')!==session.slot){autoStop('Sauvegarde automatique désactivée : tournoi ou configuration modifié.');return;}
    if(!validPrivateState(state))return;
    const final=privateTournamentFinished();const payload=JSON.stringify(state);const clean=samePrivatePayload(payload,session.last)&&!session.uncertain;
    if(!navigator.onLine){privateStatus(final?'Hors connexion · sauvegarde finale à vérifier':clean?'Hors connexion · données locales conservées':'Hors connexion · modifications locales en attente');autoTimer=setTimeout(autoTick,10000);return;}
    autoBusy=true;if(!clean)privateStatus(final?'Sauvegarde finale en cours…':'Sauvegarde automatique en cours…');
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
        const comparable=x=>{const copy=JSON.parse(JSON.stringify(x));for(const m of Object.values(copy.matches||{})){if(m&&typeof m==='object'){delete m.estStartMin;delete m.estTime;delete m.isResting;delete m.restEndMin;}}return copy;};
        const equal=(a,b)=>validPrivateState(a)&&validPrivateState(b)&&JSON.stringify(canonicalPrivate(comparable(a)))===JSON.stringify(canonicalPrivate(comparable(b)));
        if(session.uncertain&&check.data.revision===session.revision+1&&equal(check.data.state,JSON.parse(session.uncertain))){
          session.revision=check.data.revision;session.last=session.uncertain;rememberAuto(session);
          localStorage.setItem(privateRevisionKey(cfg.room),String(session.revision));
        }else if(check.data.revision!==session.revision||(session.verify&&!equal(check.data.state,JSON.parse(session.last)))){autoStop('Conflit au retour réseau : données locales conservées.');return;}
        session.uncertain=null;session.verify=false;rememberAuto(session);
        if(samePrivatePayload(payload,session.last)){archiveResolvedConflict(session);privateStatus((final&&samePrivatePayload(JSON.stringify(state),session.last)?'Sauvegarde finale réussie':'Synchronisé')+' · révision '+session.revision+' · '+new Date().toLocaleTimeString('fr-FR'));return;}
      }
      session.uncertain=payload;
      rememberAuto(session);
      const result=await privateRequest(cfg,'PUT',{expectedRevision:session.revision,deviceId:privateDeviceId(cfg.room),state:JSON.parse(payload)});
      if(result.response.status===409){autoStop('Conflit : sauvegarde automatique arrêtée. Données locales conservées.');return;}
      if(!result.response.ok)throw Error(result.data.error||('HTTP '+result.response.status));
      session.revision=result.data.revision;session.last=payload;session.uncertain=null;rememberAuto(session);
      localStorage.setItem(privateRevisionKey(cfg.room),String(session.revision));
      privateStatus((final&&samePrivatePayload(JSON.stringify(state),payload)?'Sauvegarde finale réussie':'Sauvegarde automatique réussie')+' · révision '+session.revision);
    }catch(e){if(e instanceof TypeError||!navigator.onLine){privateStatus('Réseau indisponible · modifications locales en attente');clearTimeout(autoTimer);autoTimer=setTimeout(autoTick,10000);}else autoStop('Sauvegarde automatique arrêtée : '+e.message+' — données locales conservées.');}
    finally{autoBusy=false;if(autoSession===session&&JSON.stringify(state)!==payload)autoSchedule();}
  }
  function samePrivatePayload(a,b){
    const normalize=raw=>{const copy=JSON.parse(raw);for(const m of Object.values(copy.matches||{})){if(m&&typeof m==='object'){delete m.estStartMin;delete m.estTime;delete m.isResting;delete m.restEndMin;}}return JSON.stringify(canonicalPrivate(copy));};
    return normalize(a)===normalize(b);
  }
  function canonicalPrivate(value){if(Array.isArray(value))return value.map(canonicalPrivate);if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonicalPrivate(value[k])]));return value;}
  async function enableAutoPilot(resume=false,create=false){
    if(autoBusy||manualBusy)return;
    if(autoSession){if(!resume)autoStop('Sauvegarde automatique désactivée.');return;}
    const cfg=load();
    if(!cfg.room||!cfg.secret||cfg.endpoint.replace(/\/$/,'')!=='https://jap-tournoi-api.ch-coustillas.workers.dev'){privateStatus('Sauvegarde automatique réservée au service de production configuré.');return;}
    if(resume){
      let saved;try{saved=JSON.parse(localStorage.getItem(autoKey())||'null');}catch(e){}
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
      let {response,data}=await privateRequest(cfg,'GET');
      if(create&&response.status===404&&validPrivateState(state)&&JSON.stringify(state)===payload&&JSON.stringify(load())===JSON.stringify(cfg)){const first=await privateRequest(cfg,'PUT',{expectedRevision:0,deviceId:privateDeviceId(cfg.room),state:JSON.parse(payload)});if(!first.response.ok)throw Error(first.data.error||('HTTP '+first.response.status));localStorage.setItem(privateRevisionKey(cfg.room),String(first.data.revision));({response,data}=await privateRequest(cfg,'GET'));}
      const comparable=x=>{const copy=JSON.parse(JSON.stringify(x));for(const m of Object.values(copy.matches||{})){if(m&&typeof m==='object'){delete m.estStartMin;delete m.estTime;delete m.isResting;delete m.restEndMin;}}return copy;};
      const local=comparable(JSON.parse(payload));
      if(resume){let saved;try{saved=JSON.parse(localStorage.getItem(autoKey())||'null');}catch(e){}if(!saved||saved.room!==cfg.room||saved.endpoint!==cfg.endpoint||saved.slot!==(localStorage.getItem('jap_active_slot')||'1')||saved.revision!==data.revision){autoStop('Reprise automatique refusée : révision ou configuration différente. Données locales conservées.');return;}}
      if(!response.ok){privateStatus('Activation refusée : lecture cloud HTTP '+response.status);return;}
      if(JSON.stringify(state)!==payload||state.teams!==teams){privateStatus('Activation refusée : état local modifié pendant la lecture.');return;}
      if(JSON.stringify(load())!==JSON.stringify(cfg)){privateStatus('Activation refusée : configuration modifiée pendant la lecture.');return;}
      if(!validPrivateState(data.state)||!Number.isInteger(data.revision)||data.revision<1){privateStatus('Activation refusée : sauvegarde cloud invalide.');return;}
      const remote=comparable(data.state);
      const different=[...new Set([...Object.keys(local),...Object.keys(remote)])].filter(k=>JSON.stringify(canonicalPrivate(local[k]))!==JSON.stringify(canonicalPrivate(remote[k])));
      if(different.length){const fields=new Set();if(different.includes('matches')){for(const id of new Set([...Object.keys(local.matches||{}),...Object.keys(remote.matches||{})])){const a=local.matches?.[id]||{},b=remote.matches?.[id]||{};for(const k of new Set([...Object.keys(a),...Object.keys(b)])){if(JSON.stringify(canonicalPrivate(a[k]))!==JSON.stringify(canonicalPrivate(b[k])))fields.add(k);}}}privateStatus('Activation refusée : champs différents — '+different.join(', ')+(fields.size?' ; détails rencontres : '+[...fields].join(', '):''));return;}
      autoSession={...cfg,name:state.name,teams,slot:localStorage.getItem('jap_active_slot')||'1',revision:data.revision,last:payload};
      rememberAuto(autoSession);archiveResolvedConflict(autoSession);
      privateStatus((resume?'Sauvegarde automatique réactivée':'Sauvegarde automatique activée')+' · révision '+data.revision);
    }catch(e){privateStatus('Activation impossible : '+e.message);}
    finally{manualBusy=false;if(resume&&!autoSession)localStorage.removeItem(autoKey());}
  }
  window.addEventListener('online',()=>{if(autoSession)autoSchedule();});
  setInterval(()=>{if(autoSession&&!autoBusy&&!manualBusy&&!document.hidden)autoTick();},15000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&autoSession)autoSchedule();});
  window.addEventListener('load',()=>{const el=document.createElement('div');el.id='japSyncIndicator';el.setAttribute('role','status');el.style.cssText='font-size:.70rem;line-height:1.3;margin-top:3px;color:#fff;height:2.6em;overflow:hidden;overflow-wrap:anywhere;font-variant-numeric:tabular-nums;';el.textContent=lastPrivateStatus||(pendingConflict()?'Conflit en attente de résolution':'Synchronisation automatique DEV non activée');const host=$('headerSub');if(host){el.style.display='none';document.body.appendChild(el);host.dataset.japSync=compactSync(el.textContent);host.dataset.japTone=headerTone(el.textContent);host.title=el.textContent;const css=document.createElement('style');css.textContent='#headerSub[data-jap-sync]{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-variant-numeric:tabular-nums} #headerSub[data-jap-sync]::after{content:attr(data-jap-sync);color:#fff;font-size:.68rem} #headerSub[data-jap-tone]::after{--jap-dot:#94a3b8;background:radial-gradient(circle at 4px 50%,var(--jap-dot) 3.5px,transparent 4px);padding-left:11px;margin-left:4px} #headerSub[data-jap-tone=ok]::after{--jap-dot:#4ade80} #headerSub[data-jap-tone=warn]::after{--jap-dot:#fbbf24} #headerSub[data-jap-tone=bad]::after{--jap-dot:#f87171} header>div:first-child{min-width:0} #japExtBar label{color:#dce7ef!important} @media(max-width:600px){header:has(#headerSub[data-jap-sync]){display:grid!important;grid-template-columns:minmax(0,1fr);gap:6px!important} header:has(#headerSub[data-jap-sync])>div:first-child{width:100%} header:has(#headerSub[data-jap-sync])>div:last-child{justify-content:space-between!important;flex-wrap:nowrap!important;width:100%} header:has(#headerSub[data-jap-sync]) #headerTitle{white-space:nowrap;overflow:hidden;text-overflow:ellipsis} header #headerSub[data-jap-sync]{display:block!important;font-size:.65rem!important} #japExtBar{flex-wrap:nowrap!important} #japExtBar label{display:none} #japExtBar select{max-width:100px!important}}';document.head.appendChild(css);}},{once:true});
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
        if(!next)continue;
        if(old.poolId&&['scoreA','scoreB','winner','wo','format'].some(k=>old[k]!==next[k])){
          for(const child of ids){const m=base.matches[child];if([base,local,remote].some(x=>played(x.matches[child]))&&[m.srcA,m.srcB].some(code=>String(code).startsWith('P:'+old.poolId+':')))warnings.add(label+' : '+id+' — correction de poule après début de '+child+'. Fusion interdite par précaution.');}
        }
        if(old.winner===next.winner)continue;
        for(const child of ids)if(child!==id&&played(b.matches[child])&&depends(child,id))warnings.add(label+' : '+id+' modifie la qualification de '+child+' déjà joué ou commencé.');
      }
    }
    return [...warnings];
  }
  window.addEventListener('load',()=>{const css=document.createElement('style');css.textContent='#japAutoToggle{display:flex;align-items:center;justify-content:space-between;gap:12px;text-align:left;padding:12px;--auto-tone:#64748b}#japAutoToggle[data-tone=ok]{--auto-tone:#087443}#japAutoToggle[data-tone=warn]{--auto-tone:#a65b00}#japAutoToggle[data-tone=bad]{--auto-tone:#b91c1c}#japAutoToggle .jap-auto-copy{display:flex;flex-direction:column;gap:4px;min-width:0}#japAutoTitle{color:var(--auto-tone);font-size:.88rem}#japAutoHint{color:var(--muted);font-size:.75rem;font-weight:400}#japAutoToggle .jap-auto-track{width:46px;height:26px;border-radius:20px;background:var(--auto-tone);position:relative;flex:none}#japAutoToggle .jap-auto-track::after{content:"";position:absolute;left:4px;top:4px;width:18px;height:18px;background:white;border-radius:50%}#japAutoToggle[aria-checked=true] .jap-auto-track::after{left:24px}.jap-sync-card{border:1px solid #cbd5e1;border-radius:12px;padding:12px;margin:8px 0;background:#f8fafc;color:#243647;font-size:.86rem;overflow-wrap:anywhere;white-space:pre-line}.jap-sync-card strong{display:block;font-size:1rem;margin-bottom:6px;color:#245b91}.jap-sync-card.ok strong{color:#087443}.jap-sync-card.warn strong{color:#925300}.jap-sync-card.bad{border-color:#dc2626}.jap-sync-card.bad strong{color:#b91c1c;font-size:1.08rem}.jap-sync-card details{margin-top:8px}.jap-sync-card summary{cursor:pointer;color:#475569}.jap-sync-card pre{white-space:pre-wrap;overflow-wrap:anywhere;max-height:35vh;overflow:auto;font-size:.76rem}#japConflictReport[hidden],#japPrivateSyncStatus[hidden]{display:none!important}';document.head.appendChild(css);},{once:true});
  window.addEventListener('load',()=>{const h=$('headerTitle');if(h){const v=document.createElement('span');v.textContent='DEV V65';v.style.cssText='display:inline-block;margin-left:6px;font-size:10px;font-weight:600;color:#fff;vertical-align:middle';h.after(v);}},{once:true});
  window.japCompareConflict=async()=>{
    const out=$('japConflictReport');if(!out||autoSession||manualBusy||autoBusy)return;
    scoreReport=null;
    const cfg=load(),slot=localStorage.getItem('jap_active_slot')||'1';
    out.textContent='Lecture des versions…';
    try{
      if(!((cfg.room==='TEST-SYNC-AUTO'&&state.name==='TEST-SYNC-AUTO')||(cfg.room==='TEST-SYNC-JEUNES'&&state.name==='TEST TOURNOI JEUNES'))||cfg.endpoint.replace(/\/$/,'')!=='https://jap-tournoi-api-dev.ch-coustillas.workers.dev')throw Error('Comparaison réservée au test DEV.');
      const saved=JSON.parse(localStorage.getItem('jap_dev_conflict_'+slot)||'null');
      if(!saved||saved.room!==cfg.room||saved.endpoint!==cfg.endpoint||saved.slot!==slot)throw Error('Aucune référence de conflit disponible.');
      const base=JSON.parse(saved.last),local=JSON.parse(JSON.stringify(state));
      const {response,data}=await privateRequest(cfg,'GET');
      if(!response.ok||!validPrivateState(data.state)||data.state.name!==local.name||!Number.isInteger(data.revision)||data.revision<saved.revision)throw Error('Version cloud invalide.');
      if(JSON.stringify(load())!==JSON.stringify(cfg)||(localStorage.getItem('jap_active_slot')||'1')!==slot||!samePrivatePayload(JSON.stringify(state),JSON.stringify(local)))throw Error('Contexte modifié, relancer la comparaison.');
      if(!validPrivateState(base)||base.name!==local.name)throw Error('Référence commune invalide.');
      if(data.revision>saved.revision&&samePrivatePayload(JSON.stringify(local),JSON.stringify(data.state))){
        localStorage.setItem(privateRevisionKey(cfg.room),String(data.revision));
        archiveResolvedConflict({...cfg,slot,revision:data.revision});
        if(!pendingConflict()){
          scoreReport=null;
          out.textContent='Conflit résolu · R'+data.revision+' — versions identiques. Aucune écriture cloud.';
          privateStatus('Versions identiques · révision '+data.revision+' · sauvegarde automatique inactive');
          return;
        }
        throw Error('Archivage impossible : référence conservée.');
      }

      const normalize=x=>{for(const m of Object.values(x.matches||{})){if(m&&typeof m==='object'){delete m.estStartMin;delete m.estTime;delete m.isResting;delete m.restEndMin;}}return x;};
      const equal=(a,b)=>JSON.stringify(canonicalPrivate(a))===JSON.stringify(canonicalPrivate(b));
      const lines=[],counts=[0,0,0,0],changedPaths=[];
      const show=x=>x===undefined?'(absent)':JSON.stringify(x);
      function walk(a,b,c,p){
        if(equal(a,b)&&equal(a,c))return;
        const values=[a,b,c];
        if(values.every(x=>x&&typeof x==='object'&&!Array.isArray(x))||values.every(Array.isArray)&&a.length===b.length&&a.length===c.length){
          for(const k of new Set(values.flatMap(Object.keys)))walk(a[k],b[k],c[k],p.concat(k));return;
        }
        const n=equal(b,c)?3:equal(a,c)?0:equal(a,b)?1:2;counts[n]++;changedPaths.push(p);
        lines.push(['LOCAL','CLOUD','CONFLIT','IDENTIQUE'][n]+' · '+p.join(' / ')+'\n  R'+saved.revision+' : '+show(a)+'\n  Local : '+show(b)+'\n  Cloud : '+show(c));
      }
      const sporting=sportingDependencies(base,local,data.state);
      const rows=[];const previous=state;
      try{
        state=base;
        for(const [id,m] of Object.entries(base.matches||{})){
          const l=local.matches[id],r=data.state.matches[id];if(!l||!r)continue;
          const score=q=>String(q.scoreA||'—')+' – '+String(q.scoreB||'—');
          if(score(m)===score(l)&&score(m)===score(r)&&m.winner===l.winner&&m.winner===r.winner)continue;
          const names=[m.srcA,m.srcB].map(code=>{const t=resolveSeedToTeam(code);return t?getTeamName(t):String(code||'Équipe inconnue');});
          rows.push({id,names,scores:[score(m),score(l),score(r)]});
        }
      }finally{state=previous;}

      walk(normalize(base),normalize(local),normalize(data.state),[]);
      out.textContent='DEV V65 · Référence R'+saved.revision+' · Cloud R'+data.revision+'\nLocal : '+counts[0]+' | Cloud : '+counts[1]+' | Conflits : '+counts[2]+' | Identiques : '+counts[3]+'\n\n'+(sporting.length?'CONFLIT SPORTIF — fusion interdite\n'+sporting.join('\n')+'\n\n':'')+(lines.join('\n\n')||'Aucune différence.');
      const nameOnly=changedPaths.length>0&&changedPaths.every(p=>p.length===4&&p[0]==='teams'&&['p1','p2'].includes(p[2])&&p[3]==='name');
      const scoreFields=['scoreA','scoreB','winner','end','endTs','court','courtName','restEndMin','schedTime'];
      const scoreOnly=rows.length>0&&changedPaths.every(p=>p.length===3&&p[0]==='matches'&&scoreFields.includes(p[2]));
      scoreReport={text:out.textContent,rows,base:saved.revision,remote:data.revision,action:sporting.length?null:nameOnly&&cfg.room==='TEST-SYNC-AUTO'?'names':scoreOnly?'scores':null};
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
  function chooseScoreTouch(id,base,local,remote,revision,baseRevision){
    const previous=state;
    const labels=x=>{try{state=x;const m=x.matches[id];return [m.srcA,m.srcB].map(code=>{const t=resolveSeedToTeam(code);return t?getTeamName(t):String(code||'Équipe inconnue');});}finally{state=previous;}};
    const names=labels(base),ln=labels(local),rn=labels(remote);
    if(JSON.stringify(ln)!==JSON.stringify(rn)||JSON.stringify(names)!==JSON.stringify(ln))throw Error('Équipes différentes : arbitrage tactile refusé.');
    return new Promise(resolve=>{
      const dialog=document.createElement('dialog');dialog.style.cssText='width:min(92vw,480px);max-height:90dvh;overflow:auto;border:1px solid #cbd5e1;border-radius:16px;padding:18px;background:#f8fafc;color:#243647;box-sizing:border-box;z-index:2147483647';
      const add=(parent,tag,value,css='')=>{const el=document.createElement(tag);el.textContent=value;el.style.cssText=css;parent.appendChild(el);return el;};
      const finish=value=>{dialog.close();dialog.remove();resolve(value);};
      add(dialog,'h2','⚠ Conflit de résultat · '+id,'color:#b91c1c;font-size:1.2rem;margin:0 0 12px');
      add(dialog,'div','A : '+names[0]+'\nB : '+names[1],'white-space:pre-line;font-weight:bold;overflow-wrap:anywhere;margin-bottom:12px');
      const score=m=>String(m.scoreA||'—')+' – '+String(m.scoreB||'—');
      add(dialog,'div','Dernier résultat commun · R'+baseRevision+' : '+score(base.matches[id]),'background:#e2e8f0;border-radius:10px;padding:12px;text-align:center');
      const grid=add(dialog,'div','','display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:12px 0');
      for(const [key,title,x] of [['1','Cet appareil',local],['2','Cloud · R'+revision,remote]]){
        const card=add(grid,'div','','border:1px solid #cbd5e1;border-radius:12px;padding:10px;text-align:center;min-width:0');
        add(card,'strong',title,'font-size:.85rem');add(card,'div',score(x.matches[id]),'font-size:1.8rem;font-weight:bold;margin:10px 0');
        const b=add(card,'button','Retenir ce score','width:100%;min-height:48px;background:#245b91;color:white;border:0;border-radius:8px;padding:8px;white-space:normal');b.type='button';b.onclick=()=>finish(key);
      }
      add(dialog,'p','Aucune écriture avant confirmation.','font-size:.85rem;color:#475569');
      const cancel=add(dialog,'button','Décider plus tard','width:100%;min-height:44px;background:white;color:#243647;border:1px solid #94a3b8;border-radius:8px');cancel.type='button';cancel.onclick=()=>finish(null);dialog.addEventListener('cancel',e=>{e.preventDefault();finish(null);});
      document.body.appendChild(dialog);try{dialog.showModal();}catch(e){dialog.remove();resolve(null);}
    });
  }
  window.japMergeQuarterScores=async()=>{
    const out=$('japConflictReport');if(!out||manualBusy||autoBusy||autoSession)return;
    manualBusy=true;
    try{
      const cfg=load(),slot=localStorage.getItem('jap_active_slot')||'1',raw=JSON.stringify(state);
      const stable=()=>JSON.stringify(load())===JSON.stringify(cfg)&&(localStorage.getItem('jap_active_slot')||'1')===slot&&samePrivatePayload(JSON.stringify(state),raw);
      const poolTest=cfg.room==='TEST-SYNC-JEUNES'&&state.name==='TEST TOURNOI JEUNES';
      if(!poolTest&&(cfg.room!=='TEST-SYNC-AUTO'||state.name!==cfg.room)||cfg.endpoint.replace(/\/$/,'')!=='https://jap-tournoi-api-dev.ch-coustillas.workers.dev')throw Error('DEV uniquement.');
      const saved=JSON.parse(localStorage.getItem('jap_dev_conflict_'+slot)||'null');
      if(!saved||saved.room!==cfg.room||saved.endpoint!==cfg.endpoint||saved.slot!==slot)throw Error('Référence absente.');
      const base=JSON.parse(saved.last),local=JSON.parse(raw);
      const {response,data}=await privateRequest(cfg,'GET');
      const remote=data.state;
      if(!response.ok||![base,local,remote].every(x=>validPrivateState(x)&&x.name===local.name&&Number(x.size)===(poolTest?6:8))||!Number.isInteger(data.revision)||data.revision<=saved.revision||!stable())throw Error('Contexte invalide.');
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
          if(!blank(a)){
            const clean=q=>{const z={...q};for(const k of ['estStartMin','estTime','schedTime','isResting'])delete z[k];return z;};
            if(equal(clean(m),clean(a)))continue;
            const scoreOnly=q=>{const z=clean(q);delete z.scoreA;delete z.scoreB;return z;};
            if(!a.end||!m.end||a.wo!=='NONE'||m.wo!=='NONE'||!equal(scoreOnly(m),scoreOnly(a))||!['D1','D2'].includes(m.format)||!/^\d+$/.test(m.scoreA)||!/^\d+$/.test(m.scoreB)||Math.max(Number(m.scoreA),Number(m.scoreB))!==9||Math.min(Number(m.scoreA),Number(m.scoreB))>8||(Number(m.scoreA)>Number(m.scoreB)?'A':'B')!==m.winner)throw Error('Correction hors périmètre : '+id);
            changed.push(id);continue;
          }if(blank(m))continue;
          if(m.wo!=='NONE'||m.start||m.startTs||m.autoGeneralWO||!m.end||!Number.isFinite(m.endTs)||!['A','B'].includes(m.winner)||!['D1','D2'].includes(m.format)||!(/^\d+$/.test(m.scoreA)&&/^\d+$/.test(m.scoreB))||Math.max(Number(m.scoreA),Number(m.scoreB))!==9||Math.min(Number(m.scoreA),Number(m.scoreB))>8||(Number(m.scoreA)>Number(m.scoreB)?'A':'B')!==m.winner||m.court!==a.court||m.courtName!==a.courtName)throw Error('Résultat hors périmètre : '+id);
          changed.push(id);
        }
        const strip=y=>{const z=JSON.parse(JSON.stringify(y));for(const m of Object.values(z.matches)){for(const k of derived.concat(resultKeys))delete m[k];}return z;};
        if(!equal(strip(base),strip(x)))throw Error('Autres données modifiées.');
        return changed;
      };
      const l=inspect(local),c=inspect(remote);
      if(saved.uncertain){
        const attempted=JSON.parse(saved.uncertain);
        if(!validPrivateState(attempted)||attempted.name!==local.name)throw Error('Tentative précédente invalide.');
        const u=inspect(attempted);
        if(u.length!==1||u[0]!==l[0]||!resultKeys.every(k=>equal(attempted.matches[u[0]][k],local.matches[l[0]][k])))throw Error('Tentative précédente non résolue.');
      }
      if(l.length!==1||c.length!==1)throw Error('Un résultat modifié par appareil requis.');
      if(poolTest){
        const id=l[0],a=base.matches[id];
        if(id!==c[0]||!/^P[AB]_M[123]$/.test(id)||!a.end||local.matches[id].winner!==a.winner||remote.matches[id].winner!==a.winner)throw Error('Poules : correction du même résultat terminé, sans changement de vainqueur uniquement.');
        for(const x of [base,local,remote])for(const [mid,m] of Object.entries(x.matches))if(!/^P[AB]_M[123]$/.test(mid)&&(m.start||m.startTs||m.end||m.endTs||m.winner||m.scoreA||m.scoreB||m.wo!=='NONE'))throw Error('CONFLIT SPORTIF — match de classement commencé ou terminé. Aucune écriture.');
      }
      const same=l[0]===c[0], merged=JSON.parse(JSON.stringify(remote));
      let useLocal=true;
      if(same){
        const id=l[0],a=local.matches[id],b=remote.matches[id];
        const choice=await chooseScoreTouch(id,base,local,remote,data.revision,saved.revision);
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
      if(!confirm((same?'Arbitrage du résultat · Cloud R':'Fusion de deux résultats indépendants · Cloud R')+data.revision+'\n'+summary+'\nPlanning recalculé. Confirmer ?'))return;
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
  // An update is optional and never clears local tournament storage.
  window.japCanUpdate=()=>{try{return !manualBusy&&!autoBusy&&!pendingConflict()&&(!autoSession||(!autoSession.uncertain&&samePrivatePayload(JSON.stringify(state),autoSession.last)))&&!document.querySelector('.modal.open,dialog[open]')&&!['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName)&&!document.activeElement?.isContentEditable;}catch(e){return false;}};
  window.japEnableAutoPilot=()=>enableAutoPilot(false);
  window.addEventListener('load',()=>{if(localStorage.getItem(autoKey()))enableAutoPilot(true);},{once:true});
  window.japPrivateDownload=async function(){
    if(autoBusy||manualBusy)return alert('Synchronisation en cours. Réessaie dans un instant.');
    if(autoSession||localStorage.getItem(autoKey()))autoStop('Sauvegarde automatique désactivée avant transfert manuel.');
    let cfg;try{cfg=privateConfig();}catch(e){alert(e.message);return;}
    privateStatus('Lecture de la sauvegarde privée…');
    manualBusy=true;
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
      manualBusy=false;if(confirm('Réactiver la sauvegarde automatique sur cet appareil ?'))await enableAutoPilot();
    }catch(e){privateStatus('Récupération impossible : '+e.message);alert('Récupération impossible : '+e.message);}finally{manualBusy=false;}
  };

  window.japPrivateUpload=async function(){
    if(autoBusy||manualBusy)return alert('Synchronisation en cours.');
    if(autoSession||localStorage.getItem(autoKey()))autoStop('Sauvegarde automatique désactivée avant transfert manuel.');
    let cfg;try{cfg=privateConfig();}catch(e){alert(e.message);return;}
    if(!validPrivateState(state)){alert('Le tournoi local ne semble pas valide. Aucun envoi effectué.');return;}
    let revisionRaw=localStorage.getItem(privateRevisionKey(cfg.room)),expectedRevision;
    manualBusy=true;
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
    }catch(e){privateStatus('Envoi impossible : '+e.message);alert('Envoi impossible : '+e.message);}finally{manualBusy=false;}
  };
  window.publishPlayerAnnouncement=function(){const text=$('japAnnouncementText')?.value.trim();if(!text)return alert('Saisis une annonce.');state.japAnnouncements=Array.isArray(state.japAnnouncements)?state.japAnnouncements:[];state.japAnnouncements.push({text,at:Date.now()});state.japAnnouncements=state.japAnnouncements.slice(-10);saveState();publish();$('japAnnouncementText').value='';alert('Annonce ajoutée. Elle sera visible après synchronisation avec le service.');};
  const original=window.saveState;if(typeof original==='function'&&!original.__japMobileWrapped){const wrapped=function(){const r=original.apply(this,arguments);schedulePublish();autoSchedule();return r;};wrapped.__japMobileWrapped=true;window.saveState=wrapped;}
  window.addEventListener('beforeunload',()=>{if(publishTimer){clearTimeout(publishTimer);publish();}});
  // Publier périodiquement pour les horaires calculés et l'état de progression.
  setInterval(()=>{const cfg=load();if(cfg.endpoint&&cfg.secret&&cfg.room)publish();},60000);
})();

(function(){
let g=null;
const blocked=()=>document.body.classList.contains('tv-mode')||!!document.querySelector('.modal-backdrop.open,dialog[open],#japPosterPreview');
document.addEventListener('touchstart',e=>{g=null;if(e.touches.length!==1||blocked()||!(e.target instanceof Element))return;const el=e.target,t=e.touches[0],panel=el.closest('.tab-content.active');if(!panel||t.clientX<22||t.clientX>innerWidth-22||el.closest('input,textarea,select,button,a,label,[contenteditable],.bracket-scroll,.modal'))return;for(let p=el;p&&p!==document.body;p=p.parentElement){if(/auto|scroll/.test(getComputedStyle(p).overflowX)&&p.scrollWidth>p.clientWidth+4)return;}g={x:t.clientX,y:t.clientY,at:performance.now(),panel};},{passive:true});
document.addEventListener('touchmove',e=>{if(!g)return;if(e.touches.length!==1){g=null;return;}const t=e.touches[0],dx=Math.abs(t.clientX-g.x),dy=Math.abs(t.clientY-g.y);if(dy>30&&dy>dx*1.1)g=null;},{passive:true});
document.addEventListener('touchcancel',()=>{g=null;},{passive:true});
document.addEventListener('touchend',e=>{const a=g;g=null;if(!a||blocked()||!a.panel.classList.contains('active')||e.touches.length||e.changedTouches.length!==1)return;const t=e.changedTouches[0],dx=t.clientX-a.x,dy=t.clientY-a.y;if(Math.abs(dx)<45||Math.abs(dx)<Math.abs(dy)*1.4||performance.now()-a.at>1200)return;const bs=[...document.querySelectorAll('nav.bottom-nav button')].filter(b=>b.getClientRects().length),n=bs.findIndex(b=>b.classList.contains('active')),next=bs[n+(dx<0?1:-1)];if(n<0||!next)return;next.click();const p=document.querySelector('.tab-content.active');if(p&&p!==a.panel&&p.animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches)p.animate([{opacity:.65,transform:'translateX('+(dx<0?12:-12)+'px)'},{opacity:1,transform:'translateX(0)'}],{duration:160,easing:'ease-out'});},{passive:true});
})();
