-- Correcção no mesmo dia: se uma fonte não respondesse, a morada contava como vazia. Uma morada que não se leu diz-se "por ler", não zero.
do $m$
declare d text := pg_get_functiondef('orum_porta.recolher_preparar()'::regprocedure); s text; begin
  foreach s in array array['https://blockstream.info/api/address/', 'https://mempool.space/api/address/'] loop
    if (length(d) - length(replace(d, 'extensions.http_get('''||s||'''||q.endereco||''/utxo'') where status=200)', ''))) = 0 then raise exception 'texto esperado nao encontrado'; end if;
    d := replace(d, '(select content::jsonb from extensions.http_get('''||s||'''||q.endereco||''/utxo'') where status=200)', 'orum_porta.utxo_de('''||s||''',q.endereco)');
  end loop;
  create function orum_porta.utxo_de(p_fonte text, p_endereco text) returns jsonb language plpgsql set search_path to '' as $f$
declare r jsonb; begin
 select content::jsonb into r from extensions.http_get(p_fonte||p_endereco||'/utxo') where status=200;
 if jsonb_typeof(r) is distinct from 'array' then raise exception 'fonte por ler'; end if; return r; end $f$;
  revoke all on function orum_porta.utxo_de(text,text) from public, anon, authenticated, service_role;
  execute d;
end $m$;
