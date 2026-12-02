// 書背圖(public/bookshelf/spine/01–12、year;2026-12-03 換新圖 591×2481 = 50mm × 210mm)
// 月份已經印在圖上;程式只把年份寫在月份上面(中間那個長框裡,2026-12-03 依使用者給的樣張量的)
import { spineSrc } from '../../lib/book';

// 年份數字的中心高度(書背高度的比例)與字級(書背寬度的比例):樣張 591×2481 上數字高 57px、中心 y=1002
const YEAR_POS = 0.4039;
const YEAR_SIZE = 0.1395;

// w、h:顯示大小(px);small:書櫃上用小圖;minText:書背太窄時不寫字
export default function Spine({ ym, w, h, small = false, minText = 12 }) {
  return (
    <>
      <img src={spineSrc(ym, small)} alt="" draggable={false} crossOrigin="anonymous"
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block', pointerEvents: 'none' }} />
      {w >= minText && (
        <div style={{ position: 'absolute', left: 0, right: 0, top: h * YEAR_POS, transform: 'translateY(-50%)', textAlign: 'center',
          lineHeight: 1, color: '#595757', fontFamily: 'Arial, "Helvetica Neue", Helvetica, "Liberation Sans", sans-serif', fontWeight: 700, fontSize: w * YEAR_SIZE,
          letterSpacing: '.04em', fontVariantNumeric: 'lining-nums', whiteSpace: 'nowrap' }}>{ym.slice(0, 4)}</div>
      )}
    </>
  );
}
