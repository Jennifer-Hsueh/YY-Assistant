// 語音辨識(瀏覽器的 Web Speech API;Chrome、Edge、Safari 有,App 內多半沒有)
// 一定要在使用者點擊的當下呼叫 startSpeech(iPhone 規定),不能等 await 之後
//
// batch167:修「第二次用語音像是沒聽到」——
// 1. 重複使用同一個辨識物件(iPhone 上每次 new 一個,前一個沒釋放麥克風,第二個會收不到聲音)
// 2. 上一次的事件晚到時不理它(以前會把新的這次標成「沒在聽」)
// 3. 如果某一次什麼都沒收到,下一次改用新的物件(兩種瀏覽器毛病都能避開)
// batch170:iPhone/iPad(所有 iOS 瀏覽器都是 WebKit)有已知毛病(WebKit bug 321436):麥克風打開後收不到聲音,
// 最後回 aborted(使用者診斷碼「a x:aborted e」)。iOS 上不用網頁語音辨識,改用鍵盤上的麥克風(系統聽寫,正常)
// batch182:iOS 也先試網頁語音;收不到聲音(blocked)就標記 broken,之後這個頁面直接改用鍵盤麥克風
export const IS_IOS = typeof navigator !== 'undefined'
  && (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
export const SpeechRec = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition || null : null;

// 沒收到字的原因(給畫面顯示):denied 沒權限、nomic 找不到麥克風、network 連不上語音服務、
// nospeech 沒聽到說話、blocked 麥克風開了卻收不到聲音(iOS WebKit 毛病)、other 其他
export function failReason(trace) {
  const has = (x) => trace.some((t) => t.includes(x));
  if (has('not-allowed') || has('service-not-allowed')) return 'denied';
  if (has('audio-capture')) return 'nomic';
  if (has('network')) return 'network';
  if (has('no-speech')) return 'nospeech';
  if (has('aborted') || (IS_IOS && !trace.includes('s'))) return 'blocked';
  return 'other';
}
const LANG_TAG = { zh: 'zh-TW', en: 'en-US', ja: 'ja-JP' };
const QUIET_MS = 9000; // 開始後這麼久都沒收到任何字,就先停下來

let shared = null; // 重複使用的辨識物件
let current = null; // 目前這一次

// batch168:batch167 之後,使用者手機上第二次起還是收不到聲音(瀏覽器本身的毛病)。
// 偵測到「這次什麼都沒收到」就判定這個頁面的語音壞了,之後改用鍵盤上的麥克風(batch169 拿掉「之前聽得到」的條件)
export const speechStatus = { everHeard: false, broken: false, trace: '' };

export function startSpeech({ language, onText, onEnd, onError }) {
  if (!SpeechRec) return null;

  // 上一次還沒結束:放掉它,這次用新的物件(同一個物件不能同時 start 兩次)
  if (current && !current.ended) {
    current.dead = true;
    try { current.rec.abort(); } catch { /* ignore */ }
    shared = null;
  }

  const session = { rec: null, dead: false, ended: false, heard: false, userStop: false, timer: 0, trace: [] };
  const mark = (x) => { if (!session.dead) session.trace.push(x); };
  let finalText = '';
  try {
    const rec = shared || new SpeechRec();
    shared = rec;
    session.rec = rec;
    rec.lang = LANG_TAG[language] || 'zh-TW';
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;
    // 診斷用:記下瀏覽器給了哪些事件(a=開麥克風 s=有聲音 p=有說話 r=有字 x=錯誤 e=結束)
    rec.onaudiostart = () => mark('a');
    rec.onsoundstart = () => mark('s');
    rec.onspeechstart = () => mark('p');
    rec.onresult = (e) => {
      if (session.dead) return;
      if (!session.heard) mark('r');
      session.heard = true;
      speechStatus.everHeard = true;
      clearTimeout(session.timer);
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i += 1) {
        const r = e.results[i];
        if (r.isFinal) finalText += r[0].transcript;
        else interim += r[0].transcript;
      }
      onText?.((finalText + interim).trim());
    };
    rec.onerror = (e) => {
      if (session.dead) return;
      mark(`x:${e.error}`);
      onError?.(e.error);
    };
    rec.onend = () => {
      if (session.dead) return;
      session.ended = true;
      clearTimeout(session.timer);
      mark('e');
      speechStatus.trace = session.trace.join(' ');
      // 這次什麼都沒收到(不是自己按停的):下次換新的物件
      let reason = null;
      if (!session.heard && !session.userStop) {
        shared = null;
        reason = failReason(session.trace);
        // batch182:只有「麥克風開了卻收不到聲音」才判定語音壞了(單純沒說話不算)
        if (reason === 'blocked') speechStatus.broken = true;
      }
      onEnd?.(finalText.trim(), reason);
    };
    current = session;
    try {
      rec.start();
    } catch {
      // 重複使用的物件還沒完全停好:換一個新的再開始
      const fresh = new SpeechRec();
      ['lang', 'interimResults', 'continuous', 'maxAlternatives', 'onaudiostart', 'onsoundstart', 'onspeechstart', 'onresult', 'onerror', 'onend'].forEach((k) => { fresh[k] = rec[k]; });
      rec.onresult = null; rec.onerror = null; rec.onend = null;
      shared = fresh;
      session.rec = fresh;
      fresh.start();
    }
    const live = session.rec;
    session.timer = setTimeout(() => {
      if (!session.heard && !session.ended && !session.dead) { try { live.stop(); } catch { /* ignore */ } }
    }, QUIET_MS);
  } catch {
    // 物件壞掉了(例如還在跑):下次重新建立
    shared = null;
    current = null;
    return null;
  }

  // 給呼叫的地方用的:stop = 說完了,abort = 取消(之後的事件都不理)
  return {
    stop() {
      session.userStop = true;
      try { session.rec.stop(); } catch { /* ignore */ }
    },
    abort() {
      if (session.ended || session.dead) return;
      session.dead = true;
      session.ended = true;
      clearTimeout(session.timer);
      shared = null; // 正在跑的被取消,馬上再開始時用新的物件
      try { session.rec.abort(); } catch { /* ignore */ }
    },
  };
}
