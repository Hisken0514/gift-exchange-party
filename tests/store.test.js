// 設定檔測試：不管是誰寫的、哪一版存的，讀進來都要能用
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.window = globalThis; // 這些檔案是給瀏覽器用的，掛在 window 上
require('../js/themes.js');
require('../js/defaults.js');
require('../js/store.js');
const { clean, LIMIT } = globalThis.Store;
const topics = list => clean({ people: [{ name: '小明', topics: list }] }).people[0].topics;

test('範例名單讀得懂：圖片是圖片，文字是文字', () => {
  const s = clean(globalThis.DEFAULTS);
  assert.deepEqual(s.people[1].topics, [{ id: 't1', image: 'images/samples/blanket.svg' }, { id: 't2', image: 'images/samples/mitten.svg' }, { id: 't3', text: '聞起來很香的東西' }]);
  assert.deepEqual(clean(s), s); // 整理過的再整理一次，不會變
});

test('以前的設定檔只有圖片，也還能用', () => {
  const s = clean({ people: [{ name: '小明', images: ['img:abc123', 'images/a.png'] }], play: { askImage: false } });
  assert.deepEqual(s.people[0].topics, [{ id: 't1', image: 'img:abc123' }, { id: 't2', image: 'images/a.png' }]);
  assert.equal(s.play.askTopic, false);
});

test('空白的、壞掉的題目不要；太多、太長的切掉', () => {
  assert.deepEqual(topics(['  紅色的\n 東西 ', '', '   ', null, 5, {}, { text: 7 }, { image: 'http://x/a.png' }]), [{ id: 't1', text: '紅色的 東西' }]);
  assert.equal(topics(['一', '二', '三', '四']).length, LIMIT.topics);
  assert.equal(topics(['很'.repeat(200)])[0].text.length, LIMIT.topic);
});

test('編號重複的題目會換一個，不然分不出選了哪一題', () => {
  const ids = topics([{ id: 't2', text: '一' }, '二', { id: 't2', text: '三' }]).map(t => t.id);
  assert.equal(new Set(ids).size, 3);
  assert.equal(ids[0], 't2');
});

test('打字打出來的題目就算長得像圖片路徑，也還是文字', () => {
  assert.deepEqual(topics([{ id: 'x', text: 'images/a.png' }]), [{ id: 'x', text: 'images/a.png' }]);
});

test('風格：認得的才留，以前的設定檔沒有就用預設的', () => {
  assert.equal(clean({ theme: 'glass' }).theme, 'glass');
  for (const theme of [undefined, null, 7, 'nope', 'toString']) assert.equal(clean({ theme }).theme, globalThis.DEFAULTS.theme);
  assert.equal(globalThis.Themes.LIST[0].id, globalThis.DEFAULTS.theme);
});
