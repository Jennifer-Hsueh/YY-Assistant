// 推播裝置的名稱(例如 Windows・Chrome、Android・App),讓測試通知看得出是哪一台
function deviceLabel() {
  if (typeof navigator === 'undefined') return '';
  const ua = navigator.userAgent || '';
  const os = /Android/i.test(ua) ? 'Android' : /iPhone|iPad/i.test(ua) ? 'iPhone' : /Windows/i.test(ua) ? 'Windows' : /Mac/i.test(ua) ? 'Mac' : '其他';
  const native = typeof window !== 'undefined' && window.Capacitor?.isNativePlatform?.();
  const app = native ? 'App' : /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox/.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : '瀏覽器';
  const home = !native && typeof window !== 'undefined' && window.matchMedia?.('(display-mode: standalone)').matches ? '（主畫面）' : '';
  return `${os}・${app}${home}`;
}

const BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';

// 登入過期(或 token 無效)時:清掉登入資料,通知 AuthContext 導回登入頁
export const SESSION_EXPIRED_KEY = 'yy_session_expired';
export const ACCOUNT_DISABLED_KEY = 'yy_account_disabled';

// 目前的帳本(記帳、帳戶、預算、循環記帳都依這本讀寫)
export const LEDGER_KEY = 'yy_ledger';

export function clearSession({ expired = false } = {}) {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  localStorage.removeItem(LEDGER_KEY);
  if (expired) sessionStorage.setItem(SESSION_EXPIRED_KEY, '1');
  window.dispatchEvent(new Event('yy:unauthorized'));
}

// 只解讀 JWT 的到期時間(不驗證簽章,驗證仍由後端負責)
export function isTokenExpired(token) {
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return typeof payload.exp === 'number' && payload.exp * 1000 <= Date.now();
  } catch {
    return true;
  }
}

function getToken() {
  return localStorage.getItem('token'); // ok in a real browser; PWA-safe (not an in-artifact context)
}

// 下載檔案(例如完整備份 ZIP):帶登入資訊,回傳 { blob, filename }
export async function downloadFile(path) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE_URL}${path}`, { headers });
  if (!res.ok) throw new Error(`download failed (${res.status})`);
  const m = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') || '');
  return { blob: await res.blob(), filename: m ? m[1] : 'download' };
}

async function request(path, { method = 'GET', body, auth = true } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  // 英文介面:後端錯誤訊息改回英文
  try { const l = localStorage.getItem('language'); if (l === 'en' || l === 'ja') headers['X-Lang'] = 'en'; } catch { /* ignore */ } // 後端還沒有日文,日文介面先回英文訊息
  if (auth) {
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  try { const ledger = localStorage.getItem(LEDGER_KEY); if (auth && ledger) headers['X-Ledger'] = ledger; } catch { /* ignore */ }
  // 使用者所在時區(小河狸的一天、每日獎勵上限依這個時區計算)
  try { const tz = Intl.DateTimeFormat().resolvedOptions().timeZone; if (auth && tz) headers['X-TZ'] = tz; } catch { /* ignore */ }

  let res;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    // 網路斷線或伺服器還在啟動(Render 免費方案閒置後要約 1 分鐘)
    const err = new Error('無法連線到伺服器，請稍後再試');
    err.code = 'NETWORK';
    throw err;
  }

  if (res.status === 204) return null;

  const data = await res.json().catch(() => ({}));

  if (res.status === 401 && auth) {
    // 帳號被停用:登入頁顯示停用說明,而不是「登入已逾時」
    if (data.code === 'ACCOUNT_DISABLED') sessionStorage.setItem(ACCOUNT_DISABLED_KEY, '1');
    clearSession({ expired: data.code !== 'ACCOUNT_DISABLED' });
  }
  if (!res.ok) {
    const err = new Error(data.error || (res.status >= 500 ? '伺服器發生錯誤，請稍後再試' : `操作失敗（${res.status}）`));
    err.status = res.status; // 429 = 嘗試次數過多
    err.code = data.code;
    err.data = data;
    // 方案不允許(例如到期後):重新讀取方案,畫面上的按鈕會跟著更新
    // 記住的帳本已經不存在(被刪除或換了帳號):回到預設帳本
    if (data.code === 'LEDGER_NOT_FOUND' && localStorage.getItem(LEDGER_KEY)) {
      localStorage.removeItem(LEDGER_KEY);
      window.dispatchEvent(new Event('yy:ledger-reset'));
    }
    // 記帳後帳戶會變成負數:跳出提醒視窗(NegativeBalanceModal)
    if (data.code === 'NEGATIVE_BALANCE') {
      err.account = data.account;
      window.dispatchEvent(new CustomEvent('yy:negative-balance', { detail: { account: data.account } }));
    }
        if (data.code === 'PLAN_REQUIRED') {
      window.dispatchEvent(new Event('yy:plan-changed'));
      window.dispatchEvent(new CustomEvent('yy:plan-locked', { detail: { feature: data.feature } }));
    }
    throw err;
  }
  return data;
}

export const api = {
  register: (email, password) => request('/auth/register', { method: 'POST', body: { email, password, accept_terms: true }, auth: false }),
  getBeta: () => request('/public/beta', { auth: false }),
  acceptTerms: () => request('/profile/accept-terms', { method: 'PUT' }),
  login: (email, password) => request('/auth/login', { method: 'POST', body: { email, password }, auth: false }),
  requestPasswordReset: (email) => request('/auth/forgot-password', { method: 'POST', body: { email }, auth: false }),
  resetPassword: (email, token, newPassword) =>
    request('/auth/reset-password', { method: 'POST', body: { email, token, newPassword }, auth: false }),

  listTransactions: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/transactions${qs ? `?${qs}` : ''}`);
  },
  createTransaction: (payload) => request('/transactions', { method: 'POST', body: payload }),
  updateTransaction: (id, payload) => request(`/transactions/${id}`, { method: 'PUT', body: payload }),
  deleteTransaction: (id) => request(`/transactions/${id}`, { method: 'DELETE' }),

  listAccounts: () => request('/accounts'),
  createAccount: (payload) => request('/accounts', { method: 'POST', body: payload }),
  transferBetweenAccounts: (payload) => request('/accounts/transfer', { method: 'POST', body: payload }),
  updateAccount: (id, payload) => request(`/accounts/${id}`, { method: 'PUT', body: payload }),
