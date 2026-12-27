// Инструменты страниц: драм-машина, мини-синтезатор, сборщик заявки
(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const { beat, sound, ready, tone, out } = window.CP;

  /* Драм-машина */
  const drum = $('.drum');
  if (drum && window.AudioContext) {
    drum.hidden = false;
    const rows = $$('.steps', drum), cells = rows.map(r => $$('button', r)), bpm = $('input[type=range]', drum), show = $('output', drum), run = $('.run', drum);
    const SETS = {
      rap: { bpm: 90, k: 'x..x......x.....', s: '....x.......x...', h: 'x.x.x.xxx.x.x.x.', b: '0..0......3.....' },
      pop: { bpm: 118, k: 'x...x...x...x...', s: '....x.......x...', h: '..x...x...x...x.', b: '0..0..0.3..3..5.' },
      trap: { bpm: 140, k: 'x.....x...x.....', s: '........x.......', h: 'x.x.x.xxx.x.xxxx', b: '0.....0...3.....' },
      empty: { bpm: 100, k: '', s: '', h: '', b: '' }
    };
    const T = { bpm: 90, flat: true, k: '', s: '', h: '', b: '', l: '.'.repeat(16), bw: 'triangle', lw: 'square', cut: 1500 };
    beat.custom = T;
    const names = ['k', 's', 'h', 'b'];
    const read = () => names.forEach((n, i) => T[n] = cells[i].map(c => c.getAttribute('aria-pressed') === 'true' ? (n === 'b' ? c.dataset.n || '0' : 'x') : '.').join(''));
    const load = k => {
      const p = SETS[k]; names.forEach((n, i) => cells[i].forEach((c, j) => { const v = p[n][j] || '.'; c.setAttribute('aria-pressed', v !== '.'); if (n === 'b') c.dataset.n = v === '.' ? '0' : v; }));
      bpm.value = p.bpm; tempo(); read();
    };
    const tempo = () => { T.bpm = +bpm.value; show.textContent = bpm.value; };
    cells.flat().forEach(c => c.addEventListener('click', () => { c.setAttribute('aria-pressed', c.getAttribute('aria-pressed') !== 'true'); read(); }));
    bpm.addEventListener('input', tempo);
    $$('[data-set]', drum).forEach(b => b.addEventListener('click', () => load(b.dataset.set)));
    run.addEventListener('click', () => sound(!beat.on));
    let last = -1;
    const tick = () => {
      const i = beat.on ? (((beat.mark || 0) + Math.floor((beat.ctx.currentTime - beat.start) * T.bpm / 15)) % 16 + 16) % 16 : -1;
      if (i !== last) { cells.forEach(r => { r[last]?.classList.remove('now'); r[i]?.classList.add('now'); }); last = i; }
      if (beat.on) requestAnimationFrame(tick);
    };
    beat.subs.push(on => { run.textContent = on ? 'Стоп' : 'Играть'; tick(); });
    load('rap');
  }

  /* Мини-синтезатор */
  const syn = $('.synth');
  if (syn && window.AudioContext) {
    syn.hidden = false;
    const cv = $('canvas', syn), g = cv.getContext('2d'), cut = $('[name=cut]', syn), len = $('[name=len]', syn), ink = getComputedStyle(document.documentElement).getPropertyValue('--ink');
    let an, until = 0, raf = 0;
    const line = f => {
      const d = Math.min(devicePixelRatio || 1, 2), w = cv.width = cv.clientWidth * d, h = cv.height = cv.clientHeight * d;
      g.strokeStyle = ink; g.lineWidth = 5 * d; g.lineJoin = 'round'; g.beginPath();
      for (let x = 0; x <= w; x += 2) g.lineTo(x, h / 2 - f(x / w) * h * .42); g.stroke();
    };
    const wave = () => $('[name=wave]:checked', syn).value;
    const shape = { sine: p => Math.sin(p * 6.283), triangle: p => 1 - 4 * Math.abs(Math.round(p - .25) - (p - .25)), sawtooth: p => 2 * (p - Math.floor(p + .5)), square: p => p % 1 < .5 ? .8 : -.8 };
    const rest = () => line(x => shape[wave()](x * 3) * .8);
    const buf = new Float32Array(1024);
    const draw = () => {
      raf = 0; if (performance.now() > until) return rest();
      an.getFloatTimeDomainData(buf); let z = 1; while (z < 500 && !(buf[z - 1] < 0 && buf[z] >= 0)) z++; // держим волну на месте
      const top = Math.max(.004, ...buf.slice(z, z + 501).map(Math.abs)); line(x => buf[z + Math.floor(x * 500)] / top * .85); raf = requestAnimationFrame(draw);
    };
    const note = n => {
      const c = ready(); if (!an) { an = c.createAnalyser(); an.fftSize = 1024; out().connect(an); }
      tone(c, wave(), 220 * 2 ** (n / 12), c.currentTime + .01, .32, +len.value, +cut.value);
      until = performance.now() + len.value * 1000 + 80; if (!raf) raf = requestAnimationFrame(draw);
    };
    $$('[data-note]', syn).forEach(b => b.addEventListener('click', () => note(+b.dataset.note)));
    $$('input', syn).forEach(i => i.addEventListener('change', () => { rest(); if (i.type === 'range') note(0); }));
    addEventListener('resize', rest); rest();
  }

  /* Сборщик заявки: текст собирается в браузере и никуда не отправляется сам */
  const form = $('.brief');
  if (form) {
    form.hidden = false;
    const txt = $('textarea', form), say = $('[role=status]', form), q = new URLSearchParams(location.search);
    const pick = n => $$(`[name=${n}]:checked`, form).map(i => i.value).join(', ');
    let own = false;
    const make = () => {
      if (own) return;
      const L = [['Повод', pick('why')], ['Эпоха', pick('era')], ['Нужно', pick('need')], ['Курс', pick('course')], ['Дата', form.date.value], ['Место', form.place.value], ['Гостей', form.guests.value]].filter(x => x[1]);
      txt.value = 'Привет! Пишу с сайта Casual Punk.\n' + (L.length ? L.map(x => x.join(': ')).join('\n') : 'Хочу обсудить праздник.');
    };
    ['era', 'course', 'need'].forEach(k => q.getAll(k).forEach(v => $$(`[name=${k}]`, form).forEach(i => { if (i.dataset.id === v) i.checked = true; })));
    form.addEventListener('input', e => { if (e.target === txt) own = true; else make(); });
    form.addEventListener('submit', e => e.preventDefault());
    $('.send', form).addEventListener('click', () => {
      const ok = () => { say.textContent = 'Текст скопирован. Вставьте его в сообщение VK.'; }, no = () => { txt.focus(); txt.select(); say.textContent = 'Скопируйте выделенный текст и вставьте его в сообщение VK.'; };
      navigator.clipboard ? navigator.clipboard.writeText(txt.value).then(ok, no) : no();
    });
    make();
  }
})();
