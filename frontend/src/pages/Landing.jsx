import { Fragment, cloneElement, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useBeta } from '../lib/useBeta';
import { useLanguage, HTML_LANG } from '../context/LanguageContext';
import LanguageMenu from '../components/LanguageMenu';
import { THEME_LIST } from '../lib/theme';
import './landingBook.css';

// 入口頁(未登入的網頁訪客看到;已登入直接進手帳首頁,APP 版直接到登入頁)
// 一本可以翻的介紹書:封面 → 目次|序 → 六章(左頁文字、右頁畫面)→ 方案 → 版權頁|封底
// 截圖在 public/landing/book/(英文版在 public/landing/book/en/),用示範資料產生

const PRICES = [[null, null], [69, 728], [69, 728], [69, 728], [79, 848], [109, 1208]];

const COPY = {
  zh: {
    docTitle: 'YY手帳 Assistant｜把每一天，好好收進一本書裡',
    langSwitch: 'EN',
    toToc: '‹ 回目錄頁',
    login: '登入',
    cta: '免費開始',
    ctaFull: '測試名額已滿',
    betaLine: (limit, remaining) => `測試版・目前開放 ${limit} 位測試者，還有 ${remaining} 個名額`,
    betaFullLine: (limit) => `${limit} 位測試名額已滿，謝謝你的關注`,
    betaOpenLine: '測試版・歡迎註冊使用',
    betaPausedLine: '目前暫停開放註冊，謝謝你的關注',
    foundingLine: '🦫 測試期間使用滿 5 天，正式上線後送你一年全功能',
    cover: { kicker: 'A NOTEBOOK FOR EVERY DAY', title: ['YY', '手帳'], tag: ['把每一天，', '好好收進一本書裡'], by: '歪歪手帳', open: '翻開 →', aria: '翻開這本書' },
    prev: '← 上一頁',
    next: '下一頁 →',
    coverLabel: '封面',
    backLabel: '封底',
    zoom: '放大',
    zoomAria: (c) => `放大：${c}`,
    close: '關閉',
    tocRun: '目次',
    tocTitle: '目次',
    appendixMark: '附',
    treeAlt: '小河狸的樹屋',
    preface: {
      run: '序',
      title: '給正在好好過日子的你',
      intro: '這本小手帳裡，有幾樣東西會陪著你：',
      feats: ['記帳本，看清楚錢花去了哪裡', '行事曆，記住每個約定和紀念日', 'To Do 和小紙條，收下零碎的事和想說的話', '小河狸的家，照顧小河狸、把心情變成窗外的天氣', '每個月一本書，放進樹屋的書櫃'],
      paras: [
        '不用每天都記得很完整。忙的時候少寫一點，累的時候只選一個今天的心情，這樣就很好了。',
        '在這裡寫下的文章，不會有批評，也不會有責備。開心的、難過的、說不出口的，都可以放心寫下來；在這裡，你可以找到屬於自己的樹洞。',
        '你已經很努力了。剩下的，交給這本手帳慢慢收好。',
      ],
    },
    chapters: [
      { run: '第一章', title: '記帳，清清楚楚', paras: ['日常、旅行、家用，可以分成好幾本帳本記。帳戶依銀行排好，總資產一眼看懂；信用卡可以設成「允許負數」。', '記一筆可以直接用說的：「昨天午餐 120」，金額、日期、分類自動帶好；手機上點金額會跳出計算機。', '設好總預算和分類預算，快超支時會提醒你；房租、訂閱設成循環記帳，時間到自動入帳。', '和家人一起用的話，開一本共同帳本：誰記了哪一筆，一看就知道。'], figs: [['ledger', '記帳列表'], ['shared', '共同帳本']] },
      { run: '第二章', title: '行程與紀念日', paras: ['月曆、週曆都看得清楚，跨好幾天的旅行也排得下。循環行程可以設時間，到了會準時通知你。', '紀念日會倒數、算週年；好友的生日，小河狸會提早提醒。', '全家人的行程，可以放進同一本共用行事曆；共同行程也能邀請好友一起參加。'], figs: [['calendar', '行事曆・月曆檢視']] },
      { run: '第三章', title: 'To Do 與小紙條', paras: ['首頁的「墨箋絮語」是一張隨手的待辦清單：想到什麼就寫一行，按 Enter 新增，做完打個勾。', '「小紙條」是寫給重要的人的一句話，最多 25 個字。對方打開 App 時，紙條會輕輕跳出來；可以回覆、收下，或撕掉。', '「晚餐我買單」、「到家說一聲」，有些話不用長，記得說就好。'], figs: [['home2', '墨箋絮語與小紙條'], ['slip', '收到小紙條']] },
      { run: '第四章', title: '每個月，一本書', paras: ['每月一號，小河狸把上個月整理成一本月刊：本月概況、行事曆、心情月曆、生活照片，還有你寫下的文章。', '七號以前寫一句給這個月的話，它就會定稿。每個月有自己的封面和書背，封面寫著你的名字和一句溫馨小語；書從小書櫃開始放，放滿了自動換大一點的。也可以下載成 A5 的 PDF。', '每年一月，還會多一本年鑑：一整年的收支圓餅圖、十二個月的心情，和寫給自己的話。'], figs: [['bookshelf', '樹屋書櫃']] },
      { run: '第五章', title: '小河狸的家與日常時光', paras: ['小河狸住在樹屋裡。牠想吃小魚時頭上會冒出泡泡，點一下就能餵牠；記帳、新增行程拿樹枝，寫筆記、選心情拿棉花糖，把樹枝放進工地，放滿 99 枝就蓋好新房間。', '今天的心情會變成窗外的天氣；太久沒來，角落會長蜘蛛網，完成待辦，小河狸就會拿樹枝把它掃掉。點地板，牠會走過去。', '每天貼一張生活照片、寫一句話，就是「日常時光」。照片會掛在小河狸家的相框裡，也會收進月刊。'], figs: [['room', '小河狸的家'], ['moments', '日常時光']] },
      { run: '第六章', title: '溫柔的小社群', paras: ['在「晴空與雨天」說說今天的心情，大家會用 12 張小河狸貼圖抱抱你、幫你加油；在「微光拾憶」記下生活裡的小確幸。', '每一篇都可以選擇匿名、只給好友看，或只寫給自己。用暱稱發文時，喜歡你文章的人可以點你的名字加好友。'], figs: [['community', '晴空與雨天']] },
    ],
    plans: {
      run: '附錄',
      title: '方案與價格',
      head: ['方案', '月繳', '年繳'],
      free: '免費',
      rows: [
        ['基本功能', '記帳或行事曆二選一，每月可換一次'],
        ['進階 A', '記帳＋行事曆的基本功能'],
        ['進階 B', '記帳＋循環記帳、通知、本日心情、匯出備份'],
        ['進階 C', '行事曆＋循環行程、通知、本日心情、匯出備份'],
        ['進階＋社群', 'A／B／C 任一方案加購社群'],
        ['完整版', '全部功能，包含社群和日常時光'],
      ],
      unit: '單位：新台幣元。年繳 = 月費 × 12 − 100 元。',
      notesRun: '方案說明',
      notes: [
        ['先免費用三個月', '註冊後三個月，全部功能都能用。到期前 30 天、10 天、3 天和當天，都會提醒你。'],
        ['之後也能免費用', '試用結束後，改為基本功能：記帳或行事曆二選一，每個月可以換一次。資料不會被刪除，升級後馬上恢復。'],
        ['每個方案都有的', '多帳本、共同帳本、共用行事曆、紀念日、好友、小紙條、月刊書櫃、照顧小河狸、11 種配色。'],
        ['不會自動扣款', '用銀行轉帳付款，在「設定 → 我的方案」回報匯款，約 1～2 個工作天開通。到期後還有 7 天寬限期，功能照常。'],
      ],
    },
    colophon: {
      name: 'YY手帳 Assistant',
      lines: ['網頁版：yy-assistant-front.onrender.com', 'iPhone：用 Safari 開啟，點「分享」→「加入主畫面」', 'Android：用 Chrome 開啟，點選單 →「安裝應用程式」；App 即將在 Google Play 推出', '客服：happybusybeaver@gmail.com'],
      terms: '使用條款',
      privacy: '隱私權政策',
      deleteAcc: '刪除帳號',
      copy: '© 2026 歪歪手帳',
    },
    back: { kicker: 'THE END — AND YOUR FIRST PAGE', title: ['讀完了這本，', '換你寫自己的。'] },
    slip: { from: '小河狸傳來一張小紙條', msg: ['嗨！我是小河狸。', '我把每一天的小事，', '都好好收進這本手帳裡了。', '要不要一起翻開看看？'], sign: '小河狸', backFrom: '小河狸又傳來一張紙條', backExtra: '從今天開始，我陪你一起記。' },
  },
  en: {
    docTitle: 'YY Assistant | Every day, kept neatly in a book',
    langSwitch: '中文',
    toToc: '‹ Contents',
    login: 'Log in',
    cta: 'Start free',
    ctaFull: 'Beta is full',
    betaLine: (limit, remaining) => `Beta: open to ${limit} testers, ${remaining} spots left`,
    betaFullLine: (limit) => `All ${limit} beta spots are taken. Thanks for your interest`,
    betaOpenLine: 'Beta: sign-ups are open',
    betaPausedLine: 'Sign-ups are paused for now. Thanks for your interest',
    foundingLine: '🦫 Use it on 5 days during the beta, get 1 year of full access free after launch',
    cover: { kicker: 'A NOTEBOOK FOR EVERY DAY', title: ['YY', 'Assistant'], tag: ['Every day,', 'kept neatly in a book'], by: 'YY Assistant', open: 'Open →', aria: 'Open this book' },
    prev: '← Previous',
    next: 'Next →',
    coverLabel: 'Cover',
    backLabel: 'Back cover',
    zoom: 'Zoom',
    zoomAria: (c) => `Zoom in: ${c}`,
    close: 'Close',
    tocRun: 'CONTENTS',
    tocTitle: 'Contents',
    appendixMark: 'A',
    treeAlt: 'Beaver’s treehouse',
    preface: {
      run: 'PREFACE',
      title: 'For you, living each day well',
      intro: 'This little notebook keeps a few things for you:',
      feats: ['A ledger, to see where your money goes', 'A calendar, for every plan and anniversary', 'To Dos and little notes, for small tasks and kind words', 'Beaver’s home, where you care for Beaver and your mood becomes the weather', 'A book every month, on the treehouse shelf'],
      paras: [
        'You don’t have to write it all down every day. Write a little when you’re busy, and on tired days just pick today’s mood. That’s more than enough.',
        'What you write here meets no criticism and no blame. Happy things, sad things, things you can’t say out loud: write them freely. Here you’ll find a quiet place that is all yours.',
        'You’ve worked so hard already. Let this notebook keep the rest.',
      ],
    },
    chapters: [
      { run: 'CHAPTER I', title: 'Money, made clear', paras: ['Keep separate ledgers for daily life, trips and home. Accounts are grouped by bank so your total assets are clear at a glance, and a credit card can be allowed to go negative.', 'Just say it: “lunch 120 yesterday” fills in the amount, date and category. On a phone, tapping the amount opens a calculator.', 'Set budgets and you’ll be reminded before you overspend; rent and subscriptions can be recurring entries that add themselves on time.', 'Using it with family? Open a shared ledger and see who recorded what.'], figs: [['ledger', 'Ledger'], ['shared', 'Shared ledger']] },
      { run: 'CHAPTER II', title: 'Plans and anniversaries', paras: ['See the month or the week clearly, with room for trips that last several days. Recurring events can have a time, and you’ll be notified right on schedule.', 'Anniversaries count down and count the years, and Beaver reminds you of friends’ birthdays ahead of time.', 'Put the whole family’s plans in one shared calendar, and invite friends to join shared events.'], figs: [['calendar', 'Calendar, month view']] },
      { run: 'CHAPTER III', title: 'To Dos and little notes', paras: ['Ink Notes on Home is a quick to-do list: write a line when something comes to mind, press Enter to add it, and tick it off when it’s done.', 'A little note is one line, up to 25 characters, for someone who matters. It pops up gently when they open the app, and they can reply, keep it or tear it up.', '“Dinner’s on me.” “Text me when you’re home.” Some things don’t need many words.'], figs: [['home2', 'Ink Notes and little notes'], ['slip', 'A little note arrives']] },
      { run: 'CHAPTER IV', title: 'A book every month', paras: ['On the 1st, Beaver gathers last month into a book: an overview, your calendar, a mood calendar, daily photos and the posts you wrote.', 'Write a line to the month before the 7th and it’s finalized. Each month has its own cover and spine, with your name and a little quote on the cover; books start on a small shelf and move to bigger ones as it fills. You can download it as an A5 PDF.', 'Every January brings a yearbook too: a pie chart of the year’s money, twelve months of moods, and a note to yourself.'], figs: [['bookshelf', 'Treehouse bookshelf']] },
      { run: 'CHAPTER V', title: 'Beaver’s home and daily moments', paras: ['Beaver lives in a treehouse. When it’s craving fish, a bubble pops up; tap it to feed Beaver. Spending and events earn twigs, notes and moods earn cotton candy, and 99 twigs put into the building site make a new room.', 'Today’s mood becomes the weather outside. Stay away too long and cobwebs appear; finish your to-dos and Beaver sweeps them away with a twig. Tap the floor and Beaver walks over.', 'Post a photo of your day with a line of words, and that’s a daily moment. It hangs in the frame in Beaver’s home and goes into your monthly book.'], figs: [['room', 'Beaver’s home'], ['moments', 'Daily moments']] },
      { run: 'CHAPTER VI', title: 'A gentle community', paras: ['Share how you feel in Sun & Rain, and others reply with 12 Beaver stickers full of hugs and cheers. Keep small moments of joy in Glimmers.', 'Every post can be anonymous, for friends only, or just for yourself. Post under your nickname, and readers who like your writing can tap your name to add you as a friend.'], figs: [['community', 'Sun & Rain']] },
    ],
    plans: {
      run: '\u00a0',
      title: 'Plans and pricing',
      head: ['Plan', 'Monthly', 'Yearly'],
      free: 'Free',
      rows: [
        ['Basic', 'Budget or calendar, switch once a month'],
        ['Plus A', 'Basic budget and calendar'],
        ['Plus B', 'Budget, recurring, notifications, mood, export'],
        ['Plus C', 'Calendar, recurring, notifications, mood, export'],
        ['Plus + Community', 'Any Plus plan with community'],
        ['Complete', 'Everything, incl. community and daily moments'],
      ],
      unit: 'Prices in NT$. Yearly = monthly × 12 − 100.',
      notesRun: 'NOTES',
      notes: [
        ['Free for three months', 'Every feature is yours for three months after you sign up, with reminders 30, 10 and 3 days before it ends.'],
        ['Still free afterward', 'Then you move to Basic: budget or calendar, switch once a month. Your data is never deleted, and upgrading brings it all back.'],
        ['In every plan', 'Multiple and shared ledgers, shared calendars, anniversaries, friends, little notes, the monthly bookshelf, caring for Beaver and 11 color themes.'],
        ['Nothing renews automatically', 'Pay by bank transfer and report it in Settings → My plan; it’s activated in about 1–2 business days. There’s a 7-day grace period after it ends.'],
      ],
    },
    colophon: {
      name: 'YY Assistant',
      lines: ['Web: yy-assistant-front.onrender.com', 'iPhone: open in Safari, tap Share → Add to Home Screen', 'Android: open in Chrome, tap the menu → Install app. Coming soon to Google Play', 'Contact: happybusybeaver@gmail.com'],
      terms: 'Terms of use',
      privacy: 'Privacy policy',
      deleteAcc: 'Delete account',
      copy: '© 2026 YY Assistant',
    },
    back: { kicker: 'THE END — AND YOUR FIRST PAGE', title: ['You’ve read this one.', 'Now write your own.'] },
    slip: { from: 'Beaver sent you a little note', msg: ['Hi! I’m Beaver.', 'I’ve tucked all the little things', 'of every day into this notebook.', 'Want to open it with me?'], sign: 'Beaver', backFrom: 'Beaver sent another note', backExtra: 'From today, I’ll keep you company.' },
  },
  ja: {
    docTitle: 'YY手帳｜毎日を、一冊の本にていねいに',
    langSwitch: '日本語',
    toToc: '‹ 目次へ',
    login: 'ログイン',
    cta: '無料ではじめる',
    ctaFull: 'ベータ版は満員です',
    betaLine: (limit, remaining) => `ベータ版：${limit} 名まで参加できます（残り ${remaining} 名）`,
    betaFullLine: (limit) => `ベータ版の募集枠 ${limit} 名は満員になりました。ご関心ありがとうございます`,
    betaOpenLine: 'ベータ版：登録受付中',
    betaPausedLine: '現在、新規登録を一時停止しています。ご関心ありがとうございます',
    foundingLine: '🦫 ベータ期間中に 5 日使うと、正式リリース後に全機能を 1 年間プレゼント',
    cover: { kicker: 'A NOTEBOOK FOR EVERY DAY', title: ['YY', '手帳'], tag: ['毎日を、', '一冊の本にていねいに'], by: 'YY手帳', open: 'ひらく →', aria: 'この本をひらく' },
    prev: '← 前へ',
    next: '次へ →',
    coverLabel: '表紙',
    backLabel: '裏表紙',
    zoom: '拡大',
    zoomAria: (c) => `拡大：${c}`,
    close: '閉じる',
    tocRun: '目次',
    tocTitle: '目次',
    appendixMark: '付',
    treeAlt: 'ビーバーのツリーハウス',
    preface: {
      run: 'はじめに',
      title: 'ていねいに暮らすあなたへ',
      intro: 'この小さな手帳には、あなたに寄りそうものがいくつか入っています。',
      feats: ['家計簿：お金の行き先がはっきりわかる', 'カレンダー：約束も記念日も忘れない', 'To Do とひとことレター：細かな用事と伝えたい言葉を', 'ビーバーのおうち：お世話と、気分の天気', '毎月一冊の本：ツリーハウスの本棚へ'],
      paras: [
        '毎日きちんと書かなくても大丈夫。忙しい日は少しだけ、疲れた日は今日の気分をひとつ選ぶだけで十分です。',
        'ここに書いたことが、批判されたり責められたりすることはありません。うれしいことも、悲しいことも、口に出せないことも、安心して書いてください。ここは、あなただけの秘密の場所です。',
        'あなたはもう十分がんばっています。あとは、この手帳がゆっくり受け止めます。',
      ],
    },
    chapters: [
      { run: '第一章', title: '家計簿をすっきりと', paras: ['日々の生活、旅行、家族のお金。家計簿を何冊にも分けて記録できます。口座は銀行ごとに並び、総資産がひと目でわかります。', '話すだけで記帳：「昨日のランチ 120」で金額・日付・カテゴリが入ります。スマホでは金額をタップすると電卓が開きます。', '予算を決めておけば使いすぎる前にお知らせ。家賃やサブスクは繰り返し記録にすれば自動で記帳されます。', '家族と使うなら共有家計簿を。誰がどれを記録したか、すぐにわかります。'], figs: [['ledger', '家計簿'], ['shared', '共有家計簿']] },
      { run: '第二章', title: '予定と記念日', paras: ['月表示も週表示も見やすく、何日も続く旅行も入れられます。繰り返しの予定には時間を設定でき、時間になったらお知らせします。', '記念日はカウントダウンと周年を表示。友だちの誕生日は、ビーバーが前もって教えてくれます。', '家族みんなの予定は、ひとつの共有カレンダーにまとめられます。共有の予定に友だちを招待することもできます。'], figs: [['calendar', 'カレンダー・月表示']] },
      { run: '第三章', title: 'To Do とひとことレター', paras: ['ホームの「墨箋メモ」は、思いついたときに書けるやることリスト。一行書いて Enter で追加、終わったらチェックを入れます。', '「ひとことレター」は、大切な人に送るひとこと。25 文字まで書けます。相手がアプリを開くと、そっと飛び出します。返事を書く、受け取る、破る、を選べます。', '「晩ごはんはおごるね」「家に着いたら教えて」。短くても、伝えることが大切な言葉があります。'], figs: [['home2', '墨箋メモとひとことレター'], ['slip', 'レターが届いたとき']] },
      { run: '第四章', title: '毎月、一冊の本に', paras: ['毎月 1 日、ビーバーが先月を一冊の月刊ブックにまとめます。今月の概要、カレンダー、気分のカレンダー、写真、そしてあなたが書いた投稿。', '7 日までにその月へのひとことを書くと完成します。毎月ちがう表紙と背表紙で、表紙にはあなたの名前とやさしいひとこと。小さな本棚から並べはじめ、いっぱいになると大きな本棚に。A5 の PDF でダウンロードもできます。', '毎年 1 月には年鑑も。一年の収支の円グラフ、12 か月の気分、そして自分へのメッセージが入ります。'], figs: [['bookshelf', 'ツリーハウスの本棚']] },
      { run: '第五章', title: 'ビーバーのおうちと日々のひとコマ', paras: ['ビーバーはツリーハウスに住んでいます。お魚が食べたくなると吹き出しが出るので、タップして食べさせてあげましょう。記帳や予定で小枝、メモや気分でわたあめがもらえ、小枝を工事現場に 99 本置くと新しい部屋が建ちます。', '今日の気分が窓の外の天気に。しばらく来ないとすみにクモの巣ができ、ToDo を完了するとビーバーが小枝ではらってくれます。床をタップすると、そこまで歩いていきます。', '毎日一枚の写真とひとことを残せば、それが「日々のひとコマ」。写真はビーバーのおうちの写真立てに飾られ、月刊ブックにも入ります。'], figs: [['room', 'ビーバーのおうち'], ['moments', '日々のひとコマ']] },
      { run: '第六章', title: 'やさしいコミュニティ', paras: ['「晴れと雨」で今日の気持ちを話すと、みんなが 12 種類のビーバースタンプでハグや応援を届けてくれます。「ひかりのかけら」には、毎日の小さなしあわせを残しましょう。', '投稿ごとに、匿名・友だちのみ・自分だけ、を選べます。ニックネームで投稿すると、気に入った人があなたの名前から友だち申請できます。'], figs: [['community', '晴れと雨']] },
    ],
    plans: {
      run: '付録',
      title: 'プランと料金',
      head: ['プラン', '月払い', '年払い'],
      free: '無料',
      rows: [
        ['ベーシック', '家計簿かカレンダーのどちらか。毎月 1 回切り替え可'],
        ['アドバンス A', '家計簿＋カレンダーの基本機能'],
        ['アドバンス B', '家計簿＋繰り返し、通知、今日の気分、エクスポート'],
        ['アドバンス C', 'カレンダー＋繰り返し、通知、今日の気分、エクスポート'],
        ['アドバンス＋コミュニティ', 'A／B／C にコミュニティを追加'],
        ['コンプリート', 'すべての機能（コミュニティ、日々のひとコマを含む）'],
      ],
      unit: '単位：台湾ドル（TWD）。年払い = 月額 × 12 − 100。',
      notesRun: 'プランについて',
      notes: [
        ['最初の 3 か月は無料', '登録から 3 か月間、すべての機能を使えます。終了の 30 日前、10 日前、3 日前と当日にお知らせします。'],
        ['そのあとも無料で使えます', '無料期間が終わるとベーシックになります。家計簿かカレンダーのどちらかを選び、毎月 1 回切り替えられます。データは消えず、アップグレードするとすぐに戻ります。'],
        ['どのプランにもあるもの', '複数の家計簿、共有家計簿、共有カレンダー、記念日、友だち、ひとことレター、本棚、ビーバーのお世話、11 種類のカラー。'],
        ['自動で引き落とされません', 'お支払いは銀行振込です。「設定 → マイプラン」から振込を報告すると、1〜2 営業日で有効になります。期限後も 7 日間の猶予期間があります。'],
      ],
    },
    colophon: {
      name: 'YY手帳 Assistant',
      lines: ['ウェブ版：yy-assistant-front.onrender.com', 'iPhone：Safari で開き、「共有」→「ホーム画面に追加」', 'Android：Chrome で開き、メニュー →「アプリをインストール」。Google Play にも近日公開', 'お問い合わせ：happybusybeaver@gmail.com'],
      terms: '利用規約',
      privacy: 'プライバシーポリシー',
      deleteAcc: 'アカウントの削除',
      copy: '© 2026 YY手帳',
    },
    back: { kicker: 'THE END — AND YOUR FIRST PAGE', title: ['読み終えたら、', '次はあなたの番です。'] },
    slip: { from: 'ビーバーからひとことレターが届きました', msg: ['こんにちは、ビーバーです。', '毎日の小さなことを、', 'この手帳にしまっておきました。', 'いっしょにひらいてみませんか？'], sign: 'ビーバー', backFrom: 'ビーバーからもう一通', backExtra: '今日から、いっしょに書いていこうね。' },
  },
};

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];

