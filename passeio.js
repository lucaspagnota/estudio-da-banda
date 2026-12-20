// Passeio 3D. Medidas em metros. x = largura, y = altura, z = -(distância da parede da porta).
window.Passeio = function (cv, hud, onload) {
  const T = THREE, W = 2.75, L = 4.30, H = 3.15, PH = .14, PY = 1.90;
  const R = new T.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: !!window.__gravar });
  R.toneMapping = T.AgXToneMapping; R.toneMappingExposure = 1.22; const FONE = matchMedia('(pointer:coarse)').matches; R.setPixelRatio(Math.min(devicePixelRatio || 1, FONE ? 1.6 : 2)); R.setClearColor(0x0d0e11);
  const S = new T.Scene(), cam = new T.PerspectiveCamera(62, 1, .03, 40), TL = new T.TextureLoader(), pm = new T.PMREMGenerator(R);
  const V3 = (x, y, z) => new T.Vector3(x, z, -y);            // recebe (x, distância da porta, altura)
  let mats = {}, cur = null, lay = null, VS, IMG, C = {}, ar = 'split', banda = true, gente = new T.Group(), sombra, pele, escuro, cord, dirty = true, tex = {}, LM = {}, ruler = new T.Group(), labels = [], showM = false;
  S.add(ruler, gente); ruler.visible = false;
  const load = (u, srgb = true) => (u[0] !== 'd' && tex[u]) || (tex[u[0] !== 'd' ? u : 0] = new Promise((ok, no) => TL.load(u, t => { t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace; t.anisotropy = 8; ok(t); }, undefined, no)));

  // ---------- geometria ----------
  function build(D, K) {
    const bin = Uint8Array.from(atob(D.bin), c => c.charCodeAt(0)).buffer; D.bin = null;
    for (const m of D.meshes) {
      const g = new T.BufferGeometry(), p = new Int16Array(bin, m.p, m.n * 4), q = new Float32Array(m.n * 3);
      for (let i = 0; i < m.n; i++) { q[i * 3] = p[i * 4] / 6000; q[i * 3 + 1] = p[i * 4 + 1] / 6000; q[i * 3 + 2] = p[i * 4 + 2] / 6000; }
      g.setAttribute('position', new T.BufferAttribute(q, 3)); g.setAttribute('normal', new T.BufferAttribute(new Int8Array(bin, m.q, m.n * 4), 4, true));
      g.setAttribute('uv', new T.BufferAttribute(new Float32Array(bin, m.u, m.n * 2), 2)); g.setAttribute('uv1', new T.BufferAttribute(new Uint16Array(bin, m.l, m.n * 2), 2, true));
      g.setIndex(new T.BufferAttribute(m.w === 2 ? new Uint16Array(bin, m.x, m.i) : new Uint32Array(bin, m.x, m.i), 1));
      const o = new T.Mesh(g); o.userData = m; o.matrixAutoUpdate = false; K.g.add(o); K.G.push(o);
      if (m.t === 'shag' || m.t === 'shag2') shag(o, K);
    }
  }
  // material físico com a luz gravada; a reflexão vem de um panorama da própria sala
  const LIT = T.ShaderChunk.lights_fragment_maps.replace(/#if defined\( USE_ENVMAP \) && defined\( STANDARD \) && defined\( ENVMAP_TYPE_CUBE_UV \)\s*iblIrradiance \+= getIBLIrradiance\( geometryNormal \);\s*#endif/, '');
  function mat(m, P, st) {
    const tela = m.m === 'chrome' && (m.t === 'micstand' || m.t === 'gear'); if (tela) P = { c: [.50, .51, .53], r: .62, m: 1 };
    const k = m.m + m.a + tela; let M = mats[k];
    if (P.e) { if (!M) M = mats[k] = new T.MeshBasicMaterial(); M.color.setRGB(...P.c, T.SRGBColorSpace).multiplyScalar(P.e); return M; }
    if (!M) {
      M = mats[k] = new T.MeshStandardMaterial({ side: m.m === 'curtain' ? T.DoubleSide : T.FrontSide });
      M.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_maps>', LIT + (m.m === 'chrome' || m.m === 'brass' ? '' : '\n#ifdef USE_LIGHTMAP\n radiance *= clamp(dot(lightMapTexel.rgb, vec3(.33))*4.5, .04, 1.);\n#endif\n')); };
      M.customProgramCacheKey = () => m.m === 'chrome' || m.m === 'brass' ? 'metal' : 'fosco';
    }
    M.color.setRGB(...(P.c || [1, 1, 1]), T.SRGBColorSpace); M.roughness = P.r ?? .5; M.metalness = P.m || 0;
    const im = (P.tex && IMG[P.tex]) || null; if (!!M.map !== !!im) M.needsUpdate = true; M.map = im;
    if (im && /oak|walnut|tile/.test(P.tex)) { im.wrapS = im.wrapT = T.RepeatWrapping; im.repeat.setScalar(1 / P.s); }
    if (P.bump && !M.bumpMap) { const b = IMG[P.bump].clone(); b.wrapS = b.wrapT = T.RepeatWrapping; b.repeat.setScalar(1 / P.s); b.needsUpdate = true; M.bumpMap = b; M.bumpScale = P.b * 2.2; }
    M.lightMap = LM[st][m.a]; M.lightMapIntensity = Math.PI * VS.luz[st].M[m.a]; M.envMap = LM[st].e; M.envMapIntensity = VS.luz[st].E * (P.m ? 2.1 : 1.1); return M;
  }
  // ---------- tapete felpudo (camadas) ----------
  let fio;
  function strands() {
    const n = 512, d = new Uint8Array(n * n * 4); let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 15000; k++) { const x = r() * n | 0, y = r() * n | 0, h = 120 + r() * 135, c = r() * 255, w = 1.3 + r() * .9; for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) { const f = Math.max(0, 1 - Math.hypot(a, b) / (w + .9)), i = (((y + b + n) % n) * n + (x + a + n) % n) * 4, v = h * Math.min(1, f * 1.7); if (v > d[i]) { d[i] = v; d[i + 1] = c; } } }
    for (let i = 3; i < d.length; i += 4) d[i] = 255;
    const t = new T.DataTexture(d, n, n); t.wrapS = t.wrapT = T.RepeatWrapping; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.anisotropy = 8; t.needsUpdate = true; return t;
  }
  function shag(o, K) {
    fio ||= strands(); const g = o.geometry, p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv1; g.computeBoundingBox(); const b = g.boundingBox, y = b.max.y, P = [];
    for (let i = 0; i < p.count; i++) if (n.getY(i) > .5 && p.getY(i) > y - .0005) P.push([p.getX(i), p.getZ(i), u.getX(i), u.getY(i)]);
    let a = P[0], c = P[0], e = P[0]; for (const q of P) { if (q[0] - q[1] < a[0] - a[1]) a = q; if (q[0] > c[0] || (q[0] === c[0] && q[1] < c[1])) c = q; if (q[0] + q[1] < e[0] + e[1]) e = q; }
    const s = (A, B, C) => { const d = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]); return [2, 3].map(k => { const fx = ((B[k] - A[k]) * (C[1] - A[1]) - (C[k] - A[k]) * (B[1] - A[1])) / d, fz = ((C[k] - A[k]) * (B[0] - A[0]) - (B[k] - A[k]) * (C[0] - A[0])) / d; return new T.Vector3(fx, fz, A[k] - fx * A[0] - fz * A[1]); }); }, [lu, lv] = s(a, c, e);
    const N = FONE ? 16 : 26, w = b.max.x - b.min.x, h = b.max.z - b.min.z, pl = new T.PlaneGeometry(w, h, 24, 24).rotateX(-Math.PI / 2); pl.translate((b.min.x + b.max.x) / 2, y, (b.min.z + b.max.z) / 2);
    const ig = new T.InstancedBufferGeometry(); ig.index = pl.index; ig.attributes.position = pl.attributes.position; ig.setAttribute('cam', new T.InstancedBufferAttribute(Float32Array.from({ length: N }, (_, i) => i / (N - 1)), 1)); ig.instanceCount = N;
    const M = new T.ShaderMaterial({ alphaToCoverage: true, uniforms: { fio: { value: fio }, lm: { value: null }, mul: { value: 1 }, cor: { value: new T.Color() }, lu: { value: lu }, lv: { value: lv }, mi: { value: new T.Vector2(b.min.x, b.min.z) }, ma: { value: new T.Vector2(b.max.x, b.max.z) } },
      vertexShader: 'attribute float cam; varying float k; varying vec2 q; void main(){ k=cam; vec3 p=position; p.y+=cam*.036-.004; q=p.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }',
      fragmentShader: `uniform sampler2D fio,lm; uniform float mul; uniform vec3 cor,lu,lv; uniform vec2 mi,ma; varying float k; varying vec2 q;
      float h2(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5); } float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
      void main(){ float a=ns(q*6.)*9.+ns(q*15.+3.)*2.5; float d=.35+.75*ns(q*8.+7.); vec2 o=vec2(cos(a),sin(a))*k*k*.026*d; vec4 s=texture2D(fio,(q-o)*2.3); float e=min(min(q.x-mi.x,ma.x-q.x),min(q.y-mi.y,ma.y-q.y)); float alt=s.r*smoothstep(-.004,.03,e+.012)*(.86+.2*ns(q*11.));
      float al=smoothstep(-.10,.10,alt-k*.97); if(k<.02) al=1.; if(al<.06) discard;
      float n=ns(q*9.)*.6+ns(q*19.)*.4; vec3 c=cor*mix(.36,1.30,smoothstep(.30,.68,n))*(.72+.5*s.g)*mix(.22,1.28,k*k*.5+k*.5); vec2 uv=vec2(dot(lu,vec3(q,1.)),dot(lv,vec3(q,1.))); gl_FragColor=vec4(c*texture2D(lm,uv).rgb*mul,al);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` });
    const x = new T.Mesh(ig, M); x.frustumCulled = false; x.userData = { t: o.userData.t, m: o.userData.m }; K.g.add(x); K.shags.push(x);
  }
  // ---------- versões ----------
  const some = t => VS.luz[lay + '_' + cur].hide.includes(t) || (t === 'arsplit' && ar !== 'split') || (t === 'arport' && ar !== 'portatil') || (st.mode === 'maquete' && /^track/.test(t));
  function mostra() { for (const k in C) C[k].g.visible = k === lay; for (const o of [...C[lay].G, ...C[lay].shags, ...C[lay].bulbs]) o.visible = !some(o.userData.t); C[lay].port.visible = ar === 'portatil'; gente.visible = banda; dirty = true; }
  async function cena(l) { if (C[l]) return C[l].p; const K = C[l] = { g: new T.Group(), G: [], shags: [], bulbs: [] }; K.g.visible = false; return K.p = (async () => { const r = await fetch(`a/cena_${l}.json`); if (!r.ok) throw Error('cena ' + r.status); let n = 0; const rd = r.body.getReader(), ch = []; for (;;) { const { done, value } = await rd.read(); if (done) break; ch.push(value); n += value.length; onload(Math.min(.8, n / 3.7e6 * .8)); } build(JSON.parse(await new Blob(ch).text()), K); glow(K); const q = CFG[l].port; K.port = blob(q[0], q[1], .42, q[1] > PY && l !== 'tecnica' ? PH + .014 : .006); K.g.add(K.port); S.add(K.g); })(); }
  let pedido = 0;
  async function monta(l, id) {
    const eu = ++pedido, k = l + '_' + id; await cena(l);
    if (!LM[k]) { const r = await fetch(`a/luz_${k}.json`); if (!r.ok) throw Error('luz ' + r.status); const j = await r.json(), [a, b, e] = await Promise.all(['a', 'b', 'e'].map(q => load(j[q]))); a.channel = b.channel = 1; a.anisotropy = b.anisotropy = 4; e.mapping = T.EquirectangularReflectionMapping; LM[k] ||= { a, b, e: pm.fromEquirectangular(e).texture }; }
    const falta = [...new Set(Object.entries(VS.mat[id]).filter(q => !VS.luz[k].hide.includes(q[0])).map(q => q[1].tex).filter(q => q && !IMG[q]))]; if (falta.length) (await Promise.all(falta.map(q => load(`a/${q}.jpg`)))).forEach((t, i) => IMG[falta[i]] = t);
    if (eu !== pedido) return; const nova = lay !== l; lay = l; cur = id; LM[k].t = performance.now(); const s = VS.luz[k], mt = VS.mat[id];
    for (const o of C[l].G) o.material = mat(o.userData, mt[o.userData.m], k);
    for (const x of C[l].shags) { const u = x.material.uniforms; u.lm.value = LM[k].a; u.mul.value = s.M.a; u.cor.value.setRGB(...mt[x.userData.m].c, T.SRGBColorSpace); }
    for (const m of [pele, escuro, cord, ...Object.values(roupa)]) { m.envMap = LM[k].e; m.envMapIntensity = s.E * 1.5; m.needsUpdate = true; }
    pessoas(); if (nova) { medidas(); if (!livre(st.x, st.y)) api.vista('porta'); } mostra(); cv.dataset.versao = k;
    const ks = Object.keys(LM).filter(q => q !== k).sort((a, b) => LM[a].t - LM[b].t); while (ks.length > (FONE ? 1 : 4)) { const q = ks.shift(), o = LM[q]; o.a.dispose(); o.b.dispose(); o.e.dispose(); delete LM[q]; }
  }
  // ---------- arrumações: posições em metros (x, distância da porta) ----------
  const CFG = {
    palco: { port: [.30, 3.78], gente: [['bat', 1.15, 3.71, 180], ['voz', 1.22, 2.12, 180], ['guit', .44, 1.36, 90, .48], ['baixo', 1.83, 1.35, 90, .50]],
      block: [['drums', .30, 2.42, 2.10, 4.02], ['desk', 2.12, .80, W, 1.91], ['newchair', 1.56, 1.10, 2.10, 1.62], ['chairs', .08, 1.08, .66, 1.64], ['chairs', 2.10, .02, W, .66], ['chairs', 2.06, 3.5, W, 4.2], ['stool', .02, 1.98, .46, 2.42], ['micstand', 1.72, 2.02, 2.0, 2.30]],
      vista: { porta: [1.30, .30, 0, -.10], mesa: [1.02, 2.14, 2.05, -.28], bateria: [1.72, 3.98, 3.42, -.36], palco: [2.28, 2.42, -1.2, -.34] },
      med: [['r', [1.15, 3.875, .62], [1.15, 4.15, .62], 'Atrás do baterista 27 cm'], ['r', [0, 2.95, 1.2], [.29, 2.95, 1.2], 'Prato à parede 29 cm'], ['y', [.64, 1.36, .5], [1.54, 1.36, .5], 'Passagem 90 cm'], ['y', [2.03, 3.2, .75], [2.70, 3.2, .75], 'Entrada do baterista 67 cm']] },
    roda: { port: [2.42, 3.74], gente: [['bat', .655, 3.655, 150], ['voz', 1.72, 1.50, -22], ['guit', 2.28, 3.05, -120], ['baixo', .62, 1.55, 42]],
      block: [['drums', .10, 2.42, 1.74, 4.02], ['desk', 1.66, 0, W, .64], ['newchair', 1.95, .5, 2.46, .98], ['stool', 2.34, .98, 2.7, 1.34], ['micstand', 1.43, 1.93, 1.67, 2.17], ['amps', 2.44, 2.0, W, 2.5], ['amps', 0, 1.95, .32, 2.45]],
      vista: { porta: [1.15, .28, .10, -.14], mesa: [1.30, 1.65, 2.52, -.28], bateria: [.42, 3.98, 2.55, -.36], palco: [2.42, 3.45, -1.95, -.32] },
      med: [['y', [.655, 3.82, .62], [.655, 4.15, .62], 'Atrás do baterista 33 cm'], ['g', [1.74, 3.3, .75], [2.70, 3.3, .75], 'Lado livre 96 cm'], ['g', [1.50, .62, .4], [1.50, 1.90, .4], 'Frente livre 1,28 m']] },
    show: { port: [2.44, 3.80], gente: [['bat', 1.28, 3.71, 180], ['voz', 1.38, 1.22, 180], ['guit', .50, 1.45, 180], ['baixo', 2.25, 1.45, 180]],
      block: [['drums', .42, 2.46, 2.16, 4.02], ['desk', 1.66, 0, W, .64], ['newchair', 1.95, .46, 2.46, .94], ['micstand', 1.26, .58, 1.50, .82], ['amps', .08, 1.94, .62, 2.2], ['amps', 2.13, 1.94, 2.67, 2.2]],
      vista: { porta: [.95, .26, .16, -.12], mesa: [1.02, 1.72, 2.45, -.28], bateria: [1.82, 3.98, 3.42, -.34], palco: [2.42, 3.3, -1.85, -.32] },
      med: [['r', [1.28, 3.875, .62], [1.28, 4.15, .62], 'Atrás do baterista 28 cm'], ['y', [2.16, 3.2, .75], [2.70, 3.2, .75], 'Entrada do baterista 54 cm'], ['g', [1.50, .62, .4], [1.50, 1.90, .4], 'Frente livre 1,28 m']] },
    tecnica: { port: [.28, 3.28], gente: [['bat', 1.80, .47, 0], ['voz', 1.38, 2.36, 180], ['guit', .50, 2.62, 150], ['baixo', 2.28, 2.62, 200]],
      block: [['drums', .92, .10, 2.68, 1.72], ['desk', .83, 3.50, 1.92, L], ['newchair', 1.12, 3.04, 1.64, 3.52], ['micstand', 1.26, 1.84, 1.50, 2.08], ['amps', .09, 3.72, .63, 4.1], ['amps', 2.11, 3.72, 2.66, 4.1]],
      vista: { porta: [.42, .28, .40, -.12], mesa: [1.02, 2.45, .24, -.20], bateria: [2.25, .22, -.38, -.34], palco: [.40, 3.35, 2.52, -.26] },
      med: [['y', [1.80, .02, .62], [1.80, .305, .62], 'Atrás do baterista 30 cm'], ['g', [.05, 1.0, .75], [.92, 1.0, .75], 'Corredor 87 cm'], ['g', [1.15, 1.72, .4], [1.15, 3.53, .4], 'Centro livre 1,81 m']] }
  };
  // ---------- a banda: bonecos de 1,72 m ----------
  function blob(x, y, r, z) { if (!sombra) { const c = document.createElement('canvas'); c.width = c.height = 64; const q = c.getContext('2d'), g = q.createRadialGradient(32, 32, 4, 32, 32, 32); g.addColorStop(0, 'rgba(0,0,0,.62)'); g.addColorStop(.6, 'rgba(0,0,0,.28)'); g.addColorStop(1, 'rgba(0,0,0,0)'); q.fillStyle = g; q.fillRect(0, 0, 64, 64); sombra = new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false, toneMapped: false }); } const m = new T.Mesh(new T.PlaneGeometry(2 * r, 2 * r).rotateX(-Math.PI / 2), sombra); m.position.copy(V3(x, y, z)); m.renderOrder = 2; return m; }
  pele = new T.MeshStandardMaterial({ color: 0xd9d4cb, roughness: .7 }); escuro = new T.MeshStandardMaterial({ color: 0x33363d, roughness: .85 }); cord = new T.MeshStandardMaterial({ color: 0x9a3324, roughness: .3 });
  const roupa = Object.fromEntries(Object.entries({ bat: 0x8a3430, voz: 0xc98f35, guit: 0x3d627f, baixo: 0x74804d }).map(([k, c]) => [k, new T.MeshStandardMaterial({ color: c, roughness: .95 })]));
  function pessoa(tipo, x, y, giro, banco) {
    const cam_ = roupa[tipo], g = new T.Group(), v = (a, b, c) => new T.Vector3(a, b, c), sent = tipo === 'bat' || banco, piso = y > PY && lay !== 'tecnica' ? PH : 0, h = sent ? (banco || .54) + .10 : .90;
    const osso = (a, b, r, m = pele) => { const d = b.clone().sub(a), q = new T.Mesh(new T.CapsuleGeometry(r, d.length(), 6, 14), m); q.position.copy(a).addScaledVector(d, .5); q.quaternion.setFromUnitVectors(v(0, 1, 0), d.normalize()); g.add(q); }, bola = (p, sx, sy, sz, m = pele) => { const q = new T.Mesh(new T.SphereGeometry(1, 24, 18), m); q.scale.set(sx, sy, sz); q.position.copy(p); g.add(q); return q; };
    if (banco && tipo === 'baixo' && VS.luz[lay + '_' + cur].hide.includes('newchair')) { const q = new T.Mesh(new T.CylinderGeometry(.17, .165, .045, 32), escuro); q.position.set(0, banco - .03, 0); g.add(q); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + .78; osso(v(Math.cos(a) * .12, banco - .06, Math.sin(a) * .12), v(Math.cos(a) * .19, .02, Math.sin(a) * .19), .013, cord); } }
    const o = h + .50, f = sent ? .04 : 0;
    for (const s of [-1, 1]) { const q = v(s * .09, h, 0), j = sent ? v(s * (tipo === 'bat' ? .22 : .13), h - .03, .40) : v(s * .115, .48, .03), a = sent ? v(s * (tipo === 'bat' ? .20 : .14), .08, .44) : v(s * .135, .08, -.01); osso(q, j, .068, escuro); osso(j, a, .050, escuro); osso(a.clone().add(v(0, -.035, -.02)), a.clone().add(v(s * .02, -.035, .13)), .038, escuro); }
    bola(v(0, h + .03, 0), .155, .12, .11, escuro); bola(v(0, h + .20, f * .4), .152, .21, .104, cam_); bola(v(0, h + .37, f), .187, .172, .115, cam_); osso(v(0, o - .03, f), v(0, o + .07, f), .046); bola(v(0, o + .185, f + .015), .078, .112, .095);
    const om = s => v(s * .195, o - .055, f), braco = (s, c, m) => { osso(om(s), c, .043, cam_); osso(c, m, .033); bola(m, .040, .045, .040); };
    if (tipo === 'bat') { for (const s of [-1, 1]) { const m = v(s * .20, h + .24, .40); braco(s, v(s * .29, h + .20, .12), m); osso(m, m.clone().add(v(-s * .10, .05, .30)), .0065, cord); } }
    else if (tipo === 'voz') { braco(-1, v(-.25, o - .33, .07), v(-.05, o + .02, .24)); braco(1, v(.27, o - .34, .04), v(.21, o - .56, .16)); }
    else { // guitarra ou baixo: braço do instrumento para a esquerda do músico
      const k = new T.Group(), L_ = tipo === 'baixo' ? .80 : .62, m = tipo === 'baixo' ? escuro.clone() : cord, sh = new T.Shape(); sh.moveTo(-.22, 0); sh.bezierCurveTo(-.23, .17, -.07, .18, -.02, .12); sh.bezierCurveTo(.02, .10, .08, .17, .15, .13); sh.bezierCurveTo(.17, .08, .10, .05, .11, 0); sh.bezierCurveTo(.10, -.05, .17, -.08, .13, -.13); sh.bezierCurveTo(.06, -.17, .02, -.10, -.02, -.12); sh.bezierCurveTo(-.07, -.18, -.23, -.17, -.22, 0);
      const c = new T.Mesh(new T.ExtrudeGeometry(sh, { depth: .03, bevelThickness: .008, bevelSize: .008, bevelSegments: 3, curveSegments: 10 }), tipo === 'baixo' ? pele : m); k.add(c); const cx = (w, hh, d, X, Z, M) => { const q = new T.Mesh(new T.BoxGeometry(w, hh, d), M); q.position.set(X, 0, Z); k.add(q); }; cx(L_, .05, .022, .08 + L_ / 2, .036, escuro); cx(.15, .075, .016, .13 + L_, .03, escuro); cx(.035, .09, .012, -.04, .042, escuro); cx(.035, .09, .012, .03, .042, escuro);
      const by = h + (sent ? .22 : .10); k.position.set(-.04, by, .135); k.rotation.z = .58; g.add(k); braco(-1, v(-.31, h + .24, .06), v(-.09, by + .02, .215)); const t = .08 + L_ * .62; braco(1, v(.33, h + .20, .10), v(-.04 + Math.cos(.58) * t, by + Math.sin(.58) * t, .195));
      osso(v(.17, o + .0, .03), v(-.17, by - .02, .13), .012, escuro);
    }
    g.position.copy(V3(x, y, piso)); g.rotation.y = Math.PI - giro * Math.PI / 180; g.userData.p = [x, y]; gente.add(g); if (!sent) gente.add(blob(x, y, .36, piso + (piso ? .05 : .018)));
  }
  function pessoas() { gente.traverse(o => o.geometry && o.geometry.dispose()); gente.clear(); for (const q of CFG[lay].gente) pessoa(...q); }
  function glow(K) {
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,225,185,.9)'); g.addColorStop(.25, 'rgba(255,200,140,.28)'); g.addColorStop(1, 'rgba(255,180,110,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); const t = new T.CanvasTexture(c);
    for (const o of K.G) if (o.userData.m === 'bulb') { const p = o.geometry.attributes.position, n = p.count / 3 | 0; for (let k = 0; k < 3; k++) { const q = new T.Vector3(); for (let i = 0; i < n; i++) q.add(new T.Vector3().fromBufferAttribute(p, k * n + i)); q.divideScalar(n); const s = new T.Sprite(new T.SpriteMaterial({ map: t, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false })); s.scale.setScalar(.26); s.position.copy(q); s.userData.t = o.userData.t; K.g.add(s); K.bulbs.push(s); } }
  }
  // ---------- medidas sobre o piso ----------
  const RED = 0xff3b30, YEL = 0xffc021, GRN = 0x39d98a;
  function area(pts, z, c, o = .42) { const s = new T.Shape(pts.map(p => new T.Vector2(p[0], p[1]))), g = new T.ShapeGeometry(s); g.rotateX(-Math.PI / 2); const m = new T.Mesh(g, new T.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, depthTest: false, toneMapped: false, side: T.DoubleSide })); m.position.y = z; m.renderOrder = 5; ruler.add(m); }
  function medida(a, b, t, c) { const A = V3(...a), B = V3(...b), g = new T.TubeGeometry(new T.LineCurve3(A, B), 1, .006, 6), m = new T.MeshBasicMaterial({ color: c, depthTest: false, toneMapped: false, transparent: true }); const l = new T.Mesh(g, m); l.renderOrder = 6; ruler.add(l); for (const p of [A, B]) { const s = new T.Mesh(new T.SphereGeometry(.017, 12, 8), m); s.position.copy(p); s.renderOrder = 6; ruler.add(s); } const e = document.createElement('span'); e.textContent = t; e.style.setProperty('--c', '#' + c.toString(16).padStart(6, '0')); hud.append(e); labels.push({ e, p: A.clone().lerp(B, .5) }); }
  function medidas() {
    for (const l of labels) l.e.remove(); labels = []; ruler.clear(); const arc = [[.107, 0]]; for (let i = 0; i <= 18; i++) { const t = i / 18 * Math.PI / 2; arc.push([.107 + .88 * Math.cos(t), .88 * Math.sin(t)]); } area(arc, .055, YEL);
    medida([.107, .02, .06], [.107, .88, .06], 'Giro da porta 88 cm', YEL); for (const [c, a, b, t] of CFG[lay].med) medida(a, b, t, { r: RED, y: YEL, g: GRN }[c]);
    medida([0, 1.02, 2.45], [W, 1.02, 2.45], 'Largura 2,75 m', GRN); medida([W - .03, .05, 2.36], [W - .03, 4.2, 2.36], 'Comprimento 4,30 m', GRN);
  }
  // ---------- câmera: andar / maquete ----------
  const st = { mode: 'andar', x: 1.30, y: .30, yaw: 0, pitch: -.12, oy: .62, op: .72, od: 7.5, eye: 1.60, z: 1.60, go: null }, key = {};
  const livre = (x, y) => { const r = .13; if (x < .2 || x > W - .2 || y < .2 || y > L - .28) return false; if (ar === 'portatil') { const q = CFG[lay].port; if (Math.hypot(x - q[0], y - q[1]) < .40) return false; } return !CFG[lay].block.some(b => !some(b[0]) && x > b[1] - r && x < b[3] + r && y > b[2] - r && y < b[4] + r); };
  function aspect() { const w = cv.clientWidth || 1, h = cv.clientHeight || 1; R.setSize(w, h, false); cam.aspect = w / h; dirty = true; }
  function place() {
    R.clippingPlanes = []; R.toneMappingExposure = st.mode === 'maquete' ? 1.75 : 1.22;
    if (st.mode === 'livre') return;
    if (st.mode === 'andar') { const a = cam.aspect; cam.fov = a > 1.2 ? 62 : a > .8 ? 70 : 78; cam.position.copy(V3(st.x, st.y, st.z)); const c = Math.cos(st.pitch); cam.lookAt(V3(st.x + Math.sin(st.yaw) * c, st.y + Math.cos(st.yaw) * c, st.z + Math.sin(st.pitch))); }
    else { cam.fov = 38; const c = Math.cos(st.op), m = [W / 2, L / 2, .95], d = st.od * Math.max(1, 1.15 / cam.aspect); const p = [m[0] - Math.sin(st.oy) * c * d, m[1] - Math.cos(st.oy) * c * d, m[2] + Math.sin(st.op) * d]; cam.position.copy(V3(...p)); cam.lookAt(V3(...m)); const P = (x, y, z, k) => R.clippingPlanes.push(new T.Plane(new T.Vector3(x, y, z), k)); if (p[0] < 0) P(1, 0, 0, -.075); if (p[0] > W) P(-1, 0, 0, W - .075); if (p[1] < 0) P(0, 0, -1, -.075); if (p[1] > L) P(0, 0, 1, L - .20); if (p[2] > 2.6) P(0, -1, 0, 3.045); }
    cam.updateProjectionMatrix();
  }
  let last = 0, lento = 0, vivo = false;
  function step(dt) {
    if (st.mode !== 'andar') return; let f = (key.w || key.arrowup ? 1 : 0) - (key.s || key.arrowdown ? 1 : 0) + (st.jy || 0), r = (key.d ? 1 : 0) - (key.a ? 1 : 0) + (st.jx || 0), t = (key.arrowright || key.e ? 1 : 0) - (key.arrowleft || key.q ? 1 : 0);
    if (t) { st.yaw += t * dt * 1.6; dirty = true; }
    let dx = (Math.sin(st.yaw) * f + Math.cos(st.yaw) * r), dy = (Math.cos(st.yaw) * f - Math.sin(st.yaw) * r), v = 1.35 * dt;
    if (f || r) st.go = null; else if (st.go) { dx = st.go[0] - st.x; dy = st.go[1] - st.y; const d = Math.hypot(dx, dy); if (d < .04) { st.go = null; dx = dy = 0; } else { dx /= d; dy /= d; v = Math.min(v, d); } }
    if (dx || dy) { const ox = st.x, oy = st.y, ok = livre(ox, oy); const nx = ox + dx * v, ny = oy + dy * v; if (livre(nx, ny) || !ok) { st.x = Math.min(W - .2, Math.max(.2, nx)); st.y = Math.min(L - .28, Math.max(.2, ny)); } else if (livre(nx, oy)) st.x = nx; else if (livre(ox, ny)) st.y = ny; else st.go = null; dirty = true; }
    const alvo = st.eye + (lay === 'tecnica' ? 0 : PH) * Math.min(1, Math.max(0, (st.y - PY + .1) / .2)); if (Math.abs(alvo - st.z) > .002) { st.z += (alvo - st.z) * Math.min(1, dt * 9); dirty = true; }
  }
  function draw() { place(); for (const g of gente.children) if (g.userData.p) g.visible = st.mode === 'maquete' || Math.hypot(cam.position.x - g.userData.p[0], -cam.position.z - g.userData.p[1]) > (window.__gravar ? .25 : .62); R.render(S, cam); if (showM) { const w = cv.clientWidth, h = cv.clientHeight, v = new T.Vector3(); for (const l of labels) { v.copy(l.p).project(cam); const on = v.z < 1 && Math.abs(v.x) < .97 && Math.abs(v.y) < .95; l.e.style.display = on ? '' : 'none'; l.e.style.transform = `translate(-50%,-50%) translate(${(v.x * .5 + .5) * w}px,${(-v.y * .5 + .5) * h}px)`; } } }
  function loop(t) { requestAnimationFrame(loop); const dt = Math.min(.05, (t - last) / 1000); last = t; if (window.__gravar) return; step(dt); if (cv.clientWidth * R.getPixelRatio() - cv.width > 2 || Math.abs(cv.clientHeight * R.getPixelRatio() - cv.height) > 2) aspect(); // aparelho lento: baixa a nitidez aos poucos para o movimento continuar liso
    if (dirty) { if (vivo && dt > .034) { if (++lento > 24 && R.getPixelRatio() > .9) { lento = 0; R.setPixelRatio(Math.max(.9, R.getPixelRatio() * .8)); aspect(); } } else if (lento) lento -= .5; dirty = false; vivo = true; draw(); } else vivo = false; }
  cv.addEventListener('webglcontextrestored', () => { dirty = true; });
  // ---------- toque, mouse e teclado ----------
  const pt = new Map(); let mv = 0, pin = 0;
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); pt.set(e.pointerId, [e.clientX, e.clientY]); mv = 0; cv.focus({ preventScroll: true }); });
  cv.addEventListener('pointermove', e => { const a = pt.get(e.pointerId); if (!a) return; const dx = e.clientX - a[0], dy = e.clientY - a[1]; mv += Math.abs(dx) + Math.abs(dy); pt.set(e.pointerId, [e.clientX, e.clientY]);
    if (pt.size === 2) { const [p, q] = [...pt.values()], d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (pin) { if (st.mode === 'maquete') st.od = Math.min(10, Math.max(3.2, st.od * pin / d)); else { st.jy = 0; const k = (d - pin) * .006; const nx = st.x + Math.sin(st.yaw) * k, ny = st.y + Math.cos(st.yaw) * k; if (livre(nx, ny)) { st.x = nx; st.y = ny; } } } pin = d; }
    else if (st.mode === 'andar') { st.yaw -= dx * .0042; st.pitch = Math.max(-1.2, Math.min(1.1, st.pitch + dy * .0038)); } else { st.oy += dx * .007; st.op = Math.max(.08, Math.min(1.45, st.op + dy * .006)); } dirty = true; });
  const up = e => { if (pt.has(e.pointerId) && mv < 7 && pt.size === 1 && st.mode === 'andar' && e.type === 'pointerup') { const b = cv.getBoundingClientRect(), r = new T.Raycaster(); r.setFromCamera(new T.Vector2((e.clientX - b.left) / b.width * 2 - 1, -(e.clientY - b.top) / b.height * 2 + 1), cam); const o = r.ray.origin, d = r.ray.direction; if (d.y < -.02) { const t = -o.y / d.y; st.go = [Math.min(W - .25, Math.max(.25, o.x + d.x * t)), Math.min(L - .35, Math.max(.25, -(o.z + d.z * t)))]; } } pt.delete(e.pointerId); pin = 0; };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', e => { if (st.mode !== 'maquete') return; e.preventDefault(); st.od = Math.min(10, Math.max(3.2, st.od * (1 + e.deltaY * .001))); dirty = true; }, { passive: false });
  cv.addEventListener('keydown', e => { const k = e.key.toLowerCase(); if (/^(w|a|s|d|q|e|arrow.*)$/.test(k)) { key[k] = 1; e.preventDefault(); } }); cv.addEventListener('keyup', e => { delete key[e.key.toLowerCase()]; }); cv.addEventListener('blur', () => { for (const k in key) delete key[k]; });
  new ResizeObserver(aspect).observe(cv);
  const api = { st, cam, get versao() { return cur; }, get arrumacao() { return lay; }, monta, ar(v) { ar = v; mostra(); }, banda(v) { banda = v; mostra(); }, modo(m) { st.mode = m; mostra(); }, vista(n) { const v = CFG[lay].vista[n]; st.mode = 'andar'; st.go = null; [st.x, st.y, st.yaw, st.pitch] = v; st.z = st.eye + (st.y > PY && lay !== 'tecnica' ? PH : 0); mostra(); }, medir(b) { showM = ruler.visible = b; hud.hidden = !b; dirty = true; }, joy(x, y) { st.jx = x; st.jy = y; }, V3, tam(w, h) { R.setPixelRatio(1); R.setSize(w, h, false); cam.aspect = w / h; }, quadro(p, a, fov) { st.mode = 'livre'; cam.fov = fov; cam.updateProjectionMatrix(); cam.position.copy(V3(...p)); cam.lookAt(V3(...a)); draw(); }, maqueta(oy, op, od, asp) { st.mode = 'maquete'; mostra(); Object.assign(st, { oy, op, od }); draw(); }, info: R.info };
  // ---------- carga com progresso real ----------
  (async () => {
    const names = ['oak', 'walnut', 'tile', 'floral', 'head', 'board', 'posters', 'fabric', 'grain']; VS = await (await fetch('a/versoes.json')).json();
    const im = Promise.all(names.map(k => load(`a/${k}.jpg`, !/fabric|grain/.test(k)))), g = cena('roda'); IMG = Object.fromEntries((await im).map((t, i) => [names[i], t])); await g; onload(.9);
    aspect(); await monta('roda', 'azul'); api.vista('porta'); onload(1); requestAnimationFrame(loop); window.cena = api;
  })().catch(e => { console.error(e); onload(-1); });
  return api;
};
