/* 예산 계산기: 경비·동선 화면의 <div data-budget="키"></div> 자리를 계산기로 채움
   - 페이지가 정의한 BUDGET = { air: [최소, 최대], rows: [{ label, man }] } (모두 1인 · 만 원)를 기본값으로 씀
   - 항공권(슬라이더) · 항목별 금액 · 예비비를 바꾸면 1인·2인 합계를 바로 다시 계산
   - 바꾼 값은 이 기기에만 저장(localStorage 'honeymoon:budget:<키>'), [기본값으로]로 되돌림 */
(() => {
  const esc = s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const won = n => `${Math.round(n).toLocaleString()}만 원`;
  const load = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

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
.budget .bg-foot { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.budget .bg-foot button { flex: none; white-space: nowrap; min-height: 30px; padding: 0 12px; border-radius: 8px; border: 1px solid var(--line); background: var(--surface); color: var(--muted); font: inherit; font-size: .78rem; cursor: pointer; }`;
  document.head.appendChild(style);

  function build(box) {
    box.dataset.budgetReady = '1';
    if (typeof BUDGET === 'undefined') return; // 이 페이지에 경비 데이터가 없음
    const B = BUDGET, key = 'honeymoon:budget:' + box.dataset.budget;
    const def = { air: Math.round((B.air[0] + B.air[1]) / 2 / 5) * 5, rows: B.rows.map(r => r.man), reserve: 0 };
    let v = load(key);
    if (!v || !Array.isArray(v.rows) || v.rows.length !== def.rows.length) v = JSON.parse(JSON.stringify(def)); // 항목이 바뀌었으면 기본값
    const lo = Math.floor(B.air[0] * 0.8 / 5) * 5, hi = Math.ceil(B.air[1] * 1.2 / 5) * 5;
    box.classList.add('budget');
    box.innerHTML = `<h3>예산 계산기 · 값을 바꿔 보세요 (1인 · 만 원)</h3>
      <div class="bg-air"><label for="bg-air">항공권 1인 <b class="mono" data-o="air"></b></label>
        <input id="bg-air" type="range" min="${lo}" max="${hi}" step="5" data-i="air">
        <small>예상 범위 ${B.air[0]}–${B.air[1]}만 원</small></div>
      <ul>${B.rows.map((r, i) => `<li><span>${esc(r.label)}</span><input type="number" min="0" step="1" inputmode="numeric" data-i="${i}" aria-label="${esc(r.label)} (만 원)"><em>만 원</em></li>`).join('')}</ul>
      <div class="bg-res"><label for="bg-res">예비비</label><select id="bg-res" data-i="reserve">${[0, 10, 15, 20].map(p => `<option value="${p}">${p ? `+${p}%` : '없음'}</option>`).join('')}</select></div>
      <div class="bg-sum"><div>1인 합계 <b data-o="one"></b></div><div class="two">2인 합계 <b data-o="two"></b></div></div>
      <div class="bg-foot"><small>기본값은 위 표의 예상 경비(항공권은 범위 가운데). 바꾼 값은 이 기기에만 저장됩니다.</small><button type="button" data-reset>기본값으로</button></div>`;
    const $ = s => box.querySelector(s);
    const fill = () => {
      $('[data-i="air"]').value = v.air;
      box.querySelectorAll('input[type=number]').forEach(el => { el.value = v.rows[+el.dataset.i]; });
      $('[data-i="reserve"]').value = v.reserve;
      calc();
    };
    const calc = () => {
      const one = (v.air + v.rows.reduce((a, n) => a + (Number(n) || 0), 0)) * (1 + v.reserve / 100);
      $('[data-o="air"]').textContent = won(v.air);
      $('[data-o="one"]').textContent = won(one);
      $('[data-o="two"]').textContent = won(one * 2);
    };
    box.addEventListener('input', e => {
      const i = e.target.dataset.i;
      if (i === undefined) return;
      const n = Math.max(0, Number(e.target.value) || 0);
      if (i === 'air') v.air = n; else if (i === 'reserve') v.reserve = n; else v.rows[+i] = n;
      save(key, v);
      calc();
    });
    $('[data-reset]').addEventListener('click', () => { v = JSON.parse(JSON.stringify(def)); save(key, v); fill(); });
    fill();
  }

  const scan = () => document.querySelectorAll('[data-budget]:not([data-budget-ready])').forEach(build);
  new MutationObserver(scan).observe(document.body, { childList: true, subtree: true });
  scan();
})();