// 介紹書可以換的 5 種配色(跟 App 的介面主題一樣)
const BOOK_THEMES = ['default', 'sakura', 'sprout', 'lake', 'lavender'];
const THEME_KEY = 'yy_landing_theme';
const THEME_PAL = {
  default: ['#FDF7EF', '#E9C39B', '#956440'],
  sakura: ['#FFF5F7', '#F2BFCD', '#A85473'],
  sprout: ['#F6FBF3', '#BFDCAF', '#57794D'],
  lake: ['#F3F8FC', '#B5D3E8', '#42799D'],
  lavender: ['#F8F5FC', '#D3C6EA', '#7862A5'],
};

// 手繪塗鴉(顏色跟著配色)
const DOODLES = {
  squiggle: ['0 0 120 24', <path key="p" d="M3 13 C 13 2, 23 23, 33 12 S 53 2, 63 12 S 83 23, 93 12 S 111 3, 117 11" />],
  loop: ['0 0 120 40', <path key="p" d="M3 31 C 20 31, 26 9, 41 11 C 56 13, 49 35, 37 31 C 25 27, 41 6, 63 14 C 81 21, 92 33, 117 18" />],
  arrow: ['0 0 100 40', <g key="p"><path d="M4 33 Q 50 2 92 22" strokeDasharray="3 7" /><path d="M82 13 L 93 22 L 80 28" /></g>],
  heart: ['0 0 24 24', <path key="p" d="M12 20.5 C 5 15, 2.5 11, 4.2 7.2 C 6 3.6, 10.6 4.3, 12 8 C 13.4 4.3, 18 3.6, 19.8 7.2 C 21.5 11, 19 15, 12 20.5Z" />],
  cloud: ['0 0 46 30', <path key="p" d="M9 26 Q 2 26 3 19.5 Q 4.5 13.5 11 14.6 Q 13 6.5 21 7.5 Q 28.5 3 33.5 10.5 Q 42 10 42 18 Q 44 26 35 26 Z" />],
  stars: ['0 0 60 40', <g key="p" className="fill"><path d="M14 4 C15 12, 17 14, 25 15 C17 16, 15 18, 14 26 C13 18, 11 16, 3 15 C11 14, 13 12, 14 4Z" /><path d="M44 18 C44.6 23, 46 24.4, 51 25 C46 25.6, 44.6 27, 44 32 C43.4 27, 42 25.6, 37 25 C42 24.4, 43.4 23, 44 18Z" /><circle cx="52" cy="8" r="2.4" /></g>],
  dots: ['0 0 60 60', <circle key="p" cx="30" cy="30" r="24" strokeDasharray="1 7" />],
  swirl: ['0 0 40 40', <path key="p" d="M20 21 C 20 18, 24 18, 24 21 C 24 25, 17 26, 16 21 C 15 15, 24 13, 27 19 C 30 26, 22 32, 15 29 C 7 25, 9 11, 20 9 C 30 8, 35 16, 34 22" />],
};
function Doodle({ kind, tone = 'a', style }) {
  const [vb, body] = DOODLES[kind];
  return <svg className={`yb-deco yb-doodle t-${tone}`} viewBox={vb} style={style} aria-hidden="true" fill="none" strokeLinecap="round" strokeLinejoin="round">{body}</svg>;
}
// d = [圖檔或塗鴉, 位置與大小, 旋轉, 顏色]
function Decos({ items }) {
  return items.map(([src, pos, rot = 0, tone], i) => {
    const style = { ...pos, transform: rot ? `rotate(${rot}deg)` : undefined };
    if (DOODLES[src]) return <Doodle key={i} kind={src} tone={tone} style={style} />;
    return <img key={i} className="yb-deco" src={src} alt="" aria-hidden="true" draggable="false" loading="lazy" style={style} />;
  });
}
const ST = (n) => `/stickers/${n}.webp`;
const BV = (n) => `/beaver/${n}.webp`;
const IC = (n) => `/anniv-icons/a${n}.png`;
// 各頁的小河狸、塗鴉與插圖(放在四周,不擋到字)
const DECO = {
  toc: [['stars', { right: 40, top: 34, width: 64 }, 0, 'b'], [BV('fish'), { left: 118, bottom: 16, width: 62 }, -8], ['squiggle', { left: 190, bottom: 30, width: 110 }, 0, 'a']],
  pref: [[ST('hug'), { right: 26, top: 18, width: 82 }, 6], ['loop', { left: 96, bottom: 18, width: 130 }, 0, 'b']],
  chapL: [
    [[ST('like'), { right: 24, top: 16, width: 86 }, 6], ['squiggle', { left: 96, bottom: 24, width: 120 }, 0, 'a']],
    [[ST('happy'), { right: 24, top: 16, width: 86 }, -5], ['heart', { left: 100, bottom: 22, width: 26 }, -10, 'a'], ['stars', { left: 136, bottom: 18, width: 46 }, 0, 'b']],
    [[ST('thanks'), { right: 24, top: 16, width: 86 }, 5], ['loop', { left: 96, bottom: 16, width: 120 }, 0, 'a']],
    [[BV('eat-01-think'), { right: 18, top: 6, width: 104 }, 0], ['swirl', { left: 98, bottom: 18, width: 34 }, 0, 'b'], ['squiggle', { left: 140, bottom: 28, width: 90 }, 0, 'a']],
    [[BV('walk-01'), { right: 16, top: 4, width: 106 }, 0], [BV('twig'), { left: 100, bottom: 20, width: 80 }, -6]],
    [[ST('cheer'), { right: 24, top: 16, width: 86 }, -6], ['heart', { left: 100, bottom: 22, width: 24 }, 8, 'a'], ['squiggle', { left: 132, bottom: 28, width: 90 }, 0, 'b']],
  ],
  chapR: [
    [[IC('21'), { left: 34, top: 24, width: 66 }, -8], [ST('excited'), { right: 22, bottom: 64, width: 96 }, 6], ['stars', { left: 44, bottom: 90, width: 58 }, 0, 'b']],
    [[IC('17'), { left: 34, top: 24, width: 66 }, -6], [IC('18'), { right: 34, top: 24, width: 62 }, 8], [ST('happy'), { left: 22, bottom: 60, width: 92 }, -5]],
    [[ST('touched'), { right: 22, bottom: 62, width: 94 }, 5], [IC('23'), { left: 38, top: 24, width: 62 }, -6], ['loop', { left: 30, bottom: 96, width: 100 }, 0, 'a']],
    [[IC('15'), { left: 40, top: 24, width: 60 }, -8], [IC('01'), { right: 36, top: 24, width: 62 }, 6], ['squiggle', { right: 40, bottom: 70, width: 100 }, 0, 'b']],
    [[BV('fish'), { left: 28, top: 24, width: 82 }, -10], [BV('cotton-candy'), { right: 30, top: 24, width: 62 }, 8], [BV('dance-02'), { left: 14, bottom: 42, width: 110 }, 0]],
    [[ST('hug'), { right: 20, bottom: 60, width: 96 }, 6], [IC('08'), { left: 40, top: 24, width: 62 }, -8], [IC('25'), { right: 36, top: 24, width: 56 }, 8], ['stars', { left: 46, bottom: 96, width: 56 }, 0, 'a']],
  ],
  planL: [[BV('lollipop'), { right: 30, top: 26, width: 56 }, 12], ['stars', { right: 94, top: 36, width: 44 }, 0, 'b']],
  planR: [[ST('thanks'), { right: 26, top: 22, width: 80 }, -4], ['squiggle', { right: 44, bottom: 26, width: 110 }, 0, 'a']],
  colo: [[BV('sleep-01'), { left: 70, top: 120, width: 220 }, 0], ['cloud', { right: 90, top: 92, width: 74 }, 0, 'b'], ['stars', { right: 150, top: 170, width: 54 }, 0, 'a'], [IC('16'), { right: 64, top: 214, width: 64 }, 0]],
};
const LAST = 9; // 0 = 封面,1～9 = 跨頁
// 內頁背景:每個跨頁一個月份(一路翻過四季),左頁、右頁用同一個月的不同背景(與月刊內頁同一組圖)
const SPREAD_BG = [['01', '01', '06'], ['03', '01', '08'], ['04', '04', '08'], ['05', '01', '08'], ['06', '04', '08'], ['07', '01', '08'], ['08', '04', '08'], ['10', '01', '03'], ['12', '04', '07']];
const pageBg = (spread, side) => { const [m, l, r] = SPREAD_BG[spread] || SPREAD_BG[0]; return { '--yb-bg': `url(/bookshelf/page/${m}/${side === 'l' ? l : r}.webp)` }; };
const LAST_POS = LAST * 2; // 以「頁」計:0 = 封面,1～18 = 內頁(手機一次一頁)
const NARROW = '(max-width: 760px)';
const BOOK_H = 720; // 內頁原始高度,整本書依螢幕等比例縮放,不用捲動

