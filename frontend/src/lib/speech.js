// 語音辨識(瀏覽器的 Web Speech API;Chrome、Edge、Safari 有,App 內多半沒有)
// 一定要在使用者點擊的當下呼叫 startSpeech(iPhone 規定),不能等 await 之後
//
// batch167:修「第二次用語音像是沒聽到」——
// 1. 重複使用同一個辨識物件(iPhone 上每次 new 一個,前一個沒釋放麥克風,第二個會收不到聲音)
// 2. 上一次的事件晚到時不理它(以前會把新的這次標成「沒在聽」)
// 3. 如果某一次什麼都沒收到,下一次改用新的物件(兩種瀏覽器毛病都能避開)
export const SpeechRec = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null;
const LANG_TAG = { zh: 'zh-TW', en: 'en-US', ja: 'ja-JP' };
const QUIET_MS = 9000; // 開始後這麼久都沒收到任何字,就先停下來

let shared = null; // 重複使用的辨識物件
let current = null; // 目前這一次

export function startSpeech({ language, onText, onEnd, onError }) {
  if (!SpeechRec) return null;

  // 上一次還沒結束:放掉它,這次用新的物件(同一個物件不能同時 start 兩次)
  if (current && !current.ended) {
    current.dead = true;
    try { current.rec.abort(); } catch { /* ignore */ }
    shared = null;
  }

  const session = { rec: null, dead: false, ended: false, heard: false, userStop: false, timer: 0 };
  let finalText = '';
  try {
    const rec = shared || new SpeechRec();
    shared = rec;
    session.rec = rec;
    rec.lang = LANG_TAG[language] || 'zh-TW';
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;
    rec.onresult = (e) => {
      if (session.dead) return;
      session.heard = true;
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
      onError?.(e.error);
    };
    rec.onend = () => {
      if (session.dead) return;
      session.ended = true;
      clearTimeout(session.timer);
      // 這次什麼都沒收到(不是自己按停的):下次換新的物件
      if (!session.heard && !session.userStop) shared = null;
      onEnd?.(finalText.trim());
    };
    current = session;
    try {
      rec.start();
    } catch {
      // 重複使用的物件還沒完全停好:換一個新的再開始
      const fresh = new SpeechRec();
      ['lang', 'interimResults', 'continuous', 'maxAlternatives', 'onresult', 'onerror', 'onend'].forEach((k) => { fresh[k] = rec[k]; });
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
