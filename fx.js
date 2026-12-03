/* 환율 자동 갱신: 모든 페이지가 같은 환율(원 / 외화 1단위)을 씀
   - 페이지 본문 스크립트보다 먼저 불러올 것(<script src="…/fx.js?v=배포번호">). 저장해 둔 최신 환율이 있으면 바로 적용해 첫 화면부터 그 값으로 그림
   - 무료 환율 API(open.er-api.com, 하루 1번 갱신)에서 받아 기기에 저장(localStorage 'honeymoon:fx')하고, 다음 갱신 시각이 지나면 다시 받음
     실패하면 jsDelivr의 currency-api로 한 번 더 시도, 그래도 안 되면 저장된 값 → 아래 기본값 순으로 씀
   - 공개 API: window.HoneyFX = { rates, man(금액), won(통화), note(), short(), onUpdate(fn) } */
(() => {
  const KEY = 'honeymoon:fx';
  const CODES = ['USD', 'EUR', 'AUD', 'NZD', 'CZK', 'HUF', 'MXN'];
  // 기본값: 자동 갱신 값을 한 번도 받지 못했을 때(첫 방문이 오프라인 등) 쓰는 값 — 2026.12.02 은행 매매기준율(USD·MXN은 개략값)
  const BASE = { rates: { USD: 1340, EUR: 1441, AUD: 878.54, NZD: 719.74, CZK: 59.16, HUF: 3.91, MXN: 73 }, at: Date.parse('2026-12-02T09:00:00+09:00') };
  const RETRY = 30 * 60e3; // 실패했을 때 다시 시도하는 간격
  const DAY = 24 * 3600e3;

  // MAN: 이미 만 원 단위인 금액 (man()에 { MAN: 54 }처럼 섞어 씀)
  const rates = { ...BASE.rates, MAN: 1e4 };
  let meta = { at: BASE.at, next: 0, live: false, failedAt: 0 };
  const listeners = [];

  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
  const save = v => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch {} };
  const valid = r => r && CODES.every(c => Number.isFinite(r[c]) && r[c] > 0);
  const round = v => v >= 100 ? Math.round(v * 100) / 100 : Math.round(v * 1e4) / 1e4; // HUF처럼 작은 값은 소수 넷째 자리까지

  function apply(r, m) {
    const changed = CODES.some(c => rates[c] !== r[c]);
    CODES.forEach(c => { rates[c] = r[c]; });
    meta = { ...meta, ...m };
    return changed;
  }
  const c0 = load();
  if (c0 && valid(c0.rates)) apply(c0.rates, { at: c0.at, next: c0.next || 0, live: true, failedAt: c0.failedAt || 0 });

  // 1차: open.er-api.com (미국 달러 기준 → 원화 교차 계산, 소수 자릿수가 원화 기준보다 정확)
  async function fromErApi() {
    const r = await fetch('https://open.er-api.com/v6/latest/USD', { cache: 'no-store' });
    const j = await r.json();
    if (j.result !== 'success') throw new Error('er-api');
    const krw = j.rates.KRW, out = {};
    CODES.forEach(c => { out[c] = round(krw / j.rates[c]); });
    return { rates: out, at: j.time_last_update_unix * 1000, next: j.time_next_update_unix * 1000 };
  }
  // 2차: jsDelivr currency-api (날짜 단위, 하루 1번)
  async function fromJsDelivr() {
    const r = await fetch('https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.min.json', { cache: 'no-store' });
    const j = await r.json(), u = j.usd, out = {};
    CODES.forEach(c => { out[c] = round(u.krw / (c === 'USD' ? 1 : u[c.toLowerCase()])); });
    const at = Date.parse(j.date + 'T00:00:00Z');
    return { rates: out, at, next: at + DAY + 3600e3 };
  }

  let busy = false;
  async function refresh(force) {
    const now = Date.now();
    if (busy || !navigator.onLine) return;
    if (!force && meta.live && now < meta.next) return; // 아직 다음 갱신 시각 전
    if (!force && meta.failedAt && now - meta.failedAt < RETRY) return;
    busy = true;
    try {
      let got = null;
      for (const f of [fromErApi, fromJsDelivr]) {
        try { got = await f(); if (valid(got.rates)) break; got = null; } catch { got = null; }
      }
      if (!got) { meta.failedAt = Date.now(); save({ ...(load() || {}), failedAt: meta.failedAt }); return notifyMeta(); }
      // 다음 갱신 시각이 이미 지난 값이면(공급처 지연) 1시간 뒤 다시 확인
      const next = Math.max(got.next || 0, Date.now() + 3600e3);
      const changed = apply(got.rates, { at: got.at, next, live: true, failedAt: 0 });
      save({ rates: got.rates, at: got.at, next, fetched: Date.now() });
      if (changed) listeners.forEach(fn => { try { fn(); } catch (e) { console.error(e); } });
      else notifyMeta();
    } finally { busy = false; }
  }
  // 값은 같고 표시(갱신 시각·실패 표시)만 바뀐 경우: 환율 문구 자리만 다시 씀
  function notifyMeta() { document.querySelectorAll('[data-fx-note]').forEach(el => { el.textContent = el.dataset.fxNote === 'short' ? short() : note(); }); }

  // 한국 시간 날짜·시각 문자열
  const kst = ms => {
    const d = new Date(ms + 9 * 3600e3);
    const p = n => String(n).padStart(2, '0');
    return { ymd: `${d.getUTCFullYear()}.${p(d.getUTCMonth() + 1)}.${p(d.getUTCDate())}`, md: `${d.getUTCMonth() + 1}/${d.getUTCDate()}`, hm: `${p(d.getUTCHours())}:${p(d.getUTCMinutes())}` };
  };
  const stale = () => Date.now() - meta.at > 2 * DAY; // 이틀 넘게 새 값을 못 받음
  // 긴 설명: 경비 표 아래 등 — "2026.12.03 09:02(한국 시간) 국제 시세 · 매일 자동 갱신"
  function note() {
    const t = kst(meta.at);
    if (!meta.live) return `${t.ymd} 은행 매매기준율(기본값 · 자동 갱신 전)`;
    return `${t.ymd} ${t.hm}(한국 시간) 국제 시세 · 매일 자동 갱신${stale() ? ' · 최신 값을 받지 못해 마지막 저장값' : ''}`;
  }
  // 짧은 설명: 메인 머리말·비교표 — "환율 12/3 09:02 기준 자동 반영"
  function short() {
    const t = kst(meta.at);
    if (!meta.live) return `환율 ${t.md} 기준(기본값)`;
    return `환율 ${t.md} ${t.hm} 기준 ${stale() ? '(최신 값 못 받음)' : '자동 반영'}`;
  }
  // { USD: 350, MAN: 54 } → 만 원 (반올림)
  const man = amounts => Math.round(Object.entries(amounts || {}).reduce((a, [c, n]) => a + n * (rates[c] || 0), 0) / 1e4);
  // '1,326.77원'처럼 통화 1단위의 원화 값 (unit: 100 HUF처럼 묶어 보일 때)
  const won = (code, unit = 1) => {
    const v = rates[code] * unit;
    return `${v.toLocaleString('ko-KR', { maximumFractionDigits: 2 })}원`;
  };

  window.HoneyFX = { rates, man, won, note, short, refresh, onUpdate: fn => listeners.push(fn), get live() { return meta.live; } };

  // 페이지가 다 그려진 뒤 받아 오기, 앱이 다시 앞으로 나오거나 다시 온라인이 될 때도 확인
  const kick = () => setTimeout(() => refresh(), 0);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', kick); else kick();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refresh(); });
  window.addEventListener('online', () => refresh());
})();
