// 活動畫面：依進度換中間的內容，底下的按鈕帶著主持人一步一步走完。
// 每做一件事就是「算出下一個狀態 → 存起來 → 重畫」；存下來的舊狀態就是「上一步」。
(async function () {
  const $ = id => document.getElementById(id);
  const { h, wait, toast, confirm, dialog } = UI;
  const AWARD = {
    best: { name: '最好的禮物', ask: '哪一份最好？', tone: 'gold' },
    worst: { name: '最爛的禮物', ask: '哪一份最爛？', tone: 'red' },
  };
  const SEAL = '<svg viewBox="0 0 100 100" aria-hidden="true"><filter id="ink"><feTurbulence baseFrequency=".07" numOctaves="3" seed="4"/><feDisplacementMap in="SourceGraphic" scale="6"/></filter><g filter="url(#ink)"><circle cx="50" cy="50" r="42"/><path d="M44 24v52M46 46l22 14"/></g></svg>'; // 選票上的圈選章，邊緣毛毛的像印泥
  const TRIM = '<svg viewBox="0 0 300 15" aria-hidden="true"><path d="M0 7.5h128M172 7.5h128" stroke="currentColor" stroke-width="1.2"/><path d="M150 0l7.5 7.5L150 15l-7.5-7.5z" fill="currentColor"/><path d="M134 7.5l3.5-3.5 3.5 3.5-3.5 3.5zM159 7.5l3.5-3.5 3.5 3.5-3.5 3.5z" fill="currentColor"/></svg>'; // 標題下面的裝飾線
  const HEADLINES = '誰先抽？下一位是輪到抽禮物打開了號禮物這份是準備的全部交換完成！看大家抽到什麼繼續輪流來投票開票中結束開始哪一份最好最爛？這樣投可以嗎平手再投一次同票並列各請舉手今天的結果選票小處罰公布接著重0123456789';
  const stage = $('stage');

  await Store.start();
  const S = () => Store.settings;
  let { game, past } = Store.loadGame(); // game = 現在的狀態（null = 還沒開始），past = 之前的每一步
  let turn = 0;      // 每重畫一次 +1，舊的動畫發現號碼不對就自己停下來
  let scene = '';    // 現在是哪個畫面
  let busy = false;  // 動畫中，先不收指令
  let main = null, alt = null, choose = null; // 主要按鈕、次要按鈕、選題目（數字鍵）現在各做什麼
  let refit = null;  // 字型載好以後字寬會變，要重算大小的東西放這裡

  // ---------- 狀態 ----------
  function go(next, how = 'step') {
    if (!next) return;
    past = [...past, game].slice(-300);
    game = next;
    Store.saveGame(game, past);
    render(how);
  }
  function undo() {
    if (busy || !past.length) return;
    const before = game;
    game = past.pop();
    Store.saveGame(game, past);
    render();
    const back = before.vote && game?.vote && before.vote.voted.filter(i => !game.vote.voted.includes(i));
    if (back?.length === 1 && before.status === 'voting') toast(`收回${nameOf(back[0])}的票了，請重新投`);
  }
  async function restart(title, ok) {
    if (!await confirm(title, '這一局的紀錄會清掉，回到開場畫面。', ok)) return;
    game = null; past = [];
    Store.saveGame(game, past);
    render();
  }

  // 這一局第 i 個人現在的名字和題目（中途改了設定會馬上反映；人被刪掉就用開局時的名字）
  const info = i => {
    const p = game.players[i], now = S().people.find(x => x.id === p.id);
    const topics = (now?.topics || []).filter(t => t.image ? Store.url(t.image) : t.text.trim());
    return { name: now?.name.trim() || p.name, topics: topics.map((t, k) => ({ ...t, tone: (i + k) % 5 })) }; // tone = 色紙的顏色
  };
  const nameOf = i => info(i).name;
  const pickOf = box => game.picks.find(p => p.box === box);
  // 某一份禮物要給大家看的題目：選過就那一個，沒選就全部
  const topicsOf = box => {
    const all = info(game.boxes[box]).topics, chosen = all.find(t => t.id === pickOf(box)?.topic);
    return chosen ? [chosen] : all;
  };
  // 只放得下一個的時候：沒選過就用第一張圖，文字不放，免得看起來像是照那一題準備的
  const faceOf = box => { const all = topicsOf(box); return all.length === 1 ? all[0] : all.find(t => t.image); };

  // ---------- 畫面骨架 ----------
  function render(how = '') {
    const mine = ++turn, alive = () => mine === turn;
    FX.clear();
    FX.curtain(!game || game.status === 'end', !game); // 開場和總結的時候布幕是合起來的
    choose = refit = null;
    controls(null);
    document.title = S().title.trim() || '禮物交換';
    $('brand').replaceChildren(...(game ? title() : []));
    FX.hud(game ? game.players.length : S().people.filter(p => p.here && p.name.trim()).length);
    $('menuBtn').textContent = game ? '選單' : '設定';
    $('progress').textContent = game?.status === 'playing' ? `第 ${Math.min(game.players.length, game.picks.length + (game.phase === 'reveal' ? 0 : 1))} / ${game.players.length} 份` : '';
    if (!game) return lobby();
    if (game.status === 'playing') return { draw: first, drawn: pick, reveal }[game.phase](how, alive);
    if (game.status === 'voting') return GAME.byHands(game) ? hands() : booth(how);
    if (game.status === 'results') return results(how, alive);
    return summary(how);
  }
  function show(name, ...kids) {
    const el = $('scene'), fresh = scene !== name;
    document.querySelectorAll('.leave').forEach(x => x.remove());
    if (fresh && scene) { // 舊的內容搬到旁邊，退場完再丟掉
      const old = h('div', { class: `scene s-${scene} leave`, inert: true, 'aria-hidden': 'true' }, [...el.childNodes]);
      el.after(old);
      wait(320).then(() => old.remove());
    }
    el.className = `scene s-${name}${fresh ? ' enter' : ''}`;
    el.replaceChildren(...kids.flat().filter(Boolean));
    scene = name;
  }
  // 底下的按鈕。null = 動畫中，全部收起來；{ main, alt, hint }：main 和 alt 是 { label, run, off }
  function controls(c) {
    busy = !c;
    main = c?.main || null;
    alt = c?.alt || null;
    for (const [btn, a] of [[$('goBtn'), main], [$('altBtn'), alt]]) {
      btn.hidden = !a;
      if (a) { btn.textContent = a.label; btn.disabled = !!a.off; }
    }
    $('backBtn').hidden = !c || !past.length;
    $('goHint').textContent = c?.hint || '';
  }
  function title() {
    const t = S().title.trim() || '禮物交換', gold = S().highlight.trim(), i = gold ? t.indexOf(gold) : -1;
    return i < 0 ? [t] : [t.slice(0, i), h('em', {}, gold), t.slice(i + gold.length)];
  }
  // 人越多格子越小。steps：[最多幾人, 欄數, 列高, 間距, 字級]
  function dense(n, ...steps) {
    const [, cols, row, gap, font] = steps.find(s => n <= s[0]) || steps.at(-1);
    return { '--cols': cols, '--row': row + 'px', '--gap': gap + 'px', '--font': font + 'px' };
  }

  // ---------- 開場：規則、點名 ----------
  function lobby() {
    const people = S().people.filter(p => p.name.trim()), here = () => people.filter(p => p.here);
    const text = S().title.trim() || '禮物交換', size = text.length <= 5 ? 108 : text.length <= 10 ? 90 : text.length <= 18 ? 66 : 48;
    const count = h('b'), hero = h('h1', { class: 'hero', vars: { '--hero': size + 'px' } }, title());
    const update = () => {
      const n = here().length;
      count.textContent = n;
      FX.hud(n);
      controls({
        main: { label: '開始抽禮物', off: n < 2, run: () => go(GAME.start(here().map(p => ({ id: p.id, name: p.name.trim() })), S().play)) },
        hint: n < 2 ? '至少要兩個人才能開始' : '按空白鍵也可以',
      });
    };
    const rules = (S().rules.length + S().penalties.length > 0) && h('div', { class: 'rules' },
      S().rules.length > 0 && [h('h2', {}, '活動規則'), h('ol', {}, S().rules.map(t => h('li', {}, t)))],
      S().penalties.length > 0 && h('div', { class: 'pens' }, h('b', {}, '小處罰'), S().penalties.map(t => h('span', {}, t))));
    show('lobby',
      h('div', { class: 'lob' },
        hero, h('div', { class: 'trim', svg: TRIM }),
        S().host.trim() && h('p', { class: 'host' }, '主持人 ', h('b', {}, S().host.trim())),
        rules),
      h('div', { class: 'card guest' },
        h('header', {},
          h('div', {}, h('h2', {}, '今天誰有來？'), h('p', {}, people.length ? '點名字切換' : '')),
          h('p', { class: 'n' }, count, ' 人')),
        people.length
          ? h('div', { class: 'who', vars: dense(people.length, [12, 2, 50, 10, 19], [21, 3, 44, 8, 17], [30, 3, 30, 6, 15], [40, 4, 30, 6, 14]) },
            people.map(p => h('button', {
              type: 'button', title: p.name, 'aria-pressed': String(p.here),
              onclick: e => { p.here = !p.here; e.currentTarget.setAttribute('aria-pressed', p.here); Store.save(); update(); },
            }, p.name)))
          : h('p', { class: 'empty' }, '還沒有人物，先到右上角的「設定」把名字加進來。')));
    if (rules) (refit = () => {
      for (const k of [1, .8, .68, .58]) { // 規則很多的時候標題讓一點，規則的字才不會太小
        hero.style.setProperty('--hero', Math.round(size * k) + 'px');
        if (UI.shrink(rules, 21, 12) >= 16) break;
      }
    })();
    update();
    // 待會要用粗明體寫的字先載好，不然第一次出現時會先閃一下別的字型
    document.fonts?.load('900 20px ' + Themes.now.title, HEADLINES + people.map(p => p.name + p.topics.map(t => t.text || '').join('')).join('')).catch(() => {});
  }

  // ---------- 抽第一個人 ----------
  function drawing(title, sign) {
    const names = h('div', { class: 'pills' }, GAME.waiting(game).map(i => h('span', {}, nameOf(i))));
    show('draw', h('h1', {}, title), sign, names);
    (refit = () => UI.shrink(names, 18, 11))();
  }
  function first() {
    drawing('誰先抽？', FX.marquee());
    controls({ main: { label: '抽人', run: () => go(GAME.drawPerson(game)) } });
  }

  // ---------- 輪到某人抽禮物 ----------
  const rack = () => UI.fit(game.players.length, 1100, 388, { ratio: 1 / .96, rowGap: 31, max: 236 }); // 層架上的盒子多大、一層幾個
  const giftOf = box => UI.gift(box, rack().cols); // 同一份禮物在每個畫面都是同一種包裝
  function gifts(picks, onPick) {
    const { cols, size } = rack();
    const els = game.players.map((_, k) => {
      const taken = picks.find(p => p.box === k);
      if (!taken) return onPick ? UI.gift(k, cols, 'button', { type: 'button', 'aria-label': `打開 ${k + 1} 號禮物`, onclick: e => onPick(k, e.currentTarget) }) : giftOf(k);
      const name = nameOf(taken.picker); // 拆掉的位子放一張座位卡，寫是誰拿走的
      return h('div', { class: 'gift opened' }, h('div', { class: 'place' }, h('b', {}, k + 1), h('span', { vars: { '--len': Math.max(4, [...name].length) } }, name)));
    });
    const rows = Array.from({ length: Math.ceil(els.length / cols) }, (_, r) => h('div', { class: 'shelf' }, els.slice(r * cols, (r + 1) * cols)));
    return { els, grid: h('div', { class: 'gifts', vars: { '--size': size + 'px' } }, rows) };
  }
  async function pick(how, alive) {
    const left = GAME.waiting(game), who = nameOf(game.current), last = game.picks.at(-1);
    if (how && !game.chained && left.length > 1) {
      const sign = FX.marquee();
      drawing(last ? '下一位是誰？' : '誰先抽？', sign);
      await FX.roll(sign, left.map(nameOf), left.indexOf(game.current));
      if (!alive()) return;
      await wait(1300);
      if (!alive()) return;
    }
    const why = game.chained ? `上一份是${who}準備的，所以換${who}抽` : left.length === 1 ? `只剩${who}還沒抽` : '隨機抽中';
    show('pick',
      h('h1', {}, '輪到 ', h('em', {}, who), ' 抽禮物'), h('p', { class: 'sub' }, why),
      gifts(game.picks, (k, el) => {
        const no = GAME.blocked(game, k);
        if (!no) return go(GAME.open(game, k), 'clicked');
        el.classList.remove('no'); void el.offsetWidth; el.classList.add('no');
        toast(no === 'self' ? `${k + 1} 號是自己準備的，換一個吧` : `選 ${k + 1} 號的話，最後一個人只剩自己的禮物，換一個吧`);
      }).grid);
    controls({ main: { label: '抽禮物', run: () => go(GAME.openRandom(game), 'random') }, hint: '也可以直接點一個禮物盒' });
  }

  // ---------- 揭曉：拆禮物 → 題目 → 是誰準備的 → 問是照哪一題 ----------
  async function reveal(how, alive) {
    const last = game.picks.at(-1), who = nameOf(last.picker), owner = info(game.boxes[last.box]);
    const opening = how === 'random' || how === 'clicked', measured = UI.measure(owner.topics);
    if (opening) {
      const before = game.picks.slice(0, -1), { els, grid } = gifts(before);
      show('pick', h('h1', {}, '輪到 ', h('em', {}, who), ' 抽禮物'), h('p', { class: 'sub' }, how === 'random' ? '抽禮物中…' : `選了 ${last.box + 1} 號`), grid);
      if (how === 'random') await FX.hop(grid, els, GAME.closed({ ...game, picks: before }), last.box, alive);
      if (!alive()) return;
      grid.classList.add('dim');
      await FX.unwrap(els[last.box], alive);
      if (!alive()) return;
    }
    await measured;
    if (!alive()) return;
    const n = owner.topics.length, asking = game.play.askTopic && n > 1 && last.topic == null;
    const chosen = owner.topics.findIndex(t => t.id === last.topic); // 第幾題，-1 = 沒有選
    const size = chosen >= 0 || n === 1 ? [560, 286] : n === 2 ? [460, 262] : [340, 252];
    const beat = i => ({ '--delay': (opening ? .1 + i * .5 : 0) + 's' }); // 一張一張發出來
    const card = (t, i) => h(asking ? 'button' : 'div', {
      class: 'topic' + (chosen === i ? ' chosen' + (how === 'chosen' ? ' zoom' : '') : ''), type: asking && 'button',
      vars: { ...beat(i), '--tilt': [-2, 1, 2][i] + 'deg' }, onclick: asking && (() => choose(i)),
    }, UI.framed(t, ...size, `題目 ${i + 1}`), asking && h('span', { class: 'key' }, i + 1));
    const cards = chosen >= 0 ? [card(owner.topics[chosen], chosen)] : n ? owner.topics.map(card) : [h('div', { class: 'gift-wrap', vars: beat(0) }, giftOf(last.box))];
    const next = game.next && nameOf(game.next.current);
    const line = asking ? [h('b', {}, owner.name), '，你是照哪一題準備的？']
      : !game.next ? '這是最後一份，全部抽完了！'
      : game.next.chained ? ['下一位換 ', h('b', {}, next), ' 抽']
      : GAME.waiting(game).length === 1 ? ['最後一位是 ', h('b', {}, next)]
      : game.play.order === 'random' ? '接下來隨機抽下一位'
      : `${owner.name}已經抽過了，接下來隨機抽一位`;
    const late = opening ? ' late' : '', slots = Math.max(1, n);
    show('reveal',
      h('h1', {}, h('em', {}, who), ` 打開了 ${last.box + 1} 號禮物`),
      h('div', { class: 'topics' }, cards),
      h('p', { class: 'owner' + late, vars: beat(slots + .5) }, '這份是', h('b', {}, owner.name), '準備的'),
      h('p', { class: 'ask' + late, vars: beat(slots + 1.7) }, line));
    if (opening) {
      FX.deal(document.querySelector('#scene .topics'));
      await wait(100 + (slots + 1.7) * 500 + 350);
      if (!alive()) return;
      document.body.classList.remove('dark');
    }
    if (asking) {
      choose = i => { if (!busy && i < n) go(GAME.chooseTopic(game, i < 0 ? '' : owner.topics[i].id), 'chosen'); };
      controls({ alt: { label: '跳過，不選', run: () => choose(-1) }, hint: `點那一題，或按 ${n > 2 ? '1、2、3' : '1、2'}` });
    } else controls({ main: { label: game.next ? '繼續' : '看大家抽到什麼', run: () => go(GAME.goOn(game)) } });
  }

  // ---------- 抽完、總結 ----------
  function summary(how) {
    const n = game.players.length, ended = game.status === 'end';
    const wins = Object.entries(game.vote?.results || {}).filter(([, r]) => r.winners.length);
    const awards = ended && wins.length > 0;
    const size = awards
      ? dense(n, [10, 2, 54, 9, 17], [18, 3, 44, 8, 16], [27, 3, 30, 5, 14], [40, 4, 27, 4, 13])
      : dense(n, [10, 2, 74, 11, 20], [18, 3, 62, 10, 18], [27, 3, 43, 7, 16], [40, 4, 39, 6, 14]);
    const small = (t, room = true) => t && (t.image || room) && UI.topic(t), roomy = parseInt(size['--row']) > 40; // 太矮的列放不下字
    show('summary',
      h('h1', {}, ended ? '今天的結果' : '全部交換完成！'),
      awards && h('div', { class: 'awards' }, wins.map(([key, r]) => h('div', { class: 'award ' + AWARD[key].tone },
        h('img', { class: 'icon', src: Themes.art(key), alt: '' }),
        r.winners.length === 1 && small(faceOf(r.winners[0])),
        h('div', { class: 'for' }, h('span', {}, AWARD[key].name),
          h('strong', {}, r.winners.length < 3 ? r.winners.map(b => `${b + 1} 號 ${nameOf(game.boxes[b])}`).join('、') : r.winners.map(b => b + 1).join('、') + ' 號'),
          h('small', {}, r.winners.length > 1 ? `${r.winners.length} 份並列，各 ${GAME.score(r.votes, r.winners[0])} 票` : `${nameOf(pickOf(r.winners[0]).picker)}拿到，${GAME.score(r.votes, r.winners[0])} 票`))))),
      h('div', { class: 'pairs', vars: size }, [...game.picks].sort((a, b) => a.box - b.box).map(p => {
        const won = awards && wins.find(([, r]) => r.winners.includes(p.box));
        return h('div', { class: 'pair ' + (won ? won[0] : '') }, h('b', {}, p.box + 1),
          h('p', {}, h('b', {}, nameOf(p.picker)), '拿到', h('b', {}, nameOf(game.boxes[p.box])), n > 27 ? '的' : '準備的'),
          small(faceOf(p.box), roomy));
      })));
    if (how === 'step' && !ended) FX.cheer();
    const voting = !ended && game.play.votes.length > 0;
    controls({
      main: voting ? { label: '開始投票', run: () => go(GAME.startVote(game)) } : { label: '結束這一局', run: () => restart('結束這一局？', '結束') },
      alt: voting && { label: '不投票', run: () => go({ ...game, status: 'end' }) },
    });
  }

  // ---------- 投票（輪流到電腦前）----------
  // n 份禮物排進 w×h：一般是有題目的卡片；超過 18 份改成一列一列的精簡版，名字才看得到
  function grid(n, w, h, gap, { ratio, max }) {
    if (n <= 18) {
      const { size } = UI.fit(n, w, h, { gap, ratio, max });
      return { kind: '', size, vars: { '--size': size + 'px', '--high': Math.floor(size / ratio) + 'px' } };
    }
    const cols = n > 24 ? 5 : 4, rows = Math.ceil(n / cols), tight = 8;
    return { kind: 'slim', size: 0, vars: { '--size': Math.floor((w - gap * (cols - 1)) / cols) + 'px', '--high': Math.min(60, Math.floor((h - tight * (rows - 1)) / rows)) + 'px', gap: `${tight}px ${gap}px` } };
  }
  const skipVote = () => ({ label: '不投了', run: () => go({ ...game, status: 'end' }) });
  function booth(how) {
    const v = game.vote, n = game.players.length, left = game.players.map((_, i) => i).filter(i => !v.voted.includes(i));
    const urn = h('div', { class: 'urn' + (how === 'cast' ? ' drop' : ''), vars: { '--w': (n <= 15 ? 232 : n <= 18 ? 176 : n <= 24 ? 130 : 124) + 'px' } },
      h('div', { class: 'hole' }, h('div', { class: 'slip' })), h('img', { src: Themes.art('ballotbox'), alt: '' }));
    show('booth',
      h('h1', {}, v.round ? `${AWARD[GAME.award(game)].name}平手，再投一次` : '輪流來投票'),
      h('p', { class: 'sub' }, v.round ? `這次只能投 ${v.only.map(b => `${b + 1} 號`).join('、')}，每個人都可以再投一票` : '點自己的名字投票。投票的時候，其他人先別看螢幕！'),
      urn,
      h('div', { class: 'who', vars: dense(n, [8, 4, 76, 14, 24], [15, 5, 66, 12, 21], [24, 6, 58, 10, 18], [40, 8, 50, 9, 16]) },
        game.players.map((_, i) => h('button', { type: 'button', disabled: v.voted.includes(i), onclick: () => ballot(i) }, nameOf(i) + (v.voted.includes(i) ? ' 投好了' : '')))));
    controls({
      main: { label: '開票', off: !v.voted.length, run: async () => {
        if (left.length && !await confirm(`還有 ${left.length} 個人沒投`, left.map(nameOf).join('、'), '直接開票', '再等等')) return;
        go(GAME.count(game));
      } },
      alt: !v.voted.length && !v.round && skipVote(),
      hint: left.length ? `${v.voted.length} / ${n} 人投好了` : '全部的人都投好了',
    });
  }

  function option(box, props, ...extra) {
    const all = topicsOf(box), pics = all.filter(t => t.image);
    return h(props.onclick ? 'button' : 'div', { ...props, class: 'opt ' + (props.class || ''), type: props.onclick && 'button' },
      h('div', { class: 'pic' }, all.length ? [pics.length > 0 && h('div', { class: 'imgs' }, pics.map(t => UI.topic(t))), all.filter(t => t.text).map(t => UI.topic(t))] : giftOf(box)),
      h('div', { class: 'txt' }, h('b', {}, box + 1), h('p', {}, nameOf(game.boxes[box]), by(), h('small', {}, `${nameOf(pickOf(box).picker)}拿到`))),
      extra);
  }
  const seal = () => h('span', { class: 'seal', svg: SEAL });
  const by = () => h('span', { class: 'by' }, '準備的'); // 名字很長要換行時，這三個字不拆開
  async function ballot(who) {
    const keys = GAME.asking(game), boxes = GAME.options(game), choices = {}, paper = h('div');
    const close = value => paper.closest('dialog').finish(value);
    const layout = grid(boxes.length, 1040, 424, 14, { ratio: boxes.length > 10 ? 1.3 : 1, max: 290 });
    const draw = step => {
      const key = keys[step], back = h('button', { class: 'btn line', type: 'button', onclick: () => close(null) }, `我不是${nameOf(who)}`);
      const head = (text, right) => h('header', {}, h('b', {}, `${nameOf(who)}的選票`), h('strong', {}, text), right && h('span', {}, right));
      if (!key) return paper.replaceChildren(
        head('這樣投可以嗎？'),
        h('div', { class: 'opts' }, keys.map(k => h('div', { class: 'mine' }, h('em', {}, AWARD[k].name), option(choices[k], {}, seal())))),
        h('div', { class: 'box-act' }, back, h('div', {},
          h('button', { class: 'btn line', type: 'button', onclick: () => draw(0) }, '重選'),
          h('button', { class: 'btn red', type: 'button', onclick: () => close(choices) }, '送出'))));
      const opts = boxes.map(box => option(box, {
        disabled: step > 0 && choices[keys[0]] === box && boxes.length > 1, // 同一份不能又最好又最爛
        onclick: async e => {
          choices[key] = box;
          opts.forEach(o => { o.disabled = true; });
          e.currentTarget.classList.add('on');
          e.currentTarget.append(seal());
          await wait(650);
          if (paper.isConnected) draw(step + 1);
        },
      }));
      paper.replaceChildren(head(AWARD[key].ask, keys.length > 1 && `第 ${step + 1} 題，共 ${keys.length} 題`),
        h('div', { class: 'opts ' + layout.kind, vars: layout.vars }, opts),
        h('div', { class: 'box-act' }, back));
    };
    draw(0);
    if (!await dialog({ body: paper, buttons: [], kind: 'ballot' }) || Object.keys(choices).length < keys.length) return;
    const next = GAME.cast(game, who, choices);
    if (!next) return;
    go(next, 'cast');
    toast(`${nameOf(who)}投好了${game.vote.voted.length < game.players.length ? '，換下一位' : ''}`);
  }

  // ---------- 投票（舉手，主持人計票）----------
  function hands() {
    const v = game.vote, A = AWARD[GAME.award(game)], n = game.players.length, boxes = GAME.options(game);
    const layout = grid(boxes.length, 1160, 384, 16, { ratio: .96, max: 230 });
    const cards = boxes.map(box => {
      const add = step => { const next = GAME.tally(game, box, step); if (next) { game = next; Store.saveGame(game, past); update(); } };
      const out = h('output'), less = h('button', { type: 'button', 'aria-label': `${box + 1} 號減一票`, onclick: () => add(-1) }, '−'), more = h('button', { type: 'button', 'aria-label': `${box + 1} 號加一票`, onclick: () => add(1) }, '＋');
      const face = layout.size > 150 && faceOf(box), bar = h('div', { class: 'step' }, less, out, more);
      return { box, out, less, more, bar, el: h('div', {}, h('div', { class: 'who-gave' }, h('p', {}, h('b', {}, box + 1), h('span', {}, nameOf(game.boxes[box]))), face && UI.topic(face)), bar) };
    });
    const update = () => {
      const votes = game.vote.ballots[GAME.award(game)];
      for (const c of cards) {
        const s = GAME.score(votes, c.box);
        c.out.textContent = s; c.less.disabled = !s; c.more.disabled = votes.length >= n;
        c.bar.classList.toggle('some', s > 0);
      }
      controls({
        main: { label: '公布結果', off: !votes.length, run: () => go(GAME.count(game)) },
        alt: !votes.length && skipVote(),
        hint: `記了 ${votes.length} 票，最多 ${n} 票`,
      });
    };
    show('hands',
      h('h1', {}, v.round ? `${A.name}平手，再舉手一次` : `${A.name}，請舉手`),
      h('p', { class: 'sub' }, '一份一份問，有幾個人舉手就按幾下 ＋'),
      h('div', { class: 'tally ' + layout.kind, vars: layout.vars }, cards.map(c => c.el)));
    update();
  }

  // ---------- 開票 ----------
  async function results(how, alive) {
    const key = GAME.award(game), A = AWARD[key], r = game.vote.results[key], n = game.players.length;
    let rows = r.only || [...Array(n).keys()];
    if (rows.length > 12) rows = [...rows].sort((a, b) => GAME.score(r.votes, b) - GAME.score(r.votes, a)).slice(0, 12).sort((a, b) => a - b); // 太多列放不下，只列票多的
    const row = Math.min(52, Math.floor(382 / rows.length)), seen = [];
    const els = new Map(rows.map(b => [b, h('div', {}, h('b', {}, `${b + 1} 號`), h('span', {}, nameOf(game.boxes[b])), h('div', { class: 'track' }, h('i')), h('strong', {}, 0))]));
    const head = h('h1', {}, `${A.name}，開票中`), ticker = h('div', { class: 'ticker' });
    const layout = () => {
      const top = Math.max(0, ...rows.map(b => GAME.score(seen, b)));
      [...rows].sort((a, b) => GAME.score(seen, b) - GAME.score(seen, a) || a - b).forEach((b, i) => {
        const s = GAME.score(seen, b), el = els.get(b);
        el.style.top = i * row + 'px';
        el.querySelector('i').style.width = s / Math.max(3, top) * 100 + '%';
        el.querySelector('strong').textContent = s;
        el.classList.toggle('lead', s > 0 && s === top);
      });
    };
    layout();
    if (how === 'step' && scene === 'results') scene = 'results before'; // 接著開下一個獎，一樣要有進退場
    show('results', head, ticker, h('div', { class: 'race ' + A.tone, vars: { '--row': row + 'px' } }, [...els.values()]));
    if (how === 'step' && GAME.byHands(game)) { // 舉手的票數大家都看到了：一次全部長出來，停一下再公布
      await wait(600);
      if (!alive()) return;
      seen.push(...r.votes);
      layout();
      await wait(1500);
      if (!alive()) return;
    } else if (how === 'step') {
      await wait(900);
      for (const [i, b] of r.votes.entries()) { // 一票一票開，最後三票慢一點
        if (!alive()) return;
        seen.push(b);
        layout();
        ticker.className = 'ticker'; void ticker.offsetWidth; ticker.className = 'ticker hit';
        ticker.replaceChildren(h('span', {}, `第 ${i + 1} 票`), h('b', {}, `${b + 1} 號`));
        await wait(r.votes.length - i <= 3 ? 1700 : 950);
      }
      if (!alive()) return;
    } else { seen.push(...r.votes); layout(); }
    head.textContent = `${A.name}，開票結束`;
    ticker.replaceChildren(h('span', {}, r.votes.length ? '' : '沒有人投票'));

    await UI.measure(r.winners.flatMap(topicsOf));
    if (!alive()) return;
    const tie = r.tied.length > 1 && !r.winners.length;
    if (tie) $('scene').append(h('div', { class: 'tie' }, h('h2', {}, `平手！${r.tied.length} 份同票`),
      chips(r.tied)));
    else if (r.winners.length) {
      $('scene').append(spotlight(key, r, how));
      if (how && key === 'best') FX.cheer();
      if (how) await wait(700);
      if (!alive()) return;
    }
    const next = game.vote.list[game.vote.at + 1];
    controls(tie
      ? { main: { label: '平手重投', run: () => go(GAME.revote(game)) }, alt: { label: '不重投，並列', run: () => go(GAME.share(game), 'share') } }
      : { main: { label: next ? `接著${GAME.byHands(game) ? '投' : '開'}${AWARD[next].name}` : '看今天的結果', run: () => go(GAME.nextAward(game)) } });
  }
  // 一排「7 號 老王」；太多就縮成小標籤
  const chips = boxes => h('ul', { class: 'chips' + (boxes.length > 6 ? ' many' : '') }, boxes.map(b => h('li', {}, h('b', {}, `${b + 1} 號`),
    boxes.length <= 18 && h('span', {}, nameOf(game.boxes[b]), boxes.length <= 6 && '準備的'))));
  function spotlight(key, r, how) {
    const A = AWARD[key], share = r.winners.length > 1, votes = GAME.score(r.votes, r.winners[0]);
    const prize = h('div', { class: 'prize' }, h('div', { class: 'rays' }), h('div', { class: 'halo' }), h('img', { src: Themes.art(key), alt: '' }));
    return h('div', { class: `spot ${A.tone}${how ? ' slam' : ''}` }, prize, h('div', { class: 'card' },
      h('h2', {}, A.name + (share ? `（${r.winners.length} 份並列，各 ${votes} 票）` : '')),
      r.winners.length > 5 ? chips(r.winners) : h('div', { class: 'wins' + (share ? ' share' : '') }, r.winners.map(b => {
        const all = share ? [faceOf(b)].filter(Boolean) : topicsOf(b), size = share ? [130, 130] : all.length > 1 ? [150, 150] : [340, 236];
        return h('div', { class: 'win' },
          all.length ? h('div', { class: 'pics' }, all.map(t => UI.framed(t, ...size))) : giftOf(b),
          h('div', {}, h('b', {}, `${b + 1} 號`), h('p', {}, h('strong', {}, nameOf(game.boxes[b])), ' ', by(), !share && h('br'), !share && `${nameOf(pickOf(b).picker)}拿到，得了 ${votes} 票`)));
      })),
      key === 'worst' && S().penalties.length > 0 && h('div', { class: 'penalty' },
        h('h3', {}, r.winners.length > 3 ? '他們的小處罰' : `${r.winners.map(b => nameOf(game.boxes[b])).join('、')}的小處罰`),
        h('ol', {}, S().penalties.map(t => h('li', {}, t))))));
  }

  // ---------- 選單 ----------
  async function menu() {
    const item = (label, value) => h('button', { type: 'button', onclick: e => e.currentTarget.closest('dialog').finish(value) }, label);
    const pick = await dialog({ title: '選單', kind: 'menu', buttons: [], body: h('div', { class: 'menu-list' },
      item('活動規則', 'rules'), item('設定', 'settings'), item('鍵盤操作', 'keys'), item('重新開始', 'restart')) });
    if (pick === 'rules') dialog({ title: '活動規則', kind: 'sheet', body: [
      h('ol', {}, S().rules.map(t => h('li', {}, t))),
      S().penalties.length > 0 && [h('h3', {}, '小處罰'), h('ol', {}, S().penalties.map(t => h('li', {}, t)))]] });
    if (pick === 'settings') location.hash = 'settings';
    if (pick === 'keys') dialog({ title: '鍵盤操作', kind: 'sheet', body: h('dl', {}, [
      [['空白鍵', '→'], '下一步（簡報筆的下一頁也可以）'], [['←'], '上一步'], [['1', '2', '3'], '揭曉時選是照哪一題，0 是跳過'], [['F'], '全螢幕'], [['M'], '音樂'],
    ].map(([ks, what]) => [h('dt', {}, ks.map(k => [h('kbd', {}, k), ' '])), h('dd', {}, what)])) });
    if (pick === 'restart') restart('重新開始？', '重新開始');
  }

  // ---------- 工具、鍵盤 ----------
  const next = () => { if (!busy && main && !main.off) main.run(); };
  const music = () => $('musicBtn').setAttribute('aria-pressed', Music.toggle());
  const full = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().catch(() => toast('這個瀏覽器不能全螢幕，可以按 F11'));
  $('goBtn').onclick = next;
  $('altBtn').onclick = () => { if (!busy && alt) alt.run(); };
  $('backBtn').onclick = undo;
  $('musicBtn').onclick = music;
  $('fullBtn').onclick = full;
  $('menuBtn').onclick = () => game ? menu() : (location.hash = 'settings');
  document.addEventListener('fullscreenchange', () => { $('fullBtn').textContent = document.fullscreenElement ? '離開全螢幕' : '全螢幕'; });
  // 用滑鼠點過的按鈕不要留著焦點，不然接著按空白鍵會變成再點它一次
  stage.addEventListener('click', e => { if (e.detail) document.activeElement?.blur(); });
  addEventListener('keydown', e => {
    if (stage.hidden || e.ctrlKey || e.metaKey || e.altKey || e.repeat || document.querySelector('dialog')) return;
    if (document.activeElement !== document.body && (e.code === 'Space' || e.code === 'Enter')) return; // 焦點在某個按鈕上，讓它自己反應
    const act = { Space: next, Enter: next, ArrowRight: next, PageDown: next, ArrowLeft: undo, PageUp: undo, Backspace: undo, KeyF: full, KeyM: music }[e.code];
    if (act) { e.preventDefault(); act(); }
    else if (/^(Digit|Numpad)[0-3]$/.test(e.code)) choose?.(+e.code.slice(-1) - 1);
  });
  let idle;
  addEventListener('mousemove', () => { // 全螢幕時滑鼠不動就藏起來
    document.body.classList.remove('idle');
    clearTimeout(idle);
    idle = setTimeout(() => document.body.classList.toggle('idle', !!document.fullscreenElement), 3000);
  });

  // ---------- 切換活動畫面和設定頁（網址後面加 #settings）----------
  function resize() {
    const s = Math.min(innerWidth / UI.W, innerHeight / UI.H);
    UI.css('--s', s);
    UI.css('--ds', stage.hidden ? 1 : s);
  }
  function view() {
    const on = location.hash === '#settings';
    document.querySelectorAll('dialog').forEach(d => d.close());
    document.querySelector('.toast')?.remove();
    document.body.classList.toggle('in-settings', on);
    stage.hidden = on;
    $('settings').hidden = !on;
    resize();
    FX.dress(S().theme);
    scene = '';
    turn++;
    if (on) Settings.open(!!game); else { Settings.close(); render(); }
  }
  addEventListener('resize', resize);
  addEventListener('hashchange', view);
  Store.onOtherTab({
    settings: async () => { await Store.load(); view(); },
    game: () => { ({ game, past } = Store.loadGame()); view(); },
  });

  view();
  document.fonts?.addEventListener('loadingdone', () => refit?.());
})();
