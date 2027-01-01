// 共用的畫面元件。文字一律用 textContent 放進去，不組 HTML 字串，名字裡有什麼符號都不會壞。
window.UI = (function () {
  const W = 1280, H = 720; // 活動畫面的設計尺寸，整個等比放大到螢幕
  const wait = ms => new Promise(ok => setTimeout(ok, ms));
  const css = (name, value) => document.documentElement.style.setProperty(name, value);

  // h('button', { class: 'btn', onclick }, '文字', 另一個元素…)
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'data') Object.assign(el.dataset, v);
      else if (k === 'vars') Object.entries(v).forEach(([a, b]) => el.style.setProperty(a, b));
      else if (k === 'svg') el.innerHTML = v; // 只給程式裡寫死的圖示用
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'value' || k === 'checked' || k === 'disabled') el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    el.append(...kids.flat(Infinity).filter(x => x != null && x !== false && x !== ''));
    return el;
  }

  // ---- 題目：圖片，或寫在色紙上的字 ----
  const topic = (t, alt = '') => t.image ? h('img', { src: Store.url(t.image), alt, draggable: 'false' }) : words(t);
  function words(t) {
    const el = h('div', { class: 'words' + (/[!-~]{17}/.test(t.text) ? ' chop' : ''), data: { tone: t.tone } }, h('span', {}, t.text)); // chop：很長的英文或網址，可以從中間斷行
    sizer.observe(el);
    return el;
  }
  // 字放到最大、剛好填滿色紙。色紙多大要等排好版才知道，ResizeObserver 會在畫出來之前通知
  const sizer = new ResizeObserver(list => list.forEach(e => fill(e.target)));
  function fill(el) {
    const span = el.firstChild, w = el.clientWidth, tall = el.clientHeight, pad = Math.min(w, tall) * .09;
    if (!w || !tall) return;
    const fits = px => { span.style.fontSize = px + 'px'; return span.scrollWidth <= w - pad * 2 + 1 && span.offsetHeight <= tall - pad * 2 + 1; };
    el.classList.remove('cut');
    span.style.width = w - pad * 2 + 'px';
    let size = 11, top = Math.max(size, Math.round(Math.min(w / 5, tall / 2.4)));
    while (size < top) { const mid = Math.ceil((size + top) / 2); if (fits(mid)) size = mid; else top = mid - 1; }
    if (fits(size)) return;
    el.classList.add('cut'); // 縮到最小還是放不下，後面的字用 … 帶過
    span.style.webkitLineClamp = Math.max(1, Math.floor((tall - pad * 2 + 1) / parseFloat(getComputedStyle(span).lineHeight)));
  }
  document.fonts?.addEventListener('loadingdone', () => document.querySelectorAll('.words').forEach(fill)); // 換了字型，字寬會變

  // 大的題目：圖片照原本的比例，不裁切也不留黑邊；色紙是橫的。圖片要先量好（measure）再排（framed），畫面才不會跳
  const ratios = new Map();
  const measure = topics => Promise.all(topics.filter(t => t.image && !ratios.has(t.image)).map(t => new Promise(ok => {
    const pic = new Image();
    pic.onload = () => { ratios.set(t.image, pic.naturalWidth / pic.naturalHeight || 1); ok(); };
    pic.onerror = ok; // 壞掉的圖就當正方形
    pic.src = Store.url(t.image);
  })));
  function framed(t, maxW, maxH, alt) {
    const r = t.image ? ratios.get(t.image) || 1 : Math.min(1.5, maxW / maxH), w = Math.min(maxW, maxH * r), el = topic(t, alt);
    el.style.width = w + 'px';
    el.style.height = w / r + 'px';
    return el;
  }

  // n 個方塊塞進 w×h，算出能放多大、排幾欄
  function fit(n, w, h, { ratio = 1, gap = 20, max = 200 } = {}) {
    let best = { cols: 1, size: 0 };
    for (let cols = 1; cols <= n; cols++) {
      const rows = Math.ceil(n / cols);
      const size = Math.floor(Math.min(max, (w - gap * (cols - 1)) / cols, (h - gap * (rows - 1)) / rows * ratio));
      if (size > best.size) best = { cols, size };
    }
    return best;
  }
  // 字太多就縮小，直到放得下；縮到最小還是放不下，就讓它可以捲
  function shrink(el, from, to) {
    for (let px = from; px >= to; px--) {
      el.style.fontSize = px + 'px';
      if (el.scrollHeight <= el.clientHeight + 1) return;
    }
    el.style.overflowY = 'auto';
  }

  // ---- 禮物盒 ----
  const BOW = `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 50C36 20 8 20 10 42c2 20 28 16 40 8zM50 50c14-30 42-30 40-8-2 20-28 16-40 8zM50 50 30 84l12-2 5 10zM50 50l20 34-12-2-5 10z"/></svg>`;
  function gift(k, cols = 4, tag = 'div', props = {}) {
    const wrap = (k % cols + Math.floor(k / cols) * 2) % 4;
    return h(tag, { class: 'gift', data: { wrap }, ...props }, h('span', { class: 'bow', svg: BOW }), h('span', { class: 'num' }, k + 1));
  }

  // ---- 拉霸：名字排成一長條往上捲，停在 target ----
  const REEL_MS = 3400;
  function reel(box, names, target) {
    const last = 34, h1 = box.clientHeight, n = names.length;
    const longest = Math.max(...names.map(t => [...t].reduce((sum, c) => sum + (c.charCodeAt(0) < 256 ? .6 : 1), 0)));
    const strip = h('div', { class: 'reel-strip', vars: { 'font-size': Math.min(104, box.clientWidth * .88 / longest) + 'px' } },
      Array.from({ length: last + 2 }, (_, i) => h('div', { vars: { height: h1 + 'px' } }, names[(((target + i - last) % n) + n) % n])));
    box.classList.remove('landed');
    box.replaceChildren(strip, h('div', { class: 'reel-fade' }));
    strip.animate([{ transform: 'none' }, { transform: `translateY(${-last * h1}px)` }], { duration: REEL_MS - 100, easing: 'cubic-bezier(.12,.82,.18,1)', fill: 'forwards' });
    return wait(REEL_MS).then(() => box.classList.add('landed'));
  }

  // ---- 光圈在禮物之間跳，越跳越慢，停在 target ----
  async function hop(els, pool, target, alive) {
    const light = k => els.forEach((el, i) => el.classList.toggle('hl', i === k));
    let i = Math.floor(Math.random() * pool.length);
    for (let ms = 70; pool.length > 1 && ms < 400; ms *= 1.14) {
      i = (i + 1 + Math.floor(Math.random() * (pool.length - 1))) % pool.length;
      light(pool[i]);
      await wait(ms);
      if (!alive()) return;
    }
    light(target);
    await wait(650);
  }

  // ---- 拆禮物：飛到中間、晃一晃、包裝紙往四角撕開 ----
  async function unwrap(stage, el, alive) {
    const k = stage.getBoundingClientRect().width / W, a = el.getBoundingClientRect(), b = stage.getBoundingClientRect();
    const size = el.offsetWidth, x = (a.left + a.width / 2 - b.left) / k, y = (a.top + a.height / 2 - b.top) / k;
    const papers = ['0 50% 50% 0', '0 0 50% 50%', '50% 50% 0 0', '50% 0 0 50%'].map(cut => {
      const part = el.cloneNode(true);
      part.className = 'gift';
      part.style.clipPath = `inset(${cut})`;
      return part;
    });
    const shaker = h('div', { class: 'shaker' }, papers);
    const fly = h('div', { class: 'unwrap', vars: { left: x - size / 2 + 'px', top: y - size / 2 + 'px', width: size + 'px', height: size + 'px' } }, shaker);
    stage.append(fly);
    el.style.visibility = 'hidden';
    fly.animate([{ transform: 'none' }, { transform: `translate(${W / 2 - x}px, ${H / 2 - 24 - y}px) scale(${270 / size})` }],
      { duration: 480, easing: 'cubic-bezier(.3,1.25,.5,1)', fill: 'forwards' });
    await wait(500);
    if (!alive()) return fly.remove();
    shaker.animate([0, -5, 5, -6, 6, -4, 0].map(d => ({ transform: `rotate(${d}deg)` })), { duration: 620, easing: 'ease-in-out' });
    await wait(640);
    if (!alive()) return fly.remove();
    papers.forEach((part, i) => part.animate(
      [{ transform: 'none', opacity: 1 }, { transform: `translate(${i % 2 ? 75 : -75}%, ${i > 1 ? 70 : -70}%) rotate(${[-38, 42, 30, -34][i]}deg)`, opacity: 0 }],
      { duration: 520, easing: 'cubic-bezier(.2,.7,.4,1)', fill: 'forwards' }));
    confetti(stage, W / 2, H / 2 - 24, 90);
    await wait(380);
    fly.remove();
  }

  // ---- 彩帶 ----
  function confetti(stage, x, y, count = 160) {
    const k = Math.min(3, stage.getBoundingClientRect().width / W * devicePixelRatio);
    const canvas = h('canvas', { class: 'confetti', width: Math.round(W * k), height: Math.round(H * k) }), ctx = canvas.getContext('2d');
    const colors = ['#f4c95d', '#e63946', '#fff8ec', '#4fae7d', '#a9d3e6'];
    const bits = Array.from({ length: count }, (_, i) => {
      const a = Math.random() * Math.PI * 2, v = 250 + Math.random() * 750;
      return { vx: Math.cos(a) * v, vy: Math.sin(a) * v - 320, w: 6 + Math.random() * 8, h: 8 + Math.random() * 10, spin: (Math.random() - .5) * 14, color: colors[i % colors.length] };
    });
    stage.append(canvas);
    const t0 = performance.now(), life = 2.6;
    (function frame(now) {
      const t = (now - t0) / 1000, slow = (1 - Math.exp(-2.2 * t)) / 2.2; // 空氣阻力
      if (t > life || !canvas.isConnected) return canvas.remove();
      ctx.setTransform(k, 0, 0, k, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.globalAlpha = Math.min(1, (life - t) * 1.6);
      for (const b of bits) {
        ctx.save();
        ctx.translate(x + b.vx * slow, y + b.vy * slow + 260 * t * t);
        ctx.rotate(b.spin * t);
        ctx.scale(1, Math.cos(b.spin * t * 1.7));
        ctx.fillStyle = b.color;
        ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
        ctx.restore();
      }
      requestAnimationFrame(frame);
    })(t0);
  }

  // ---- 開場的燈串和雪 ----
  function sky(el) {
    const colors = ['#f4c95d', '#e63946', '#4fae7d', '#a9d3e6'], SWAG = 320, SAG = 44, bulbs = [];
    let wire = '';
    for (let s = 0; s < 9; s++) {
      wire += `M${s * SWAG} 0q${SWAG / 2} ${SAG * 2} ${SWAG} 0`;
      for (let i = 0; i < 5; i++) {
        const t = (i + .5) / 5, x = (s + t) * SWAG, y = 4 * SAG * t * (1 - t), c = colors[bulbs.length % 4];
        bulbs.push(`<g style="animation-delay:-${(bulbs.length * .7) % 4.8}s" transform="translate(${x} ${y}) rotate(${(t - .5) * 34})"><circle cy="15" r="21" fill="${c}" opacity=".16"/><rect x="-4" y="-2" width="8" height="8" rx="2" fill="#0a1f15"/><path d="M0 5c8 5 9 17 0 22-9-5-8-17 0-22z" fill="${c}"/></g>`);
      }
    }
    el.append(h('span', { svg: `<svg class="lights" viewBox="0 0 2880 90"><path d="${wire}" fill="none" stroke="#0a1f15" stroke-width="4"/>${bulbs.join('')}</svg>` }));
    for (let i = 0; i < 42; i++) {
      const size = 2 + Math.random() * 5;
      el.append(h('i', { vars: { left: Math.random() * 100 + '%', width: size + 'px', height: size + 'px', opacity: (.2 + Math.random() * .5).toFixed(2), '--drift': (Math.random() * 90 - 45).toFixed() + 'px', 'animation-duration': (9 + Math.random() * 11).toFixed(1) + 's', 'animation-delay': (-Math.random() * 20).toFixed(1) + 's' } }));
    }
  }

  // ---- 彈窗：回傳按下的按鈕的 value；按 Esc 或點外面 = null ----
  function dialog({ title, body, buttons = [{ label: '好', value: true }], kind = '' }) {
    return new Promise(resolve => {
      let answer = null;
      const box = h('dialog', { class: 'box ' + kind, 'aria-label': title },
        h('div', { class: 'box-in' },
          title && h('h2', {}, title),
          body && h('div', { class: 'box-body' }, body),
          buttons.length > 0 && h('div', { class: 'box-act' }, buttons.map((b, i) => h('button', {
            class: 'btn ' + (b.look || (i === buttons.length - 1 ? 'red' : 'line')), type: 'button',
            autofocus: i === buttons.length - 1, onclick: () => box.finish(b.value),
          }, b.label)))));
      box.finish = value => { answer = value; box.close(); };
      box.addEventListener('close', () => { box.remove(); resolve(answer); });
      box.addEventListener('click', e => { if (e.target === box) box.close(); });
      document.body.append(box);
      box.showModal();
    });
  }
  const confirm = (title, body, ok = '確定', cancel = '取消') => dialog({ title, body, buttons: [{ label: cancel, value: false }, { label: ok, value: true }] });

  // ---- 底下跳出來的一句話，可以帶一個按鈕（例如「復原」）----
  let toastTimer = null;
  function toast(text, action) {
    document.querySelector('.toast')?.remove();
    clearTimeout(toastTimer);
    const el = h('div', { class: 'toast', role: 'status' }, text,
      action && h('button', { type: 'button', onclick: () => { el.remove(); action.run(); } }, action.label));
    document.body.append(el);
    toastTimer = setTimeout(() => el.remove(), action ? 7000 : 2800);
  }

  return { W, H, wait, css, h, topic, measure, framed, fit, shrink, gift, reel, hop, unwrap, confetti, sky, dialog, confirm, toast };
})();
