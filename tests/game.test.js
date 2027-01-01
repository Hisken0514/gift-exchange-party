// 規則測試：在專案資料夾執行 node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const GAME = require('../js/game.js');

const PLAY = { order: 'chain', allowSelf: false, askTopic: true, votes: ['best', 'worst'], voteBy: 'ballot' };
const people = n => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: '人' + i }));

function playAll(g, pickBox = GAME.openRandom) {
  g = GAME.drawPerson(g);
  while (g.status === 'playing') {
    if (g.phase === 'drawn') g = pickBox(g);
    assert.ok(g, '不應該卡住');
    g = GAME.goOn(GAME.chooseTopic(g, 't1'));
  }
  return g;
}

test('每個人都抽到一份，而且不是自己的', () => {
  for (const n of [2, 3, 5, 10, 30]) for (let seed = 0; seed < 300; seed++) {
    const g = playAll(GAME.start(people(n), PLAY, seed));
    assert.equal(g.status, 'done');
    assert.equal(new Set(g.picks.map(p => p.picker)).size, n);
    assert.equal(new Set(g.picks.map(p => p.box)).size, n);
    g.picks.forEach(p => assert.notEqual(g.boxes[p.box], p.picker));
  }
});

test('自己點禮物盒也不會走到死路', () => {
  const firstAllowed = g => GAME.open(g, GAME.closed(g).find(k => !GAME.blocked(g, k)));
  for (const n of [2, 3, 4, 7]) for (let seed = 0; seed < 300; seed++) playAll(GAME.start(people(n), PLAY, seed), firstAllowed);
});

test('不能打開自己的、也不能打開已經開過的', () => {
  const g = GAME.drawPerson(GAME.start(people(5), PLAY, 1));
  const own = g.boxes.indexOf(g.current);
  assert.equal(GAME.blocked(g, own), 'self');
  assert.equal(GAME.open(g, own), null);
  const g2 = GAME.goOn(GAME.openRandom(g));
  assert.equal(GAME.open(g2, g2.picks[0].box), null);
});

test('接龍：打開誰準備的就換誰抽；那個人抽過了才重新抽人', () => {
  for (let seed = 0; seed < 200; seed++) {
    let g = GAME.drawPerson(GAME.start(people(8), PLAY, seed));
    while (g.status === 'playing') {
      g = GAME.openRandom(g);
      const owner = g.boxes[g.picks.at(-1).box], left = GAME.waiting(g);
      if (left.includes(owner)) assert.deepEqual(g.next, { current: owner, chained: true });
      else if (left.length) { assert.equal(g.next.chained, false); assert.ok(left.includes(g.next.current)); }
      else assert.equal(g.next, null);
      g = GAME.goOn(g);
    }
  }
});

test('關掉接龍就每次重新抽人；允許抽到自己的時候真的抽得到', () => {
  let selfs = 0;
  for (let seed = 0; seed < 200; seed++) {
    const g = playAll(GAME.start(people(4), { ...PLAY, order: 'random', allowSelf: true }, seed));
    selfs += g.picks.filter(p => g.boxes[p.box] === p.picker).length;
  }
  assert.ok(selfs > 50);
});

test('上一步再抽，結果一樣', () => {
  const g = GAME.drawPerson(GAME.start(people(10), PLAY, 42));
  assert.deepEqual(GAME.openRandom(g), GAME.openRandom(g));
});

const ready = (n, play = PLAY) => GAME.startVote(playAll(GAME.start(people(n), play, 7)));

test('輪流投票：一人一次投兩項，不能重複投，照順序開票', () => {
  let g = ready(3);
  assert.deepEqual(GAME.asking(g), ['best', 'worst']);
  g = GAME.cast(g, 0, { best: 1, worst: 2 });
  assert.equal(GAME.cast(g, 0, { best: 1, worst: 2 }), null);
  assert.equal(GAME.cast(g, 1, { best: 1 }), null);
  assert.equal(GAME.cast(g, 1, { best: 9, worst: 1 }), null);
  g = GAME.cast(g, 1, { best: 1, worst: 0 });
  g = GAME.count(GAME.cast(g, 2, { best: 0, worst: 0 }));
  assert.deepEqual(g.vote.results.best.winners, [1]);
  g = GAME.nextAward(g);
  assert.equal(g.status, 'results');
  assert.deepEqual(g.vote.results.worst.winners, [0]);
  assert.equal(GAME.nextAward(g).status, 'end');
});

test('平手：重投只剩同票的禮物，也可以直接並列', () => {
  let g = ready(4);
  [0, 0, 1, 1].forEach((best, who) => { g = GAME.cast(g, who, { best, worst: 3 }); });
  g = GAME.count(g);
  assert.deepEqual(g.vote.results.best.tied, [0, 1]);
  assert.deepEqual(g.vote.results.best.winners, []);
  assert.deepEqual(GAME.share(g).vote.results.best.winners, [0, 1]);
  let r = GAME.revote(g);
  assert.deepEqual(GAME.asking(r), ['best']);
  assert.equal(GAME.cast(r, 0, { best: 3 }), null);
  [0, 1, 1, 1].forEach((best, who) => { r = GAME.cast(r, who, { best }); });
  r = GAME.count(r);
  assert.deepEqual(r.vote.results.best.winners, [1]);
  r = GAME.nextAward(r); // 重投完，另一項的票還在
  assert.deepEqual(r.vote.results.worst.winners, [3]);
});

test('舉手計票：一項一項來，票數不超過人數', () => {
  let g = ready(3, { ...PLAY, voteBy: 'hands' });
  assert.deepEqual(GAME.asking(g), ['best']);
  assert.equal(GAME.tally(g, 0, -1), null);
  for (const box of [2, 2, 1]) g = GAME.tally(g, box, 1);
  assert.equal(GAME.tally(g, 0, 1), null);
  g = GAME.nextAward(GAME.count(g));
  assert.equal(g.status, 'voting');
  assert.deepEqual(GAME.asking(g), ['worst']);
});

test('沒有人投票也能繼續', () => {
  const g = GAME.count(ready(3));
  assert.deepEqual(g.vote.results.best, { votes: [], tied: [], winners: [], only: null, round: 0 });
  assert.equal(GAME.nextAward(g).status, 'results');
});
