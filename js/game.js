// 遊戲規則：只負責算「下一個狀態」，不碰畫面。每個函式收現在的狀態，回傳新的狀態。
//
//   status   playing 抽禮物 → done 全部抽完 → voting 投票 ⇄ results 開票 → end 總結
//   players  這一局的人 [{ id, name }]，下面提到「人」都是這個陣列的第幾個
//   boxes    boxes[k] = 第 k+1 號禮物是誰準備的（每局隨機）
//   picks    已經打開的禮物 [{ picker, box, topic }]；topic = 照哪一題準備（題目的 id），'' = 不指定，null = 還沒選
//   phase    draw 等著抽第一個人 → drawn 輪到 current 抽禮物 → reveal 揭曉
//   next     揭曉時就先算好的下一位 { current, chained }，null = 全部抽完
//   seed     亂數種子。存在狀態裡，所以按「上一步」再抽一次會得到一樣的結果，不能靠它重抽
//   vote     { list 要投的項目, at 現在第幾項, ballots 票, voted 投過的人, only 平手重投的禮物, round 第幾次重投, results }
(function (root) {
  function withRandom(g, fn) {
    let s = g.seed >>> 0;
    const random = () => { // mulberry32
      s = (s + 0x6D2B79F5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const out = fn(random);
    return { ...out, seed: s };
  }
  const anyOf = (list, random) => list[Math.floor(random() * list.length)];
  function shuffle(list, random) {
    const a = [...list];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  const everyone = g => [...g.players.keys()];
  const waiting = g => everyone(g).filter(i => !g.picks.some(p => p.picker === i)); // 還沒抽的人
  const closed = g => everyone(g).filter(k => !g.picks.some(p => p.box === k));     // 還沒打開的禮物

  // ---- 抽禮物 ----
  function start(people, play, seed = Math.floor(Math.random() * 2 ** 32)) {
    const g = {
      status: 'playing', startedAt: Date.now(), seed,
      play: { ...play, votes: [...play.votes] },
      players: people.map(p => ({ id: p.id, name: p.name })),
      picks: [], phase: 'draw', current: null, chained: false, next: null, vote: null,
    };
    return withRandom(g, random => ({ ...g, boxes: shuffle(everyone(g), random) }));
  }

  function drawPerson(g) {
    return withRandom(g, random => ({ ...g, phase: 'drawn', current: anyOf(waiting(g), random), chained: false }));
  }

  // 現在這個人能不能打開這一份：null = 可以，'self' = 自己準備的，'last' = 會害最後一個人只剩自己的禮物
  function blocked(g, box) {
    if (g.play.allowSelf) return null;
    if (g.boxes[box] === g.current) return 'self';
    const people = waiting(g).filter(i => i !== g.current), boxes = closed(g).filter(k => k !== box);
    return people.length === 1 && g.boxes[boxes[0]] === people[0] ? 'last' : null;
  }

  function open(g, box) {
    if (g.phase !== 'drawn' || !closed(g).includes(box) || blocked(g, box)) return null;
    const picks = [...g.picks, { picker: g.current, box, topic: null }];
    const left = waiting({ ...g, picks }), owner = g.boxes[box];
    return withRandom(g, random => {
      const chained = g.play.order === 'chain' && left.includes(owner);
      const next = left.length ? { current: chained ? owner : anyOf(left, random), chained } : null;
      return { ...g, picks, phase: 'reveal', next };
    });
  }

  function openRandom(g) {
    let box;
    const g2 = withRandom(g, random => { box = anyOf(closed(g).filter(k => !blocked(g, k)), random); return g; });
    return open(g2, box);
  }

  // 剛打開的這一份是照哪一題準備的；'' = 不指定
  function chooseTopic(g, topic) {
    return { ...g, picks: g.picks.map((p, i) => i === g.picks.length - 1 ? { ...p, topic } : p) };
  }

  function goOn(g) {
    return g.next
      ? { ...g, phase: 'drawn', current: g.next.current, chained: g.next.chained, next: null }
      : { ...g, status: 'done', phase: null, current: null, chained: false };
  }

  // ---- 投票 ----
  const byHands = g => g.play.voteBy === 'hands';
  const award = g => g.vote.list[g.vote.at];
  // 這一輪每個人要投哪幾項：輪流投第一輪一次投完；舉手和平手重投一次只處理一項
  const asking = g => byHands(g) || g.vote.round ? [award(g)] : g.vote.list;
  const options = g => g.vote.only || everyone(g);

  function startVote(g) {
    const list = g.play.votes;
    return { ...g, status: 'voting', vote: { list, at: 0, ballots: Object.fromEntries(list.map(k => [k, []])), voted: [], only: null, round: 0, results: {} } };
  }

  // 一個人投票：choices = { best: 禮物, worst: 禮物 }。票插在隨機位置，看不出是誰投的
  function cast(g, who, choices) {
    const v = g.vote;
    if (g.status !== 'voting' || v.voted.includes(who)) return null;
    const ballots = { ...v.ballots };
    for (const key of asking(g)) {
      if (!options(g).includes(choices[key])) return null;
      const list = [...ballots[key]];
      list.splice(Math.floor(Math.random() * (list.length + 1)), 0, choices[key]);
      ballots[key] = list;
    }
    return { ...g, vote: { ...v, ballots, voted: [...v.voted, who] } };
  }

  // 舉手計票：某一份加一票或減一票，總數不會超過人數
  function tally(g, box, step) {
    const v = g.vote, key = award(g), list = [...v.ballots[key]];
    if (step > 0) { if (list.length >= g.players.length) return null; list.push(box); }
    else { const i = list.indexOf(box); if (i < 0) return null; list.splice(i, 1); }
    return { ...g, vote: { ...v, ballots: { ...v.ballots, [key]: list } } };
  }

  const score = (votes, box) => votes.filter(b => b === box).length;

  // 開票：最高票只有一份就是得主；同票時 winners 是空的，要重投或並列
  function count(g) {
    const v = g.vote, key = award(g), votes = v.ballots[key];
    const top = Math.max(0, ...votes.map(b => score(votes, b)));
    const tied = [...new Set(votes)].filter(b => score(votes, b) === top).sort((a, b) => a - b);
    const result = { votes, tied, winners: tied.length === 1 ? tied : [], only: v.only, round: v.round };
    return { ...g, status: 'results', vote: { ...v, results: { ...v.results, [key]: result } } };
  }

  // 平手重投：清掉這一項的票，只留同票的禮物，每個人再投一次
  function revote(g) {
    const v = g.vote, key = award(g);
    return { ...g, status: 'voting', vote: { ...v, only: v.results[key].tied, round: v.round + 1, voted: [], ballots: { ...v.ballots, [key]: [] } } };
  }

  // 不重投，同票的並列
  function share(g) {
    const v = g.vote, key = award(g), r = v.results[key];
    return { ...g, vote: { ...v, results: { ...v.results, [key]: { ...r, winners: r.tied } } } };
  }

  // 下一項：輪流投的票早就投好了，直接開；舉手的要再問一輪。沒有下一項就到總結
  function nextAward(g) {
    const v = { ...g.vote, at: g.vote.at + 1, only: null, round: 0, voted: [] };
    if (v.at >= v.list.length) return { ...g, status: 'end' };
    const g2 = { ...g, status: 'voting', vote: v };
    return byHands(g) ? g2 : count(g2);
  }

  const GAME = {
    start, drawPerson, blocked, open, openRandom, chooseTopic, goOn,
    startVote, cast, tally, count, revote, share, nextAward,
    waiting, closed, asking, options, award, byHands, score,
  };
  if (typeof module !== 'undefined') module.exports = GAME; // 給 tests/ 用
  else root.GAME = GAME;
})(this);
