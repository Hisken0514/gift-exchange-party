// 設定頁：左邊是分類，右邊是表單。改了就自動存，不用按儲存。
window.Settings = (function () {
  const { h, toast, confirm, dialog } = UI, { LIMIT } = Store;
  const S = () => Store.settings;
  const MAX_SIDE = 1280, MAX_RAW = 5e6; // 圖片最長邊；GIF、SVG 不壓縮，只擋太大的
  const filled = t => t.image || t.text.trim(); // 按了「文字」還沒打字的題目是空的
  let root = null, timer = null, state = null, over = null; // over = 滑鼠現在在哪個人的卡片上（貼上圖片用）

  // ---------- 儲存 ----------
  function changed() {
    state.textContent = '儲存中…';
    clearTimeout(timer);
    timer = setTimeout(flush, 400);
  }
  async function flush() {
    clearTimeout(timer);
    timer = null;
    try { await Store.save(); state.textContent = '已自動儲存'; }
    catch (e) { console.error(e); state.textContent = '存不進去'; toast(e.name === 'QuotaExceededError' ? '瀏覽器的空間滿了，刪掉幾張圖片再試' : '存不進瀏覽器，請重新整理再試'); }
  }

  // ---------- 表單元件 ----------
  const section = (id, title, note, ...kids) => h('section', { id: 'set-' + id }, h('h2', {}, title), note && h('p', { class: 'note' }, note), kids);
  const field = (label, control, hint) => h('label', { class: 'field' }, h('b', {}, label), control, hint && h('small', {}, hint));
  function input(key, max, placeholder, after) {
    return h('input', { type: 'text', value: S()[key], maxlength: max, placeholder, oninput: e => { S()[key] = e.target.value; changed(); after?.(); } });
  }
  function lines(key, rows, placeholder) { // 一行一條
    return h('textarea', { rows, placeholder, value: S()[key].join('\n'), oninput: e => {
      S()[key] = e.target.value.split('\n').map(t => t.trim().slice(0, LIMIT.line)).filter(Boolean).slice(0, LIMIT.lines);
      changed();
    } });
  }
  function choice(type, name, on, title, note, pick) { // 一個選項：radio 或 checkbox
    return h('label', { class: 'choice' }, h('input', { type, name, checked: on, onchange: e => { pick(e.target.checked); changed(); } }), h('span', {}, h('b', {}, title), note && h('small', {}, note)));
  }
  const group = (title, ...kids) => h('fieldset', {}, h('legend', {}, title), kids);

  // ---------- 活動資訊 ----------
  function infoSection() {
    const preview = h('p', { class: 'preview' });
    const update = () => {
      const t = S().title.trim() || '禮物交換', gold = S().highlight.trim(), i = gold ? t.indexOf(gold) : -1;
      preview.replaceChildren(...(i < 0 ? [t] : [t.slice(0, i), h('em', {}, gold), t.slice(i + gold.length)]));
      warn.hidden = !gold || i >= 0;
    };
    const warn = h('small', { class: 'bad' }, '標題裡沒有這幾個字');
    const el = section('info', '活動資訊', null, preview,
      field('標題', input('title', LIMIT.title, '聖誕禮物交換大會', update)),
      h('div', { class: 'two' },
        h('label', { class: 'field' }, h('b', {}, '標題裡的亮色字'), input('highlight', LIMIT.title, '可以不填', update), warn),
        field('主持人', input('host', LIMIT.name, '可以不填'))));
    update();
    return el;
  }

  // ---------- 風格 ----------
  function looksSection() {
    return section('looks', '風格', '點一下就換，進行到一半也可以。', h('div', { class: 'looks', role: 'radiogroup', 'aria-label': '風格' }, Themes.LIST.map(t => h('label', { class: 'look' },
      h('input', { type: 'radio', name: 'theme', checked: S().theme === t.id, onchange: () => { S().theme = t.id; Themes.use(t.id); changed(); } }),
      h('img', { src: `images/${t.id}/thumb.webp`, alt: '', loading: 'lazy' }),
      h('span', {}, h('b', {}, t.name, h('i', {}, '使用中')), h('small', {}, t.note))))));
  }

  // ---------- 人物與題目 ----------
  let cards = null, total = null;
  function peopleSection() {
    cards = h('div', { class: 'people' });
    total = h('p', { class: 'note' });
    const el = section('people', '人物與題目', null, total, cards, h('div', { class: 'row' },
      h('button', { class: 'btn red', type: 'button', onclick: () => add() }, '新增一位'),
      h('button', { class: 'btn line', type: 'button', onclick: pasteNames }, '貼上名單')));
    drawPeople();
    return el;
  }
  function drawPeople() {
    cards.replaceChildren(...S().people.map(card));
    countPeople();
  }
  function countPeople() {
    const people = S().people, names = people.map(p => p.name.trim()), here = people.filter(p => p.here && p.name.trim()).length;
    total.textContent = `共 ${people.length} 位，今天有來 ${here} 位。每個人最多 ${LIMIT.topics} 個題目，可以放圖片，也可以只打字，抽到他準備的禮物時會秀出來；不放也能玩。`;
    [...cards.children].forEach((el, i) => {
      const bad = !names[i] ? '還沒填名字，不會出現在活動裡' : names.indexOf(names[i]) !== i ? '跟前面的人同名' : '';
      el.querySelector('.bad').textContent = bad;
      el.classList.toggle('off', !people[i].here);
      el.querySelector('.up').disabled = i === 0;
      el.querySelector('.down').disabled = i === people.length - 1;
    });
  }
  function add(name = '') {
    if (S().people.length >= LIMIT.people) return toast(`最多 ${LIMIT.people} 位`);
    const p = { id: Store.uid(), name, here: true, topics: [] };
    S().people.push(p);
    cards.append(card(p));
    countPeople(); changed();
    const el = cards.lastChild.querySelector('.name');
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    el.focus({ preventScroll: true });
  }
  function card(p) {
    const el = h('div', { class: 'person', data: { id: p.id },
      onpointerenter: () => { over = p; }, onpointerleave: () => { if (over === p) over = null; },
      ondragover: e => { e.preventDefault(); el.classList.add('drop'); },
      ondragleave: e => { if (!el.contains(e.relatedTarget)) el.classList.remove('drop'); },
      ondrop: e => { e.preventDefault(); el.classList.remove('drop'); addImages(p, [...e.dataTransfer.files]); },
    });
    const move = by => {
      const list = S().people, i = list.indexOf(p), j = i + by;
      if (j < 0 || j >= list.length) return;
      [list[i], list[j]] = [list[j], list[i]];
      by < 0 ? el.after(el.previousSibling) : el.before(el.nextSibling);
      countPeople(); changed();
    };
    const slots = h('div', { class: 'slots' });
    el.append(
      h('div', { class: 'head' },
        h('input', { class: 'name', type: 'text', value: p.name, maxlength: LIMIT.name, placeholder: '名字', 'aria-label': '名字',
          oninput: e => { p.name = e.target.value; countPeople(); changed(); },
          onkeydown: e => { if (e.key === 'Enter' && !e.isComposing && el === cards.lastChild && p.name.trim()) add(); } }),
        h('label', { class: 'switch' }, h('input', { type: 'checkbox', checked: p.here, onchange: e => { p.here = e.target.checked; countPeople(); changed(); } }), h('i'), '今天有來')),
      slots, h('small', { class: 'bad' }),
      h('div', { class: 'tools' },
        h('button', { class: 'up', type: 'button', 'aria-label': '往前移', onclick: () => move(-1) }, '往前'),
        h('button', { class: 'down', type: 'button', 'aria-label': '往後移', onclick: () => move(1) }, '往後'),
        h('button', { class: 'del', type: 'button', onclick: () => remove(p) }, '刪除')));
    el.topics = () => { // 圖片一排三格，文字自己一整排，「加題目」補在最後面剩下的格子
      const beside = (p.topics.length - 1 - p.topics.findLastIndex(t => !t.image)) % 3; // 最後一排已經有幾張圖
      slots.replaceChildren(...p.topics.map((t, i) => {
        const x = h('button', { class: 'x', type: 'button', 'aria-label': `拿掉第 ${i + 1} 個題目`, onclick: () => dropTopic(p, i) }, '✕');
        if (!t.image) return h('div', { class: 'say' }, textBox(p, t), x);
        return h('div', { class: 'slot' }, Store.url(t.image) ? UI.topic(t, `${p.name} 的第 ${i + 1} 個題目`) : h('span', { class: 'lost' }, '找不到圖片'), x);
      }), ...(p.topics.length < LIMIT.topics ? [h('div', { class: 'adds', vars: { 'grid-column': `span ${3 - beside}`, 'flex-direction': beside === 2 ? 'column' : 'row' } },
        h('label', { class: 'add' }, '＋ 圖片', h('input', { type: 'file', accept: 'image/*', multiple: true, 'aria-label': `替${p.name || '這個人'}加圖片`, onchange: e => { addImages(p, [...e.target.files]); e.target.value = ''; } })),
        h('button', { class: 'add', type: 'button', onclick: () => addText(p) }, '＋ 文字'))] : []));
    };
    el.topics();
    return el;
  }
  function textBox(p, t) {
    return h('textarea', { rows: 1, value: t.text, maxlength: LIMIT.topic, placeholder: '例如：聞起來很香的東西', 'aria-label': '文字題目',
      oninput: e => {
        if (e.target.value.includes('\n')) e.target.value = e.target.value.replace(/\s*\n\s*/g, ' '); // 貼上的換行改成空格
        t.text = e.target.value; changed();
      },
      onkeydown: e => { // Enter：接著打下一題
        if (e.key !== 'Enter' || e.isComposing) return;
        e.preventDefault();
        if (t.text.trim()) addText(p);
      } });
  }
  const cardOf = p => [...cards.children].find(el => el.dataset.id === p.id);
  const redraw = p => cardOf(p)?.topics();
  function remove(p) {
    const list = S().people, i = list.indexOf(p);
    list.splice(i, 1);
    drawPeople(); changed();
    toast(`刪掉${p.name.trim() || '一位'}了`, { label: '復原', run: () => { S().people.splice(Math.min(i, S().people.length), 0, p); drawPeople(); changed(); } });
  }
  function addText(p) {
    if (p.topics.every(filled) && p.topics.length < LIMIT.topics) p.topics.push({ id: Store.uid(), text: '' });
    redraw(p);
    [...cardOf(p).querySelectorAll('textarea')].find(el => !el.value.trim())?.focus();
  }
  function dropTopic(p, i) {
    const [t] = p.topics.splice(i, 1);
    redraw(p); changed();
    if (filled(t)) toast('拿掉一個題目了', { label: '復原', run: () => { p.topics.splice(i, 0, t); p.topics.length = Math.min(p.topics.length, LIMIT.topics); redraw(p); changed(); } });
  }
  async function addImages(p, files) {
    if (!files.length) return;
    p.topics = p.topics.filter(filled);
    const room = LIMIT.topics - p.topics.length, problems = [];
    if (files.length > room) problems.push(`每個人最多 ${LIMIT.topics} 個題目${room ? `，只加了 ${room} 張圖` : ''}`);
    for (const file of files.slice(0, room)) {
      try { p.topics.push({ id: Store.uid(), image: await Store.addImage(await shrink(file)) }); }
      catch (e) { problems.push(e.name === 'QuotaExceededError' ? '瀏覽器的空間滿了，刪掉幾張圖片再試' : e.message); }
    }
    redraw(p); changed();
    if (problems.length) toast([...new Set(problems)].join('；'));
  }
  // 手機照片動不動 5 MB，先縮小再存；會動的 GIF 和向量圖保持原樣
  async function shrink(file) {
    if (/heic|heif/i.test(file.type + file.name)) throw new Error('瀏覽器打不開 HEIC，請先存成 JPG 或截圖');
    if (!file.type.startsWith('image/')) throw new Error(`「${file.name}」不是圖片`);
    if (/gif|svg/.test(file.type)) {
      if (file.size > MAX_RAW) throw new Error(`「${file.name}」太大了，要小於 5 MB`);
      return file;
    }
    let pic;
    try { pic = await createImageBitmap(file); } catch { throw new Error(`「${file.name}」打不開，可能壞掉了`); }
    const k = Math.min(1, MAX_SIDE / Math.max(pic.width, pic.height));
    if (k === 1 && file.size < 3e5) return file;
    const canvas = h('canvas', { width: Math.round(pic.width * k), height: Math.round(pic.height * k) });
    canvas.getContext('2d').drawImage(pic, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise(ok => canvas.toBlob(ok, 'image/webp', .85));
    return blob && (k < 1 || blob.size < file.size) ? blob : file;
  }
  // 讀貼上的名單，回傳 名字 → 文字題目。一行可以是：
  //   小明            小明、小美、阿宏            小明：題目一／題目二            試算表的一列（名字、題目一、題目二…）
  function readList(text) {
    const list = new Map();
    const put = (name, topics = []) => {
      name = name.trim().slice(0, LIMIT.name);
      if (name) list.set(name, [...(list.get(name) || []), ...topics.map(t => t.trim().slice(0, LIMIT.topic)).filter(Boolean)]);
    };
    for (const line of text.split('\n')) {
      const cells = line.split('\t'), [, name, rest] = /^([^：:]+)[：:](.*)$/.exec(line) || [];
      if (cells.length > 1) put(cells[0], cells.slice(1));
      else if (name) put(name, rest.split(/[/／]/));
      else line.split(/[,，、;；]/).forEach(n => put(n));
    }
    return list;
  }
  async function pasteNames() {
    const area = h('textarea', { rows: 7, placeholder: '小明\n小美：聞起來很香的／紅色的東西\n阿宏' }), replace = h('input', { type: 'checkbox' });
    const ok = await dialog({ title: '貼上名單', kind: 'paste', buttons: [{ label: '取消', value: false }, { label: '加入', value: true }], body: [
      h('p', {}, '一行一個人，只貼名字就可以。要連文字題目一起貼，名字後面加冒號，題目用 ／ 分開；從試算表整塊複製過來也行。'), area,
      h('label', { class: 'choice' }, replace, h('span', {}, h('b', {}, '取代現在的名單'), h('small', {}, '沒在上面的人會拿掉；同名的人會留著原本的題目'))),
    ] });
    if (!ok) return;
    const list = readList(area.value), before = S().people;
    if (!list.size) return toast('沒有讀到名字');
    let same = 0, many = false;
    const pasted = [...list].map(([name, texts]) => {
      const old = before.find(p => p.name.trim() === name), p = old || { id: Store.uid(), name, here: true, topics: [] };
      if (old) same++;
      if (!texts.length) return p;
      const topics = [...p.topics.filter(t => t.image), ...texts.map(text => p.topics.find(t => t.text === text) || { id: Store.uid(), text })]; // 換掉原本的文字，圖片留著
      many ||= topics.length > LIMIT.topics;
      return { ...p, topics: topics.slice(0, LIMIT.topics) };
    });
    const next = replace.checked ? pasted : [...before.map(p => pasted.find(x => x.id === p.id) || p), ...pasted.filter(x => !before.some(p => p.id === x.id))];
    S().people = next.slice(0, LIMIT.people);
    drawPeople(); changed();
    toast(`名單現在有 ${S().people.length} 位${same && !replace.checked ? `，${same} 位原本就有` : ''}${next.length > LIMIT.people ? `，超過 ${LIMIT.people} 位的沒加進來` : ''}${many ? `，每個人只留前 ${LIMIT.topics} 個題目` : ''}`,
      { label: '復原', run: () => { S().people = before; drawPeople(); changed(); } });
  }

  // ---------- 玩法 ----------
  function playSection(playing) {
    const play = S().play, has = k => play.votes.includes(k);
    const by = group('怎麼投', // 沒有要投票就不用選
      choice('radio', 'voteBy', play.voteBy === 'ballot', '輪流到電腦前投', '點自己的名字，投完換下一位；開票時看不出誰投給誰', () => { play.voteBy = 'ballot'; }),
      choice('radio', 'voteBy', play.voteBy === 'hands', '舉手，主持人計票', '一份一份問，有幾個人舉手就按幾下', () => { play.voteBy = 'hands'; }));
    const vote = k => on => { play.votes = ['best', 'worst'].filter(x => x === k ? on : has(x)); by.hidden = !play.votes.length; };
    by.hidden = !play.votes.length;
    return section('play', '玩法', playing ? '現在有一局正在進行，這裡的修改從下一局開始算。' : null,
      group('下一個換誰抽',
        choice('radio', 'order', play.order === 'chain', '打開誰準備的禮物，就換誰抽', '那個人抽過了，就從還沒抽的人裡隨機抽一位', () => { play.order = 'chain'; }),
        choice('radio', 'order', play.order === 'random', '每次都隨機抽人', null, () => { play.order = 'random'; })),
      group('抽禮物',
        choice('checkbox', 'self', !play.allowSelf, '不會抽到自己準備的禮物', null, on => { play.allowSelf = !on; }),
        choice('checkbox', 'ask', play.askTopic, '揭曉時問「是照哪一題準備的」', '那個人的題目超過一個才會問', on => { play.askTopic = on; })),
      group('最後要投什麼',
        choice('checkbox', 'best', has('best'), '最好的禮物', null, vote('best')),
        choice('checkbox', 'worst', has('worst'), '最爛的禮物', '得主要接受小處罰', vote('worst'))),
      by);
  }

  // ---------- 備份 ----------
  function backupSection() {
    const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async e => {
      const f = e.target.files[0];
      e.target.value = '';
      if (f) importFile(f);
    } });
    return section('backup', '備份', '設定和圖片只存在這台電腦的這個瀏覽器裡，不會上傳。要換電腦、換瀏覽器，或怕清掉瀏覽紀錄，就先匯出一份。',
      h('div', { class: 'row' },
        h('button', { class: 'btn red', type: 'button', onclick: exportFile }, '匯出設定檔'),
        h('button', { class: 'btn line', type: 'button', onclick: () => file.click() }, '匯入設定檔'), file,
        h('button', { class: 'btn line', type: 'button', onclick: reset }, '還原成範例')));
  }
  async function exportFile() {
    const day = new Date(), two = n => String(n).padStart(2, '0');
    const name = `${(S().title.trim() || '禮物交換').replace(/[\\/:*?"<>|]/g, '')}-${day.getFullYear()}${two(day.getMonth() + 1)}${two(day.getDate())}.json`;
    const url = URL.createObjectURL(new Blob([await Store.pack()], { type: 'application/json' }));
    h('a', { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1e4);
    toast(`匯出「${name}」了`);
  }
  async function importFile(file) {
    let next;
    try { next = await Store.unpack(await file.text()); }
    catch (e) { return toast(e.name === 'QuotaExceededError' ? '瀏覽器的空間滿了，圖片放不下' : e.message); }
    if (!await confirm('用這份設定取代現在的？', `「${next.title || '禮物交換'}」，${next.people.length} 位。現在的名單、題目和規則會被換掉。`, '取代')) return;
    swap(next, '匯入好了');
  }
  async function reset() {
    if (!await confirm('還原成範例？', '現在的名單、題目和規則會被換掉。', '還原')) return;
    swap(Store.clean(window.DEFAULTS), '還原成範例了');
  }
  function swap(next, text) { // 換掉整份設定，可以復原
    const before = S(), same = p => before.people.some(q => q.id === p.id && q.name === p.name);
    next.people.forEach(p => { if (!same(p)) p.id = Store.uid(); }); // 不同人剛好同編號的話，進行中的那一局會對錯人
    Store.replace(next);
    draw(); changed();
    toast(text, { label: '復原', run: () => { Store.replace(before); draw(); changed(); } });
  }

  // ---------- 整頁 ----------
  let playing = false;
  function draw() {
    Themes.use(S().theme); // 匯入、還原之後風格可能也換了
    const y = root.scrollTop || scrollY;
    const parts = [
      infoSection(), looksSection(), peopleSection(),
      section('rules', '規則與處罰', '一行一條。', h('div', { class: 'two' },
        field('活動規則', lines('rules', 8, '每個人分到三個題目，挑一個，照它的意思準備禮物'), '開場畫面和選單裡看得到'),
        field('小處罰', lines('penalties', 8, '大聲唱一首聖誕歌'), '最爛的禮物開出來時，會列在得主下面'))),
      playSection(playing), backupSection(),
    ];
    state = h('p', { class: 'state', role: 'status' }, Store.lasting ? '改了就自動儲存' : '');
    root.replaceChildren(
      h('nav', {}, h('h1', {}, '設定'),
        h('ul', {}, parts.map(el => h('li', {}, h('a', { href: '#' + el.id, onclick: e => { e.preventDefault(); el.scrollIntoView({ behavior: 'smooth' }); } }, el.querySelector('h2').textContent)))),
        h('div', { class: 'foot' }, state, h('button', { class: 'btn red', type: 'button', onclick: () => { location.hash = ''; } }, playing ? '回到這一局' : '回到活動畫面'))),
      h('div', { class: 'form' },
        !Store.lasting && h('p', { class: 'alert' }, '這個瀏覽器不讓網頁存資料（可能是無痕模式），關掉網頁設定就會不見。請先匯出設定檔，或換個瀏覽器。'),
        parts));
    scrollTo(0, y);
    spy();
  }
  function spy() { // 左邊標出現在看到哪一段
    if (!root || root.hidden) return;
    const parts = [...root.querySelectorAll('section')], end = innerHeight + scrollY >= document.documentElement.scrollHeight - 4;
    const now = end ? parts.at(-1) : parts.filter(el => el.getBoundingClientRect().top < innerHeight * .35).at(-1) || parts[0];
    root.querySelectorAll('nav a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + now?.id));
  }
  addEventListener('scroll', spy, { passive: true });
  // 複製圖片後，滑鼠移到誰的卡片上按 Ctrl+V，就貼給誰
  addEventListener('paste', e => {
    const files = [...(e.clipboardData?.files || [])].filter(f => f.type.startsWith('image/'));
    if (!root || root.hidden || !files.length || document.querySelector('dialog')) return;
    const id = document.activeElement?.closest?.('.person')?.dataset.id, p = over || S().people.find(x => x.id === id);
    if (!p) return toast('把滑鼠移到某個人的卡片上再貼');
    e.preventDefault();
    addImages(p, files);
  });
  // 圖片不小心放到卡片外面，不要讓瀏覽器整頁跳去開那張圖
  for (const type of ['dragover', 'drop']) addEventListener(type, e => { if (root && !root.hidden) e.preventDefault(); });
  addEventListener('pagehide', () => { if (timer) flush(); });

  return {
    open(isPlaying) { root = document.getElementById('settings'); playing = isPlaying; draw(); scrollTo(0, 0); spy(); },
    close() {
      S().people.forEach(p => { p.topics = p.topics.filter(filled); });
      if (timer) flush();
      over = null;
    },
  };
})();
