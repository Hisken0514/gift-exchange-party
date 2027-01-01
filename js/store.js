// 資料存取：沒有伺服器，全部存在這台電腦的瀏覽器裡。
//   設定和圖片       → IndexedDB（圖片大，localStorage 放不下）
//   進行到一半的這局 → localStorage（每一步都存，重新整理或不小心關掉都接得回來）
// 每個題目是 { id, image } 或 { id, text }。圖片只記代號：「img:xxx」是上傳的，「images/…」是專案資料夾裡的檔案。
window.Store = (function () {
  const NAME = 'gift-exchange-party', GAME = NAME + ':game', SAVED = NAME + ':saved';
  const LIMIT = { people: 40, topics: 3, topic: 60, name: 12, title: 30, line: 80, lines: 20 };
  const memory = { kv: new Map(), images: new Map() }; // 瀏覽器不給存的時候，先放記憶體
  const urls = new Map(); // img:xxx → <img> 可以用的網址
  let db = null, settings = null; // settings：現在的設定，活動畫面和設定頁都直接讀這一份

  const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

  // ---- IndexedDB ----
  const done = req => new Promise((ok, no) => { req.onsuccess = () => ok(req.result); req.onerror = () => no(req.error); });
  function connect() {
    const req = indexedDB.open(NAME, 1);
    req.onupgradeneeded = () => { req.result.createObjectStore('kv'); req.result.createObjectStore('images'); };
    return done(req);
  }
  const read = (table, key) => db ? done(db.transaction(table).objectStore(table).get(key)) : Promise.resolve(memory[table].get(key));
  const keys = table => db ? done(db.transaction(table).objectStore(table).getAllKeys()) : Promise.resolve([...memory[table].keys()]);
  function change(table, fn) {
    if (!db) { fn({ put: (v, k) => memory[table].set(k, v), delete: k => memory[table].delete(k) }); return Promise.resolve(); }
    return new Promise((ok, no) => { // 等整筆交易寫完才算成功（空間不足會在這時候失敗）
      const tx = db.transaction(table, 'readwrite');
      tx.oncomplete = () => ok();
      tx.onabort = () => no(tx.error);
      fn(tx.objectStore(table));
    });
  }

  // ---- 設定 ----
  const refs = s => new Set(s.people.flatMap(p => p.topics.map(t => t.image)).filter(Boolean));
  const isRef = r => typeof r === 'string' && /^(img:\w+|images\/[^?#]+)$/.test(r);
  const text = (v, max) => typeof v === 'string' ? v.slice(0, max) : '';

  // 一個題目。也可以直接寫字串（js/defaults.js 和以前的設定檔）：看起來是圖片代號就是圖片，其他當文字
  function topic(t, i) {
    const id = typeof t?.id === 'string' && t.id || 't' + (i + 1); // 跟人的編號一樣要固定，進行中的那一局才知道選了哪一題
    if (typeof t === 'string') t = isRef(t) ? { image: t } : { text: t };
    if (isRef(t?.image)) return { id, image: t.image };
    const words = text(t?.text, LIMIT.topic).replace(/\s+/g, ' ').trim();
    return words ? { id, text: words } : null;
  }

  // 整理成一定能用的樣子（檔案可能被改過，或是以前的版本存的）
  function clean(raw) {
    const s = raw && typeof raw === 'object' ? raw : {}, play = s.play || {}, D = window.DEFAULTS;
    const lines = v => (Array.isArray(v) ? v : []).map(t => text(t, LIMIT.line).trim()).filter(Boolean).slice(0, LIMIT.lines);
    const list = v => Array.isArray(v) ? v : [];
    const unique = (used, id) => { while (used.has(id)) id += 'x'; used.add(id); return id; }; // 編號撞到就換一個
    const ids = new Set();
    return {
      title: text(s.title ?? D.title, LIMIT.title),
      highlight: text(s.highlight, LIMIT.title),
      host: text(s.host, LIMIT.name),
      theme: Themes.has(s.theme) ? s.theme : D.theme,
      people: list(s.people).filter(p => p && typeof p === 'object').slice(0, LIMIT.people).map((p, i) => {
        const id = unique(ids, typeof p.id === 'string' && p.id || 'p' + (i + 1)), used = new Set(); // 固定的編號：重新整理後，進行中的那一局才找得到人
        const topics = list(p.topics ?? p.images).map(topic).filter(Boolean).slice(0, LIMIT.topics); // images 是以前的名字
        return { id, name: text(p.name, LIMIT.name), here: p.here !== false, topics: topics.map(t => ({ ...t, id: unique(used, t.id) })) };
      }),
      rules: lines(s.rules),
      penalties: lines(s.penalties),
      play: {
        order: play.order === 'random' ? 'random' : 'chain',
        allowSelf: play.allowSelf === true,
        askTopic: (play.askTopic ?? play.askImage) !== false,
        votes: ['best', 'worst'].filter(k => list(play.votes ?? D.play.votes).includes(k)),
        voteBy: play.voteBy === 'hands' ? 'hands' : 'ballot',
      },
    };
  }

  async function start() {
    try { db = await connect(); } catch (e) { console.warn('這個瀏覽器不能存資料，關掉網頁設定就會不見', e); }
    await load(true);
  }
  async function load(tidy = false) {
    settings = clean(await read('kv', 'settings') || window.DEFAULTS);
    const used = refs(settings);
    for (const key of await keys('images')) {
      const ref = 'img:' + key;
      if (urls.has(ref)) continue;
      const item = await read('images', key);
      if (used.has(ref)) urls.set(ref, URL.createObjectURL(item.blob));
      else if (tidy && Date.now() - item.at > 864e5) await change('images', t => t.delete(key)); // 開網頁時，順手清掉一天以上沒人用的圖片
    }
  }
  async function save() {
    await change('kv', t => t.put(structuredClone(settings), 'settings'));
    try { localStorage.setItem(SAVED, Date.now()); } catch { /* 只是用來通知其他分頁 */ }
  }

  // ---- 圖片 ----
  async function addImage(blob) {
    const id = uid();
    await change('images', t => t.put({ blob, at: Date.now() }, id));
    urls.set('img:' + id, URL.createObjectURL(blob));
    return 'img:' + id;
  }
  const url = ref => ref.startsWith('img:') ? urls.get(ref) || '' : ref;

  // ---- 匯出、匯入（一個 JSON 檔，圖片也包在裡面）----
  const toDataURL = blob => new Promise((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(r.result); r.onerror = () => no(r.error);
    r.readAsDataURL(blob);
  });
  function toBlob(dataURL) {
    const m = /^data:(image\/[\w.+-]+);base64,(.+)$/.exec(dataURL);
    return m && new Blob([Uint8Array.from(atob(m[2]), c => c.charCodeAt(0))], { type: m[1] });
  }
  async function pack() {
    const images = {};
    for (const ref of refs(settings)) {
      const item = ref.startsWith('img:') && await read('images', ref.slice(4));
      if (item) images[ref.slice(4)] = await toDataURL(item.blob);
    }
    return JSON.stringify({ app: NAME, version: 1, settings, images });
  }
  async function unpack(json) {
    let file;
    try { file = JSON.parse(json); } catch { /* 下面一起擋 */ }
    if (!file || file.app !== NAME || !file.settings) throw new Error('這不是從這裡匯出的設定檔');
    const s = clean(file.settings), renamed = new Map();
    for (const ref of refs(s)) {
      const blob = ref.startsWith('img:') && toBlob(String((file.images || {})[ref.slice(4)]));
      if (blob) renamed.set(ref, await addImage(blob));
    }
    s.people.forEach(p => { p.topics = p.topics.map(t => t.image?.startsWith('img:') ? { ...t, image: renamed.get(t.image) } : t).filter(t => t.image || t.text); });
    return s;
  }

  // ---- 進行中的這一局 ----
  function loadGame() {
    try { return JSON.parse(localStorage.getItem(GAME)) || { game: null, past: [] }; } catch { return { game: null, past: [] }; }
  }
  function saveGame(game, past) {
    try { localStorage.setItem(GAME, JSON.stringify({ game, past })); }
    catch (e) { console.warn('這一局存不進瀏覽器', e); }
  }

  // 同一台電腦開了兩個分頁：另一個分頁存了東西，這邊跟著更新
  function onOtherTab({ settings, game }) {
    addEventListener('storage', e => {
      if (e.key === SAVED) settings();
      if (e.key === GAME) game();
    });
  }

  return {
    LIMIT, uid, clean, start, load, save, addImage, url, pack, unpack, loadGame, saveGame, onOtherTab,
    get settings() { return settings; },
    replace(s) { settings = s; },
    get lasting() { return !!db; }, // false = 這個瀏覽器不能存
  };
})();
