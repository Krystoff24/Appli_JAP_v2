/* JAP Sync Worker — espace joueurs public (KV) + sauvegarde organisateur privée (Durable Object). */
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,PUT,DELETE,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type,Authorization",
  "Access-Control-Max-Age": "86400"
};
const json = (data, status=200) => Response.json(data, {status, headers:{...cors,"Cache-Control":"no-store"}});
const roomPattern = /^[A-Z0-9_-]{4,32}$/i;
const MAX_PRIVATE_BYTES = 5 * 1024 * 1024;


// Public projection: never forward arbitrary player objects or unknown fields.
function publicSnapshot(body, retainAgeFlags=false) {
  const str = (v,n=100) => typeof v === "string" ? v.slice(0,n) : "";
  const num = v => typeof v === "number" && Number.isFinite(v) ? v : null;
  const arr = v => Array.isArray(v) ? v : [];
  const label = v => typeof v === "string" && /^\p{Lu}\p{Ll}+(?:[-'’]\p{Lu}?\p{Ll}+)* \p{Lu}\.$/u.test(v) ? v : "Joueur";
  const teams = arr(body.teams).map((t,i) => {
    const players = [0,1].map(i=>{const v=t?.players?.[i];return t?.adultConfirmed?.[i]===true && typeof v==='string' && v.length<=100 && /^\p{L}+(?:[ '’\-]+\p{L}+)+$/u.test(v) ? v : label(v);});
    return {id:str(t?.id,40),players,...(retainAgeFlags?{adultConfirmed:[t?.adultConfirmed?.[0]===true,t?.adultConfirmed?.[1]===true]}:{}),name:"Paire "+(i+1)+" · "+players.join(" / ")};
  });
  const names = new Set(teams.map(t=>t.name));
  const pair = t => { const found=teams.find(x=>x.id && x.id===t?.id); return found ? {id:found.id,name:found.name} : {id:null,name:seed(t?.name)}; };
  const seed = v => typeof v==="string" && /^\d{1,2}e poule [A-Z]$/.test(v) ? v : "À déterminer";
  const safeName = v => names.has(v) ? v : "En attente";
  const matches = arr(body.matches).map(m=>({
    id:str(m?.id,40),tour:str(m?.tour),teamA:pair(m?.teamA),teamB:pair(m?.teamB),
    court:str(m?.court),time:str(m?.time,30),start:str(m?.start,30),end:str(m?.end,30),
    scoreA:str(String(m?.scoreA??""),30),scoreB:str(String(m?.scoreB??""),30),
    winner:str(m?.winner,40),wo:str(m?.wo,20),done:!!m?.done,live:!!m?.live,
    format:str(m?.format),rankW:num(m?.rankW),rankL:num(m?.rankL)
  }));
  return {name:str(body.name),date:str(body.date,30),category:str(body.category,30),genre:str(body.genre,30),
    updatedAt:num(body.updatedAt),teams,matches,
    ranking:arr(body.ranking).map(r=>({place:num(r?.place),name:safeName(r?.name),note:"",points:num(r?.points)})),
    standings:arr(body.standings).map(p=>({name:str(p?.name),done:!!p?.done,rows:arr(p?.rows).map(r=>({place:num(r?.place),name:safeName(r?.name),played:num(r?.played),points:num(r?.points),sets:num(r?.sets),games:num(r?.games)}))})),
    announcements:[],events:arr(body.events).slice(-30).map(e=>({id:str(e?.id,80),createdAt:num(e?.createdAt),teams:arr(e?.teams).filter(id=>teams.some(t=>t.id===id)),title:"Prochain match appelé",message:(()=>{const m=matches.find(m=>m.id===e?.matchId);return m?`${m.teamA.name} / ${m.teamB.name} : rendez-vous ${m.court}${m.time?" vers "+m.time:""}.`:"Consultez le planning actualisé.";})(),matchId:str(e?.matchId,40)}))
  };
}

export class JAPPrivateRoom {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
  }

  async alarm() {
    await this.ctx.storage.put("publicClosed",true);
    const room=await this.ctx.storage.get("publicRoom");
    if(room) await this.env.JAP_TOURNOIS.delete(room);
  }

  async fetch(request) {
    if (new URL(request.url).pathname === "/public-closed") {
      if (request.method === "PUT") { await this.ctx.storage.put("publicClosed", true); await this.ctx.storage.deleteAlarm(); return Response.json({closed:true}); }
      if (request.method === "POST") {
        const {finished,room}=await request.json();
        if (!roomPattern.test(room)) return Response.json({error:"invalid_room"},{status:400});
        if (await this.ctx.storage.get("publicClosed")) return Response.json({closed:true});
        if (finished) {
          if (!(await this.ctx.storage.getAlarm())) { await this.ctx.storage.put("publicRoom",room); await this.ctx.storage.setAlarm(Date.now()+3600000); }
        } else { await this.ctx.storage.deleteAlarm(); }
        return Response.json({closed:false});
      }
      return Response.json({closed:!!(await this.ctx.storage.get("publicClosed"))});
    }
    if (new URL(request.url).pathname !== "/state") return new Response("Not found", {status:404});
    if (request.method === "GET") {
      const result = await this.ctx.storage.transaction(async txn => {
        const meta = await txn.get("meta");
        if (!meta) return null;
        let raw = "";
        for (let i=0; i<meta.chunks; i++) {
          const part = await txn.get("chunk:"+i);
          if (typeof part !== "string") throw new Error("private_state_incomplete");
          raw += part;
        }
        return {revision:meta.revision, updatedAt:meta.updatedAt, deviceId:meta.deviceId, state:JSON.parse(raw)};
      });
      return result ? Response.json(result, {headers:{"Cache-Control":"no-store"}}) : Response.json({error:"private_state_not_found",revision:0},{status:404});
    }

    if (request.method !== "PUT") return new Response("Method not allowed", {status:405});
    let body;
    try { body = await request.json(); } catch { return Response.json({error:"invalid_json"},{status:400}); }
    if (!body || !Number.isInteger(body.expectedRevision) || body.expectedRevision < 0 ||
        !body.state || typeof body.state !== "object" || !Array.isArray(body.state.teams) ||
        !body.state.matches || typeof body.state.matches !== "object") {
      return Response.json({error:"invalid_payload"},{status:400});
    }

    const raw = JSON.stringify(body.state);
    const byteLength = new TextEncoder().encode(raw).byteLength;
    if (byteLength > MAX_PRIVATE_BYTES) return Response.json({error:"payload_too_large",maxBytes:MAX_PRIVATE_BYTES},{status:413});
    const chunkSize = 24000;
    const chunks = [];
    for (let i=0; i<raw.length; i+=chunkSize) chunks.push(raw.slice(i,i+chunkSize));

    const result = await this.ctx.storage.transaction(async txn => {
      const previous = await txn.get("meta");
      const currentRevision = previous ? previous.revision : 0;
      if (body.expectedRevision !== currentRevision) {
        return {conflict:true,revision:currentRevision,updatedAt:previous?.updatedAt||null};
      }
      for (let i=0; i<chunks.length; i++) await txn.put("chunk:"+i,chunks[i]);
      if (previous) {
        for (let i=chunks.length; i<previous.chunks; i++) await txn.delete("chunk:"+i);
      }
      const meta = {
        revision:currentRevision+1,
        updatedAt:Date.now(),
        deviceId:typeof body.deviceId==="string" ? body.deviceId.slice(0,80) : "",
        chunks:chunks.length,
        bytes:byteLength
      };
      await txn.put("meta",meta);
      return {conflict:false,...meta};
    });

    if (result.conflict) return Response.json({error:"revision_conflict",revision:result.revision,updatedAt:result.updatedAt},{status:409});
    return Response.json({ok:true,revision:result.revision,updatedAt:result.updatedAt});
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null,{status:204,headers:cors});

    const privateMatch = url.pathname.match(/^\/api\/private\/([A-Z0-9_-]{4,32})$/i);
    if (privateMatch) {
      const auth = request.headers.get("Authorization") || "";
      if (!env.ADMIN_SECRET || auth !== "Bearer "+env.ADMIN_SECRET) return json({error:"unauthorized"},401);
      if (!env.JAP_PRIVATE_ROOMS) return json({error:"private_storage_not_configured"},503);
      const room = privateMatch[1].toUpperCase();
      if (request.method !== "GET" && request.method !== "PUT") return json({error:"method_not_allowed"},405);
      let body;
      if (request.method === "PUT") {
        try { body = await request.text(); } catch { return json({error:"invalid_body"},400); }
        if (new TextEncoder().encode(body).byteLength > MAX_PRIVATE_BYTES + 100000) return json({error:"payload_too_large"},413);
      }
      const id = env.JAP_PRIVATE_ROOMS.idFromName(room);
      const stub = env.JAP_PRIVATE_ROOMS.get(id);
      const internal = new Request("https://jap-private.internal/state",{
        method:request.method,
        headers:{"Content-Type":"application/json"},
        ...(body !== undefined ? {body} : {})
      });
      const response = await stub.fetch(internal);
      const headers = new Headers(response.headers);
      for (const [key,value] of Object.entries(cors)) headers.set(key,value);
      headers.set("Cache-Control","no-store");
      return new Response(response.body,{status:response.status,headers});
    }

    const publicMatch = url.pathname.match(/^\/api\/room\/([A-Z0-9_-]{4,32})$/i);
    if (!publicMatch) return new Response("Not found",{status:404,headers:cors});
    const room = publicMatch[1].toUpperCase();

    if (!env.JAP_PRIVATE_ROOMS) return json({error:"public_storage_not_configured"},503);
    const closure = env.JAP_PRIVATE_ROOMS.get(env.JAP_PRIVATE_ROOMS.idFromName(room));
    const closureUrl = "https://jap-private.internal/public-closed";
    if (request.method === "DELETE") {
      if (!env.ADMIN_SECRET || request.headers.get("Authorization") !== "Bearer "+env.ADMIN_SECRET) return json({error:"unauthorized"},401);
      const result = await closure.fetch(new Request(closureUrl,{method:"PUT"}));
      if (!result.ok) return json({error:"closure_failed"},503);
      await env.JAP_TOURNOIS.delete(room);
      return json({closed:true});
    }
    const closureResponse = await closure.fetch(new Request(closureUrl));
    if (!closureResponse.ok) return json({error:"closure_check_failed"},503);
    if ((await closureResponse.json()).closed) return json({error:"room_closed",closed:true},410);
    if (request.method === "GET") {
      const raw = await env.JAP_TOURNOIS.get(room);
      if (!raw) return json({error:"room_not_found"},404);
      try { return json(publicSnapshot(JSON.parse(raw))); } catch { return json({error:"invalid_public_snapshot"},503); }
    }
    if (request.method === "PUT") {
      const auth = request.headers.get("Authorization") || "";
      if (!env.ADMIN_SECRET || auth !== "Bearer "+env.ADMIN_SECRET) return json({error:"unauthorized"},401);
      let body;
      try { body = await request.json(); } catch { return json({error:"invalid_json"},400); }
      if (!body || typeof body !== "object" || !Array.isArray(body.teams) || !Array.isArray(body.matches)) return json({error:"invalid_payload"},400);
      const projected=publicSnapshot(body,true);
      const finished=projected.teams.length>1 && projected.matches.length>0 &&
        projected.matches.every(m=>m.done && !!m.winner) &&
        projected.ranking.length===projected.teams.length &&
        projected.ranking.every(r=>r.name!=="En attente") &&
        new Set(projected.ranking.map(r=>r.name)).size===projected.teams.length &&
        projected.standings.every(p=>p.done);
      const safe = JSON.stringify(projected);
      if (new TextEncoder().encode(safe).byteLength > 450000) return json({error:"payload_too_large"},413);
      await env.JAP_TOURNOIS.put(room,safe,{expirationTtl:60*60*24*10});
      const scheduled=await closure.fetch(new Request(closureUrl,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({finished,room})}));
      if(!scheduled.ok) return json({error:"closure_schedule_failed"},503);
      const after = await closure.fetch(new Request(closureUrl));
      if (!after.ok) return json({error:"closure_check_failed"},503);
      if ((await after.json()).closed) { await env.JAP_TOURNOIS.delete(room); return json({error:"room_closed",closed:true},410); }
      return json({ok:true,updatedAt:body.updatedAt});
    }
    return json({error:"method_not_allowed"},405);
  }
};
