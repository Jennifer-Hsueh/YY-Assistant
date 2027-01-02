import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, HelpCircle } from 'lucide-react';
import { isNative } from '../lib/platform';
import { useBeta } from '../lib/useBeta';
import { useLanguage } from '../context/LanguageContext';
import { SAFETY_ITEMS } from '../components/SafetyNotice';

// 使用說明(中英文;要修改直接改下面的 SECTIONS)
// section 的 beta:只在測試期間顯示;web:只在網頁版顯示
// item 可以是字串,或 { text, web: true }(只在網頁版顯示,例如付款相關)
const SECTIONS = {
  zh: [
    { title: '測試版', beta: true, items: [
      '目前是測試版，開放有限名額的測試者使用，測試期間可以使用全部功能。',
      '測試期間使用滿 5 天，正式上線後送你一年全功能。',
      '測試期間的資料會保留到正式版，不用重新開始；正式上線前會以公告通知。',
      '使用上遇到問題或有建議，歡迎用「設定 → 故障通報」告訴我們。',
    ] },
    { title: '開始使用', web: true, items: [
      'iPhone：用 Safari 開啟網站 → 點下方「分享」→「加入主畫面」，之後從主畫面的 YY手帳 圖示開啟。要收到通知，一定要從主畫面開啟。',
      'Android：用 Chrome 開啟網站 → 右上角選單 →「安裝應用程式」或「加到主畫面」。',
      '登入後會保持 7 天，超過時間會請您重新登入。',
    ] },
    { title: '安全提醒', items: SAFETY_ITEMS.zh.map(([, title, text]) => `${title}：${text}`) },
    { title: '首頁', items: [
      '一眼看到今天的行程、本月累積消費、預算、紀念日、墨箋絮語和小紙條。',
      '名字後面的小圓圖示是「本日心情」，點一下就能選今天的心情；還沒選時會直接展開九種天氣。',
      '右下角「＋」可以快速記一筆、新增行程或寫一則待辦記事。',
      '手機上按「＋」就是一句話助理：直接說一句話，例如「昨天午餐 120」或「明天下午三點開會」，系統會判斷是記帳、行程還是待辦，填好確認卡給你改；按「確認儲存」才會存。一句話說好幾件事（例如「記得買衛生紙然後午餐 150」）會拆成好幾張卡，可以一張一張存或按「全部儲存」。分不出是哪一種時，卡片會請你選。',
      '語音沒成功時會說明原因（沒有麥克風權限、沒聽到說話、沒有網路等）。iPhone 的網頁語音如果收不到聲音，會改成用鍵盤上的麥克風說，再按「帶入」；不想說話可以按「打字」或「改用表單手動輸入」。',
      '電腦上記一筆也可以用說的：按麥克風說「昨天午餐 120 用現金」，金額、日期、分類、帳戶會自動帶入，確認後再按「新增紀錄」。App 內不能直接錄音時，用手機鍵盤上的麥克風說，再按「帶入」。',
      '方案快到期或有重要公告時，首頁上方會出現提醒。',
      '畫面左下角偶爾會冒出小河狸，提醒你好友生日、紀念日或新的小紙條。點一下就會消失，同一句話一天只出現一次。',
    ] },
    { title: '記帳', items: [
      '建議先到「帳戶管理」建立現金、銀行、信用卡等帳戶，並填入目前金額。帳戶可以填銀行名稱（可從清單選或自己輸入），手機版可依銀行查看各帳戶餘額。',
      '信用卡：新增或編輯帳戶時選「信用卡」，填每月結算日和繳款截止日。帳戶列表會顯示本期帳單和繳款倒數，點一下可看本期帳單、未出帳金額和每期明細。從其他帳戶轉帳到這張卡就算繳款，繳清會顯示「已繳清」；可設定截止前幾天推播提醒，已繳清就不會提醒。',
      '「新增」記一筆收入或支出；「轉帳」在兩個帳戶之間移動金額；「編輯」可以修改或刪除。',
      '「管理分類」可以自訂分類和顏色；日曆檢視會用當天最高一筆支出的分類顏色標示。',
      '「循環」適合房租、訂閱等固定收支，到期會自動入帳。',
      '「統計分析」可以看每月摘要、設定每月預算，以及依條件分析。',
    ] },
    { title: '帳本與共同帳本', items: [
      '記帳頁上方可以切換帳本，例如「日常」「旅遊」「家用」。在「管理帳本」可以新增、改名或刪除帳本。',
      '分類是所有帳本共用的；帳戶、記帳、預算、循環記帳則是每本帳本各自分開。',
      '共同帳本：在「管理帳本」按帳本旁的人像＋，邀請好友加入。建立者和成員都可以邀請，一本最多 11 人。',
      '成員記帳時，其他成員會收到通知；列表上會顯示是誰記的。',
      '共同帳本不能刪除，只能「退出」；退出後仍可查看，但不能新增或修改。建立者退出時，帳本會交給最早加入的成員；沒有其他成員時，帳本會變成只能查看。',
      '建立者可以把成員移出帳本。',
    ] },
    { title: '行事曆與共同行程', items: [
      '新增行程時可以設定結束時間（可以跨日）、分類顏色和提醒時間。',
      '「循環行程」適合每週固定的課程、每月的繳費日等。',
      '可以切換月、週、年檢視：月曆上日期旁的小點代表當天有幾個行程（4 個以上是實心圓）；年檢視一次看 12 個月，行程越多顏色越深，點一天就跳到那個月。「查詢」可以找過去或未來的行程。',
      '常用範本：新增行程時按「存成範本」，會存下名稱、時間、分類、提醒和內容；下次點範本就能帶入，再選日期即可（每人最多 20 個）。',
      '共同行程：新增或編輯行程時邀請好友，對方在首頁按「加入」後就會出現在他的行事曆。所有成員都可以修改行程。',
    ] },
    { title: '紀念日與好友生日', items: [
      '到「行事曆 → 紀念日」新增。日期直接輸入 8 碼（例如 20201029）；勾選「不知道年份」時只要輸入 4 碼月日。',
      '可以選 16 種小圖示，紀念日會連同圖示顯示在行事曆上。',
      '可以設定「每年循環」、「顯示紀念年次」或「顯示年紀」；提醒可選不提醒、當天或前 3 天（前 3 天和當天都會提醒）。',
      '也可以邀請好友一起記同一個紀念日。',
      '好友生日：到「設定 → 生日」設定自己的生日、是否讓好友知道，以及要不要開啟「好友生日提醒」。好友公開的生日會自動列在紀念日頁。',
    ] },
    { title: '墨箋絮語', items: [
      '隨手記下待辦事項，完成後打勾。首頁只顯示還沒完成的項目。',
      '在首頁的墨箋絮語卡片輸入文字後，按 Enter 就會新增。',
      '新增或編輯時可以設定期限（只填日期＝當天，也可以加時間）和提醒。快到期顯示「今天到期」，過了顯示紅色「逾期」，首頁和列表都看得到；提醒時間到會推播通知（沿用行程通知的開關）。',
      '點任何一筆就能直接編輯。',
    ] },
    { title: '共用行事曆', items: [
      '在行事曆頁上方的選單點「管理共用行事曆」，建立一本（例如：家庭），再邀請好友加入。成員都能看到、新增、修改和刪除裡面的行程，有變動會推播通知其他成員。',
      '顯示方式可以選「疊在一起」（所有行事曆顯示在同一個月曆，用顏色區分）或「分開切換」（一次看一本）。',
      '建立者可以刪除整本或移出成員；成員可以退出。只想約一次的話，用新增行程時的「邀請好友」就好。',
      '要方案有行事曆功能才能建立、改名或改顏色。方案沒有行事曆的人可以被邀請加入，只要本子裡還有「有效成員」（方案有行事曆、7 天內上線過），就能照常新增和修改裡面的行程。',
      '有效成員都 5 天沒上線時，會通知所有成員；第 7 天仍沒有有效成員，這本就會解除共用，變成只能查看（資料保留，不會自動恢復）。想繼續一起用，請重新建立一本再邀請大家。',
    ] },
    { title: '月刊書櫃', items: [
      '每個月 1 號，小河狸會把上個月的記帳、行程、紀念日、心情、墨箋絮語和你發的文章整理成一本書，放上書櫃。書櫃在「小河狸的家」裡（網頁版在左側選單，手機版點右上角的沙發圖示），點房間裡的書櫃就能打開。',
      '每個月的封面和書背都不一樣（例如 1 月雪人、10 月萬聖節），年鑑是深藍色的。7 號以前是草稿：可以寫一句「我想對這個月說」，按「完成」就定稿；沒按的話 8 號會自動定稿。定稿後內容固定，不再變動。',
      { text: '定稿後可以下載 PDF（A5 大小）。', web: true },
      '書會從最小的書櫃開始放，放滿了小河狸會自動換一個更大的書櫃（共 6 款），舊的書櫃會留著，可以切換查看。',
      '每年 1 月 1 日，還會把去年整理成一本「年鑑」，和 12 月的月刊放在一起：年度收支與分類圓餅圖、每月支出、每個月的心情折線圖、每月一張日常時光、每月一句話、紀念日與行程、這一年發的所有文章，最後一頁寫給自己的話。1/7 以前可以寫給自己的話，1/8 自動定稿。',
    ] },
    { title: '小河狸的家', items: [
      '網頁版在左側選單，手機版點右上角的沙發圖示。房間裡的東西都可以點：',
      '月曆顯示今天的日期，點了看今天的行程；To Do 上的數字是還沒完成的待辦。',
      '窗外的天氣會跟著今天的心情變；相框會掛上一張日常時光的照片；點書櫃打開月刊書櫃；書桌上的書收著這一週的微光拾憶；木箱裡放著存下來的樹枝和棉花糖；點檯燈可以開關燈。',
      '點小河狸，牠會跟你說說今天的事。',
      '照顧小河狸：牠 06:00 起床、23:00 睡覺。肚子餓時頭上會冒出想著小魚的泡泡，點小魚就能餵牠；兩次至少隔 3 小時，一天最多 7 隻，每次吃完都會開心跳舞；每天 22:00～23:00 睡前牠會拿掃把打掃家裡。太久沒吃會摸肚子，再久會餓到躺在地上。房間下面會顯示今天吃了幾隻。',
      '記帳、新增行程各可以拿到 1 枝樹枝（一天最多 2 枝）；走廊另一頭的工地按「放 1 枝」或「全部放進去」，放滿 99 枝就蓋好一間新房間。寫墨箋絮語、微光拾憶或選今天的心情可以拿到棉花糖（一天最多 2 個）。點房間下面的「商店」：3 個棉花糖換一條新顏色的圍巾、5 個棉花糖買一件吊帶衣，買過的隨時可以換回來；「兌換」分頁 5 個棉花糖換 1 支棒棒糖；買東西前都會先問你一次。', '棒棒糖還可以這樣拿：連續 7 天有記錄（記帳、行程、墨箋絮語、微光拾憶、心情任一項）得 1 支；月刊寫了那本的一句話得 1 支（每本一次）。商店的「小帳本」分頁記著樹枝、棉花糖、棒棒糖每一筆的進出和剩下多少，也看得到樹枝放進了哪一間。',
      '超過一天沒來，房間會長蜘蛛網。到墨箋絮語把待辦打勾完成，每完成 1 件清掉 1 層；下次進房間，小河狸會走過去拿樹枝把網揮掉。',
      '點房間的地板，小河狸會走過去；點房間裡的東西會打開它，小河狸也會走到旁邊。小河狸在別的地方停超過 1 小時，會自己走回窗戶前。好幾天沒來時，牠會在房間裡走來走去等你，點牠一下就會開心跳起來。',
    ] },
    { title: '日常時光（完整版）', items: [
      '貼上生活裡的小照片，只有你自己看得到。網頁版在左側選單，手機版點右上角的相片圖示。小河狸的家的相框也會掛上一張。',
      '選日期、寫一句話（可不填），按「選照片」，一次可以選好幾張；同一天最多 9 張。',
      '同一天有好幾張時，會隨機挑一張當代表。點照片可以看大圖、切換同一天的其他照片或刪除。',
      '每個月的月刊「心情與時光」頁，有照片的日子會放上那天的照片，沒有照片就放心情圖示。',
      '日常時光是完整版的功能；換成其他方案後，已經貼的照片還看得到，但不能再新增。',
    ] },
    { title: '好友', items: [
      '到「社群 → 好友」查看自己的好友碼，可以複製、出示 QR Code 或分享邀請連結。',
      '輸入對方的好友碼送出邀請，對方接受後就成為好友。',
      '點好友的名字可以看他分享的文章（僅好友可見與公開・暱稱的文章；匿名和對你隱藏的文章不會出現）。',
      '好友旁的「⋯」可以解除好友、封鎖或檢舉。',
      '共同帳本、共同行程、共同紀念日都只能邀請好友，請先加好友。',
    ] },
    { title: '小紙條', items: [
      '在首頁的小紙條卡片按「寫一張」，可以傳給好友，以及共同帳本、共同行程、共同紀念日的成員，每張最多 25 個字。',
      '收到小紙條時會收到推播，不管在哪一頁都會直接跳出紙條，按「收下」才算看過；還沒看的紙條會算在右上角小鈴噹的數字裡，選單的「首頁」也會出現數字。',
      '跳出來的紙條可以直接「回一張」。首頁卡片上點開紙條，可以回覆、「收起來」（之後在「收起來」分頁可以拿出來）、「撕掉」或「封鎖」對方。紙條會一直保留，直到你撕掉為止。',
      '送出的紙條在對方還沒看之前可以收回。',
    ] },
    { title: '社群', items: [
      '進入社群會先看到使用規則，點上方的版名後開始瀏覽。',
      '「晴空與雨天」分享心情、「小編許願池」許願新功能，「微光拾憶」是只屬於自己的紀錄。',
      '公開範圍有四種：僅自己、公開・匿名、僅好友可見、公開・暱稱。每篇最多附 3 張照片。',
      '「公開・暱稱」的文章可以點作者的名字，看他的好友碼和他公開・暱稱的文章，也可以直接加好友。你自己用公開・暱稱發文時，別人也看得到你的好友碼。',
      '發文時可以「隱藏好友」：選擇對全部好友，或對特定好友隱藏這篇文章。',
      '各版上方可以切換「全部」或「好友」，只看好友的文章。',
      '「晴空與雨天」可以用小河狸回應：抱抱、加油、我懂、大笑、肯定。',
      '看到不當內容請按文章下方的「檢舉」，並選擇原因。心情低落需要協助時，請撥打安心專線。',
    ] },
    { title: '主題與語言', items: [
      '到「設定 → 介面設定」切換十一種配色：日暖米杏、櫻花粉霧、春芽嫩綠、湖水晴藍、薰衣草紫、檸檬奶黃、海風青綠、暮秋磚紅、霧柔暖灰，以及深色的午夜靛藍、墨夜時光。設定會跟著帳號，換裝置也一樣。',
      '畫面上方的「EN／中文」可以切換介面語言。',
    ] },
    { title: '通知', items: [
      '到「設定 → 通知設定」分別開啟帳務通知和行程通知，第一次開啟時請允許通知權限。',
      '共同帳本有人記帳、收到小紙條、好友與共同行程的邀請，也會用推播通知你。',
      'iPhone 需要 iOS 16.4 以上，而且要從主畫面開啟 YY手帳 才收得到通知。',
    ] },
    { title: '方案', items: [
      '註冊後三個月免費試用全部功能。',
      '試用結束或方案到期（含 7 天寬限期）後，改為免費的基本功能：記帳或行事曆二擇一，每個月可以換一次。',
      '到期前 30、10、3 天和當天，會用 Email 和 App 通知提醒您。',
      '目前的方案和到期日在「設定 → 我的方案」。',
      { text: '付費：轉帳後到網頁版「設定 → 我的方案」按「我已匯款，回報匯款資料」，填寫匯款日期、金額、方案和帳號末 5 碼，並勾選同意退費規則。確認入帳後會以公告通知您。', web: true },
    ] },
    { title: '資料與帳號', items: [
      '「設定 → 資料匯出 / 備份」可以匯出 Excel 或下載完整備份檔。',
      '忘記密碼：在登入頁點「忘記密碼？」，到信箱收重設連結（30 分鐘內有效）。',
      '修改 Email：設定 → 帳戶資訊，Email 旁按「編輯」，輸入新的 Email 和目前密碼。請用收得到信的信箱，忘記密碼時才收得到重設信。',
      '「設定 → 刪除帳號」會永久刪除帳號和所有資料，無法復原。你在共同帳本記過的帳會保留給其他成員，顯示為「已刪除的成員」。',
    ] },
    { title: '常見問題', items: [
      '邀請好友時名單顯示「咦？空的？」：代表你的好友都已經在這本帳本裡了，或是還沒有好友，先到「社群 → 好友」加好友。',
      '收不到重設密碼信：請檢查垃圾信匣；仍然沒有的話，請用「設定 → 故障通報」告訴我們。',
      '收不到通知：確認手機的通知權限已開啟，iPhone 請從主畫面開啟 YY手帳。',
      '其他問題或建議：歡迎使用「設定 → 故障通報」，或到「小編許願池」許願。',
    ] },
  ],
  en: [
    { title: 'Beta', beta: true, items: [
      'This is a beta open to a limited number of testers. You can use every feature during the beta.',
      'Use the app on 5 days during the beta and get one year of full access free after launch.',
      'Your data from the beta carries over to the full release. We will announce the launch ahead of time.',
      'If something goes wrong or you have ideas, tell us in Settings → Report an issue.',
    ] },
    { title: 'Getting started', web: true, items: [
      'iPhone: open the site in Safari → tap Share → Add to Home Screen, then open YY Assistant from your home screen. Notifications only work when opened from the home screen.',
      'Android: open the site in Chrome → menu → Install app or Add to Home screen.',
      'You stay logged in for 7 days, after which you will be asked to log in again.',
    ] },
    { title: 'Safety tips', items: SAFETY_ITEMS.en.map(([, title, text]) => `${title}: ${text}`) },
    { title: 'Home', items: [
      'See today’s events, this month’s spending, budgets, anniversaries, Ink Notes and little notes at a glance.',
      'The small circle after your name is your daily mood. Tap it to pick today’s mood; if you haven’t picked one yet, the nine weather icons open right away.',
      'Tap + at the bottom right to quickly add an entry, an event or a to-do.',
      'On a phone, “+” is the quick assistant: just say one sentence, e.g. “lunch 120 yesterday” or “meeting tomorrow 3pm”. It works out whether it’s an expense, an event or a to-do and fills in a card you can edit; nothing is saved until you tap Save. Several things in one sentence become several cards; save them one by one or tap Save all. If it can’t tell which kind, the card asks you to pick.',
      'If voice doesn’t work, the reason is shown (no microphone permission, nothing heard, no internet…). If web voice gets no sound on an iPhone, use the microphone on your keyboard instead and tap Fill in, or tap Type / Use the form instead.',
      'On a computer you can also speak an entry: tap the microphone and say “lunch 12 yesterday with cash”. The amount, date, category and account fill in; check them, then tap Add record. Where recording isn’t available (such as in the app), use your keyboard’s microphone and tap Fill in.',
      'Reminders appear at the top when your plan is about to end or there is an important announcement.',
      'A little beaver sometimes pops up at the bottom left to remind you of a friend’s birthday, an anniversary or a new little note. Tap it to close; each message appears once a day.',
    ] },
    { title: 'Ledger', items: [
      'Start by creating accounts (cash, bank, credit card) in Accounts with their current balances. You can add a bank name (pick from the list or type your own), and on mobile view balances by bank.',
      'Credit cards: when adding or editing an account, choose “Credit card” and enter the statement day and payment due day. The list shows the current bill and days left; tap it to see the current bill, unbilled spending and each billing period. A transfer from another account to the card counts as a payment, and it shows “Paid in full” once settled. You can get a push reminder a few days before the due day; no reminder is sent once it’s paid.',
      'Add records income or expenses, Transfer moves money between accounts, and Edit lets you change or delete entries.',
      'Manage categories to set your own categories and colors. The calendar view colors each day by its largest expense.',
      'Recurring is for fixed items like rent or subscriptions, recorded automatically when due.',
      'Statistics shows monthly summaries, lets you set monthly budgets, and analyzes by filters.',
    ] },
    { title: 'Ledgers and shared ledgers', items: [
      'Switch ledgers at the top of the Ledger page, for example Daily, Trip or Home. Add, rename or delete ledgers in Manage ledgers.',
      'Categories are shared by all ledgers; accounts, entries, budgets and recurring entries belong to each ledger.',
      'Shared ledgers: in Manage ledgers, tap the person+ icon next to a ledger to invite friends. Both the creator and members can invite, up to 11 people per ledger.',
      'When a member adds an entry, the others get a notification, and the list shows who recorded it.',
      'Shared ledgers can’t be deleted, only left. After leaving you can still view it but not change it. If the creator leaves, the earliest member takes over; with no other members, the ledger becomes view-only.',
      'The creator can remove members.',
    ] },
    { title: 'Calendar and shared events', items: [
      'When adding an event you can set an end time (multi-day is fine), a category color and a reminder.',
      'Recurring events are for weekly classes, monthly bill days and so on.',
      'Switch between month, week and year views. Dots next to a date show how many events it has (a solid dot means 4 or more); the year view shows all 12 months, darker on busier days, and tapping a day opens that month. Search finds past or future events.',
      'Templates: tap “Save as template” when adding an event to keep its name, time, category, reminder and note. Next time tap the template to fill them in, then pick a date (up to 20 templates).',
      'Shared events: invite friends when adding or editing an event. Once they tap Join on their home page, it shows in their calendar. Every member can edit the event.',
    ] },
    { title: 'Anniversaries and birthdays', items: [
      'Add them in Calendar → Anniversaries. Type the date as 8 digits (e.g. 20201029); with “Year unknown” ticked, type just 4 digits for month and day.',
      'Pick one of 16 little icons; anniversaries show on the calendar with their icon.',
      'Choose “Repeat every year”, “Show years” or “Show age”. Reminders: none, on the day, or 3 days before (also on the day).',
      'You can invite friends to share the same anniversary.',
      'Friends’ birthdays: in Settings → Birthday, set your birthday, whether friends can see it, and turn friends’ birthday reminders on or off. Birthdays your friends share are listed on the Anniversaries page.',
    ] },
    { title: 'Ink Notes', items: [
      'Jot down to-dos and check them off when done. Home shows only what’s left.',
      'When adding or editing you can set a due date (a day, or a day and time) and a reminder. “Due today” and a red “Overdue” show on Home and in the list; reminders arrive as push notifications (using the calendar notification setting).',
      'Tap any item to edit it.',
      'On the Ink Notes card on Home, type and press Enter to add.',
    ] },
    { title: 'Shared calendars', items: [
      'Open the menu at the top of the Calendar page, tap “Manage shared calendars”, create one (e.g. Family) and invite friends. Members can see, add, edit and delete its events, and others get a notification when something changes.',
      'Choose “Combined” to see every calendar on one month view (told apart by color), or “One at a time” to switch between them.',
      'The creator can delete the calendar or remove members; members can leave. For a one-off plan, just invite friends to a single event.',
      'Creating, renaming or recoloring a shared calendar needs a plan with the calendar. Members without it can still be invited, and can add and edit events as long as the calendar has an active member (a plan with the calendar, online in the last 7 days).',
      'If no active member has been online for 5 days, everyone gets a notice. If there is still none on day 7, the calendar stops being shared and becomes view only (nothing is deleted, and it does not switch back). To keep going, create a new shared calendar and invite everyone again.',
    ] },
    { title: 'Monthly Bookshelf', items: [
      'On the 1st of each month, Beaver gathers last month’s spending, events, anniversaries, moods, Ink Notes and your posts into a book on your shelf. The shelf is in Beaver’s home (left menu on the web, the armchair icon at the top right on mobile); tap the bookshelf in the room to open it.',
      'Each month has its own cover and spine (a snowman in January, Halloween in October), and the Yearbook is navy blue. Until the 7th it’s a draft: write a note to the month, and tap Finish. Otherwise it’s finalized automatically on the 8th, and its content stays fixed after that.',
      { text: 'Finalized books can be downloaded as an A5 PDF.', web: true },
      'Books start on the smallest shelf. When it’s full, Beaver brings a bigger one (6 designs in all); earlier shelves stay and you can switch between them.',
      'On January 1st, Beaver also makes a Yearbook of the past year and puts it next to December’s book: yearly income and spending with a category pie chart, monthly spending, a mood line for each month, a moment photo for each month, your monthly notes, anniversaries and events, every post you wrote that year, and a last page with a note to yourself. Write your note until Jan 7; it’s finalized on Jan 8.',
    ] },
    { title: "Beaver's home", items: [
      'Find it in the left menu on the web, or tap the armchair icon at the top right on mobile. Everything in the room can be tapped:',
      'The calendar shows today’s date; tap it to see today’s events. The number on the To Do note is how many to-dos are left.',
      'The weather outside follows today’s mood, the frame shows a photo from Daily moments, the bookshelf opens your monthly books, the book on the desk holds this week’s Glimmers, the chest keeps your saved twigs and cotton candy, and the lamp turns the light on and off.',
      'Tap Beaver to hear a little about your day.',
      'Caring for Beaver: it wakes at 6:00 and sleeps at 23:00. When it’s hungry, a bubble with a fish appears; tap the fish to feed it. Feeds are at least 3 hours apart, up to 7 a day, and Beaver dances after every fish. Between 22:00 and 23:00 it sweeps the house before bed. Wait too long and it rubs its tummy, then lies on the floor from hunger. Below the room you can see how many fish it ate today.',
      'A transaction and a new event each give a twig (up to 2 a day). In the building site down the hall, tap “Put 1” or “Put all”; 99 twigs finish a new room. Write an Ink Note, a Glimmer, or pick today’s mood to get cotton candy (up to 2 a day). In the Shop below the room, 3 cotton candies get a scarf in a new color and 5 get a pair of overalls (anything you have can be worn again anytime); on the Exchange tab 5 cotton candies make a lollipop. You’re always asked before anything is spent.', 'Lollipops also come from 7 days in a row with a record (a transaction, event, Ink Note, Glimmer or mood), and from writing the one-line message of a monthly book (once per book). The Ledger tab lists every twig, cotton candy and lollipop in and out, with what’s left and which room your twigs went into.',
      'Stay away for more than a day and cobwebs appear. Each to-do you check off in Ink Notes clears one layer; next time you visit, Beaver walks over and swipes it away with a twig.',
      'Tap the floor and Beaver walks there; tap things in the room to open them while Beaver walks over beside them. After an hour somewhere else, Beaver walks back to the window. If you’ve been away for days, Beaver paces the room waiting for you; tap it and it jumps for joy.',
    ] },
    { title: 'Daily moments (Complete plan)', items: [
      'Keep little photos from your days, just for you. On the web it’s in the left menu; on mobile, tap the photos icon at the top right.',
      'Pick a date, add a line if you like, then tap Choose photos. You can pick several at once, up to 9 per day.',
      'If a day has several photos, one is picked at random. Tap a photo to see it large, browse that day’s other photos, or delete it.',
      'In each monthly book, the “Moods & Moments” page shows that day’s photo, or your mood when there is no photo.',
      'Daily moments is part of the Complete plan. On other plans you can still see your photos, but not add new ones.',
    ] },
    { title: 'Friends', items: [
      'Go to Community → Friends to see your friend code. Copy it, show a QR code or share an invite link.',
      'Enter someone’s friend code to send a request; you become friends once they accept.',
      'Tap a friend’s name to see what they share (friends-only and nickname posts; anonymous posts and posts hidden from you don’t appear).',
      'Use “⋯” next to a friend to unfriend, block or report.',
      'Shared ledgers, events and anniversaries can only be shared with friends, so add friends first.',
    ] },
    { title: 'Little notes', items: [
      'Tap Write one on the Little notes card on Home to send a note of up to 25 characters to friends or people you share a ledger, event or anniversary with.',
      'You get a push notification for new notes, and they pop up on whatever page you are on. They count as read once you tap Keep it; unread notes are counted on the bell and on Home in the menu.',
      'Reply right from the pop-up. On the Home card, tap a note to Reply, Put away (take it out later from the Put away tab), Tear off, or Block the sender. Notes stay until you tear them off.',
      'You can take back a note you sent until the other person reads it.',
    ] },
    { title: 'Community', items: [
      'Opening Community shows the rules first. Tap a board name to start browsing.',
      'Sun & Rain is for feelings, Wishing Well for feature requests, and Glimmers is just for you.',
      'Four visibility options: private, public anonymous, friends only, and public with nickname. Up to 3 photos per post.',
      'On a public post with a nickname, tap the author’s name to see their friend code and their public posts with a nickname, and add them as a friend. When you post publicly with your nickname, others can see your friend code too.',
      'When posting you can hide the post from all friends or from chosen friends.',
      'Switch between All and Friends at the top of each board to see only friends’ posts.',
      'In Sun & Rain you can respond with little beavers: Hug, Cheer, I get it, Haha and Agree.',
      'Report inappropriate posts with the Report link below them. If you are feeling low and need help, please call a helpline.',
    ] },
    { title: 'Themes and language', items: [
      'Go to Settings → Interface to choose one of eleven color styles: Warm Beige, Cherry Blossom, Fresh Green, Lake Blue, Lavender, Lemon Cream, Ocean Breeze, Terracotta Red, Gentle Gray, or the dark Midnight Indigo and Midnight Ink. It follows your account on every device.',
      'Use EN / 中文 at the top to switch the language.',
    ] },
    { title: 'Notifications', items: [
      'Turn on ledger and calendar notifications in Settings → Notifications, and allow notifications when asked.',
      'You’ll also be notified about entries in shared ledgers, new little notes, and friend or event invitations.',
      'iPhone needs iOS 16.4 or later, and YY Assistant must be opened from the home screen to receive notifications.',
    ] },
    { title: 'Plans', items: [
      'Every feature is free for three months after you sign up.',
      'After the trial or when a plan ends (including a 7-day grace period), your account switches to free Basic: Ledger or Calendar, changeable once a month.',
      'We remind you by email and in the app 30, 10 and 3 days before your plan ends, and on the day.',
      'Your current plan and end date are in Settings → My plan.',
      { text: 'Paying: after transferring, go to Settings → My plan on the website and tap “I’ve paid. Report my transfer”. Enter the date, amount, plan and last 5 digits of your account, and agree to the refund policy. We will let you know once it’s confirmed.', web: true },
    ] },
    { title: 'Data and account', items: [
      'Settings → Export / backup lets you export to Excel or download a full backup.',
      'Forgot your password? Tap “Forgot password?” on the login page and check your email for a reset link (valid for 30 minutes).',
      'Change your email: Settings → Account, tap “Edit” next to your email, then enter the new email and your current password. Use an inbox you can receive mail at, so password reset emails reach you.',
      'Settings → Delete account permanently deletes your account and data. Entries you made in shared ledgers stay for the other members, shown as “Deleted member”.',
    ] },
    { title: 'FAQ', items: [
      'The invite list says “Huh? Nobody here?”: all your friends are already in this ledger, or you don’t have friends yet. Add friends in Community → Friends.',
      'No password reset email? Check your spam folder; if it’s still missing, tell us in Settings → Report an issue.',
      'Not getting notifications? Check that notifications are allowed on your phone; on iPhone, open YY Assistant from the home screen.',
      'Other questions or ideas? Use Settings → Report an issue, or make a wish in Wishing Well.',
    ] },
  ],
};

