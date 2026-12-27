(() => {
  const root = document.querySelector('.eras'), wall = root.querySelector('.wall');
  const tabs = [...root.querySelectorAll('[role=tab]')], panels = [...root.querySelectorAll('.era')];
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let now = 0;
  panels[0].classList.add('on');
  panels.forEach(p => p.querySelector('img').loading = 'eager');

  // Рваная линия сверху вниз; половинки сходятся по ней точно
  const tear = () => Array.from({ length: 23 }, (_, i) =>
    [46 + 8 * Math.sin(i * .5) + (Math.random() - .5) * 5, i / 22 * 100]);
  const half = (line, left, shift) => 'polygon(' + [[left ? 0 : 100, 0],
    ...line.map(([x, y]) => [x + shift, y]), [left ? 0 : 100, 100]].map(([x, y]) => `${x}% ${y}%`).join() + ')';

  function rip(old) {
    wall.querySelectorAll('.rip').forEach(n => n.remove());
    const line = tear(), h = old.offsetHeight;
    [true, false].forEach(left => {
      const box = document.createElement('div'), paper = document.createElement('div'), print = document.createElement('div');
      box.className = 'rip'; box.setAttribute('aria-hidden', 'true'); box.inert = true; box.style.height = h + 'px';
      const copy = old.cloneNode(true);
      copy.removeAttribute('role'); copy.removeAttribute('tabindex'); copy.classList.add('on');
      copy.style.height = '100%';
      paper.style.clipPath = half(line, left, left ? .9 : 0);
      print.style.clipPath = half(line, left, left ? 0 : .9);
      print.append(copy); paper.append(print); box.append(paper); wall.append(box);
      const s = left ? -1 : 1;
      box.style.transformOrigin = left ? '0 100%' : '100% 100%';
      box.animate([{ transform: 'none' }, { transform: `translateX(${s * 1.5}%) rotate(${s * 1.5}deg)`, offset: .22 },
        { transform: `translate(${s * 75}%, 45%) rotate(${s * 24}deg)` }],
        { duration: 1000, easing: 'cubic-bezier(.5,0,.3,1)', fill: 'forwards' });
      setTimeout(() => box.remove(), 1050);
    });
  }

  function go(i, focus) {
    if (i === now) return;
    const old = panels[now];
    if (!calm.matches) rip(old);
    old.classList.remove('on'); panels[i].classList.add('on');
    tabs.forEach((t, k) => { t.setAttribute('aria-selected', k === i); t.tabIndex = k === i ? 0 : -1; });
    root.dataset.now = tabs[i].dataset.era; now = i;
    if (focus) tabs[i].focus();
  }
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => go(i));
    t.addEventListener('keydown', e => {
      const n = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
      if (n === undefined) return;
      e.preventDefault(); go((n + tabs.length) % tabs.length, true);
    });
  });
})();
