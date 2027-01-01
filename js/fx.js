// 佈景和特效：開場的布幕、飄雪、招牌、聚光燈、拆禮物、彩帶。六種風格共用，不一樣的地方登記在 js/themes.js。
// 這裡只負責好看，遊戲的規則和進度都不在這裡。樣式在 css/stage.css 和 css/themes.css。
window.FX = (function () {
  const { h, wait, W, H } = UI;
  const stage = document.getElementById('stage');
  const any = (from, to) => from + Math.random() * (to - from);

  // 元素的中心和大小，換算成活動畫面（1280×720）的座標
  function spot(el) {
    const s = stage.getBoundingClientRect(), r = el.getBoundingClientRect(), k = s.width / W;
    return { x: (r.left + r.width / 2 - s.left) / k, y: (r.top + r.height / 2 - s.top) / k, w: r.width / k };
  }

  // ---- 燈：疊在圖上的光暈 ----
  // spots = 每顆燈在圖上的位置（%）。分成幾組，每組自己一層，閃的時候只改透明度，電腦才不吃力
  let made = 0;
  function lamps(spots, w, tall, r, groups) {
    return Array.from({ length: groups }, (_, g) => {
      const id = 'lamp' + made++;
      const dots = spots.filter((_, i) => i % groups === g).map(([x, y]) => `<circle cx="${x * w / 100}" cy="${y * tall / 100}" r="${r}" fill="url(#${id})"/>`);
      return h('span', { class: 'lamps', vars: { '--i': g }, svg: `<svg viewBox="0 0 ${w} ${tall}"><radialGradient id="${id}"><stop stop-color="#fffdf0"/><stop offset=".27" stop-color="#fff0c2"/><stop offset=".38" stop-color="#ffcb66" stop-opacity=".6"/><stop offset=".68" stop-color="#ff9d2e" stop-opacity=".15"/><stop offset="1" stop-color="#ff9d2e" stop-opacity="0"/></radialGradient>${dots.join('')}</svg>` });
    });
  }

  // ---- 佈景 ----
  const FAIRY = [[2.6, 3.9], [5.2, 9.2], [11.6, 39.1], [21.6, 62.7], [24.2, 50.6], [29.9, 20.5], [32.3, 5], [36.2, 5.1], [37.7, 19], [40.4, 37], [58.9, 36.1], [62.4, 5], [64, 4.4], [67.9, 6.9], [72.4, 37.3], [79.9, 59.8], [93.9, 29], [94.9, 9.7], [97, 3.5]]; // 花圈圖上那些小燈的位置
  const house = document.getElementById('house'), LAST = 'gift-exchange-party:theme';
  let art = [], worn = ''; // art：載過的圖留著，才不會被瀏覽器丟掉又重新解碼；worn：佈景現在是哪一種風格
  const load = name => { const pic = new Image(); art.push(pic); pic.src = Themes.art(name); return pic.decode().catch(() => {}); };
  const scenery = () => Promise.all(['stage', 'curtain', ...(Themes.now.garland ? ['garland'] : [])].map(load));
  let early = null; // 設定要等一下才讀得到，先照上次的風格開始載，打開網頁才不會閃一下別的顏色
  try { Themes.use(localStorage.getItem(LAST)); early = { id: Themes.now.id, ready: scenery() }; } catch { /* 瀏覽器不給存，就等設定 */ }
  function dress(id) {
    Themes.use(id);
    try { localStorage.setItem(LAST, id); } catch { /* 沒關係 */ }
    if (worn === id) return;
    worn = id;
    const ready = early?.id === id ? early.ready : (art = [], scenery()), same = () => worn === id;
    early = null;
    house.classList.remove('ready');
    build();
    // 佈景載好再一起淡入；其他的圖接著先載，輪到的時候才不會慢半拍才出現
    Promise.race([ready, wait(2500)]).then(() => {
      if (!same()) return;
      house.classList.add('ready');
      return Promise.all(['sign', 'gift-1', 'gift-2', 'gift-3', 'gift-4', 'gift-5', 'gift-6', 'rays', 'beam', 'ballotbox', 'best', 'worst'].map(load)).then(() => wait(700)).then(() => { if (same()) rehearse(); });
    });
  }
  function build() {
    const flakes = Array.from({ length: 46 }, () => {
      const near = Math.random() ** 2, size = 3 + near * 12; // 近的大、快、淡，遠的小、慢
      return h('i', { vars: { left: any(-2, 100) + '%', width: size + 'px', height: size + 'px', opacity: (.75 - near * .45).toFixed(2), 'animation-duration': `${any(15, 20) - near * 8}s, ${any(3, 6)}s`, 'animation-delay': `${-any(0, 20)}s, ${-any(0, 6)}s` } });
    });
    const motes = Array.from({ length: 22 }, () => {
      const size = any(2, 5);
      return h('i', { vars: { left: any(18, 82) + '%', top: any(4, 74) + '%', width: size + 'px', height: size + 'px', '--x': any(-70, 70) + 'px', '--y': any(-60, 90) + 'px', 'animation-duration': any(7, 14) + 's', 'animation-delay': -any(0, 14) + 's' } });
    });
    house.replaceChildren(
      h('div', { class: 'set' }, h('div', { class: 'shade' }), h('div', { class: 'drape left' }), h('div', { class: 'drape right' }), h('div', { class: 'shade deep' })),
      h('div', { class: 'dust' }, motes), h('div', { class: 'snow' }, flakes),
      ...(Themes.now.garland ? [h('div', { class: 'garland' }, [0, 1].map(() => h('div', { class: 'bough' }, lamps(FAIRY, 2172, 322, 34, 4))))] : []));
  }
  // 彩排：圖和光影第一次出現時，顯示卡要花零點幾秒準備，畫面會頓一下。趁開場先在看不見的地方各演一次
  async function rehearse() {
    if (!document.querySelector('#scene.s-lobby') || stage.hidden) return;
    const pic = name => h('img', { src: Themes.art(name), alt: '' }), sign = marquee(), box = crate(Themes.art('gift-1'), h('span', { class: 'num' }, 1));
    sign.classList.add('won');
    sign.querySelector('.reel').replaceChildren(h('div', { class: 'reel-strip', vars: { 'font-size': '104px' } }, h('div', { class: 'hit' }, '禮物')), h('div', { class: 'reel-fade' }));
    for (const el of [box.rays, box.halo, box.seam, box.shaft]) el.style.opacity = 1;
    const acts = [
      sign,
      h('div', { class: 'gifts hunt', vars: { '--size': '150px' } }, h('div', { class: 'shelf' }, [0, 1, 2, 3, 4, 5].map(k => { const el = UI.gift(k, 6); el.classList.toggle('hl', k === 2); return el; }))),
      h('div', {}, h('div', { class: 'beam', vars: { transform: 'rotate(.3rad)' } }), h('div', { class: 'pool', vars: { transform: 'translate(600px, 300px)' } }), box.el),
      h('div', { class: 'topics deal' }, h('div', { class: 'topic', vars: { '--delay': '0s', width: '300px' } }, UI.topic({ text: '禮物', tone: 1 }), h('span', { class: 'key' }, 1))),
      h('div', { vars: { width: '1160px', height: '500px' } }, h('div', { class: 'spot slam' }, h('div', { class: 'prize' }, h('div', { class: 'rays' }), h('div', { class: 'halo' }), pic('best')), h('div', { class: 'card' }, h('h2', {}, '禮物'), h('div', { class: 'win' }, h('b', {}, '1 號'))))),
      h('div', {}, h('div', { class: 'red' }, h('div', { class: 'prize' }, h('div', { class: 'halo' }), pic('worst'))), h('div', { class: 'urn', vars: { '--w': '232px' } }, pic('ballotbox'))),
    ];
    const hall = h('div', { class: 'rehearsal', 'aria-hidden': 'true' });
    stage.append(hall);
    canvas.style.opacity = .01;
    confetti({ x: W / 2, y: H / 2, count: 24, angle: 0, cone: 360, power: 300 }, { x: W / 2, y: H / 2, count: 4, angle: 0, cone: 360, power: 300, sparks: true });
    for (const act of acts) { // 一段一段來，每段停幾格
      hall.append(act);
      await wait(120);
      if (!hall.isConnected) return;
    }
    await wait(400);
    if (hall.isConnected) clear();
  }
  // 布幕：closed = 合起來（開場和總結），garland = 花圈放下來（只有開場）
  let first = true;
  function curtain(closed, garland) {
    const cls = document.body.classList, moved = cls.contains('closed') !== closed;
    cls.remove('dark');
    cls.toggle('closed', closed);
    cls.toggle('lit', garland);
    if (first) { // 剛打開網頁，布幕直接在該在的位置
      first = false;
      cls.add('still');
      return requestAnimationFrame(() => requestAnimationFrame(() => cls.remove('still')));
    }
    if (!moved) return;
    cls.add('moving'); // 布幕在動，新的內容晚一點再進場
    wait(1900).then(() => cls.remove('moving'));
  }
  // 換畫面：還在演的特效全部收掉
  function clear() {
    document.querySelectorAll('.rehearsal, .unwrap, .beam, .pool').forEach(el => el.remove());
    shower++;
    canvas.hidden = true;
    canvas.style.opacity = '';
  }

  // ---- 電子寵物機的狀態列：電量、愛心、等級（幾個人）、日期時間 ----
  const bar = document.getElementById('hud');
  let level = 0;
  function hud(n = level) {
    level = n;
    bar.hidden = !Themes.now.hud;
    if (bar.hidden) return;
    const d = new Date(), two = x => String(x).padStart(2, '0'), full = Math.min(4, Math.ceil(n / 3));
    bar.replaceChildren(
      h('span', {}, h('i', { class: 'heart' }), h('i', { class: 'heart' }), h('i', { class: 'heart' }), ` Lv.${two(n)}`),
      h('span', {}, `${d.getMonth() + 1}/${d.getDate()} ${'日一二三四五六'[d.getDay()]} ${two(d.getHours())}:${two(d.getMinutes())} `, h('i', { class: 'cell' }, Array.from({ length: full }, () => h('u')))));
  }
  setInterval(() => { if (!stage.hidden) hud(); }, 10000);

  // ---- 招牌 ----
  const across = Array.from({ length: 28 }, (_, i) => i === 0 ? 5.4 : i === 27 ? 94.7 : 8.99 + (i - 1) * 3.287), down = [26.3, 34.5, 43.5, 52.5, 61.5, 70.4, 79.4, 87.1];
  const BULBS = [ // 繞一圈，上排中間的兩顆被扇形裝飾擋住
    ...across.filter((_, i) => i !== 13 && i !== 14).map(x => [x, 19.5]), ...down.map(y => [97.4, y]),
    ...across.map(x => [x, 92.8]).reverse(), ...down.map(y => [2.5, y]).reverse()];
  const marquee = () => h('div', { class: 'marquee' }, h('div', { class: 'glow' }), h('div', { class: 'reel idle' }, '？'), Themes.now.garland && lamps(BULBS, 2134, 698, 64, 5));

  // 名字排成一長條往上捲，停在 target：燈跟著跑，停下來時全部一起閃
  const ROLL_MS = 3400;
  async function roll(sign, names, target) {
    const box = sign.querySelector('.reel'), last = 34, row = box.clientHeight, n = names.length;
    const longest = Math.max(...names.map(t => [...t].reduce((sum, c) => sum + (c.charCodeAt(0) < 256 ? .6 : 1), 0)));
    const strip = h('div', { class: 'reel-strip', vars: { 'font-size': Math.min(104, box.clientWidth * .86 / longest) + 'px' } },
      Array.from({ length: last + 2 }, (_, i) => h('div', { class: i === last && 'hit', vars: { height: row + 'px' } }, names[(((target + i - last) % n) + n) % n])));
    box.classList.remove('idle');
    box.replaceChildren(strip, h('div', { class: 'reel-fade' }));
    sign.classList.add('rolling');
    strip.animate([ // 多捲一點點再彈回來
      { transform: 'none', easing: 'cubic-bezier(.12,.82,.2,1)' },
      { transform: `translateY(${-(last + .08) * row}px)`, offset: .92, easing: 'ease-in-out' },
      { transform: `translateY(${-last * row}px)` },
    ], { duration: ROLL_MS - 100, fill: 'forwards' });
    await wait(ROLL_MS);
    sign.classList.replace('rolling', 'won');
  }

  // ---- 聚光燈在禮物之間掃，越掃越慢，停在 target ----
  async function hop(grid, els, pool, target, alive) {
    const at = els.map(spot), beam = h('div', { class: 'beam' }), disc = h('div', { class: 'pool' });
    const aim = (k, ms) => {
      const { x, y, w } = at[k], dx = x - W / 2, dy = y + 150; // 燈在畫面正上方
      els.forEach((el, i) => el.classList.toggle('hl', i === k));
      beam.style.transitionDuration = disc.style.transitionDuration = ms + 'ms';
      beam.style.transform = `rotate(${Math.atan2(-dx, dy)}rad) scale(${Math.max(.55, w / 170)}, ${Math.hypot(dx, dy) / 800})`;
      disc.style.transform = `translate(${x}px, ${y}px) scale(${w / 165})`;
    };
    let i = Math.floor(Math.random() * pool.length);
    document.body.classList.add('dark');
    grid.classList.add('hunt');
    aim(pool[i], 0);
    stage.append(beam, disc);
    for (let ms = 80; pool.length > 1 && ms < 420; ms *= 1.15) {
      i = (i + 1 + Math.floor(Math.random() * (pool.length - 1))) % pool.length;
      aim(pool[i], ms * .8);
      await wait(ms);
      if (!alive()) return;
    }
    aim(target, 260);
    await wait(700);
    beam.remove();
    disc.remove();
  }

  // ---- 拆禮物：飛到中間、晃一晃、盒蓋彈開。回傳的時候盒子已經打開，題目可以飛出來了 ----
  const MOUTH = { x: W / 2, y: 300 }, SIZE = 310, TOP = MOUTH.y - SIZE * .96 * .42; // 盒口的位置、拆的時候盒子多大
  function crate(src, number) { // 同一張圖切成蓋子和盒身
    const part = cls => h('img', { class: cls, src, alt: '' });
    const lid = part('lid'), seam = h('div', { class: 'seam' }), shaft = h('div', { class: 'shaft' }), halo = h('div', { class: 'halo' }), rays = h('div', { class: 'rays', vars: { opacity: 0 } });
    const chest = h('div', { class: 'chest' }, part('flip'), part('front'), number), body = h('div', { class: 'crate' }, shaft, chest, seam, lid);
    const el = h('div', { class: 'unwrap', vars: { left: W / 2 - SIZE / 2 + 'px', top: TOP + 'px', width: SIZE + 'px', height: SIZE * .96 + 'px' } }, rays, halo, body);
    return { el, body, lid, chest, seam, shaft, halo, rays };
  }
  async function unwrap(el, alive) {
    const from = spot(el), { el: fly, body, lid, chest, seam, shaft, halo, rays } = crate(el.querySelector('img').src, el.querySelector('.num').cloneNode(true));
    const fps = Themes.now.fps; // 蠟筆和像素是一格一格動的
    const play = (node, frames, duration, easing = 'ease-out', fill = 'forwards') => node.animate(fps ? frames.map(f => ({ easing, ...f })) : frames, { duration, easing: fps ? `steps(${Math.ceil(duration / 1000 * fps)})` : easing, fill });

    document.body.classList.add('dark');
    stage.append(fly);
    el.style.visibility = 'hidden';
    const dx = from.x - W / 2, dy = from.y - (TOP + SIZE * .48), small = from.w / SIZE;
    play(body, [{ transform: `translate(${dx}px, ${dy}px) scale(${small})` }, { transform: 'none' }], 620, 'cubic-bezier(.3,1.18,.4,1)', 'backwards');
    await wait(640);
    if (!alive()) return fly.remove();

    // 越晃越大力，蓋子的縫開始透光
    const shake = [0, -1.5, 1.5, -2.5, 2.5, 0, -4, 4, -5.5, 5.5, 0];
    play(body, shake.map((d, i) => ({ transform: `translateY(${i % 5 ? -Math.abs(d) * 1.6 : 0}px) rotate(${d}deg)` })), 820, 'linear');
    play(seam, [{ opacity: 0, transform: 'scaleX(.3)' }, { opacity: 1, transform: 'none' }], 820, 'ease-in');
    play(halo, [{ opacity: 0, transform: 'scale(.4)' }, { opacity: .45, transform: 'scale(.6)' }], 820, 'ease-in');
    await wait(840);
    if (!alive()) return fly.remove();

    const side = Math.random() < .5 ? -1 : 1;
    play(lid, [
      { transform: 'none', easing: 'cubic-bezier(.1,.7,.4,1)' },
      { transform: `translate(${side * 90}px, -250px) rotate(${side * 32}deg)`, offset: .42, opacity: 1, easing: 'cubic-bezier(.6,0,.9,.5)' },
      { transform: `translate(${side * 330}px, 470px) rotate(${side * 200}deg)`, opacity: 0 },
    ], 1150);
    play(body, [{ transform: 'scale(1.07, .88)' }, { transform: 'scale(.97, 1.05)', offset: .4 }, { transform: 'none' }], 420);
    play(seam, [{ opacity: 1 }, { opacity: 0 }], 250);
    play(shaft, [{ opacity: 0, transform: 'scaleY(.2)' }, { opacity: 1, transform: 'none', offset: .25 }, { opacity: 0, transform: 'scale(1.25, 1.1)' }], 1500);
    play(halo, [{ opacity: 1, transform: 'scale(.5)' }, { opacity: 1, transform: 'scale(1.1)', offset: .16 }, { opacity: 0, transform: 'scale(1.5)' }], 1900);
    play(rays, [{ opacity: 0 }, { opacity: 1, offset: .15 }, { opacity: 0 }], 2600);
    confetti({ ...MOUTH, count: 110, angle: -90, cone: 130, power: 1150 }, { ...MOUTH, count: 36, angle: -90, cone: 360, power: 620, sparks: true });
    await wait(330);
    if (!alive()) return fly.remove();
    fly.style.zIndex = 0; // 退到題目後面，盒身往下沉
    play(chest, [{ transform: 'none', opacity: 1 }, { transform: 'translateY(300px) scale(.9)', opacity: 0 }], 620, 'cubic-bezier(.5,0,.9,.6)');
    wait(2300).then(() => fly.remove());
  }
  // 題目從盒口一張一張飛出來：先量好每一張最後的位置
  function deal(row) {
    [...row.children].map(el => [el, spot(el)]).forEach(([el, p]) => {
      el.style.setProperty('--dx', MOUTH.x - p.x + 'px');
      el.style.setProperty('--dy', MOUTH.y - p.y + 'px');
    });
    row.classList.add('deal');
  }

  // ---- 彩帶：每種風格撒的東西不一樣（foil 箔片和緞帶、doodle 塗鴉、geo 幾何、cut 剪紙、shard 碎玻璃、pixel 方塊），再加一些火花 ----
  // 每一噴：{ x, y 從哪裡, count 幾片, angle 往哪（-90 是往上）, cone 張多開, power 多大力, wide 出口多寬, over 分幾秒撒完 }
  const canvas = h('canvas', { class: 'confetti', hidden: true }), ctx = canvas.getContext('2d'); // 從頭到尾用同一張，才不用每次重新準備
  document.body.append(canvas);
  let shower = 0; // 現在是第幾把彩帶，號碼不對的就停下來
  function confetti(...bursts) {
    const { bits: look, colors, spark, light, fps } = Themes.now, grid = look === 'pixel' ? 7 : 0;
    const s = stage.getBoundingClientRect(), zoom = s.width / W, dpr = Math.min(devicePixelRatio, 2400 / innerWidth), mine = ++shower; // 螢幕很大的時候畫粗一點，省力
    const wide = Math.round(innerWidth * dpr), tall = Math.round(innerHeight * dpr);
    if (canvas.width !== wide || canvas.height !== tall) Object.assign(canvas, { width: wide, height: tall });
    canvas.hidden = false;
    const bits = bursts.flatMap(b => Array.from({ length: b.count }, (_, i) => {
      const a = (b.angle + any(-.5, .5) * b.cone) * Math.PI / 180, v = b.power * any(.25, 1);
      return {
        x: b.x + any(-.5, .5) * (b.wide || 20), y: b.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, born: any(0, b.over || .05),
        kind: b.sparks ? 'spark' : look === 'foil' && Math.random() < .1 ? 'curl' : look, form: i % 3, w: any(6, 12), tall: any(9, 19), turn: any(0, 7), spin: any(-4, 4), flip: any(0, 7), speed: any(5, 13),
        life: b.sparks ? any(.5, 1.3) : any(2.6, 3.8), foil: colors[i % colors.length],
      };
    }));
    const star = (r, inner = .45, n = 5) => { ctx.beginPath(); for (let j = 0; j < n * 2; j++) { const q = j % 2 ? r * inner : r, a = j * Math.PI / n - Math.PI / 2; ctx.lineTo(Math.cos(a) * q, Math.sin(a) * q); } ctx.closePath(); };
    const heart = r => { ctx.beginPath(); ctx.moveTo(0, r); ctx.bezierCurveTo(-r * 1.7, -r * .3, -r * .7, -r * 1.3, 0, -r * .4); ctx.bezierCurveTo(r * .7, -r * 1.3, r * 1.7, -r * .3, 0, r); };
    const dot = r => { ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); };
    const shapes = {
      doodle(b) { // 蠟筆畫的星星、愛心、圈圈
        ctx.strokeStyle = b.foil[0];
        ctx.lineWidth = 3.6;
        ctx.lineJoin = ctx.lineCap = 'round';
        [star, heart, dot][b.form](b.w * 1.1);
        ctx.stroke();
      },
      geo(b) { // 圓、半圓、方塊
        ctx.fillStyle = b.foil[0];
        ctx.beginPath();
        if (b.form === 2) ctx.rect(-b.w * .7, -b.w * .7, b.w * 1.4, b.w * 1.4); else ctx.arc(0, 0, b.w * .95, 0, b.form ? Math.PI : 7);
        ctx.fill();
      },
      cut(b, t) { // 有白邊的剪紙，翻面時變窄
        ctx.scale(.35 + .65 * Math.abs(Math.cos(b.flip + b.speed * .4 * t)), 1);
        [star, heart, dot][b.form](b.w);
        ctx.lineJoin = 'round';
        ctx.lineWidth = 5;
        ctx.strokeStyle = '#fffdf8';
        ctx.stroke();
        ctx.fillStyle = b.foil[0];
        ctx.fill();
      },
      shard(b, t) { // 碎玻璃，轉到某個角度會反光
        const c = Math.cos(b.flip + b.speed * t);
        ctx.scale(1, c);
        ctx.beginPath();
        ctx.moveTo(-b.w, b.tall * .5); ctx.lineTo(b.w * .2, -b.tall * .8); ctx.lineTo(b.w, b.tall * .3);
        ctx.closePath();
        ctx.fillStyle = c > .88 ? '#ffffff' : b.foil[0];
        ctx.fill();
        ctx.strokeStyle = 'rgba(8,8,24,.75)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      },
      pixel(b) { ctx.fillStyle = b.foil[0]; const r = grid * (b.form ? 1 : 2); ctx.fillRect(0, 0, r, r); },
      foil(b, t) {
        const c = Math.cos(b.flip + b.speed * t);
        ctx.fillStyle = b.foil[c > .82 ? 2 : c > 0 ? 1 : 0];
        ctx.scale(1, c);
        ctx.fillRect(-b.w / 2, -b.tall / 2, b.w, b.tall);
      },
      curl(b, t) {
        ctx.strokeStyle = b.foil[1];
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        for (let j = -12; j <= 12; j++) ctx.lineTo(Math.sin(j * .75 + b.flip + t * 4) * 7, j * 3.4);
        ctx.stroke();
      },
      spark(b, t) {
        ctx.fillStyle = spark;
        if (grid) return ctx.fillRect(0, 0, grid, grid);
        if (light) ctx.globalCompositeOperation = 'lighter'; // 亮的底加上去看不見，只有暗的佈景用
        star(Math.max(0, b.w * .9 * (1 - t / b.life) * (.7 + .3 * Math.sin(t * 30 + b.flip))), .2, 4);
        ctx.fill();
      },
    };
    const t0 = performance.now(), end = Math.max(...bits.map(b => b.born + b.life));
    (function frame(now) {
      const real = (now - t0) / 1000, clock = fps ? Math.floor(real * fps) / fps : real;
      if (mine !== shower) return;
      if (clock > end) { canvas.hidden = true; return; }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const b of bits) {
        const t = clock - b.born;
        if (t < 0 || t > b.life) continue;
        const slow = (1 - Math.exp(-2.6 * t)) / 2.6, fall = b.kind === 'spark' ? 60 : 330; // 空氣阻力：衝出去很快就慢下來，然後飄著掉
        ctx.save();
        ctx.setTransform(dpr * zoom, 0, 0, dpr * zoom, dpr * s.left, dpr * s.top);
        const x = b.x + b.vx * slow + Math.sin(t * 2.4 + b.flip) * 16 * Math.min(1, t), y = b.y + b.vy * slow + fall * (t - slow);
        if (grid) ctx.translate(Math.round(x / grid) * grid, Math.round(y / grid) * grid); // 對齊格子，不旋轉也不淡出
        else {
          ctx.globalAlpha = Math.min(1, (b.life - t) * 1.8);
          ctx.translate(x, y);
          ctx.rotate(b.turn + b.spin * t);
        }
        shapes[b.kind](b, t);
        ctx.restore();
      }
      requestAnimationFrame(frame);
    })(t0);
  }
  // 慶祝：兩邊各一管往中間噴，再從上面慢慢撒
  const cheer = () => confetti(
    { x: 30, y: H, count: 90, angle: -58, cone: 30, power: 2500 }, { x: W - 30, y: H, count: 90, angle: -122, cone: 30, power: 2500 },
    { x: W / 2, y: -30, wide: W * 1.1, count: 80, angle: 90, cone: 40, power: 120, over: 2.4 });

  return { dress, hud, curtain, clear, marquee, roll, hop, unwrap, deal, cheer };
})();
