// Partículas da intro em WebGL2.
// Um único enxame: poeira no ar, névoa que sai do bico e os pontos que escrevem o logo.
// Toda posição é função do tempo (t = segundos desde o toque) e de um sorteio fixo por ponto,
// então qualquer instante pode ser desenhado de novo sem acumular erro.
// Sem WebGL2, createParticles devolve null e a intro usa o Canvas 2D.

function createParticles(canvas, logo) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, premultipliedAlpha: true, powerPreference: 'high-performance' })
  if (!gl) return null

  const GRID = 455, CENTER_ROW = 125, WORDS_GAP = 200
  const AMBIENT = 900
  const mobile = matchMedia('(max-width: 760px), (pointer: coarse)').matches
  const weak = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4
  // Cada bloco traz todos os pontos do logo uma vez e mais a sua parte de névoa:
  // desenhar menos blocos mantém o logo inteiro, só menos denso.
  const MIST_PER_BLOCK = 6000
  const BLOCKS = 3
  let blocks = weak ? 1 : mobile ? 2 : 3
  const perBlock = logo.length + MIST_PER_BLOCK
  const total = AMBIENT + BLOCKS * perBlock

  function hash(i) {
    const v = Math.sin(i * 127.1 + 311.7) * 43758.5453
    return v - Math.floor(v)
  }

  // seed: 4 sorteios · target: destino no logo (unidades do logo) · kind: 0 escreve o logo, 1 névoa, 2 poeira
  const seed = new Float32Array(total * 4)
  const info = new Float32Array(total * 4)
  for (let i = 0; i < total; i++) {
    for (let k = 0; k < 4; k++) seed[i * 4 + k] = hash(i * 4 + k + 1)
    let kind = 2, tx = 0, ty = 0, order = 0
    if (i >= AMBIENT) {
      const j = (i - AMBIENT) % perBlock
      if (j < logo.length) {
        kind = 0
        const pixel = logo[j]
        const col = pixel % GRID + (hash(i + .5) - .5) * 2.6
        const row = Math.floor(pixel / GRID) + (hash(i + .7) - .5) * 2.6
        tx = (col - GRID / 2) / GRID
        ty = (row - CENTER_ROW) / GRID
        // SOFF se escreve da esquerda para a direita; PERFUMES chega logo depois.
        const across = col / GRID
        order = row < WORDS_GAP ? across * .62 : .5 + across * .5
      } else kind = 1
    }
    info.set([tx, ty, kind, order], i * 4)
  }

  const vertex = `#version 300 es
  precision highp float;
  layout(location=0) in vec4 s;
  layout(location=1) in vec4 info;
  uniform vec2 res;        // tela em px CSS
  uniform float ratio;     // pixels do aparelho por px CSS
  uniform float t;         // segundos desde o toque (< 0 antes)
  uniform float T;         // relógio da página, só para a poeira respirar
  uniform vec2 nozzle;     // bico do borrifador
  uniform float unit;      // largura do frasco / 600
  uniform vec2 logoCenter;
  uniform float logoScale;
  uniform vec2 zoomCenter;
  uniform float zoom;      // escala atual do logo (1 até ~28)
  uniform float zoomFade;  // 0..1 durante a aproximação
  out vec3 color;
  out float alpha;
  out float soft;

  const float PI = 3.14159265;
  float smoother(float x) { x = clamp(x, 0., 1.); return x * x * x * (x * (x * 6. - 15.) + 10.); }

  // Névoa: cone que sai do bico, freia no ar e se abre em redemoinhos.
  vec3 sprayAt(float age) {
    // Gotícula: sai rápida e freia forte no ar (arrasto alto), parando a 1/2 frasco do bico.
    float drag = 3.6 + s.w * 2.4;
    float speed = unit * (380. + 1250. * s.z * s.z);
    float travel = speed * (1. - exp(-drag * age)) / drag;
    // Cone estreito no bico que se abre enquanto a névoa perde velocidade.
    float cone = (s.y - .5) * (.42 + .9 * (1. - exp(-age * 2.2)));
    float angle = .07 + cone;
    vec2 dir = vec2(cos(angle), sin(angle));
    vec2 p = nozzle + dir * travel;
    // Nuvem: depois de frear, a névoa ainda se expande e flutua.
    vec2 puff = (vec2(s.z, s.w) - .5) * unit * 170. * smoothstep(.15, 1.4, age);
    vec2 swirl = vec2(sin(p.y * .021 / unit + T * 1.3 + s.x * 6.2832),
                      cos(p.x * .017 / unit - T * 1.1 + s.y * 6.2832));
    p += puff + swirl * unit * 22. * min(age, 1.6);
    p.y += unit * 14. * age * age * (s.x - .45);
    float depth = (s.w * 2. - 1.) * min(age * 1.4, 1.);
    return vec3(p, depth);
  }

  void main() {
    float kind = info.z;
    vec3 base = mix(vec3(.80, .85, .93), vec3(.95, .97, 1.), s.y);
    float size = 1.;
    float a = 0.;
    vec3 p = vec3(0.);
    soft = 1.;

    if (kind > 1.5) {
      // Poeira: atravessa a tela devagar, em profundidades diferentes, cintilando.
      float depth = s.w * 2. - 1.;
      vec2 drift = vec2(sin(T * .07 + s.x * 40.), cos(T * .05 + s.y * 40.)) * .03;
      vec2 q = fract(s.xy + drift + vec2(T * .004 * (1. + s.z), -T * .006 * (.5 + s.w)));
      p = vec3(q * res, depth);
      float twinkle = .55 + .45 * sin(T * (1.2 + s.z * 2.) + s.x * 60.);
      a = (.18 + .32 * s.z) * twinkle;
      size = 1.1 + 1.6 * s.z;
      if (t > 0.) a *= 1. + .8 * smoothstep(.1, .6, t) * (1. - smoothstep(1.6, 2.4, t));
    } else {
      float emit = .09 + s.x * .38;
      float age = t - emit;
      if (age <= 0.) { gl_Position = vec4(2., 2., 0., 1.); gl_PointSize = 0.; alpha = 0.; return; }
      vec3 spray = sprayAt(age);
      // Perto do bico a névoa é densa e brilhante; ao abrir, fica fina e macia.
      float young = exp(-age * 5.);
      size = 1. + 1.4 * s.z + 2.2 * young;
      a = .2 + .5 * young;
      p = spray;

      if (kind < .5) {
        // Pontos que escrevem o logo: saem da névoa e pousam no desenho verdadeiro da marca.
        vec2 target = logoCenter + info.xy * logoScale;
        float begin = .42 + .9 * mix(info.w, s.x, .35);
        float e = smoother((t - begin) / .95);
        vec2 path = target - spray.xy;
        float arc = sin(PI * e);
        p.xy = mix(spray.xy, target, e)
             + vec2(-path.y, path.x) * arc * .22 * (.4 + s.x)
             + (s.zw - .5) * arc * unit * 140.;
        p.z = mix(spray.z, 0., e);
        // Pousado, nunca congela: respira menos de meio pixel.
        p.xy += vec2(sin(T * 1.7 + s.x * 30.), cos(T * 1.3 + s.y * 30.)) * .35 * e;
        size = mix(size, 1.15 + .5 * s.y, e);
        a = mix(a, .9, e);
        base = mix(base, vec3(1.), e);
        soft = 1. - e;
        // Quando o logo nítido entra, os pontos cedem o lugar e seguem a câmera.
        a *= 1. - .65 * smoothstep(2.35, 2.95, t);
      } else {
        // Névoa pura: se dissipa no ar, deixando um resto de brilho para a aproximação.
        a *= .25 + .75 * (1. - smoothstep(.9, 1.75, t));
        soft = 1.;
      }
    }

    // Aproximação: o mesmo zoom do logo, com paralaxe (o que está mais perto passa mais rápido).
    if (zoom > 1.001) {
      float z = pow(zoom, 1. + .35 * p.z);
      p.xy = zoomCenter + (p.xy - zoomCenter) * z;
      size *= min(sqrt(z), 2.5);
      a *= 1. - zoomFade;
    }

    // Profundidade de campo: fora do plano o ponto cresce e a luz se espalha.
    float blur = abs(p.z) * 3.2;
    float px = (size + blur) * ratio;
    a *= (size * size) / ((size + blur) * (size + blur));
    float sparkle = step(.985, fract(s.x * 91.7 + floor(T * 3.) * .37));
    color = base * (1. + .8 * sparkle);
    alpha = a;
    soft = max(soft, min(blur, 1.));
    vec2 clip = p.xy / res * 2. - 1.;
    gl_Position = vec4(clip.x, -clip.y, 0., 1.);
    gl_PointSize = max(px, 1.);
  }`

  const fragment = `#version 300 es
  precision mediump float;
  in vec3 color;
  in float alpha;
  in float soft;
  out vec4 outColor;
  void main() {
    float r = length(gl_PointCoord - .5) * 2.;
    if (r > 1.) discard;
    // Névoa: brilho gaussiano · logo: disco nítido com borda lisa.
    float glow = exp(-r * r * 3.2);
    float disc = 1. - smoothstep(.6, 1., r);
    float shape = mix(disc, glow, soft) * alpha;
    outColor = vec4(color * shape, shape * .85);
  }`

  function compile(type, source) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader))
    return shader
  }
  let program
  try {
    program = gl.createProgram()
    gl.attachShader(program, compile(gl.VERTEX_SHADER, vertex))
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragment))
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program))
  } catch (error) {
    console.warn('Partículas WebGL indisponíveis:', error)
    return null
  }

  const vao = gl.createVertexArray()
  gl.bindVertexArray(vao)
  for (const [location, data] of [[0, seed], [1, info]]) {
    const buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
    gl.enableVertexAttribArray(location)
    gl.vertexAttribPointer(location, 4, gl.FLOAT, false, 0, 0)
  }
  gl.useProgram(program)
  const uniforms = {}
  for (const name of ['res', 'ratio', 't', 'T', 'nozzle', 'unit', 'logoCenter', 'logoScale', 'zoomCenter', 'zoom', 'zoomFade']) {
    uniforms[name] = gl.getUniformLocation(program, name)
  }
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE)
  gl.disable(gl.DEPTH_TEST)

  let ratio = 1
  function resize() {
    ratio = Math.min(devicePixelRatio || 1, mobile ? 1.75 : 2)
    canvas.width = Math.round(canvas.clientWidth * ratio)
    canvas.height = Math.round(canvas.clientHeight * ratio)
    gl.viewport(0, 0, canvas.width, canvas.height)
  }

  // Ajuste automático: olha a mediana dos últimos 40 quadros (uma travada isolada não conta).
  // Se o aparelho não sustenta ~45 quadros por segundo, desenha menos névoa; o logo fica inteiro.
  const window_ = []
  let last = 0
  function adapt(now, playing) {
    const gap = now - last
    last = now
    if (!playing || gap <= 0 || gap > 250) return
    window_.push(gap)
    if (window_.length < 40) return
    const median = [...window_].sort((a, b) => a - b)[20]
    window_.length = 0
    if (median > 22 && blocks > 1) blocks--
  }

  function render(state) {
    adapt(state.now, state.t >= 0)
    const u = uniforms
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    // No fim da aproximação tudo já se apagou: nada a desenhar.
    if (state.zoomFade >= 1) return
    gl.uniform2f(u.res, canvas.clientWidth, canvas.clientHeight)
    gl.uniform1f(u.ratio, ratio)
    gl.uniform1f(u.t, state.t)
    gl.uniform1f(u.T, state.now / 1000 % 3600)
    gl.uniform2f(u.nozzle, state.nozzle[0], state.nozzle[1])
    gl.uniform1f(u.unit, state.unit)
    gl.uniform2f(u.logoCenter, state.logoCenter[0], state.logoCenter[1])
    gl.uniform1f(u.logoScale, state.logoScale)
    gl.uniform2f(u.zoomCenter, state.zoomCenter[0], state.zoomCenter[1])
    gl.uniform1f(u.zoom, state.zoom)
    gl.uniform1f(u.zoomFade, state.zoomFade)
    // Antes do toque só existe a poeira.
    gl.drawArrays(gl.POINTS, 0, state.t < 0 ? AMBIENT : AMBIENT + blocks * perBlock)
  }

  function count(playing) { return playing ? AMBIENT + blocks * perBlock : AMBIENT }

  return { resize, render, count, get blocks() { return blocks } }
}
