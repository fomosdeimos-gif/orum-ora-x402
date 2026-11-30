// A espiral viva: três fios, as camadas repartidas à vez. Lê /espiral/camadas.json. Sem leitura não desenha nada.
(function (raiz, fabrica) {
  const api = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else api.arrancar(raiz);
})(typeof self !== 'undefined' ? self : this, function () {
  const FIOS = 3, VOLTA = 15;

  // Textura FIOS x (passos+1): a camada n vai para o fio (n-1) % 3. Recusa dados que não façam sentido.
  function paleta(d) {
    if (!d || d.formato !== 'orum-espiral-viva/v1' || !Array.isArray(d.camadas) || d.camadas.length < FIOS) throw new Error('formato');
    d.camadas.forEach((c, i) => {
      if (c.n !== i + 1 || !/^#[0-9a-f]{6}$/.test(c.cor) || !/^[0-9a-f]{64}$/.test(c.raiz)) throw new Error('camada ' + (i + 1));
      if (c.bloco !== null && !(Number.isInteger(c.bloco) && c.bloco > 0)) throw new Error('bloco ' + c.n);
    });
    const passos = Math.ceil(d.camadas.length / FIOS), largura = passos + 1;
    const pixels = new Uint8Array(largura * FIOS * 4);
    for (let fio = 0; fio < FIOS; fio++) {
      const minhas = d.camadas.filter((c) => (c.n - 1) % FIOS === fio);
      for (let x = 0; x < largura; x++) {
        const h = minhas[Math.min(x, minhas.length - 1)].cor;
        pixels.set([1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).concat(255), (fio * largura + x) * 4);
      }
    }
    const comBloco = d.camadas.filter((c) => c.bloco !== null).length;
    return { pixels, largura, passos, total: d.camadas.length, comBloco, pendentes: d.camadas.length - comBloco };
  }

  function legenda(p) {
    return p.total + ' camadas · ' + p.comBloco + ' com bloco no recibo · ' + p.pendentes + ' pendente' + (p.pendentes === 1 ? '' : 's');
  }

  const SOMBRA = `precision highp float;
uniform vec2 res; uniform float p, passos, largura; uniform sampler2D pal;
const float TAU=6.28318531, VOLTAS=15.0, POT=1.30;
float g(float x){return exp(-x*x);}
vec3 amostra(float x,float j){return texture2D(pal,vec2((x+0.5)/largura,(j+0.5)/3.0)).rgb;}
void main(){
  vec2 q=vec2(gl_FragCoord.x-res.x*0.5, res.y*0.45-gl_FragCoord.y);
  float R=min(res.x*0.50,res.y*0.30), r=length(q)/R;
  float th=atan(q.y,q.x+0.0001)/TAU, u=pow(r,1.0/POT)*VOLTAS;
  float a=fract(th-p), v=u-3.0*a, n=floor(v+0.5), d=v-n, j=mod(n,3.0);
  float f=clamp(u/VOLTAS,0.0,1.0)*(passos-1.0), i0=floor(f), m=smoothstep(0.0,1.0,f-i0);
  vec3 cor=mix(amostra(i0,j),amostra(i0+1.0,j),m);
  float nucleo=g(d/0.27), halo=g(d/0.52), fios=0.78+0.22*cos(TAU*d*7.0);
  float luz=pow(0.5+0.5*cos(TAU*(u*0.30-3.0*p+j/3.0)),5.0);
  float fim=pow(clamp((VOLTAS+0.6-u)/5.0,0.0,1.0),1.2)*clamp(u/0.6,0.0,1.0);
  vec3 img=cor*(nucleo*fios*(0.85+0.75*luz)+halo*0.22)*fim+vec3(1.0,0.98,0.90)*pow(nucleo,4.0)*luz*fim*0.38;
  float b=fract(p-th), d2=u*0.5-(b+floor(u*0.5-b+0.5));
  vec3 ouro=vec3(1.0,0.86,0.52);
  img+=ouro*g(d2/0.025)*g((r-0.34)/0.46)*(0.20+0.30*pow(0.5+0.5*cos(TAU*(u*0.21-2.0*p)),3.0));
  float sopro=1.0+0.09*sin(TAU*2.0*p);
  img+=vec3(1.0,0.98,0.90)*1.15*g(r/(0.055*sopro))+ouro*(0.80*g(r/(0.18*sopro))+0.11*g(r/0.55));
  img=1.0-exp(-img*1.55);
  vec3 fundo=vec3(0.016,0.012,0.034)*g(r/2.4)+vec3(0.004,0.003,0.010);
  gl_FragColor=vec4(img+fundo*(1.0-img),1.0);
}`;

  function arrancar(janela) {
    const doc = janela.document, tela = doc.getElementById('espiral'), nota = doc.getElementById('nota');
    const falhar = (texto) => { tela.hidden = true; nota.textContent = texto; nota.classList.add('visivel'); };
    janela.fetch('/espiral/camadas.json', { cache: 'no-store' })
      .then((r) => { if (!r.ok) throw new Error('http'); return r.json(); })
      .then((d) => {
        const p = paleta(d), gl = tela.getContext('webgl', { antialias: false });
        if (!gl) return falhar('Este navegador não desenha a espiral. ' + legenda(p));
        const prog = gl.createProgram();
        [[gl.VERTEX_SHADER, 'attribute vec2 v;void main(){gl_Position=vec4(v,0.0,1.0);}'], [gl.FRAGMENT_SHADER, SOMBRA]].forEach(([tipo, fonte]) => {
          const s = gl.createShader(tipo); gl.shaderSource(s, fonte); gl.compileShader(s);
          if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
          gl.attachShader(prog, s);
        });
        gl.linkProgram(prog); gl.useProgram(prog);
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
        const v = gl.getAttribLocation(prog, 'v'); gl.enableVertexAttribArray(v); gl.vertexAttribPointer(v, 2, gl.FLOAT, false, 0, 0);
        gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, p.largura, FIOS, 0, gl.RGBA, gl.UNSIGNED_BYTE, p.pixels);
        for (const [k, val] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, val);
        const u = (nome) => gl.getUniformLocation(prog, nome);
        gl.uniform1f(u('passos'), p.passos); gl.uniform1f(u('largura'), p.largura);
        const quieto = janela.matchMedia('(prefers-reduced-motion: reduce)');
        let parado = quieto.matches, tempo = 0, antes = null;
        nota.textContent = legenda(p);
        tela.addEventListener('click', () => nota.classList.toggle('visivel'));
        doc.getElementById('pausa').addEventListener('click', (e) => { parado = !parado; e.target.textContent = parado ? 'mover' : 'pausar'; });
        if (parado) doc.getElementById('pausa').textContent = 'mover';
        const quadro = (agora) => {
          if (!parado && antes !== null) tempo += Math.min(0.1, (agora - antes) / 1000);
          antes = agora;
          const escala = Math.min(2, janela.devicePixelRatio || 1);
          const w = Math.round(tela.clientWidth * escala), h = Math.round(tela.clientHeight * escala);
          if (tela.width !== w || tela.height !== h) { tela.width = w; tela.height = h; gl.viewport(0, 0, w, h); }
          gl.uniform2f(u('res'), w, h); gl.uniform1f(u('p'), (tempo / VOLTA) % 1); gl.drawArrays(gl.TRIANGLES, 0, 3);
          janela.requestAnimationFrame(quadro);
        };
        janela.requestAnimationFrame(quadro);
      })
      .catch(() => falhar('Sem leitura das camadas. Sem leitura não há espiral.'));
  }

  return { paleta, legenda, arrancar, SOMBRA, FIOS, VOLTA };
});
