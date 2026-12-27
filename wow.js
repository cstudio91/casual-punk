// Живой растр, пульт эффектов и бит эпох. Без библиотек. Нет WebGL - остаются обычные картинки.
(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const now = () => performance.now() / 1000;

  /* ---------- Бит: всё синтезируется на месте, чужой музыки нет ---------- */
  // шаги по 1/16; бас и мелодия - полутоны от ля, '.' - пауза
  const TRACKS = {
    80: { bpm: 112, k: 'x...x...x...x...', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', b: '0.c.0.c.0.c.0.c.', l: 'c..f..j...j.f...', bw: 'sawtooth', lw: 'square', cut: 1500 },
    90: { bpm: 136, k: 'x...x...x...x...', s: '....x.......x...', h: '..x...x...x...x.', b: '..0...0...0...0.', l: 'c.cc.c.f.f.c.j..', bw: 'square', lw: 'sawtooth', cut: 2600 },
    2000: { bpm: 94, k: 'x..x......x.....', s: '....x.......x...', h: 'x.xxx.x.x.xxx.x.', b: '0..0......3.....', l: 'c...f.c...j...f.', bw: 'triangle', lw: 'square', cut: 1200 },
    2007: { bpm: 150, k: 'x.....x.x.......', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', b: '0.0.0.0.0.0.0.0.', l: '7.7.7.7.7.7.7.7.', bw: 'sawtooth', lw: 'sawtooth', cut: 1900 },
    2010: { bpm: 126, k: 'x...x...x...x...', s: '....x.......x..x', h: '..x...x...x...x.', b: '..00..00..00..00', l: 'c..c..c...f..f..', bw: 'sawtooth', lw: 'sawtooth', cut: 3200 }
  };
  const ROOTS = [0, -4, 3, -2]; // по такту на аккорд
  const beat = { on: false, ctx: null, step: 0, next: 0, timer: 0, start: 0, bpm: 112, subs: [] };
  const eras = $('.eras'), track = () => beat.custom || TRACKS[eras ? eras.dataset.now : document.body.dataset.era] || TRACKS[80];
  let noise, out;

  function env(ctx, node, t, peak, len) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(.0008, t + len);
    node.connect(g); g.connect(out); return g;
  }
  function tone(ctx, type, f, t, peak, len, cut) {
    const o = ctx.createOscillator(), q = ctx.createBiquadFilter();
    o.type = type; o.frequency.value = f; q.type = 'lowpass'; q.frequency.setValueAtTime(cut, t); q.frequency.exponentialRampToValueAtTime(cut * .35, t + len);
    o.connect(q); env(ctx, q, t, peak, len); o.start(t); o.stop(t + len + .02);
  }
  function hiss(ctx, t, peak, len, freq) {
    const n = ctx.createBufferSource(), q = ctx.createBiquadFilter();
    n.buffer = noise; q.type = 'highpass'; q.frequency.value = freq; n.connect(q); env(ctx, q, t, peak, len); n.start(t, Math.random() * .5, len + .02);
  }
  function wire(ctx) {
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    out = ctx.createGain(); const c = ctx.createDynamicsCompressor();
    out.connect(c); c.connect(ctx.destination); out.gain.value = .42;
  }
  function play(ctx, tr, n, t) {
    const i = n % 16, root = tr.flat ? 0 : ROOTS[(n >> 4) % 4], hz = v => 110 * 2 ** ((parseInt(v, 36) + root) / 12), len = 15 / tr.bpm;
    if (tr.k[i] === 'x') {
      const o = ctx.createOscillator(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(44, t + .11);
      env(ctx, o, t, .95, .26); o.start(t); o.stop(t + .3);
    }
    if (tr.s[i] === 'x') { hiss(ctx, t, .38, .16, 1500); tone(ctx, 'triangle', 190, t, .3, .1, 2000); }
    if (tr.h[i] === 'x') hiss(ctx, t, .13, .045, 7000);
    if (tr.b[i] !== '.') tone(ctx, tr.bw, hz(tr.b[i]) / 2, t, .34, len * 1.7, 520);
    if (tr.l[i] !== '.') { const f = hz(tr.l[i]) * 2; tone(ctx, tr.lw, f, t, .075, len * 2.2, tr.cut); tone(ctx, tr.lw, f * 1.006, t, .06, len * 2.2, tr.cut); }
  }
  function schedule() {
    const c = beat.ctx, tr = track();
    beat.bpm = tr.bpm;
    if (beat.next < c.currentTime) beat.next = c.currentTime + .03;
    while (beat.next < c.currentTime + .12) {
      if (beat.step % 4 === 0) { beat.start = beat.next; beat.mark = beat.step; }
      play(c, tr, beat.step++, beat.next); beat.next += 15 / tr.bpm;
    }
  }
  // 0..1 внутри доли; со звуком идёт по часам звука
  const phase = () => {
    if (!beat.on) return now() * track().bpm / 60 % 1;
    const p = (beat.ctx.currentTime - beat.start) * beat.bpm / 60; return ((p % 1) + 1) % 1;
  };
  const sndBtn = $('.snd'), sndRow = $('[data-fx=sound]');
  function ready() { if (!beat.ctx) { beat.ctx = new AudioContext(); wire(beat.ctx); } beat.ctx.resume(); return beat.ctx; }
  function sound(on) {
    if (!(window.AudioContext) || on === beat.on) return;
    if (on) {
      ready(); beat.step = 0; beat.next = beat.ctx.currentTime + .06; beat.start = beat.next;
      beat.on = true; schedule(); beat.timer = setInterval(schedule, 25); bounce();
    } else { beat.on = false; clearInterval(beat.timer); beat.ctx.suspend(); }
    sndBtn.setAttribute('aria-pressed', on); $('span', sndBtn).textContent = on ? 'Выключить бит' : 'Включить бит';
    beat.subs.forEach(f => f(on));
  }
  if (window.AudioContext) { sndBtn.hidden = false; sndBtn.addEventListener('click', () => sound(!beat.on)); $$('[data-beat]').forEach(b => { b.hidden = false; b.addEventListener('click', () => sound(!beat.on)); beat.subs.push(on => { b.setAttribute('aria-pressed', on); $('span', b).textContent = on ? 'Выключить бит' : b.dataset.beat; }); }); }
  document.addEventListener('visibilitychange', () => {
    if (!beat.on) return;
    if (document.hidden) { clearInterval(beat.timer); beat.ctx.suspend(); }
    else { beat.ctx.resume(); beat.timer = setInterval(schedule, 25); }
  });
  function bounce() { // надпись эпохи качает вместе с битом
    const el = $('.era.on:not(.rip *) .era-big, .ph .era-big');
    $$('.era-big').forEach(e => { if (e !== el) e.style.scale = ''; });
    if (!beat.on) { if (el) el.style.scale = ''; return; }
    if (el && !calm.matches) { el.style.transformOrigin = '0 100%'; el.style.scale = 1 + .045 * (1 - phase()) ** 3; }
    requestAnimationFrame(bounce);
  }

  /* ---------- WebGL: один квадрат на весь холст ---------- */
  const DOTS = `precision highp float;
uniform vec2 R;uniform float cell,T;
float grid(vec2 p){float k=6.28318/cell*.7071;return((cos(k*(p.x+p.y))+cos(k*(p.x-p.y)))*.25+.5)*.98+.01;}
`;
  function stage(canvas, frag, names) {
    const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' });
    if (!gl) return null;
    const pr = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'], [gl.FRAGMENT_SHADER, DOTS + frag]]) {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(s)); return null; }
      gl.attachShader(pr, s);
    }
    gl.linkProgram(pr); gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, 'a'); gl.linkProgram(pr); gl.useProgram(pr);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const u = {}; ['R', 'cell', 'T', ...names].forEach(n => u[n] = gl.getUniformLocation(pr, n));
    return { gl, u, draw() { gl.viewport(0, 0, canvas.width, canvas.height); gl.uniform2f(u.R, canvas.width, canvas.height); gl.drawArrays(gl.TRIANGLES, 0, 3); } };
  }
  function fit(canvas, max) {
    const d = Math.min(devicePixelRatio || 1, max), w = Math.round(canvas.clientWidth * d), h = Math.round(canvas.clientHeight * d);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    return d;
  }

  /* ---------- Первый экран: луч за курсором, волны от вертушки ---------- */
  const HERO = `uniform sampler2D I;uniform vec4 M;uniform float intro,E,P,L;uniform vec2 aim;uniform vec3 hit;
float ring(float d,float r,float w){return exp(-pow((d-r)/w,2.));}
void main(){
 vec2 p=vec2(gl_FragCoord.x,R.y-gl_FragCoord.y);
 float H=R.y;vec2 deck=vec2(M.z,M.w)+vec2(.82,.95)/M.xy;
 vec2 v=p-deck;float d=length(v)/H,a=ring(d,P*1.25,.075)*(1.-P)*E;
 vec2 q=p-hit.xy;float dq=length(q)/H,b=ring(dq,hit.z*1.5,.09)*max(0.,1.-hit.z);
 p+=normalize(v+.01)*a*cell*1.6+normalize(q+.01)*b*cell*3.;
 vec2 uv=(p-M.zw)*M.xy;
 float g=texture2D(I,uv).r*1.03;
 vec2 S=vec2(M.z+.5/M.x,-.16*H),dir=normalize(aim-S),w=p-S;
 float along=dot(w,dir),side=abs(dot(w,vec2(-dir.y,dir.x))),wide=.035*H+along*.13;
 float beam=smoothstep(wide,wide*.55,side)*step(0.,along);
 g+=beam*L*(.13+.42*g);
 g+=a*.42+b*.6;
 float far=length((uv-vec2(.55,.0))*vec2(1.,.75)),front=intro*1.75-far;
 g+=(1.-smoothstep(0.,.42,front))*1.25;
 g-=ring(front,.42,.12)*.35*step(intro,.999);
 float al=clamp((grid(p)-g)*cell*.55+.5,0.,1.)*(1.-smoothstep(.96,1.,g));
 gl_FragColor=vec4(vec3(27.,17.,69.)/255.*al,al);
}`;
  function hero(img) {
    const box = img.closest('section'), [px, py] = img.dataset.pos.split(',').map(Number), cv = document.createElement('canvas');
    cv.className = img.className; cv.setAttribute('aria-hidden', 'true');
    const tone = new Image();
    tone.onload = () => {
      img.after(cv);
      const s = stage(cv, HERO, ['I', 'M', 'intro', 'E', 'P', 'L', 'aim', 'hit']);
      if (!s) return cv.remove();
      const { gl, u } = s;
      try {
        gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, tone);
      } catch (e) { return cv.remove(); } // например, страница открыта как файл
      box.classList.add('live');
      cv.addEventListener('webglcontextlost', () => { box.classList.remove('live'); cv.remove(); off = true; });
      let born = now(), wake = born + 5.5, raf = 0, seen = true, off = false, last = born;
      let lit = 0, energy = 0, held = false, hitAt = -9, hx = 0, hy = 0, ax = .62, ay = .9, tx = ax, ty = ay;
      const frame = () => {
        raf = 0; if (off) return;
        const t = now(), dt = Math.min(.05, t - last), d = fit(cv, 1.5), W = cv.width, H = cv.height; last = t;
        const k = Math.max(W / tone.width, H / tone.height), iw = tone.width * k, ih = tone.height * k;
        const alive = t < wake || beat.on || held;
        if (!held) { tx = .62 + .3 * Math.sin(t * .9); ty = .95; }
        const e = 1 - Math.exp(-dt * 9); ax += (tx - ax) * e; ay += (ty - ay) * e;
        lit += ((alive ? 1 : 0) - lit) * (1 - Math.exp(-dt * 4)); energy += ((beat.on ? 1 : alive ? .55 : 0) - energy) * (1 - Math.exp(-dt * 4));
        const still = calm.matches;
        gl.uniform4f(u.M, 1 / iw, 1 / ih, (W - iw) * px, (H - ih) * py);
        gl.uniform1f(u.cell, (W / d < 620 ? 4 : 5.2) * d); gl.uniform1f(u.intro, still ? 1 : clamp((t - born) / 1.5));
        gl.uniform1f(u.P, phase()); gl.uniform1f(u.E, still ? 0 : energy); gl.uniform1f(u.L, still ? 0 : lit);
        gl.uniform2f(u.aim, ax * W, ay * H); gl.uniform3f(u.hit, hx * W, hy * H, still ? 1 : clamp((t - hitAt) / .9));
        s.draw();
        if (!still && seen && (alive || lit > .01 || energy > .01)) raf = requestAnimationFrame(frame);
      };
      const go = sec => { wake = Math.max(wake, now() + sec); if (!raf && seen) { last = now(); raf = requestAnimationFrame(frame); } };
      const at = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
      box.addEventListener('pointermove', e => { if (e.pointerType === 'touch') return; [tx, ty] = at(e); held = true; go(1.2); });
      box.addEventListener('pointerleave', () => { held = false; go(1.2); });
      box.addEventListener('pointerdown', e => { [hx, hy] = at(e); hitAt = now(); go(e.pointerType === 'touch' ? 4 : 1.5); });
      new IntersectionObserver(([x]) => { seen = x.isIntersecting; if (seen) go(2.5); }).observe(box);
      addEventListener('resize', () => go(.1)); calm.addEventListener('change', () => go(.1)); beat.subs.push(() => go(.5));
      frame();
    };
    tone.src = img.dataset.tone;
  }

  /* ---------- Пульт: каждая строка включает свой эффект ---------- */
  const PARTY = `uniform float F[7];uniform float P,D;uniform vec2 C;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float beam(vec2 p,float x,float a){vec2 S=vec2(x,-40.*D),d=vec2(sin(a),cos(a)),w=p-S;float l=dot(w,d),s=abs(dot(w,vec2(-d.y,d.x))),k=14.*D+l*.1;
 return smoothstep(k,k*.35,s)*(1.-.75*clamp(l/R.y,0.,1.));}
void main(){
 vec2 p=vec2(gl_FragCoord.x,R.y-gl_FragCoord.y);float m=min(R.x,R.y);
 vec3 c=vec3(0);float s=0.,l;
 l=(beam(p,R.x*.18,.35*sin(T*.7)+.15)+beam(p,R.x*.52,.5*sin(T*.55+2.))+beam(p,R.x*.86,.4*sin(T*.8+4.)-.15))*.8*F[1];s+=l;c+=l*vec3(.45,.22,.86);
 vec2 q=p/(230.*D);float f=n(q+vec2(T*.12,T*.3))*.55+n(q*2.1+vec2(-T*.2,T*.5))*.3+n(q*4.3+vec2(T*.1,T*.8))*.15;
 l=smoothstep(.34,.86,f+.42*p.y/R.y-.12)*.95*F[3];s+=l;c+=l*vec3(.36,.24,.68);
 float r=length(p-vec2(R.x*.96,R.y*.86))/m;
 l=(exp(-pow((r-P*.9)/.05,2.))*(1.-P)+exp(-pow((r-P*.9-.9)/.06,2.))*(1.-P)*.6)*F[2];s+=l;c+=l*vec3(.05,.47,.55);
 vec2 o=p-C;r=length(o);float rad=min(m*.62,420.*D),an=atan(o.y,o.x)-T*3.4;
 l=smoothstep(rad,rad-3.*D,r)*(.2+.16*sin(r/(4.4*D))+.55*pow(abs(cos(an)),14.))*F[0];s+=l;c+=l*vec3(.62,.16,.44);
 float bw=R.x/26.,id=floor(p.x/bw),hh=(.1+.2*n(vec2(id*7.3,T*3.))+.16*(1.-P)*h(vec2(id,3.)))*R.y;
 l=step(.14,fract(p.x/bw))*step(R.y-hh,p.y)*.9*F[6];s+=l;c+=l*vec3(.7,.13,.42);
 float lw=R.x/9.,li=floor(p.x/lw);vec2 lp=vec2((fract(p.x/lw)-.5)*lw,p.y-46.*D);
 l=smoothstep(34.*D,6.*D,length(lp))*(.45+.55*smoothstep(.2,1.,sin(T*2.4-li*.7)))*1.1*F[5];s+=l;c+=l*vec3(1.,.83,.15);
 c/=max(s,.001);s=min(s,.97);
 float al=clamp((s-grid(p))*cell*.55+.5,0.,1.)*smoothstep(.02,.1,s);
 vec4 o4=vec4(c*al,al);
 for(int i=0;i<3;i++){float k=float(i),z=(74.-16.*k)*D;vec2 g=vec2(p.x+sin(T*.6+k*2.+p.y/(190.*D))*16.*D,p.y-T*(48.+34.*k)*D);
  vec2 ci=floor(g/z),cf=fract(g/z)-.5;vec2 of=(vec2(h(ci+k*9.),h(ci+31.+k))-.5)*.7;
  float a=smoothstep(1.,0.,(length(cf-of)*z-(3.6-.7*k)*D)/D)*step(.35,h(ci+77.))*F[4]*.5;o4=mix(o4,vec4(1),a);}
 gl_FragColor=o4;
}`;
  const KEYS = ['dj', 'light', 'sound', 'smoke', 'snow', 'stage', 'eq'];
  function party(box) {
    const rows = $$('[data-fx]', box), ids = rows.map(b => KEYS.indexOf(b.dataset.fx)), all = $('.all', box), pic = $('[data-disc]', box) || box, start = box.dataset.party.split(','), cv = document.createElement('canvas');
    cv.className = 'fx'; cv.setAttribute('aria-hidden', 'true'); box.prepend(cv);
    const s = stage(cv, PARTY, ['F', 'P', 'D', 'C']);
    if (!s) cv.remove();
    const on = rows.map(() => false), lvl = KEYS.map(() => 0);
    let raf = 0, seen = false, last = 0, clock = 3, first = true, dead = !s;
    cv.addEventListener('webglcontextlost', () => { dead = true; cv.remove(); });
    const frame = () => {
      raf = 0; if (dead) return;
      const t = now(), dt = Math.min(.05, t - last), still = calm.matches; last = t; if (!still) clock += dt;
      const d = fit(cv, 1), { gl, u } = s;
      lvl.forEach((v, i) => { const to = on[ids.indexOf(i)] ? 1 : 0; lvl[i] = still || Math.abs(to - v) < .004 ? to : v + (to - v) * (1 - Math.exp(-dt * 5)); });
      const b = box.getBoundingClientRect(), r = pic.getBoundingClientRect();
      gl.uniform1fv(u.F, lvl); gl.uniform1f(u.T, clock); gl.uniform1f(u.D, d); gl.uniform1f(u.cell, 7 * d);
      gl.uniform1f(u.P, still ? .35 : phase()); gl.uniform2f(u.C, (r.left - b.left + r.width * .78) * d, (r.top - b.top + r.height * .4) * d);
      s.draw();
      if (!still && seen && lvl.some(v => v > 0)) raf = requestAnimationFrame(frame);
    };
    const go = () => { if (!raf && !dead && (seen || calm.matches)) { last = now(); raf = requestAnimationFrame(frame); } };
    const mark = () => {
      rows.forEach((r, i) => r.setAttribute('aria-pressed', on[i]));
      const full = on.every(Boolean); if (all) all.setAttribute('aria-pressed', full); if (all) all.textContent = full ? 'Выключить всё' : 'Включить всё'; go();
    };
    const set = (i, v) => { on[i] = v; if (rows[i] === sndRow) sound(v); };
    rows.forEach((r, i) => r.addEventListener('click', () => { set(i, !on[i]); mark(); }));
    if (all) all.addEventListener('click', () => { const v = !on.every(Boolean); rows.forEach((_, i) => set(i, v)); mark(); });
    if (rows.includes(sndRow)) beat.subs.push(v => { on[rows.indexOf(sndRow)] = v; mark(); });
    new IntersectionObserver(([x]) => {
      seen = x.isIntersecting; if (!seen) return;
      if (first && !calm.matches) { first = false; rows.forEach((b, i) => { if (start.includes(b.dataset.fx)) on[i] = true; }); mark(); } // свет зажигается сам, гаснет нажатием
      go();
    }, { rootMargin: '0px 0px -15% 0px' }).observe(box);
    addEventListener('resize', go);
  }

  /* ---------- Листки курсов: качнулись от сквозняка, по нажатию отрываются ---------- */
  function strips() {
    const list = $('.strips'); if (!list) return; const links = $$('a', list);
    new IntersectionObserver(([x], io) => {
      if (!x.isIntersecting) return; io.disconnect(); if (calm.matches) return;
      links.forEach((a, i) => a.animate([{ rotate: '0deg' }, { rotate: '5deg' }, { rotate: '-3deg' }, { rotate: '1.2deg' }, { rotate: '0deg' }], { duration: 1100, delay: i * 70, easing: 'ease-in-out' }));
    }, { threshold: .4 }).observe(list);
    links.forEach(a => a.addEventListener('click', e => {
      if (calm.matches || e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
      e.preventDefault(); setTimeout(() => { location.href = a.href; }, 420); // листок успевает оторваться
      a.animate([{ translate: '0 0', rotate: '0deg' }, { translate: '0 10px', rotate: '-7deg', offset: .2 }, { translate: '60px 420px', rotate: '38deg', opacity: 1, offset: .7 }, { translate: '60px 420px', rotate: '38deg', opacity: 0, offset: .71 }, { translate: '0 -30px', rotate: '0deg', opacity: 0, offset: .75 }, { translate: '0 0', opacity: 1 }], { duration: 1300, easing: 'ease-in' });
    }));
  }
  $$('img[data-tone]').forEach(hero); $$('[data-party]').forEach(party); strips();
  window.CP = { beat, sound, ready, tone, clamp, out: () => out };
})();
