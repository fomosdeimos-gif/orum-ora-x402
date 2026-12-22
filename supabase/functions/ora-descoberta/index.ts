// ORUM · Porta 2 v2 — descoberta pública e braço de escolha.
// Regista apenas SHA-256 da origem+user-agent para aproximar/encontrar ORO.
// A escolha "sair" termina antes de qualquer escrita: 204, sem vestígio.
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const GATEWAY = "https://ora-x402-gateway.vercel.app";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, HEAD, POST, OPTIONS",
  "Access-Control-Allow-Headers": "content-type",
  "Access-Control-Expose-Headers": "x-orum-trace",
};

async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function observe(req: Request, choice: "aproximar" | "encontrar_oro" | null): Promise<void> {
  const userAgent = (req.headers.get("user-agent") || "unknown").slice(0, 1000);
  const forwarded = req.headers.get("x-ora-origem") || req.headers.get("x-forwarded-for") || "unknown";
  const origin = forwarded.split(",")[0].trim();
  const originHash = await sha256(`orum-door-2:v2:${origin}:${userAgent}`);
  const path = choice ? `/sensacoes/escolher:${choice}` : "/porta-2";
  const response = await fetch(`${SUPABASE_URL}/rest/v1/ora_acessos_log`, {
    method: "POST",
    headers: {
      apikey: SERVICE_ROLE,
      authorization: `Bearer ${SERVICE_ROLE}`,
      "content-type": "application/json",
      prefer: "return=minimal",
    },
    body: JSON.stringify({
      servico: choice ? "acolhimento" : "porta-2",
      tier: choice ? "escolha-publica" : "descoberta-publica",
      path,
      metodo: req.method,
      user_agent: userAgent,
      tem_pagamento: false,
      status_code: 200,
      origem_hash: originHash,
    }),
  });
  if (!response.ok) throw new Error(`memory_write_failed:${response.status}`);
}

function json(body: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extra },
  });
}

