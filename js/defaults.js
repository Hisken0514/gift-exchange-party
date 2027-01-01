// 預設內容：第一次打開，或在設定按「還原成範例」時用這份。
// 想讓別人一打開網頁就看到你的名單，改這個檔案就好。
//   topics 是每個人分到的題目，最多三個，也可以不放：
//   直接寫一句話就是文字；要用圖片，就把圖放進 images/ 資料夾，寫它的路徑。
window.DEFAULTS = {
  title: '聖誕禮物交換大會',
  highlight: '聖誕', // 標題裡要變金色的字
  host: '',
  theme: 'theater', // 風格：theater 劇場｜crayon 蠟筆｜flat 雜誌插畫｜paper 紙雕｜glass 彩色玻璃｜pixel 電子寵物機
  people: [
    { name: '小明', topics: ['images/samples/battery.svg', 'images/samples/clock.svg', 'images/samples/noodles.svg'] },
    { name: '小美', topics: ['images/samples/blanket.svg', 'images/samples/mitten.svg', '聞起來很香的東西'] },
    { name: '阿宏', topics: ['images/samples/coffee.svg', 'images/samples/laptop.svg', 'images/samples/shrimp.svg'] },
    { name: '佳佳', topics: ['images/samples/cactus.svg', 'images/samples/water.svg', 'images/samples/books.svg'] },
    { name: '婷婷', topics: ['images/samples/earphones.svg', 'images/samples/key.svg', '不插電也能玩很久的'] },
    { name: '阿傑', topics: ['images/samples/dumbbell.svg', 'images/samples/suitcase.svg', 'images/samples/wallet.svg'] },
    { name: '小魚', topics: ['images/samples/cat.svg', 'images/samples/moon.svg', '一百元以內最有誠意的'] },
    { name: '老王', topics: ['images/samples/hotpot.svg', 'images/samples/pudding.svg', 'images/samples/umbrella.svg'] },
    { name: '阿凱', topics: ['小時候最想要的', '按下去會有聲音的', '會讓媽媽問「買這個幹嘛」的'] },
    { name: 'Jason', topics: ['images/samples/sock.svg', 'images/samples/remote.svg', 'images/samples/puzzle.svg'] },
  ],
  rules: [
    '每個人分到三個題目，挑一個，照它的意思準備禮物',
    '禮物要全新的，活的東西不行',
    '打開誰準備的禮物，下一個就換誰抽',
    '全部抽完後投票，選出最好和最爛的禮物',
  ],
  penalties: ['大聲唱一首聖誕歌', '幫大家倒一輪飲料', '模仿在場的一個人'],
  play: {
    order: 'chain',           // chain：打開誰的禮物就換誰抽｜random：每次都重新抽人
    allowSelf: false,         // 可以抽到自己準備的禮物
    askTopic: true,           // 揭曉時問「是照哪一題準備的」
    votes: ['best', 'worst'], // 投票項目，照這個順序開票；空的就是不投票
    voteBy: 'ballot',         // ballot：輪流到電腦前投（匿名）｜hands：舉手，主持人計票
  },
};
