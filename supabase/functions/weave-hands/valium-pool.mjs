// Read-only observation of a historical candidate pool; never a swap quote.
export const POOL = '0x814a3ce8ef597eedfbeeb9d4716a87a8bb2d6e5e';
const VALIUM = '0xd287e77989f7191989901361754d02d8e00e1d1a';
const WETH = '0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2';
const word = x => { if (!/^0x[0-9a-fA-F]{64}$/.test(x)) throw Error('invalid_word'); return x.toLowerCase(); };
const addr = x => { const w=word(x); if(!/^0x0{24}/.test(w)) throw Error('invalid_address'); return '0x'+w.slice(26); };
export function decodePool(a,b,r) {
 const token0=addr(a),token1=addr(b);
 if(!((token0===VALIUM&&token1===WETH)||(token1===VALIUM&&token0===WETH))) throw Error('unexpected_tokens');
 if(!/^0x[0-9a-fA-F]{192}$/.test(r)) throw Error('invalid_reserves');
 const xs=[0,1,2].map(i=>BigInt('0x'+r.slice(2+i*64,66+i*64)));
 if(xs[0]>=2n**112n||xs[1]>=2n**112n||xs[2]>=2n**32n) throw Error('invalid_abi_bounds');
 return {token0,token1,reserve0:xs[0].toString(),reserve1:xs[1].toString(),last_pair_timestamp:xs[2].toString()};
}
export async function observePool(rpcs,fetcher=fetch) {
 const rpc=async(url,method,params)=>{const r=await fetcher(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params}),signal:AbortSignal.timeout(8000)});if(!r.ok)throw Error('http_'+r.status);const j=await r.json();if(j.error||j.result===undefined)throw Error('rpc_error');return j.result;};
 let block=null;
 for(const url of rpcs.slice(0,3)) {
  try {const h=await rpc(url,'eth_getBlockByNumber',['latest',false]);if(/^0x[0-9a-fA-F]+$/.test(h?.number)&&/^0x[0-9a-fA-F]{64}$/.test(h?.hash)){block=h;break;}}catch{}
 }
 if(!block)return {format:'orum-valium-pool/v1',state:'unavailable',verified:false,reserves:null,executable_quote:false};
 const sources=await Promise.all(rpcs.slice(0,3).map(async url=>{
  try {const h=await rpc(url,'eth_getBlockByNumber',[block.number,false]);if(h?.hash!==block.hash)throw Error('block_disagreement');
   const values=await Promise.all(['0x0dfe1681','0xd21220a7','0x0902f1ac'].map(data=>rpc(url,'eth_call',[{to:POOL,data},block.number])));
   return {source:new URL(url).host,ok:true,value:decodePool(...values)};
  }catch(e){return {source:new URL(url).host,ok:false,error:String(e.message)};}
 }));
 const good=sources.filter(s=>s.ok), distinct=new Set(good.map(s=>JSON.stringify(s.value)));
 const state=distinct.size>1?'disagree':good.length>=2?'agree':good.length===1?'single_source':'unavailable';
 return {format:'orum-valium-pool/v1',observed_at:new Date().toISOString(),chain_id:1,pool:POOL,block_number:block.number,block_hash:block.hash,state,verified:state==='agree',reserves:state==='agree'?good[0].value:null,sources,executable_quote:false,boundary:'Historical candidate pool only; reserve snapshot does not verify factory, fees, token transfer behaviour, slippage, gas, ownership or an executable trade. No signing or funds.'};
}