deleteAccount: (id) => request(`/accounts/${id}`, { method: 'DELETE' }),

  listEvents: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/events${qs ? `?${qs}` : ''}`);
  },
  createEvent: (payload) => request('/events', { method: 'POST', body: payload }),
  updateEvent: (id, payload) => request(`/events/${id}`, { method: 'PUT', body: payload }),
  deleteEvent: (id) => request(`/events/${id}`, { method: 'DELETE' }),

  listRecurringItems: () => request('/recurring-items'),
  createRecurringItem: (payload) => request('/recurring-items', { method: 'POST', body: payload }),
  updateRecurringItem: (id, payload) => request(`/recurring-items/${id}`, { method: 'PUT', body: payload }),
  deleteRecurringItem: (id) => request(`/recurring-items/${id}`, { method: 'DELETE' }),

  registerPushSubscription: (fcm_token) => request('/push-subscriptions', { method: 'POST', body: { fcm_token, device: deviceLabel() } }),
  unregisterPushSubscription: (fcm_token) => request('/push-subscriptions', { method: 'DELETE', body: { fcm_token } }),
  testPush: () => request('/push-subscriptions/test', { method: 'POST' }),
  listCategories: () => request('/categories'),
createCategory: (payload) => request('/categories', { method: 'POST', body: payload }),
updateCategory: (id, payload) => request(`/categories/${id}`, { method: 'PUT', body: payload }),
deleteCategory: (id) => request(`/categories/${id}`, { method: 'DELETE' }),
clearAllData: () => request('/categories/all-data', { method: 'DELETE' }),
listAnnouncements: () => request('/announcements'),
getAnnouncementStatus: () => request('/announcements/status'),
  markFriendsSeen: () => request('/friends/seen', { method: 'POST' }),
markAnnouncementsSeen: () => request('/announcements/seen', { method: 'POST' }),
dismissAnnouncementBanner: () => request('/announcements/banner-dismiss', { method: 'POST' }),
getProfile: () => request('/profile'),
updateProfile: (payload) => request('/profile', { method: 'PUT', body: payload }),
// 刪除自己的帳號(登入帳號);和刪除「記帳帳戶」的 deleteAccount 名稱分開,避免互相蓋掉
  deleteMyAccount: (password) => request('/auth/account', { method: 'DELETE', body: { password } }),
setBasicChoice: (choice) => request('/profile/basic-choice', { method: 'PUT', body: { choice } }),
submitBugReport: (payload) => request('/bug-reports', { method: 'POST', body: payload }),
getExchangeRate: (from, to) => request(`/exchange-rate?from=${from}&to=${to}`),

  exportData: () => request('/data/export'),
  importData: (payload) => request('/data/import', { method: 'POST', body: payload }),
  changePassword: (currentPassword, newPassword) => request('/auth/change-password', { method: 'POST', body: { currentPassword, newPassword } }),
  changeEmail: (newEmail, password) => request('/auth/change-email', { method: 'POST', body: { newEmail, password } }),
  listBudgets: () => request('/budgets'),
  saveBudget: (payload) => request('/budgets', { method: 'PUT', body: payload }),
  deleteBudget: (id) => request(`/budgets/${id}`, { method: 'DELETE' }),
  listMoods: (params = {}) => request(`/moods?${new URLSearchParams(params).toString()}`),
  setMood: (date, mood) => request(`/moods/${date}`, { method: 'PUT', body: { mood } }),
  // 小河狸養成
  getBeaver: () => request('/beaver'),
  feedBeaver: () => request('/beaver/feed', { method: 'POST' }),
  beaverTreat: () => request('/beaver/treat', { method: 'POST' }),
  beaverScarf: (scarf) => request('/beaver/scarf', { method: 'POST', body: { scarf } }),
  beaverOutfit: (outfit) => request('/beaver/outfit', { method: 'POST', body: { outfit } }),
  // batch189:棉花糖換棒棒糖、放樹枝進工地、小帳本
  beaverExchange: (n) => request('/beaver/exchange', { method: 'POST', body: { n } }),
  beaverPlace: (n) => request('/beaver/place', { method: 'POST', body: { n } }),
  beaverLog: ({ item, before } = {}) => request(`/beaver/log?${new URLSearchParams({ ...(item ? { item } : {}), ...(before ? { before } : {}) })}`),
  listNotes: (params = {}) => request(`/notes?${new URLSearchParams(params).toString()}`),
  createNote: (content, extra = {}) => request('/notes', { method: 'POST', body: { content, ...extra } }), // batch182:extra = 期限、提醒
  updateNote: (id, payload) => request(`/notes/${id}`, { method: 'PUT', body: payload }),
  deleteNote: (id) => request(`/notes/${id}`, { method: 'DELETE' }),
  listPosts: (params = {}) => request(`/community/posts?${new URLSearchParams(params).toString()}`),
  getCommunityStats: () => request('/community/stats'),
  createPost: (payload) => request('/community/posts', { method: 'POST', body: payload }),
  updatePost: (id, payload) => request(`/community/posts/${id}`, { method: 'PUT', body: payload }),
  uploadCommunityImage: (image, thumb) => request('/community/images', { method: 'POST', body: { image, thumb } }),
  deletePost: (id) => request(`/community/posts/${id}`, { method: 'DELETE' }),
  listComments: (id) => request(`/community/posts/${id}/comments`),
  createComment: (id, content) => request(`/community/posts/${id}/comments`, { method: 'POST', body: { content } }),
  deleteComment: (id) => request(`/community/comments/${id}`, { method: 'DELETE' }),
  reactToPost: (id, type) => request(`/community/posts/${id}/react`, { method: 'POST', body: { type } }),
  reportPost: (id, reason) => request(`/community/posts/${id}/report`, { method: 'POST', body: { reason } }),
  setWishStatus: (id, wish_status) => request(`/community/posts/${id}/status`, { method: 'PUT', body: { wish_status } }),
  // 紀念日、好友生日
  listPaymentReports: () => request('/payment-reports'),
  uploadPaymentProof: (image) => request('/payment-reports/proof', { method: 'POST', body: { image } }),
  createPaymentReport: (body) => request('/payment-reports', { method: 'POST', body }),
  deletePaymentReport: (id) => request(`/payment-reports/${id}`, { method: 'DELETE' }),
  listCalendars: () => request('/calendars'),
  // batch187:常用行程範本
  listEventTemplates: () => request('/event-templates'),
  createEventTemplate: (body) => request('/event-templates', { method: 'POST', body }),
  deleteEventTemplate: (id) => request(`/event-templates/${id}`, { method: 'DELETE' }),
  createCalendar: (body) => request('/calendars', { method: 'POST', body }),
  updateCalendar: (id, body) => request(`/calendars/${id}`, { method: 'PATCH', body }),
  deleteCalendar: (id) => request(`/calendars/${id}`, { method: 'DELETE' }),
  inviteToCalendar: (id, friendId) => request(`/calendars/${id}/invite`, { method: 'POST', body: { friend_id: friendId } }),
  acceptCalendarInvite: (id) => request(`/calendars/${id}/accept`, { method: 'POST' }),
  declineCalendarInvite: (id) => request(`/calendars/${id}/decline`, { method: 'POST' }),
  leaveCalendar: (id) => request(`/calendars/${id}/leave`, { method: 'POST' }),
  removeCalendarMember: (id, userId) => request(`/calendars/${id}/members/${userId}`, { method: 'DELETE' }),
  listBooks: () => request('/books'),
  getBook: (ym) => request(`/books/${ym}`),
  listMoments: (month) => request(`/moments?month=${month}`),
  createMoment: (body) => request('/moments', { method: 'POST', body }),
  deleteMoment: (id) => request(`/moments/${id}`, { method: 'DELETE' }),
  updateBook: (ym, body) => request(`/books/${ym}`, { method: 'PATCH', body }),
  finalizeBook: (ym) => request(`/books/${ym}/finalize`, { method: 'POST' }),
  listSlips: () => request('/slips'),
  slipContacts: () => request('/slips/contacts'),
  slipUnread: () => request('/slips/unread'),
  sendSlip: (body) => request('/slips', { method: 'POST', body }),
  readSlips: (ids) => request('/slips/read', { method: 'POST', body: { ids } }),
  hideSlip: (id, hidden = true) => request(`/slips/${id}/hide`, { method: 'POST', body: { hidden } }),
  deleteSlip: (id) => request(`/slips/${id}`, { method: 'DELETE' }),
  listAnniversaries: () => request('/anniversaries'),
  createAnniversary: (body) => request('/anniversaries', { method: 'POST', body }),
  updateAnniversary: (id, body) => request(`/anniversaries/${id}`, { method: 'PUT', body }),
  deleteAnniversary: (id) => request(`/anniversaries/${id}`, { method: 'DELETE' }),
  acceptAnniversary: (id) => request(`/anniversaries/${id}/accept`, { method: 'POST' }),
  declineAnniversary: (id) => request(`/anniversaries/${id}/decline`, { method: 'POST' }),
  removeAnniversaryMember: (id, userId) => request(`/anniversaries/${id}/members/${userId}`, { method: 'DELETE' }),
  // 共同行程
  listEventInvites: () => request('/events/invites'),
  acceptEventInvite: (id) => request(`/events/${id}/accept`, { method: 'POST' }),
  declineEventInvite: (id) => request(`/events/${id}/decline`, { method: 'POST' }),
  removeEventMember: (id, userId) => request(`/events/${id}/members/${userId}`, { method: 'DELETE' }),
  // 帳本
  listLedgers: () => request('/ledgers'),
  createLedger: (name) => request('/ledgers', { method: 'POST', body: { name } }),
  renameLedger: (id, name) => request(`/ledgers/${id}`, { method: 'PUT', body: { name } }),
  deleteLedger: (id) => request(`/ledgers/${id}`, { method: 'DELETE' }),
  inviteToLedger: (id, userId) => request(`/ledgers/${id}/members`, { method: 'POST', body: { user_id: userId } }),
  removeLedgerMember: (id, userId) => request(`/ledgers/${id}/members/${userId}`, { method: 'DELETE' }),
  acceptLedgerInvite: (id) => request(`/ledgers/${id}/accept`, { method: 'POST' }),
  declineLedgerInvite: (id) => request(`/ledgers/${id}/decline`, { method: 'POST' }),
  leaveLedger: (id) => request(`/ledgers/${id}/leave`, { method: 'POST' }),
  hideLedger: (id) => request(`/ledgers/${id}/hide`, { method: 'POST' }),
  // 好友
  getAuthor: (postId, before) => request(`/community/posts/${postId}/author${before ? `?before=${encodeURIComponent(before)}` : ''}`),
  getFriends: () => request('/friends'),
  newFriendCode: () => request('/friends/code', { method: 'POST' }),
  lookupFriend: (code) => request(`/friends/lookup?code=${encodeURIComponent(code)}`),
  requestFriend: (code) => request('/friends/requests', { method: 'POST', body: { code } }),
  acceptFriend: (id) => request(`/friends/${id}/accept`, { method: 'POST' }),
  removeFriend: (id) => request(`/friends/${id}`, { method: 'DELETE' }),
  blockUser: (id) => request(`/friends/${id}/block`, { method: 'POST' }),
  unblockUser: (id) => request(`/friends/blocks/${id}`, { method: 'DELETE' }),
  reportUser: (id, reason) => request(`/friends/${id}/report`, { method: 'POST', body: { reason } }),

};