// 封面、封底:做成「收到小紙條」的樣子
function SlipNote({ from, sign, tilt, children }) {
  return (
    <div className="yb-slipwrap">
      <p className="yb-slip-from">📝 {from}</p>
      <div className="yb-slip" style={{ transform: `rotate(${tilt}deg)` }}>
        <span className="yb-slip-tape" aria-hidden="true" />
        <span className="yb-slip-fold" aria-hidden="true" />
        {children}
        <span className="yb-slip-sign">— {sign}</span>
      </div>
    </div>
  );
}

function CTA({ T, full, className = '' }) {
  if (full) return <span className={`yb-btn is-off ${className}`}>{T.ctaFull}</span>;
  return <Link to="/register" className={`yb-btn is-gold ${className}`}>{T.cta}</Link>;
}

export default function Landing() {
  const { language } = useLanguage();
  const beta = useBeta();
  const full = !!beta?.full;
  const en = language !== 'zh'; // 截圖：中文以外先用英文截圖
  const latin = language === 'en'; // 英文才把章名改成 CHAPTER
  const T = COPY[language] || COPY.en;
  // 介紹書的配色(最左邊 5 個小格子),跟 App 的主題一樣;截圖也換成那個配色
  const [theme, setTheme] = useState(() => { try { const v = localStorage.getItem(THEME_KEY); return BOOK_THEMES.includes(v) ? v : 'default'; } catch { return 'default'; } });
  useLayoutEffect(() => {
    const root = document.documentElement;
    const prev = root.getAttribute('data-theme');
    if (theme === 'default') root.removeAttribute('data-theme'); else root.setAttribute('data-theme', theme);
    try { localStorage.setItem(THEME_KEY, theme); } catch { /* ignore */ }
    return () => { if (prev) root.setAttribute('data-theme', prev); else root.removeAttribute('data-theme'); };
  }, [theme]);
  const shot = (name) => `/landing/book/${theme === 'default' ? '' : `${theme}/`}${en ? 'en/' : ''}${name}.webp`;

  const [pos, setPos] = useState(0); // 第幾頁(0 = 封面)
  const [dir, setDir] = useState('f');
  const [zoom, setZoom] = useState(null); // 放大中的截圖 [src, 說明]
  const [single, setSingle] = useState(() => typeof window !== 'undefined' && window.matchMedia(NARROW).matches); // 手機:一次一頁
  const [fit, setFit] = useState({ w: 1100, h: 800 }); // 書可以用的寬高
  const headRef = useRef(null);
  const betaRef = useRef(null);
  const pagerRef = useRef(null);
  const touch = useRef(null);

  const page = pos === 0 ? 0 : Math.ceil(pos / 2); // 第幾個跨頁
  const goTo = (p) => {
    const to = Math.max(0, Math.min(LAST_POS, p));
    if (to === pos) return;
    setDir(to > pos ? 'f' : 'b');
    setPos(to);
    setZoom(null);
  };
  // 電腦一次翻一個跨頁(停在左頁),手機一次翻一頁
  const step = (d) => (single ? goTo(pos + d) : goTo(Math.max(0, Math.min(LAST, page + d)) * 2 - 1));
  const atEnd = single ? pos === LAST_POS : page === LAST;

  useEffect(() => {
    const mq = window.matchMedia(NARROW);
    const on = () => setSingle(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  // 量出頂部列、測試提示、翻頁列以外剩下的高度,讓整頁放得下
  useLayoutEffect(() => {
    const measure = () => {
      const used = [headRef, betaRef, pagerRef].reduce((n, r) => n + (r.current?.offsetHeight || 0), 0);
      const narrow = window.matchMedia(NARROW).matches;
      const gaps = (narrow ? 14 : 22) * (betaRef.current ? 3 : 2) + (narrow ? 12 + 16 : 20 + 36) + 4;
      setFit({ w: window.innerWidth - (narrow ? 32 + 30 : 32 + 56), h: window.innerHeight - used - gaps });
    };
    measure();
    window.addEventListener('resize', measure);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    [headRef, betaRef, pagerRef].forEach((r) => r.current && ro?.observe(r.current));
    return () => { window.removeEventListener('resize', measure); ro?.disconnect(); };
  }, [beta?.active, language]);

  useEffect(() => {
    // 書用的字型只在入口頁載入
    const id = 'landing-book-font';
    if (!document.getElementById(id)) {
      const l = document.createElement('link');
      l.id = id;
      l.rel = 'stylesheet';
      l.href = 'https://fonts.googleapis.com/css2?family=Noto+Serif+TC:wght@400;500;600;900&family=Cormorant+Garamond:ital,wght@0,500;0,600;1,500&display=swap';
      document.head.appendChild(l);
    }
    return () => { document.title = 'YY手帳'; };
  }, []);
  useEffect(() => {
    // 日文版用日本的明朝體(漢字字形才是日本的寫法)
    const id = 'landing-book-font-ja';
    if (language !== 'ja' || document.getElementById(id)) return;
    const l = document.createElement('link');
    l.id = id;
    l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=Noto+Serif+JP:wght@400;500;600;900&display=swap';
    document.head.appendChild(l);
  }, [language]);
  useEffect(() => {
    document.title = T.docTitle;
    document.documentElement.lang = HTML_LANG[language] || 'zh-Hant';
  }, [T, language]);

  // 鍵盤:左右鍵翻頁,Esc 關閉放大
  useEffect(() => {
    const onKey = (e) => {
      if (e.target.closest?.('input, textarea, select')) return;
      if (zoom) { if (e.key === 'Escape') setZoom(null); return; }
      if (e.key === 'ArrowRight') step(1);
      if (e.key === 'ArrowLeft') step(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  useEffect(() => {
    if (!zoom) return undefined;
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = overflow; };
  }, [zoom]);

  // 手機左右滑動翻頁
  const onTouchStart = (e) => { const t = e.touches[0]; touch.current = [t.clientX, t.clientY]; };
  const onTouchEnd = (e) => {
    if (!touch.current) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - touch.current[0];
    const dy = t.clientY - touch.current[1];
    touch.current = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1);
  };

  let fig = 0;
  const figNo = T.chapters.map((c) => c.figs.map(() => ++fig));

  const figure = (name, caption, no) => (
    <figure key={name} className="yb-fig">
      <button type="button" className="yb-zoom" onClick={() => setZoom([shot(name), caption])} aria-label={T.zoomAria(caption)}>
        <img src={shot(name)} alt={caption} width="390" height="844" loading="lazy" decoding="async" />
      </button>
      <figcaption className="yb-cap"><b>Fig. {no}</b>{caption}</figcaption>
      <button type="button" className="yb-figact" onClick={() => setZoom([shot(name), caption])}>{T.zoom}</button>
    </figure>
  );

  const toc = [...T.chapters.map((c, i) => [ROMAN[i], c.title, 3 + i * 2]), [T.appendixMark, T.plans.title, 15]];

  const spreads = [
    // 1:目次|序
    [
      <div key="l" className="yb-page l">
        <div className="yb-run">{T.tocRun}</div>
        <h2 className="yb-h" style={{ marginBottom: 18 }}>{T.tocTitle}</h2>
        <ol className="yb-toc">
          {toc.map(([n, title, p]) => <li key={n}><span className="n">{n}</span>{title}<span className="p">{p}</span></li>)}
        </ol>
        <img className="yb-toc-art" src="/landing/book/treehouse.webp" alt={T.treeAlt} width="150" height="150" />
        <Decos items={DECO.toc} />
        <span className="yb-folio">1</span>
      </div>,
      <div key="r" className="yb-page r yb-pref">
        <div className="yb-run">{T.preface.run}</div>
        <h2 className="yb-h">{T.preface.title}</h2>
        <p className="yb-body" style={{ marginBottom: 8 }}>{T.preface.intro}</p>
        <ul className="yb-feat">{T.preface.feats.map((f) => <li key={f}><span>・</span>{f}</li>)}</ul>
        {T.preface.paras.map((p) => <p key={p} className="yb-body">{p}</p>)}
        <Decos items={DECO.pref} />
        <span className="yb-folio">2</span>
      </div>,
    ],
    // 2～7:各章(左頁文字、右頁畫面)
    ...T.chapters.map((c, i) => [
      <div key="l" className="yb-page l">
        <div className="yb-run">{latin ? '\u00a0' : c.run}</div>
        <span className="yb-chap">{latin ? c.run : `CHAPTER ${ROMAN[i]}`}</span>
        <h2 className="yb-h">{c.title}</h2>
        {c.paras.map((p) => <p key={p} className="yb-body">{p}</p>)}
        <Decos items={DECO.chapL[i]} />
        <span className="yb-folio">{3 + i * 2}</span>
      </div>,
      <div key="r" className="yb-page r is-center">
        {c.figs.length > 1
          ? <div className="yb-pair">{c.figs.map(([name, cap], k) => figure(name, cap, figNo[i][k]))}</div>
          : figure(c.figs[0][0], c.figs[0][1], figNo[i][0])}
        <Decos items={DECO.chapR[i]} />
        <span className="yb-folio">{4 + i * 2}</span>
      </div>,
    ]),
    // 8:方案與價格|方案說明
    [
      <div key="l" className="yb-page l">
        <div className="yb-phead">
          <div className="yb-run">{T.plans.run}</div>
          <span className="yb-chap">APPENDIX</span>
          <h2 className="yb-h">{T.plans.title}</h2>
        </div>
        <table className="yb-ptab">
          <thead><tr><th>{T.plans.head[0]}</th><th className="r">{T.plans.head[1]}</th><th className="r">{T.plans.head[2]}</th></tr></thead>
          <tbody>
            {T.plans.rows.map(([name, desc], k) => { const [m, y] = PRICES[k]; return (
              <tr key={name}>
                <td>{name}<div className="d">{desc}</div></td>
                {m ? <><td className="r num">{m}</td><td className="r num">{y.toLocaleString()}</td></> : <><td className="r">{T.plans.free}</td><td className="r">—</td></>}
              </tr>
            ); })}
          </tbody>
        </table>
        <p className="yb-pnote-unit">{T.plans.unit}</p>
        <Decos items={DECO.planL} />
        <span className="yb-folio">15</span>
      </div>,
      <div key="r" className="yb-page r">
        <div className="yb-phead"><div className="yb-big">{T.plans.notesRun}</div></div>
        <dl className="yb-pnote">
          {T.plans.notes.map(([dt, dd]) => <Fragment key={dt}><dt>{dt}</dt><dd>{dd}</dd></Fragment>)}
        </dl>
        <Decos items={DECO.planR} />
        <span className="yb-folio">16</span>
      </div>,
    ],
    // 9:版權頁|封底
    [
      <div key="l" className="yb-page l" style={{ justifyContent: 'flex-end' }}>
        <div className="yb-colo">
          <strong>{T.colophon.name}</strong>
          {T.colophon.lines.map((x) => <div key={x}>{x}</div>)}
          <div className="yb-colo-links">
            <Link to="/terms">{T.colophon.terms}</Link>
            <Link to="/privacy">{T.colophon.privacy}</Link>
            <Link to="/delete-account">{T.colophon.deleteAcc}</Link>
          </div>
          <div style={{ marginTop: 10 }} className="yb-muted">{T.colophon.copy}</div>
        </div>
        <Decos items={DECO.colo} />
        <span className="yb-folio">17</span>
      </div>,
      <div key="r" className="yb-page r yb-back">
        <Decos items={[[ST('happy'), { left: 26, bottom: 40, width: 104 }, -6], [ST('cheer'), { right: 24, top: 30, width: 90 }, 6], ['stars', { left: 44, top: 60, width: 60 }, 0, 'b'], ['heart', { right: 60, bottom: 120, width: 28 }, 12, 'a'], ['arrow', { right: 120, bottom: 60, width: 84 }, 0, 'a']]} />
        <SlipNote from={T.slip.backFrom} sign={T.slip.sign} tilt={2}>
          <span className="serif yb-slip-big">{T.back.title[0]}<br />{T.back.title[1]}</span>
          <span className="yb-slip-msg" style={{ marginTop: 14 }}>{T.slip.backExtra}</span>
        </SlipNote>
        <div className="yb-slip-acts"><CTA T={T} full={full} /></div>
      </div>,
    ],
  ];

  const label = pos === 0 ? T.coverLabel
    : single ? (pos === LAST_POS ? T.backLabel : `${pos} / ${LAST_POS - 1}`)
      : (page === LAST ? T.backLabel : `${page} / ${LAST - 1}`);
  // 等比例縮放:電腦是兩頁 1100 寬,手機一頁 440 寬,封面 500 寬
  const baseW = pos === 0 ? 500 : single ? 440 : 1100;
  const scale = Math.max(0.45, Math.min(1, fit.w / baseW, fit.h / BOOK_H));
  const turn = dir === 'b' ? 'yb-turn-b' : 'yb-turn-f';

  return (
    <div className="ybook" lang={COPY[language] ? HTML_LANG[language] : 'en'}>
      <div className="yb-themes" role="radiogroup">
        {BOOK_THEMES.map((n) => {
          const [bg, mid, main] = THEME_PAL[n];
          const name = THEME_LIST.find((x) => x.name === n)?.label[language] || n;
          return (
            <button key={n} type="button" role="radio" aria-checked={theme === n} aria-label={name} title={name}
              className={`yb-swatch ${theme === n ? 'is-on' : ''}`} onClick={() => setTheme(n)}
              style={{ background: `linear-gradient(135deg, ${bg} 0 34%, ${mid} 34% 67%, ${main} 67%)` }} />
          );
        })}
      </div>
      <Doodle kind="loop" tone="b" style={{ position: 'fixed', left: '8%', top: '18%', width: 140, opacity: 0.5 }} />
      <Doodle kind="stars" tone="a" style={{ position: 'fixed', right: '6%', top: '14%', width: 70, opacity: 0.6 }} />
      <Doodle kind="swirl" tone="a" style={{ position: 'fixed', left: '5%', bottom: '12%', width: 50, opacity: 0.5 }} />
      <Doodle kind="heart" tone="b" style={{ position: 'fixed', right: '9%', bottom: '16%', width: 30, opacity: 0.55 }} />
      <Doodle kind="cloud" tone="b" style={{ position: 'fixed', right: '18%', top: '6%', width: 60, opacity: 0.45 }} />
      <header ref={headRef} className="yb-head">
        <div className="yb-headl">
          <button type="button" className="yb-btn yb-totoc" onClick={() => goTo(1)} disabled={page <= 1} style={page <= 1 ? { visibility: 'hidden' } : undefined}>{T.toToc}</button>
          <button type="button" className="yb-brand" onClick={() => goTo(0)} aria-label="YY手帳"><b>YY手帳</b><i className="num">Assistant</i></button>
        </div>
        <nav className="yb-nav">
          <LanguageMenu className="yb-btn" style={{ border: 0, background: 'none', padding: '0 8px', color: 'var(--muted-foreground)' }} />
          <Link to="/login" className="yb-btn">{T.login}</Link>
          <CTA T={T} full={full} />
        </nav>
      </header>

      {beta?.active && (
        <div ref={betaRef} className="yb-beta">
          <div>{beta.open === false ? T.betaPausedLine : full ? T.betaFullLine(beta.limit) : beta.limit_on === false ? T.betaOpenLine : T.betaLine(beta.limit, beta.remaining)}</div>
          {!full && !beta.founding_closed && <div>{T.foundingLine}</div>}
        </div>
      )}

      <main onTouchStart={onTouchStart} onTouchEnd={onTouchEnd} className="yb-fit" style={{ width: baseW * scale, height: BOOK_H * scale }}>
        <div className="yb-scale" style={{ width: baseW, transform: `scale(${scale})` }}>
        {pos === 0 ? (
          <div key="cover" className={`yb-cover ${turn}`}>
            <Decos items={[[ST('hug'), { left: -6, bottom: 70, width: 118 }, -8], [BV('joy-06'), { right: -14, bottom: 34, width: 150 }, 0], [BV('fish'), { left: 30, top: 18, width: 70 }, -14], [BV('cotton-candy'), { right: 40, top: 6, width: 50 }, 14], ['stars', { right: 104, top: 28, width: 56 }, 0, 'b'], ['heart', { left: 120, bottom: 40, width: 28 }, -12, 'a'], ['squiggle', { left: 150, bottom: 22, width: 120 }, 0, 'b']]} />
            <SlipNote from={T.slip.from} sign={T.slip.sign} tilt={-2}>
              <span className="yb-slip-brand"><b className="serif">YY{latin ? ' Assistant' : '手帳'}</b>{!latin && <i className="num">Assistant</i>}</span>
              <span className="yb-slip-msg">{T.slip.msg.map((x) => <span key={x} style={{ display: 'block' }}>{x}</span>)}</span>
            </SlipNote>
            <div className="yb-slip-acts">
              <button type="button" className="yb-btn is-gold" onClick={() => goTo(1)} aria-label={T.cover.aria}>{T.cover.open}</button>
            </div>
          </div>
        ) : (
          single
            ? <div key={pos} className={`yb-spread is-single ${turn}`} style={pageBg(page - 1, (pos - 1) % 2 ? 'r' : 'l')}>{spreads[page - 1][(pos - 1) % 2]}</div>
            : <div key={page} className={`yb-spread ${turn}`}>{spreads[page - 1].map((el, k) => cloneElement(el, { style: { ...el.props.style, ...pageBg(page - 1, k ? 'r' : 'l') } }))}</div>
        )}
        </div>
      </main>

      <div ref={pagerRef} className="yb-pager">
        <button type="button" className="yb-btn" onClick={() => step(-1)} disabled={pos === 0} style={pos === 0 ? { visibility: 'hidden' } : undefined}>{T.prev}</button>
        <span className="num" aria-live="polite">{label}</span>
        <button type="button" className="yb-btn" onClick={() => step(1)} disabled={atEnd} style={pos === 0 || atEnd ? { visibility: 'hidden' } : undefined}>{T.next}</button>
      </div>

      {zoom && (
        <div className="yb-lb" role="dialog" aria-modal="true" aria-label={zoom[1]} onClick={() => setZoom(null)}>
          <div className="yb-lb-phone"><img src={zoom[0]} alt={zoom[1]} /></div>
          <button type="button" className="yb-btn" onClick={() => setZoom(null)}>{T.close}</button>
        </div>
      )}
    </div>
  );
}
