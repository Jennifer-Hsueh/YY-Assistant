// 語音辨識(瀏覽器的 Web Speech API;Chrome、Edge、Safari 有,App 內多半沒有)
// 一定要在使用者點擊的當下呼叫 startSpeech(iPhone 規定),不能等 await 之後
export const SpeechRec = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null;
const LANG_TAG = { zh: 'zh-TW', en: 'en-US', ja: 'ja-JP' };

export function startSpeech({ language, onText, onEnd, onError }) {
  if (!SpeechRec) return null;
  let finalText = '';
  try {
    const rec = new SpeechRec();
    rec.lang = LANG_TAG[language] || 'zh-TW';
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;
    rec.onresult = (e) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i += 1) {
        const r = e.results[i];
        if (r.isFinal) finalText += r[0].transcript;
        else interim += r[0].transcript;
      }
      onText?.((finalText + interim).trim());
    };
    rec.onerror = (e) => onError?.(e.error);
    rec.onend = () => onEnd?.(finalText.trim());
    rec.start();
    return rec;
  } catch {
    return null;
  }
}