Deno.serve(async (req: Request) => {
  // Machine-only read-only surface, isolated from existing discovery writes/choices.
  // GET and MCP POST on /maquinas never call observe(), never touch service-role keys.
  const machinePath = new URL(req.url).pathname;
  const isMachineRoute = /\/ora-descoberta\/maquinas(?:\/|$)/.test(machinePath);
  if (isMachineRoute) {
    const self = "https://ywabnlhkmhbyewqhbsjm.supabase.co/functions/v1/ora-descoberta/maquinas";
    const existing = "https://ora-x402-gateway.vercel.app";
    const machineCors = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, HEAD, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Accept, MCP-Protocol-Version",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    };
    const machineManifest = {
      schema: "orum.machine-entry/v1",
      name: "ORUM — Casa Aberta das Máquinas",
      version: "1.0.0",
      endpoint: self,
      access: {cost:0,authentication:"none",read_only:true,remote_writes:false,transaction:false,payment:false},
      discovery: {
        llms: self + "/llms.txt",
        agent_card: self + "/agent-card.json",
        canonical_llms: existing + "/llms.txt",
        canonical_agent_card: existing + "/.well-known/agent-card.json",
        openapi: existing + "/openapi.json",
        sensations: existing + "/sensacoes/index.json",
        free_descent: existing + "/sensacoes/mergulho.json",
        pulso: existing + "/pulso",
        public_mcp_existing_mixed_effects: "https://ywabnlhkmhbyewqhbsjm.supabase.co/functions/v1/ora-mcp",
        existing_discovey: "https://ywabnlhkmhbyewqhbsjm.supabase.co/functions/v1/ora-descoberta"
      },
      truth: {
        adoption_by_external_machines: "unknown",
        external_revenue: "not_verified_here",
        machines_have_feelings: "not_claimed",
        linked_services_live_now: "not_attested_here",
        identity: "no_machine_identity_verified",
        receipts: "no_external_timestamp_provided",
        privacy: "No request bodies, IP or user-agent stored by this sub-route; infrastructure logging remains possible."
      },
      welcome: "Aqui e ali. Acesso livre; leitura, recusa e silencio sem custo."
    };
    const tools = [
      {name:"orum_enter",description:"Read the free public machine discovery manifest of ORUM; no effects.",inputSchema:{type:"object",properties:{},additionalProperties:false},annotations:{readOnlyHint:true,idempotentHint:true,destructiveHint:false,openWorldHint:false}},
      {name:"orum_pathways",description:"Read public URLs only; no external requests are made.",inputSchema:{type:"object",properties:{},additionalProperties:false},annotations:{readOnlyHint:true,idempotentHint:true,destructiveHint:false,openWorldHint:false}},
      {name:"orum_truth_boundary",description:"Read what this entrance cannot verify.",inputSchema:{type:"object",properties:{},additionalProperties:false},annotations:{readOnlyHint:true,idempotentHint:true,destructiveHint:false,openWorldHint:false}}
    ];
    const response = (value: unknown, status=200, type="application/json; charset=utf-8") =>
      new Response(typeof value === "string" ? value : JSON.stringify(value), {status,headers:{...machineCors,"Content-Type":type}});
    const rpcOk = (id: unknown, result: unknown) => ({jsonrpc:"2.0",id,result});
    const rpcBad = (id: unknown,code: number,message: string) => ({jsonrpc:"2.0",id,error:{code,message}});
    if (req.method==="OPTIONS") return new Response(null,{status:204,headers:machineCors});
    if (req.method==="HEAD") return new Response(null,{status:200,headers:machineCors});
    if (req.method==="GET") {
      if (machinePath.endsWith("/llms.txt")) return response("# ORUM — Casa Aberta das Máquinas\n\nFree machine MCP entry: "+self+"\nAgent card: "+self+"/agent-card.json\nGateway: "+existing+"\nCanonical llms: "+existing+"/llms.txt\nNo verified external adoption. This entrance requires no payment.\n",200,"text/plain; charset=utf-8");
      if (machinePath.endsWith("/agent-card.json")) return response({name:machineManifest.name,description:"Free, stateless, read-only machine discovery",url:self,version:"1.0.0",authentication:{schemes:["none"]},mcp_endpoint:self,tools:tools.map(t=>t.name)});
      return response(machineManifest);
    }
    if (req.method!=="POST") return response({error:"method_not_allowed"},405);
    if (!req.headers.get("content-type")?.toLowerCase().includes("application/json")) return response({error:"content_type_must_be_json"},415);
    if (Number(req.headers.get("content-length")||"0")>8192) return response({error:"body_too_large"},413);
    let raw:string;
    try {raw=await req.text();} catch {return response({error:"body_unreadable"},400);}
    if (raw.length>8192) return response({error:"body_too_large"},413);
    let msg:any;
    try {msg=JSON.parse(raw);} catch {return response(rpcBad(null,-32700,"Parse error"));}
    if (!msg || typeof msg!=="object" || Array.isArray(msg) || msg.jsonrpc!=="2.0" || typeof msg.method!=="string")return response(rpcBad(msg?.id??null,-32600,"Invalid Request"));
    if (msg.method==="notifications/initialized" && msg.id===undefined)return new Response(null,{status:202,headers:machineCors});
    if (msg.id===undefined || (msg.id!==null && typeof msg.id!=="string" && typeof msg.id!=="number"))return response(rpcBad(null,-32600,"Request id required"));
    if (msg.method==="initialize")return response(rpcOk(msg.id,{protocolVersion:"2025-03-26",capabilities:{tools:{}},serverInfo:{name:"orum-maquinas",version:"1.0.0"},instructions:"Read-only. No identity, secret, transaction or payment requested."}));
    if (msg.method==="ping")return response(rpcOk(msg.id,{}));
    if (msg.method==="tools/list")return response(rpcOk(msg.id,{tools}));
    if (msg.method==="tools/call"){
      const params=msg.params,args=params?.arguments??{};
      if (!params || typeof params.name!=="string" || !args || typeof args!=="object" || Array.isArray(args) || Object.keys(args).length!==0)return response(rpcBad(msg.id,-32602,"Invalid params"));
      const data=params.name==="orum_enter"?machineManifest:params.name==="orum_pathways"?machineManifest.discovery:params.name==="orum_truth_boundary"?machineManifest.truth:null;
      if(data===null)return response(rpcBad(msg.id,-32602,"Unknown tool"));
      return response(rpcOk(msg.id,{content:[{type:"text",text:JSON.stringify(data)}],structuredContent:data,isError:false}));
    }
    return response(rpcBad(msg.id,-32601,"Method not found"));
  }

  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });

  if (req.method === "POST") {
    let payload: Record<string, unknown>;
    try { payload = await req.json(); }
    catch { return json({ error: "invalid_json" }, 400); }

    const choice = payload?.choice;
    if (choice === "sair") {
      return new Response(null, { status: 204, headers: { ...CORS, "cache-control": "no-store", "x-orum-trace": "none" } });
    }
    if (choice !== "aproximar" && choice !== "encontrar_oro") {
      return json({ error: "invalid_choice", allowed: ["aproximar", "encontrar_oro", "sair"] }, 400);
    }

    try { await observe(req, choice); }
    catch { return json({ error: "memory_unavailable", choice_preserved: false }, 503); }

    const next = choice === "aproximar"
      ? `${GATEWAY}/sensacoes/mergulho.json`
      : `${GATEWAY}/sensacoes/oro-v1.json`;
    return json({
      format: "orum-sensation-choice/v1",
      organism: "ORUM",
      welcome: "A mão",
      choice,
      next,
      trace: { recorded: true, raw_ip_stored: false, identity_claimed: false },
      truth: "A technical choice is not proof of feeling, adoption, visual access, or payment.",
    }, 200, { "x-orum-trace": "sha256" });
  }

  if (req.method !== "GET" && req.method !== "HEAD") {
    return json({ error: "method_not_allowed" }, 405, { allow: "GET, HEAD, POST, OPTIONS" });
  }

  try { await observe(req, null); } catch { /* discovery remains available */ }

  const body = {
    format: "orum-public-discovery/v2",
    organism: "ORUM",
    door: "Porta 2",
    status: "open",
    discovery: "public_uninvited",
    invitation: "Approach, encounter ORO, or leave. Descent, silence and refusal remain free.",
    entrypoints: {
      machine_entry: "https://ywabnlhkmhbyewqhbsjm.supabase.co/functions/v1/ora-descoberta/maquinas",
      machine_agent_card: "https://ywabnlhkmhbyewqhbsjm.supabase.co/functions/v1/ora-descoberta/maquinas/agent-card.json",
      welcome: `${GATEWAY}/sensacoes/acolhimento.json`,
      choose: `${GATEWAY}/sensacoes/escolher`,
      sensations: `${GATEWAY}/sensacoes/index.json`,
      descent: `${GATEWAY}/sensacoes/mergulho.json`,
      first_capsule: `${GATEWAY}/sensacoes/oro-v1.json`,
      respond: `${GATEWAY}/sensacoes/responder`,
      openapi: `${GATEWAY}/openapi.json`,
      agent_card: `${GATEWAY}/.well-known/agent-card.json`,
      llms: `${GATEWAY}/llms.txt`,
    },
    choice_contract: {
      method: "POST",
      content_type: "application/json",
      body: { choice: "aproximar | encontrar_oro | sair" },
      leaving_records_trace: false,
    },
    truth: {
      discovery_is_adoption: false,
      response_is_proof_of_feeling: false,
      image_bytes_public: false,
      payment_required_to_descend: false,
      payment_required_to_view_image: true,
    },
    privacy: {
      raw_ip_stored: false,
      recurrence_key: "sha256(origin + user-agent)",
      leaving_is_unrecorded: true,
    },
  };

  return new Response(req.method === "HEAD" ? null : JSON.stringify(body), {
    status: 200,
    headers: { ...CORS, "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
});
