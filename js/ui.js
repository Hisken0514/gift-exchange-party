// 共用的畫面元件（佈景和特效在 js/fx.js）。文字一律用 textContent 放進去，不組 HTML 字串，名字裡有什麼符號都不會壞。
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

  // ---- 題目：圖片，或印在字卡上的字 ----
  const topic = (t, alt = '') => t.image ? h('img', { src: Store.url(t.image), alt, draggable: 'false' }) : words(t);
  function words(t) {
    const el = h('div', { class: 'words' + (/[!-~]{17}/.test(t.text) ? ' chop' : ''), data: { tone: t.tone } }, h('span', {}, t.text)); // chop：很長的英文或網址，可以從中間斷行
    sizer.observe(el);
    return el;
  }
  // 字放到最大、剛好填滿字卡。字卡多大要等排好版才知道，ResizeObserver 會在畫出來之前通知
  const sizer = new ResizeObserver(list => list.forEach(e => fill(e.target)));
  function fill(el) {
    const span = el.firstChild, w = el.clientWidth, tall = el.clientHeight, low = Math.min(w, tall);
    if (!w || !tall) return;
    const plain = low < 100, inset = low * .035, edge = Math.min(28, low * .12), pad = plain ? low * .09 : inset + edge * .72; // 太小的不放金邊，字才夠大
    el.classList.toggle('plain', plain);
    el.style.setProperty('--in', inset + 'px');
    el.style.setProperty('--edge', edge + 'px');
    const fits = px => { span.style.fontSize = px + 'px'; return span.scrollWidth <= w - pad * 2 + 1 && span.offsetHeight <= tall - pad * 2 + 1; };
    el.classList.remove('cut');
    span.style.width = w - pad * 2 + 'px';
    let size = 11, top = Math.max(size, Math.round(Math.min(w / 5.5, tall / 2.8)));
    while (size < top) { const mid = Math.ceil((size + top) / 2); if (fits(mid)) size = mid; else top = mid - 1; }
    if (fits(size)) return;
    el.classList.add('cut'); // 縮到最小還是放不下，後面的字用 … 帶過
    span.style.webkitLineClamp = Math.max(1, Math.floor((tall - pad * 2 + 1) / parseFloat(getComputedStyle(span).lineHeight)));
  }
  document.fonts?.addEventListener('loadingdone', () => document.querySelectorAll('.words').forEach(fill)); // 換了字型，字寬會變

  // 大的題目：圖片照原本的比例，不裁切也不留黑邊；字卡是橫的。圖片要先量好（measure）再排（framed），畫面才不會跳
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

  // n 個方塊塞進 w×h，算出能放多大、排幾欄。ratio = 寬 ÷ 高，rowGap = 上下的間距（沒給就跟左右一樣）
  function fit(n, w, h, { ratio = 1, gap = 20, rowGap = gap, max = 200 } = {}) {
    let best = { cols: 1, size: 0 };
    for (let cols = 1; cols <= n; cols++) {
      const rows = Math.ceil(n / cols);
      const size = Math.floor(Math.min(max, (w - gap * (cols - 1)) / cols, (h - rowGap * (rows - 1)) / rows * ratio));
      if (size > best.size) best = { cols, size };
    }
    return best;
  }
  // 字太多就縮小，直到放得下，回傳最後多大；縮到最小還是放不下，就讓它可以捲，回傳 0
  function shrink(el, from, to) {
    el.style.overflowY = '';
    for (let px = from; px >= to; px--) {
      el.style.fontSize = px + 'px';
      if (el.scrollHeight <= el.clientHeight + 1) return px;
    }
    el.style.overflowY = 'auto';
    return 0;
  }

  // ---- 禮物盒：六種包裝輪流用，上下左右不會撞在一起 ----
  function gift(k, cols = 4, tag = 'div', props = {}) {
    const wrap = (k % cols + Math.floor(k / cols) * 3) % 6 + 1;
    return h(tag, { class: 'gift', ...props }, h('img', { src: Themes.art('gift-' + wrap), alt: '', draggable: 'false' }), h('span', { class: 'num' }, k + 1));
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

  return { W, H, wait, css, h, topic, measure, framed, fit, shrink, gift, dialog, confirm, toast };
})();
