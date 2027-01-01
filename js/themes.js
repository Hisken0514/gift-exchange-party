// 活動畫面的風格。這裡登記名字、字型和特效的樣子；顏色和動作在 css/themes.css，圖在 images/<代號>/。
// 每個資料夾的檔名都一樣：stage 場景、curtain 開場的佈景、sign 招牌、gift-1～6 禮物盒、best／worst 獎盃和煤炭、ballotbox 投票箱、thumb 設定頁的縮圖。
window.Themes = (function () {
  // bits 彩帶的樣子、colors 彩帶的顏色、spark 火花的顏色、light 佈景是暗的（火花可以發亮）、fps 動作一格一格的、garland 有花圈和燈泡、hud 有狀態列
  const GOLD = ['#8a5a14', '#dca94b', '#fff2c0'];
  // 第一個是設定還沒讀到時先用的，要和 js/defaults.js 的預設一樣，才不會閃一下
  const LIST = [
    { id: 'paper', name: '紙雕故事書', note: '一層一層的厚紙，像立體繪本', title: 'Huninn', fonts: 'Huninn',
      bits: 'cut', colors: [['#dd7867'], ['#8ea588'], ['#f0c067'], ['#8fb0c2'], ['#fffaf0'], ['#e7aaa4']], spark: '#f0c067' },
    { id: 'theater', name: '聖誕夜的劇場', note: '絨布幕、燈泡招牌、聚光燈', title: '"Noto Serif TC"',
      fonts: 'Noto+Serif+TC:wght@700;900&family=Playfair+Display:wght@700;900', garland: true,
      bits: 'foil', colors: [GOLD, GOLD, ['#5e0714', '#bb142f', '#ff9aa5'], ['#0d3624', '#20774f', '#9be3bc'], ['#b7a985', '#fff3da', '#ffffff']], spark: '#ffe3a0', light: true },
    { id: 'crayon', name: '蠟筆塗鴉', note: '十歲小朋友的圖畫紙，線條會抖', title: 'Iansui', fonts: 'Iansui',
      bits: 'doodle', fps: 12, colors: [['#ff7fb0'], ['#ffc928'], ['#58b9f2'], ['#7ccb4f'], ['#ff9440'], ['#a97be8']], spark: '#ffb800' },
    { id: 'flat', name: '雜誌插畫', note: '大地色塊、水粉質感，安靜留白', title: '"Noto Serif TC"', fonts: 'Noto+Serif+TC:wght@500;700;900&family=Playfair+Display:wght@700;900',
      bits: 'geo', colors: [['#b55d3c'], ['#8a9576'], ['#c9984c'], ['#7f8f99'], ['#efe2cc'], ['#6d5040']], spark: '#c9984c' },
    { id: 'glass', name: '彩色玻璃', note: '光從玻璃後面透過來，窗門會打開', title: '"Cactus Classical Serif"', fonts: 'Cactus+Classical+Serif&family=Playfair+Display:wght@700;900',
      bits: 'shard', colors: [['#e0263f'], ['#1fae62'], ['#2f6bff'], ['#ffb52e'], ['#a04be0'], ['#25c6c9']], spark: '#ffe9a8', light: true },
    { id: 'pixel', name: '電子寵物機', note: '九〇年代的像素螢幕，四種顏色', title: 'DotGothic16', fonts: 'DotGothic16',
      bits: 'pixel', fps: 12, colors: [['#f7bccb'], ['#a9dfc6'], ['#5a4a86'], ['#fff6e3']], spark: '#5a4a86', hud: true },
  ];
  const find = id => LIST.find(t => t.id === id) || LIST[0];
  let now = LIST[0];
  // 換風格：樣式看 <html data-theme>，字型用到才載
  function use(id) {
    now = find(id);
    document.documentElement.dataset.theme = now.id;
    if (!document.getElementById('font-' + now.id)) document.head.append(Object.assign(document.createElement('link'), { id: 'font-' + now.id, rel: 'stylesheet', href: `https://fonts.googleapis.com/css2?family=${now.fonts}&display=swap` }));
  }
  return { LIST, use, has: id => LIST.some(t => t.id === id), art: name => `images/${now.id}/${name}.webp`, get now() { return now; } };
})();
