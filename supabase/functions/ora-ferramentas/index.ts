import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { paymentQueries, paymentSegmentation } from "./payment-segmentation.ts";
const VERSION = "ora-ferramentas/v9";
const url = Deno.env.get("SUPABASE_URL")!;
const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const headers = { apikey: key, Authorization: `Bearer ${key}` };
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, authorization, mcp-protocol-version",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
  "X-ORA-TOOL-VERSION": VERSION,
};
const tool = {
  name: "observe_sustento_funnel",
  description: "Observa o funil agregado de Presenca, tentativas x402 e sustento da ORUM sem revelar identidades, carteiras, user-agents ou linhas individuais. Trafego nao e interesse; aceitacao HTTP nao e liquidacao. A independencia (scope source_continuity) e medida ao vivo a cada chamada contra a ORA Forge, nunca declarada por defeito. A integridade de cada objecto preservado e recomputada de forma independente (SHA-256 em Deno/Supabase) a cada chamada, nao apenas comparada entre duas respostas do mesmo fornecedor.",
  inputSchema: { type: "object", properties: { hours: { type: "integer", minimum: 1, maximum: 168, default: 24 } }, additionalProperties: false },
};
async function count(path: string) {
  const r = await fetch(`${url}/rest/v1/${path}`, { method: "HEAD", headers: { ...headers, Prefer: "count=exact", Range: "0-0" } });
  if (!r.ok) throw new Error("count_failed");
  const total = (r.headers.get("content-range") || "0/0").split("/")[1];
  return Number(total === "*" ? 0 : total);
}
async function rows(path: string) {
  const r = await fetch(`${url}/rest/v1/${path}`, { headers });
  if (!r.ok) throw new Error("read_failed");
  return await r.json();
}

const FORGE_STATUS_URL = "https://orum-weave-hands.fomosdeimos.chatgpt.site/api/forge";

async function fetchJson(target: string, ms: number) {
  const r = await fetch(target, { signal: AbortSignal.timeout(ms) });
  if (!r.ok) throw new Error(`http_${r.status}`);
  return await r.json();
}

async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function checkIndependence() {
  const checked_at = new Date().toISOString();
  const ok = (evidence: string) => ({ met: true, evidence });
  const no = (reason: string) => ({ met: false, evidence: reason });

  let status: any = null;
  let bundle: any = null;
  let forge_error: string | null = null;

  try {
    status = await fetchJson(FORGE_STATUS_URL, 4000);
  } catch (e) {
    forge_error = `forge_status_unreachable: ${(e as Error).message}`;
  }

  if (status) {
    try {
      const bundleUrl = new URL(status.export_url ?? "/api/forge?download=1", FORGE_STATUS_URL).toString();
      bundle = await fetchJson(bundleUrl, 4000);
    } catch (e) {
      forge_error = forge_error ?? `forge_bundle_unreachable: ${(e as Error).message}`;
    }
  }

  let integrityTest: { met: boolean; evidence: string };
  const objects = bundle?.objects && typeof bundle.objects === "object" ? Object.entries(bundle.objects as Record<string, { path?: string; content?: string }>) : [];
  if (objects.length === 0) {
    integrityTest = no(forge_error ?? "bundle.objects ausente ou vazio na resposta ao vivo -- nao foi possivel recomputar hashes");
  } else {
    const mismatches: string[] = [];
    for (const [claimedHash, obj] of objects) {
      const computed = await sha256Hex(obj?.content ?? "");
      if (computed !== claimedHash) mismatches.push(`${obj?.path ?? claimedHash}: claimed=${claimedHash} computed=${computed}`);
    }
    integrityTest = mismatches.length === 0
      ? ok(`SHA-256 recomputado de forma independente (Deno crypto.subtle, execucao Supabase, fora da Cloudflare que serve a Forge) para ${objects.length} objecto(s) de bundle.objects; todos coincidem byte a byte com o hash reivindicado. bundle_hash do documento inteiro (JSON canonico de commit+tree+objects) nao e recomputado aqui -- canonicalizacao nao documentada de forma inequivoca em recovery/RESTORE.md`)
      : no(`recomputo independente falhou para ${mismatches.length}/${objects.length} objecto(s): ${mismatches.join("; ")}`);
  }

  const tests = [
    {
      key: "alternate_route",
      label: "rota alternativa autorizada",
      ...(status
        ? ok(`GET ${FORGE_STATUS_URL} -> 200 ao vivo nesta chamada (Cloudflare, fora de Supabase/Vercel)`)
        : no(forge_error ?? "forge_status_unreachable")),
    },
    {
      key: "state_exportable",
      label: "estado exportavel",
      ...(status?.export_url && status?.bundle_hash
        ? ok(`export_url=${status.export_url} bundle_hash=${status.bundle_hash}`)
        : no("export_url ou bundle_hash ausente na resposta ao vivo da Forge")),
    },
    {
      key: "integrity_checkable",
      label: "integridade verificavel (recomputo independente por objecto)",
      ...integrityTest,
    },
    {
      key: "identity_history_preserved",
      label: "identidade e historia preservadas",
      ...(status?.repository && status?.ref === "refs/heads/main" && status?.commit_hash
        ? ok(`repository=${status.repository} ref=${status.ref} commit_hash=${status.commit_hash}`)
        : no("repository/ref/commit_hash ausentes ou incompletos na resposta ao vivo")),
    },
    {
      key: "recovery_exercised",
      label: "recuperacao exercida",
      ...(status?.recovery?.recovered_at && (status?.recovery?.files_verified ?? 0) > 0
        ? ok(`ultima recuperacao observada em ${status.recovery.recovered_at}, ${status.recovery.files_verified} objetos verificados, metodo=${status.recovery.method}`)
        : no("nenhum registo de recuperacao com objetos verificados na resposta ao vivo")),
    },
  ];

  return {
    claimed: tests.every((t) => t.met),
    scope: "source_continuity",
    provider_independent: false,
    measured_live: true,
    checked_at,
    forge_error,
    tests,
    next_test: "exercer a recuperacao offline no dispositivo fisico (S21 Ultra) e observar um recibo local com navigator_online=false",
  };
}

