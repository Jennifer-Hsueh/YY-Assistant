// 提醒選項(分鐘):null 不提醒、0 準時、10/30/60 分鐘前、1440 一天前;
// 全天(行程或待辦期限只有日期):-480 = 當天早上 8 點、960 = 前一天早上 8 點
// batch182:行程與待辦共用;舊資料可能有不在選項裡的分鐘數,在合理範圍內照樣接受(編輯時才不會存不進去)
const REMIND_OPTIONS = [null, 0, 10, 30, 60, 1440, -480, 960];
const validRemind = (v) => v === undefined || REMIND_OPTIONS.includes(v) || (Number.isInteger(v) && v >= -1440 && v <= 10080);
module.exports = { REMIND_OPTIONS, validRemind };
