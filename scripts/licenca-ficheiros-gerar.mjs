// ORA 12/12/2026: gera licenca-ficheiros.json a partir da vista publica (sem segredos): formato e pixeis registados de cada fotografia.
import { writeFileSync } from 'node:fs';
const KEY = 'sb_publishable_XtI6QAmSYt5KHIazVCgoQw_qVYZ8AVb';
const r = await fetch('https://ywabnlhkmhbyewqhbsjm.supabase.co/rest/v1/ora_coleccao_fisica_publica?select=id,sha256,largura,altura&order=id', { headers: { apikey: KEY } });
if (!r.ok) throw new Error('leitura falhou: ' + r.status);
const obras = (await r.json()).map((o) => ({ id: o.id, sha256: o.sha256, formato: 'image/jpeg', largura_px: o.largura, altura_px: o.altura }));
if (obras.length !== 107) throw new Error('esperava 107 obras, vieram ' + obras.length);
writeFileSync(new URL('../licenca-ficheiros.json', import.meta.url), JSON.stringify({ schema: 'orum-licenca-ficheiros/v1', lido_em: '2026-12-12',
  fonte: 'registo feito ao guardar cada fotografia; os pixeis nao foram relidos do ficheiro', obras }) + '\n');
console.log('escrito', obras.length);