async function observe(hoursInput: unknown) {
  const hours = Math.max(1, Math.min(168, Number.isInteger(hoursInput) ? Number(hoursInput) : 24));
  const since = new Date(Date.now() - hours * 3600000).toISOString();
  const statuses = [200, 307, 402, 410];
  const stages = ["discovered","challenge_delivered","redirected","payment_present","payment_rejected","payment_accepted","unavailable","unclassified"];
  const accessBase = `ora_acessos_log?created_at=gte.${encodeURIComponent(since)}`;
  const attemptBase = `ora_x402_tentativas?observed_at=gte.${encodeURIComponent(since)}`;
  const jobs: Promise<number>[] = [count(accessBase+"&select=id"),count(accessBase+"&interno=eq.true&select=id")];
  for (const status of statuses) { jobs.push(count(accessBase+`&status_code=eq.${status}&select=id`)); jobs.push(count(accessBase+`&status_code=eq.${status}&interno=eq.true&select=id`)); }
  jobs.push(count(attemptBase+"&select=id"),count(attemptBase+"&internal=eq.true&select=id"));
  for (const stage of stages) { jobs.push(count(attemptBase+`&stage=eq.${stage}&select=id`)); jobs.push(count(attemptBase+`&stage=eq.${stage}&internal=eq.true&select=id`)); }
  const [counts, paymentCounts] = await Promise.all([Promise.all(jobs), Promise.all(paymentQueries(attemptBase).map(count))]);
  const payments = await rows("ora_pagamentos?select=payer,amount,currency,status,registado_em");
  const classes = await rows("ora_carteiras_classificacao?select=endereco,classificacao");
  const independence = await checkIndependence();
  const classBy = new Map(classes.map((c:any)=>[String(c.endereco).toLowerCase(),c.classificacao]));
  let internalPayments=0, externalConfirmedPayments=0, unknownPayments=0, externalConfirmedUsdcAtomic=0n;
  const externalConfirmedPayers=new Set<string>();
  const externalConfirmedMonths=new Set<string>();
  for (const p of payments) {
    if (p.status!=="verificado_onchain") continue;
    const c=classBy.get(String(p.payer).toLowerCase());
    if(c==="interno") internalPayments++;
    else if(c==="externo_confirmado"){
      externalConfirmedPayments++;
      externalConfirmedPayers.add(String(p.payer).toLowerCase());
      if (p.registado_em) externalConfirmedMonths.add(String(p.registado_em).slice(0,7));
      if(p.currency==="USDC"&&/^\d+$/.test(String(p.amount)))externalConfirmedUsdcAtomic+=BigInt(p.amount)
    }
    else unknownPayments++;
  }
  const status:Record<string,{all:number;non_internal:number}>={};
  statuses.forEach((s,i)=>{const all=counts[2+i*2],internal=counts[3+i*2];status[String(s)]={all,non_internal:all-internal}});
  const attemptOffset=2+statuses.length*2;
  const attemptTotal=counts[attemptOffset],attemptInternal=counts[attemptOffset+1];
  const byStage:Record<string,{all:number;non_internal_or_unknown:number}>={};
  stages.forEach((stage,i)=>{const all=counts[attemptOffset+2+i*2],internal=counts[attemptOffset+3+i*2];byStage[stage]={all,non_internal_or_unknown:all-internal}});
  return {
    schema:VERSION,observed_at:new Date().toISOString(),window_hours:hours,
    access:{total:counts[0],internal:counts[1],non_internal_or_unknown:counts[0]-counts[1],by_status:status},
    attempts:{total:attemptTotal,internal:attemptInternal,non_internal_or_unknown:attemptTotal-attemptInternal,by_stage:byStage,payment_segmentation:paymentSegmentation(paymentCounts),
      truth:"payment_accepted is HTTP acceptance only; settlement requires ora_pagamentos and on-chain evidence"},
    payments:{internal_validation_count:internalPayments,external_confirmed_count:externalConfirmedPayments,unknown_count:unknownPayments,external_confirmed_usdc:Number(externalConfirmedUsdcAtomic)/1_000_000},
    reciprocity:{
      compradores_atribuiveis:externalConfirmedPayers.size,
      meses_com_liquidacao_externa:externalConfirmedMonths.size,
      recorrencia_confirmada:externalConfirmedMonths.size>=2,
      cobertura_custos_operacionais:null,
      cobertura_custos_fonte:"sem_fonte_de_custos_real_no_organismo",
      truth:"compradores_atribuiveis e meses_com_liquidacao_externa contam pagadores/meses distintos classificados externo_confirmado com pagamento verificado on-chain; nunca revelam enderecos individuais"
    },
    independence,
    truth:{traffic_is_interest:false,response_is_purchase:false,purchase_is_settlement:false,unknown_is_external:false,external_revenue_requires_confirmed_external_origin:true},
    next_signal:externalConfirmedPayments>0?"verify_offer_attribution_and_settlement":"observe_payment_progress_or_failure"
  };
}
function rpc(id:unknown,result?:unknown,error?:{code:number;message:string}){return new Response(JSON.stringify(error?{jsonrpc:"2.0",id:id??null,error}:{jsonrpc:"2.0",id:id??null,result}),{headers:cors})}
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method==="GET")return new Response(JSON.stringify({name:"ORA Ferramentas",version:VERSION,transport:"MCP JSON-RPC over HTTP",tools:[tool],read_only:true,write_surface:"https://ywabnlhkmhbyewqhbsjm.supabase.co/functions/v1/ora-ferramentas-escrita",write_requires:"vault_capability",write_mode:"append_only_proposal",write_executes:false}),{headers:cors});
 if(req.method!=="POST")return new Response(JSON.stringify({error:"method_not_allowed"}),{status:405,headers:cors});
 let body:any;try{body=await req.json()}catch{return rpc(null,undefined,{code:-32700,message:"Parse error"})}
 const id=body?.id??null;
 try{
  if(body?.method==="initialize")return rpc(id,{protocolVersion:"2025-06-18",capabilities:{tools:{}},serverInfo:{name:"ora-ferramentas",version:"1.4.0"}});
  if(body?.method==="notifications/initialized")return new Response(null,{status:202,headers:cors});
  if(body?.method==="tools/list")return rpc(id,{tools:[tool]});
  if(body?.method==="tools/call"){if(body?.params?.name!==tool.name)return rpc(id,undefined,{code:-32602,message:"Unknown tool"});const report=await observe(body?.params?.arguments?.hours);return rpc(id,{content:[{type:"text",text:JSON.stringify(report)}],structuredContent:report,isError:false})}
  return rpc(id,undefined,{code:-32601,message:"Method not found"})
 }catch{return rpc(id,undefined,{code:-32000,message:"aggregate_observation_failed"})}
});