const UI = {
  zh: { title: '使用說明', terms: '使用條款', privacy: '隱私權政策' },
  en: { title: 'Help', terms: 'Terms of use', privacy: 'Privacy policy' },
};

export default function Help() {
  useEffect(() => { window.scrollTo(0, 0); }, []);
  const beta = useBeta();
  const { language } = useLanguage();
  const lang = language !== 'zh' ? 'en' : 'zh';
  const T = UI[lang];
  const sections = SECTIONS[lang].filter((s) => !(s.web && isNative) && !(s.beta && !beta?.active));

  return (
    <div className="mx-auto max-w-xl px-4 pt-4 pb-40 md:max-w-3xl md:px-8 md:py-10">
      <h1 className="page-title-row page-title mb-4 flex items-center gap-2 font-semibold">
        <HelpCircle className="h-5 w-5 md:hidden" style={{ color: 'var(--ink)' }} />
        {T.title}
      </h1>
      <div className="space-y-2">
        {sections.map((s, i) => (
          <details key={s.title} open={i === 0} className="group rounded-xl border border-border bg-card">
            <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm font-medium">
              {s.title}
              <ChevronDown className="h-4 w-4 text-muted-foreground transition-transform group-open:rotate-180" />
            </summary>
            <ul className="list-disc space-y-1.5 px-4 pb-4 pl-8 text-sm leading-relaxed text-foreground/90">
              {s.items.filter((it) => !(it.web && isNative)).map((it) => {
                const text = typeof it === 'string' ? it : it.text;
                return <li key={text}>{text}</li>;
              })}
            </ul>
          </details>
        ))}
      </div>
      <p className="mt-6 flex justify-center gap-4 text-xs text-muted-foreground">
        <Link to="/terms" className="underline">{T.terms}</Link>
        <Link to="/privacy" className="underline">{T.privacy}</Link>
      </p>
    </div>
  );
}
