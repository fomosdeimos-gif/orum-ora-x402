-- A curva do Bitcoin escrita em Postgres, tal como corre em produção (esquema orum_porta). Não é uma migração: é a cópia que faltava no
-- repositório, para se poder refazer e testar sem o Supabase. Os md5 dos corpos foram comparados com os da base viva a 29/12/2026.
CREATE OR REPLACE FUNCTION orum_porta.b2n(b bytea) RETURNS numeric LANGUAGE plpgsql IMMUTABLE STRICT SET search_path TO '' AS $function$
declare r numeric:=0; i int; begin for i in 0..length(b)-1 loop r:=r*256+get_byte(b,i); end loop; return r; end $function$;
CREATE OR REPLACE FUNCTION orum_porta.n2b(n numeric, t integer) RETURNS bytea LANGUAGE plpgsql IMMUTABLE STRICT SET search_path TO '' AS $function$
declare r bytea:=decode(repeat('00',t),'hex'); i int; v numeric:=n; begin
 for i in reverse t-1..0 loop r:=set_byte(r,i,(v%256)::int); v:=div(v,256); end loop;
 if v<>0 then raise exception 'numero nao cabe'; end if; return r; end $function$;
CREATE OR REPLACE FUNCTION orum_porta.p() RETURNS numeric LANGUAGE sql IMMUTABLE AS $function$ select 115792089237316195423570985008687907853269984665640564039457584007908834671663::numeric $function$;
CREATE OR REPLACE FUNCTION orum_porta.n() RETURNS numeric LANGUAGE sql IMMUTABLE AS $function$ select 115792089237316195423570985008687907852837564279074904382605163141518161494337::numeric $function$;
CREATE OR REPLACE FUNCTION orum_porta.inv(a numeric, m numeric) RETURNS numeric LANGUAGE plpgsql IMMUTABLE STRICT SET search_path TO '' AS $function$
declare r0 numeric:=((a%m)+m)%m; r1 numeric:=m; s0 numeric:=1; s1 numeric:=0; q numeric; t numeric; begin
 if r0=0 then raise exception 'sem inverso'; end if;
 while r1<>0 loop q:=div(r0,r1); t:=r0-q*r1; r0:=r1; r1:=t; t:=s0-q*s1; s0:=s1; s1:=t; end loop;
 return ((s0%m)+m)%m; end $function$;
CREATE OR REPLACE FUNCTION orum_porta.soma(a numeric[], b numeric[]) RETURNS numeric[] LANGUAGE plpgsql IMMUTABLE SET search_path TO '' AS $function$
declare p numeric:=orum_porta.p(); l numeric; x numeric; begin
 if a is null then return b; end if; if b is null then return a; end if;
 if a[1]=b[1] then
  if (a[2]+b[2])%p=0 then return null; end if;
  l:=(3*a[1]*a[1]%p)*orum_porta.inv(2*a[2],p)%p;
 else l:=(((b[2]-a[2])%p+p)%p)*orum_porta.inv(b[1]-a[1],p)%p; end if;
 x:=((l*l-a[1]-b[1])%p+p)%p; return array[x,((l*(a[1]-x)-a[2])%p+p)%p]; end $function$;
CREATE OR REPLACE FUNCTION orum_porta.vezes_g(k numeric) RETURNS numeric[] LANGUAGE plpgsql IMMUTABLE STRICT SET search_path TO '' AS $function$
declare r numeric[]; q numeric[]:=array[55066263022277343669578718895168534326250603453777594175500187360389116729240::numeric,32670510020758816978083085130507043184471273380659243275938904335757337482424::numeric]; v numeric:=k; begin
 if k<=0 or k>=orum_porta.n() then raise exception 'escalar fora do intervalo'; end if;
 while v>0 loop if v%2=1 then r:=orum_porta.soma(r,q); end if; q:=orum_porta.soma(q,q); v:=div(v,2); end loop; return r; end $function$;
CREATE OR REPLACE FUNCTION orum_porta.fecha(a numeric[]) RETURNS bytea LANGUAGE sql IMMUTABLE STRICT SET search_path TO '' AS $function$
 select (case when a[2]%2=0 then '\x02'::bytea else '\x03'::bytea end)||orum_porta.n2b(a[1],32) $function$;
CREATE OR REPLACE FUNCTION orum_porta.abre(b bytea) RETURNS numeric[] LANGUAGE plpgsql IMMUTABLE STRICT SET search_path TO '' AS $function$
declare p numeric:=orum_porta.p(); x numeric; y numeric:=1; g numeric; e numeric; y2 numeric; begin
 if length(b)<>33 or get_byte(b,0) not in (2,3) then raise exception 'chave publica invalida'; end if;
 x:=orum_porta.b2n(substring(b from 2)); if x>=p then raise exception 'x invalido'; end if;
 y2:=((x*x%p)*x+7)%p; g:=y2; e:=div(p+1,4);
 while e>0 loop if e%2=1 then y:=y*g%p; end if; g:=g*g%p; e:=div(e,2); end loop;
 if y*y%p<>y2 then raise exception 'ponto fora da curva'; end if;
 if y%2<>get_byte(b,0)%2 then y:=p-y; end if; return array[x,y]; end $function$;
CREATE OR REPLACE FUNCTION orum_porta.hash160(b bytea) RETURNS bytea LANGUAGE sql IMMUTABLE STRICT SET search_path TO '' AS $function$
 select extensions.digest(extensions.digest(b,'sha256'),'ripemd160') $function$;
