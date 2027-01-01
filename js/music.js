// 背景音樂：用瀏覽器合成 Jingle Bells（1857 年的老歌，沒有版權問題），不需要音樂檔
window.Music = (function () {
  const C = 261.63, D = 293.66, E = 329.63, F = 349.23, G = 392, BEAT = 0.27;
  const A = [[E,1],[E,1],[E,2],[E,1],[E,1],[E,2],[E,1],[G,1],[C,1.5],[D,.5],[E,4],[F,1],[F,1],[F,1.5],[F,.5],[F,1],[E,1],[E,1],[E,.5],[E,.5]];
  const MELODY = [...A, [E,1],[D,1],[D,1],[E,1],[D,2],[G,2], ...A, [G,1],[G,1],[F,1],[D,1],[C,4]];
  const BASS = [C, C, C, C, F, C, D, G, C, C, C, C, F, C, G, C];
  let audio = null, timer = null;

  function note(freq, at, length, volume, type) {
    const osc = audio.createOscillator(), gain = audio.createGain();
    osc.type = type; osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(volume, at + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0008, at + Math.max(length, 0.12));
    osc.connect(gain).connect(audio.destination);
    osc.start(at); osc.stop(at + length + 0.1);
  }
  function loop(mine) {
    if (audio !== mine) return; // 已經關掉了
    const t0 = audio.currentTime + 0.05;
    let t = t0;
    for (const [freq, beats] of MELODY) {
      note(freq, t, beats * BEAT, 0.16, 'triangle');
      note(freq * 2, t, beats * BEAT, 0.04, 'sine');
      t += beats * BEAT;
    }
    BASS.forEach((freq, i) => note(freq / 2, t0 + i * 4 * BEAT, 3.6 * BEAT, 0.1, 'sine'));
    for (let k = 0; k < (t - t0) / BEAT; k++) note(3200 + (k % 2) * 600, t0 + k * BEAT + BEAT / 2, 0.05, 0.015, 'square'); // 鈴鐺
    timer = setTimeout(() => loop(mine), (t - audio.currentTime - 0.15) * 1000);
  }
  // 開或關，回傳現在是不是開著
  function toggle() {
    if (audio) { audio.close(); audio = null; clearTimeout(timer); return false; }
    audio = new AudioContext();
    loop(audio);
    return true;
  }
  return { toggle };
})();
