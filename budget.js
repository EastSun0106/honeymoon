/* 예산 계산기: 경비·동선 화면의 <div data-budget="키"></div> 자리를 계산기로 채움
   - 페이지가 정의한 BUDGET = { air: [최소, 최대], rows: [{ label, man }] } (모두 1인 · 만 원, rows는 그때 환율로 계산되는 getter)를 기본값으로 씀
   - 항공권(슬라이더) · 항목별 금액 · 예비비를 바꾸면 1인·2인 합계를 바로 다시 계산
   - 바꾼 항목만 저장(손대지 않은 항목은 계속 환율을 따라감): { air: 숫자|null, rows: [숫자|null…], reserve: 숫자 }
   - 공유 코드가 있으면 메모와 같은 공유 문서(memo.js의 HoneyMemo, notes.budget_<키>)에 올려 함께 보는 사람과 같은 값을 씀
     없으면 이 기기에만 저장(localStorage 'honeymoon:budget:<키>'). 나중에 고친 쪽이 남음
   - [기본값으로]는 화면 안 확인 칸(브라우저 confirm은 iframe에서 막힐 수 있어 쓰지 않음)을 띄운 뒤 바꾼 값을 모두 지움(공유 중이면 함께 보는 사람에게도 적용)
   - [이전값으로]는 바로 앞 상태로 한 단계씩 되돌림(이 기기에서 한 변경 최대 30단계, 연달아 입력한 변경은 한 단계, 기본값으로 되돌린 것도 되돌림) */