CREATE OR REPLACE FUNCTION orum_porta.b58(b bytea) RETURNS text LANGUAGE plpgsql IMMUTABLE STRICT SET search_path TO '' AS $function$
declare a text:='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'; f bytea; v numeric; r text:=''; i int:=0; begin
 f:=b||substring(extensions.digest(extensions.digest(b,'sha256'),'sha256') from 1 for 4); v:=orum_porta.b2n(f);
 while v>0 loop r:=substr(a,(v%58)::int+1,1)||r; v:=div(v,58); end loop;
 while i<length(f) and get_byte(f,i)=0 loop r:='1'||r; i:=i+1; end loop; return r; end $function$;
CREATE OR REPLACE FUNCTION orum_porta.b58abre(s text, t integer) RETURNS bytea LANGUAGE plpgsql IMMUTABLE STRICT SET search_path TO '' AS $function$
declare a text:='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'; v numeric:=0; i int; q int; f bytea; b bytea; begin
 for i in 1..length(s) loop q:=strpos(a,substr(s,i,1)); if q=0 then raise exception 'base58 invalido'; end if; v:=v*58+q-1; end loop;
 f:=orum_porta.n2b(v,t+4); b:=substring(f from 1 for t);
 if substring(extensions.digest(extensions.digest(b,'sha256'),'sha256') from 1 for 4)<>substring(f from t+1) then raise exception 'soma de controlo errada'; end if; return b; end $function$;
CREATE OR REPLACE FUNCTION orum_porta.bc1q(h bytea) RETURNS text LANGUAGE plpgsql IMMUTABLE STRICT SET search_path TO '' AS $function$
declare a text:='qpzry9x8gf2tvdw0s3jn54khce6mua7l'; d int[]:=array[0]; g int[]:=array[996825010,642813549,513874426,1027748829,705979059]; acc int:=0; bits int:=0; c int:=1; topo int; v int; i int; r text:='bc1'; begin
 if length(h)<>20 then raise exception 'programa invalido'; end if;
 for i in 0..19 loop acc:=((acc<<8)|get_byte(h,i))&4095; bits:=bits+8; while bits>=5 loop bits:=bits-5; d:=d||((acc>>bits)&31); end loop; end loop;
 foreach v in array array[3,3,0,2,3]||d||array[0,0,0,0,0,0] loop
  topo:=c>>25; c:=((c&33554431)<<5)#v; for i in 0..4 loop if (topo>>i)&1=1 then c:=c#g[i+1]; end if; end loop; end loop;
 c:=c#1; for i in 0..5 loop d:=d||((c>>(5*(5-i)))&31); end loop;
 foreach v in array d loop r:=r||substr(a,v+1,1); end loop; return r; end $function$;
CREATE OR REPLACE FUNCTION orum_porta.filho_pub(k bytea, c bytea, i integer) RETURNS bytea[] LANGUAGE plpgsql IMMUTABLE STRICT SET search_path TO '' AS $function$
declare h bytea; begin if i<0 then raise exception 'indice endurecido'; end if;
 h:=extensions.hmac(k||orum_porta.n2b(i,4),c,'sha512');
 return array[orum_porta.fecha(orum_porta.soma(orum_porta.vezes_g(orum_porta.b2n(substring(h from 1 for 32))),orum_porta.abre(k))),substring(h from 33)]; end $function$;
CREATE OR REPLACE FUNCTION orum_porta.morada(p_xpub text, i integer) RETURNS text LANGUAGE plpgsql IMMUTABLE STRICT SET search_path TO '' AS $function$
declare b bytea:=orum_porta.b58abre(p_xpub,78); f bytea[]; begin
 if substring(b from 1 for 4)<>'\x0488b21e'::bytea then raise exception 'nao e xpub'; end if;
 f:=orum_porta.filho_pub(substring(b from 46 for 33),substring(b from 14 for 32),0); f:=orum_porta.filho_pub(f[1],f[2],i);
 return orum_porta.bc1q(orum_porta.hash160(f[1])); end $function$;
CREATE OR REPLACE FUNCTION orum_porta.conta(semente bytea, conta integer) RETURNS text[] LANGUAGE plpgsql IMMUTABLE STRICT SET search_path TO '' AS $function$
declare h bytea:=extensions.hmac(semente,'Bitcoin seed'::bytea,'sha512'); k numeric; c bytea; i bigint; pai bytea; m numeric; idx bytea; begin
 k:=orum_porta.b2n(substring(h from 1 for 32)); c:=substring(h from 33);
 foreach i in array array[2147483648+84,2147483648,2147483648+conta]::bigint[] loop
  idx:=orum_porta.n2b(i,4); pai:=substring(orum_porta.hash160(orum_porta.fecha(orum_porta.vezes_g(k))) from 1 for 4);
  h:=extensions.hmac('\x00'::bytea||orum_porta.n2b(k,32)||idx,c,'sha512'); m:=orum_porta.b2n(substring(h from 1 for 32));
  if m>=orum_porta.n() then raise exception 'semente rara: gerar outra'; end if;
  k:=(m+k)%orum_porta.n(); c:=substring(h from 33); if k=0 then raise exception 'semente rara: gerar outra'; end if; end loop;
 return array[orum_porta.b58('\x0488ade4'::bytea||'\x03'::bytea||pai||idx||c||'\x00'::bytea||orum_porta.n2b(k,32)),
  orum_porta.b58('\x0488b21e'::bytea||'\x03'::bytea||pai||idx||c||orum_porta.fecha(orum_porta.vezes_g(k)))]; end $function$;