(() => {
  const esc = s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const won = n => `${Math.round(n).toLocaleString()}만 원`;
  const LS = 'honeymoon:budget:';
  const load = k => { try { return JSON.parse(localStorage.getItem(LS + k)); } catch { return null; } };
  const save = (k, v) => { try { localStorage.setItem(LS + k, JSON.stringify(v)); } catch {} };
  const memo = () => window.HoneyMemo;
  const shared = () => !!(memo() && memo().hasCode());
  const sharedKey = k => 'budget_' + k;
  const pageTitle = () => (document.querySelector('.top h1')?.textContent || '').trim().replace(/\s*허니문.*$/, ''); // 알림 띠에 보일 여행지 이름
  const num = v => (v === null || v === undefined || v === '' || !Number.isFinite(+v)) ? null : Math.max(0, +v);

  const style = document.createElement('style');
  style.textContent = `
.budget { display: grid; gap: 10px; }
.budget .bg-air { display: grid; gap: 4px; }
.budget .bg-air label { display: flex; justify-content: space-between; align-items: baseline; font-size: .9rem; }
.budget input[type=range] { width: 100%; accent-color: var(--accent); }
.budget small { font-size: .72rem; color: var(--muted); }
.budget ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
.budget li { display: grid; grid-template-columns: minmax(0, 1fr) 76px auto; gap: 8px; align-items: center; font-size: .8rem; line-height: 1.4; }
.budget li em { font-style: normal; color: var(--muted); font-size: .74rem; }
.budget li.chg span::after { content: " · 수정"; color: var(--accent); font-size: .7rem; }
.budget input[type=number], .budget select {
  font: inherit; font-size: 16px; color: var(--ink); background: var(--bg); border: 1px solid var(--line); border-radius: 8px; padding: 3px 6px; min-height: 34px;
}
.budget input[type=number] { width: 100%; text-align: right; font-family: var(--f-mono); }
.budget .bg-res { display: flex; align-items: center; gap: 8px; font-size: .85rem; }
.budget .bg-sum { display: grid; gap: 2px; padding: 10px 12px; border-radius: 12px; background: var(--accent-bg); }
.budget .bg-sum div { display: flex; justify-content: space-between; align-items: baseline; font-size: .85rem; }
.budget .bg-sum b { font-family: var(--f-mono); }
.budget .bg-sum .two { font-size: 1rem; }
.budget .bg-sum .two b { font-size: 1.2rem; color: var(--accent); }
.budget .bg-foot { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px; }
.budget .bg-foot small { flex: 1 1 220px; }
.budget .bg-foot .bg-btns { margin-left: auto; }
.budget .bg-st { display: block; margin-top: 2px; }
.budget .bg-st.off { color: var(--warn, #b25a12); }
.budget .bg-foot .bg-btns { display: flex; gap: 6px; flex: none; }
.budget .bg-ask { display: grid; gap: 8px; padding: 10px 12px; border-radius: 12px; border: 1px solid var(--accent); background: var(--surface); font-size: .85rem; line-height: 1.5; }
.budget .bg-ask[hidden] { display: none; }
.budget .bg-ask div { display: flex; justify-content: flex-end; gap: 6px; }
.budget .bg-ask button { min-height: 34px; padding: 0 14px; border-radius: 8px; border: 1px solid var(--line); background: var(--surface); color: var(--ink); font: inherit; font-size: .82rem; cursor: pointer; }
.budget .bg-ask button.pri { background: var(--accent); border-color: var(--accent); color: #fff; font-weight: 700; }
.budget .bg-foot button:disabled { opacity: .45; cursor: default; }
.budget .bg-foot button { flex: none; white-space: nowrap; min-height: 30px; padding: 0 12px; border-radius: 8px; border: 1px solid var(--line); background: var(--surface); color: var(--muted); font: inherit; font-size: .78rem; cursor: pointer; }`;
  document.head.appendChild(style);

  // 바꾼 값(override) 읽기: 공유 값과 기기 값 중 나중 것. 예전 형식(전체 값 저장)은 기본값과 다른 항목만 남겨 옮김
  function clean(o, def) {
    if (!o || typeof o !== 'object') return { air: null, rows: def.rows.map(() => null), reserve: 0 };
    const rows = Array.isArray(o.rows) && o.rows.length === def.rows.length ? o.rows.map((n, i) => {
      const v = num(n);
      return o.v === 2 || v === null || v !== def.rows[i] ? v : null;
    }) : def.rows.map(() => null);
    let air = num(o.air);
    if (o.v !== 2 && air === def.air) air = null;
    return { air, rows, reserve: num(o.reserve) || 0 };
  }
  function current(key, def) {
    const local = load(key);                // { v: 2, o: {...}, at } 또는 예전 형식
    const lo = local && local.v === 2 ? { o: { ...local.o, v: 2 }, at: local.at } : local ? { o: local, at: 0 } : null;
    const s = shared() ? memo().get(sharedKey(key)) : null;
    if (s && (!lo || s.at >= lo.at)) {
      let o = null;
      try { o = s.text ? JSON.parse(s.text) : null; } catch {}
      return { o: clean(o && { ...o, v: 2 }, def), at: s.at, by: s.by };
    }
    return { o: clean(lo && lo.o, def), at: lo ? lo.at : 0, by: '' };
  }

  function build(box) {
    box.dataset.budgetReady = '1';
    if (typeof BUDGET === 'undefined') return; // 이 페이지에 경비 데이터가 없음
    const B = BUDGET, key = box.dataset.budget;
    const defaults = () => ({ air: Math.round((B.air[0] + B.air[1]) / 2 / 5) * 5, rows: B.rows.map(r => r.man) });
    const labels = B.rows.map(r => r.label);
    let def = defaults();
    let st = current(key, def);
    const lo = Math.floor(B.air[0] * 0.8 / 5) * 5, hi = Math.ceil(B.air[1] * 1.2 / 5) * 5;
    box.classList.add('budget');
    box.innerHTML = `<h3>예산 계산기 · 값을 바꿔 보세요 (1인 · 만 원)</h3>
      <div class="bg-air"><label for="bg-air">항공권 1인 <b class="mono" data-o="air"></b></label>
        <input id="bg-air" type="range" min="${lo}" max="${hi}" step="5" data-i="air">
        <small>예상 범위 ${B.air[0]}–${B.air[1]}만 원</small></div>
      <ul>${labels.map((l, i) => `<li><span>${esc(l)}</span><input type="number" min="0" step="1" inputmode="numeric" data-i="${i}" aria-label="${esc(l)} (만 원)"><em>만 원</em></li>`).join('')}</ul>
      <div class="bg-res"><label for="bg-res">예비비</label><select id="bg-res" data-i="reserve">${[0, 10, 15, 20].map(p => `<option value="${p}">${p ? `+${p}%` : '없음'}</option>`).join('')}</select></div>
      <div class="bg-sum"><div>1인 합계 <b data-o="one"></b></div><div class="two">2인 합계 <b data-o="two"></b></div></div>
      <div class="bg-foot"><small>기본값은 위 표의 예상 경비(항공권은 범위 가운데, 외화 항목은 그때 환율).<span class="bg-st"></span></small><span class="bg-btns"><button type="button" data-undo>이전값으로</button><button type="button" data-reset>기본값으로</button></span></div>
      <div class="bg-ask" role="alertdialog" hidden><p style="margin:0"></p><div><button type="button" data-ask-no>취소</button><button type="button" class="pri" data-ask-yes>기본값으로 되돌리기</button></div></div>`;
    const $ = s => box.querySelector(s);
    const val = () => ({
      air: st.o.air ?? def.air,
      rows: def.rows.map((d, i) => st.o.rows[i] ?? d),
      reserve: st.o.reserve,
    });
    const calc = () => {
      const v = val();
      const one = (v.air + v.rows.reduce((a, n) => a + (Number(n) || 0), 0)) * (1 + v.reserve / 100);
      $('[data-o="air"]').textContent = won(v.air);
      $('[data-o="one"]').textContent = won(one);
      $('[data-o="two"]').textContent = won(one * 2);
      box.querySelectorAll('li').forEach((li, i) => li.classList.toggle('chg', st.o.rows[i] !== null));
      undoBtn();
      status();
    };
    const fill = () => {
      const v = val();
      $('[data-i="air"]').value = v.air;
      box.querySelectorAll('input[type=number]').forEach(el => { el.value = v.rows[+el.dataset.i]; });
      $('[data-i="reserve"]').value = v.reserve;
      calc();
    };
    // 공유 상태 표시 (메모 칸과 같은 형식)
    function status() {
      const el = $('.bg-st'); if (!el) return;
      const m = memo();
      if (!shared()) { el.textContent = ' 바꾼 값은 이 기기에만 저장됩니다(메모 공유 코드를 넣으면 함께 봄).'; el.classList.remove('off'); return; }
      const pend = m.isPending(sharedKey(key)), on = m.isOnline();
      el.classList.toggle('off', !on);
      el.textContent = pend ? (on ? ' 공유 저장 중…' : ' 오프라인 · 이 기기에 임시 저장')
        : !on ? ' 오프라인 · 연결되면 다시 불러옴'
        : st.at && st.by ? ` 함께 보는 값 · 마지막 수정 ${m.fmt(st.at)} · ${st.by}${st.by === m.me() ? ' (나)' : ''}` : ' 함께 보는 값(메모 공유 코드로 공유)';
    }
    // 되돌리기 기록: 바꾸기 전 상태를 쌓음(이 기기 localStorage, 1.5초 안에 이어진 입력은 한 단계로)
    const HK = 'hist:' + key;
    let hist = Array.isArray(load(HK)) ? load(HK) : [], lastPush = 0;
    const snap = o => ({ air: o.air, rows: o.rows.slice(), reserve: o.reserve });
    const remember = force => {
      const now = Date.now();
      if (!force && now - lastPush < 1500) { lastPush = now; return; }
      lastPush = now;
      const prev = snap(st.o);
      if (hist.length && JSON.stringify(hist[hist.length - 1]) === JSON.stringify(prev)) return;
      hist.push(prev); if (hist.length > 30) hist.shift();
      save(HK, hist);
    };
    const undoBtn = () => { const b = $('[data-undo]'); if (b) b.disabled = !hist.length; };
    // 바꾼 값 저장: 기기 + (공유 중이면) 공유 문서
    function commit(o) {
      st.o = o;
      const empty = o.air === null && o.reserve === 0 && o.rows.every(n => n === null);
      const at = Date.now();
      save(key, { v: 2, o, at });
      if (shared()) {
        const n = memo().set(sharedKey(key), empty ? '' : JSON.stringify(o), pageTitle()); // 비어 있으면 '' = 기본값(지우기는 보안 규칙상 막혀 있음)
        st.at = n.at; st.by = n.by;
      } else { st.at = at; st.by = ''; }
    }
    box.addEventListener('input', e => {
      const i = e.target.dataset.i;
      if (i === undefined) return;
      const n = Math.max(0, Number(e.target.value) || 0);
      remember();
      const o = { air: st.o.air, rows: st.o.rows.slice(), reserve: st.o.reserve };
      if (i === 'air') o.air = n === def.air ? null : n;
      else if (i === 'reserve') o.reserve = n;
      else o.rows[+i] = n === def.rows[+i] ? null : n;
      commit(o);
      calc();
    });
    // 기본값으로: 브라우저 확인 창(confirm)은 아티팩트 같은 iframe에서 막힐 수 있어 화면 안에 확인 칸을 띄움
    const ask = $('.bg-ask');
    $('[data-reset]').addEventListener('click', () => {
      ask.querySelector('p').textContent = shared()
        ? '예산 계산기를 기본값으로 되돌릴까요? 함께 보는 사람의 예산 계산기에도 적용됩니다. ([이전값으로]로 다시 되돌릴 수 있어요)'
        : '예산 계산기를 기본값으로 되돌릴까요? 바꾼 항공권·항목·예비비 값이 모두 지워집니다. ([이전값으로]로 다시 되돌릴 수 있어요)';
      ask.hidden = false;
      ask.querySelector('[data-ask-yes]').focus({ preventScroll: true });
      ask.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
    ask.querySelector('[data-ask-no]').addEventListener('click', () => { ask.hidden = true; $('[data-reset]').focus({ preventScroll: true }); });
    ask.querySelector('[data-ask-yes]').addEventListener('click', () => {
      ask.hidden = true;
      remember(true);
      commit({ air: null, rows: def.rows.map(() => null), reserve: 0 });
      fill();
    });
    $('[data-undo]').addEventListener('click', () => {
      const prev = hist.pop();
      if (!prev) return undoBtn();
      save(HK, hist); lastPush = 0;
      commit({ air: num(prev.air), rows: def.rows.map((_, i) => num(prev.rows?.[i])), reserve: num(prev.reserve) || 0 });
      fill();
    });
    // 다른 기기에서 바뀐 값·새 환율 반영 (입력 중이면 건드리지 않음)
    box._budgetSync = () => {
      const ae = document.activeElement;
      if (box.contains(ae) && ae.tagName !== 'BUTTON') return status();
      def = defaults();
      const nx = current(key, def);
      if (nx.at !== st.at || JSON.stringify(nx.o) !== JSON.stringify(st.o)) { st = nx; fill(); if (shared()) memo().markSeen(sharedKey(key)); } else status();
    };
    fill();
    if (shared()) memo().markSeen(sharedKey(key)); // 이 계산기를 보고 있으면 경비 수정 알림은 읽음
    if (memo()) memo().refresh(); // 이 화면이 열릴 때 최신 공유 값 가져오기
  }

  // 메인 목록용: 예산 계산기에서 바꾼 값이 있으면 그 값으로 계산한 합계와 마지막 수정 정보를 돌려줌 (없으면 null)
  //  range = [최소, 최대] 2인 총경비(만 원)
  //  air = 페이지 항공권 [최소, 최대], rows = 1인 경비 행별 만 원(페이지 BUDGET.rows와 같은 순서·개수)
  window.HoneyBudget = {
    peek(key, air, rows) {
      const def = { air: Math.round((air[0] + air[1]) / 2 / 5) * 5, rows };
      const cur = current(key, def), o = cur.o;
      if (o.air === null && o.reserve === 0 && o.rows.every(n => n === null)) return null;
      const local = def.rows.reduce((a, d, i) => a + (o.rows[i] ?? d), 0);
      const two = a => Math.round((a + local) * (1 + o.reserve / 100) * 2);
      // 항공권을 바꿨으면 그 값 하나로, 안 바꿨으면 예상 범위 양끝으로 (바꾼 경비·예비비는 그대로 반영)
      return { range: [two(o.air ?? air[0]), two(o.air ?? air[1])], at: cur.at, by: cur.by };
    },
  };
  const syncAll = () => document.querySelectorAll('[data-budget-ready]').forEach(b => b._budgetSync && b._budgetSync());
  if (memo()) memo().onUpdate(syncAll); // 한 번만 등록(화면이 다시 그려져도 늘어나지 않음)
  const scan = () => document.querySelectorAll('[data-budget]:not([data-budget-ready])').forEach(build);
  new MutationObserver(scan).observe(document.body, { childList: true, subtree: true });
  scan();
})();
