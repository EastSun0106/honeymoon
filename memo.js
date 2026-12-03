/* 공유 메모: 같은 공유 코드를 입력한 기기끼리 사이트 전체 메모를 함께 봄
   - 저장소: Firebase Firestore(프로젝트 honeymoon-9f88a) REST API. rooms/{공유 코드} 문서 하나에 모든 메모를 notes.<키> = {text, at, by(마지막 수정자: 이 기기에서 정한 이름 또는 기기·브라우저)}로 저장
     (보안 규칙: 문서 id가 20자 이상일 때만 읽기·쓰기, 목록 조회·삭제 금지 → 코드를 아는 사람만 접근)
   - 공유 코드는 저장소에 넣지 않고 기기마다 처음 한 번 입력 → localStorage에 기억
   - 페이지는 <div data-memo="키" data-memo-title="제목"></div> 자리만 그리면 이 스크립트가 메모 칸으로 채움(#panel-in 변경 감시)
   - 다른 기기 변경은 20초마다·앱이 다시 앞으로 나올 때 가져옴. 쓰는 중인 칸은 덮어쓰지 않음. 같은 메모를 동시에 고치면 나중 저장이 남음
   - 인터넷이 끊기면 기기에 임시 저장했다가 다시 연결되면 올림 */
(() => {
  const BASE = 'https://firestore.googleapis.com/v1/projects/honeymoon-9f88a/databases/(default)/documents/rooms/';
  const MIN_CODE = 20, POLL_MS = 20000;
  const mem = {};
  const ls = {
    get: k => { try { return localStorage.getItem('honeymoon:memo:' + k); } catch { return mem[k] ?? null; } },
    set: (k, v) => { try { localStorage.setItem('honeymoon:memo:' + k, v); } catch { mem[k] = v; } },
    del: k => { try { localStorage.removeItem('honeymoon:memo:' + k); } catch { delete mem[k]; } },
  };
  const readJson = k => { try { return JSON.parse(ls.get(k) || '{}'); } catch { return {}; } };
  let code = ls.get('code') || '';
  let notes = readJson('cache');     // 키 → {text, at}
  let pending = readJson('pending'); // 아직 서버에 못 올린 메모
  let lastFetch = 0, online = true, saveTimer = 0;
  const saveLocal = () => { ls.set('cache', JSON.stringify(notes)); ls.set('pending', JSON.stringify(pending)); };
  const url = () => BASE + encodeURIComponent(code);
  const fieldKey = k => String(k).replace(/[^A-Za-z0-9_]/g, '_'); // Firestore 필드 이름에 그대로 쓸 수 있는 글자만
  // 마지막 수정자: 이 기기에서 정한 이름, 없으면 기기·브라우저 이름 (IP는 브라우저에서 알 수 없고 외부 조회는 개인정보라 쓰지 않음)
  function deviceName() {
    const u = navigator.userAgent;
    const os = /iPhone/.test(u) ? '아이폰' : /iPad/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1) ? '아이패드'
      : /Android/.test(u) ? '안드로이드' : /Windows/.test(u) ? '윈도우 PC' : /Macintosh/.test(u) ? '맥' : '기기';
    const br = /SamsungBrowser/.test(u) ? '삼성 인터넷' : /Edg(A|iOS)?\//.test(u) ? 'Edge' : /CriOS|Chrome\//.test(u) ? 'Chrome'
      : /FxiOS|Firefox/.test(u) ? 'Firefox' : /Safari/.test(u) ? 'Safari' : '';
    return br ? `${os} ${br}` : os;
  }
  const me = () => (ls.get('name') || '').trim() || deviceName();
  const fmt = t => { const d = new Date(+t); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

  /* ── 서버 ── */
  async function pull() {
    if (!code) return;
    lastFetch = Date.now();
    try {
      const r = await fetch(url(), { cache: 'no-store' });
      if (r.status === 404) { online = true; return render(); } // 아직 메모가 없는 방
      if (!r.ok) throw new Error(r.status);
      const doc = await r.json();
      const f = doc.fields?.notes?.mapValue?.fields || {};
      for (const [k, v] of Object.entries(f)) {
        const x = v.mapValue?.fields || {};
        const remote = { text: x.text?.stringValue ?? '', at: +(x.at?.integerValue ?? 0), by: x.by?.stringValue || '' };
        if (pending[k]) continue; // 이 기기에서 고친 게 아직 안 올라감 → 내 것 우선
        if (!notes[k] || remote.at > notes[k].at) notes[k] = remote;
      }
      online = true;
      saveLocal();
    } catch { online = false; }
    render();
    if (online && Object.keys(pending).length) push();
  }
  async function push() {
    clearTimeout(saveTimer);
    if (!code) return;
    for (const [k, n] of Object.entries({ ...pending })) {
      try {
        const body = { fields: { notes: { mapValue: { fields: { [k]: { mapValue: { fields: { text: { stringValue: n.text }, at: { integerValue: String(n.at) }, by: { stringValue: n.by || '' } } } } } } } } };
        const r = await fetch(`${url()}?updateMask.fieldPaths=notes.${k}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        if (!r.ok) throw new Error(r.status);
        if (pending[k] && pending[k].at === n.at) delete pending[k]; // 올리는 사이 또 고쳤으면 남겨 둠
        online = true;
      } catch { online = false; break; }
    }
    saveLocal();
    render();
  }

  /* ── 화면 ── */
  const style = document.createElement('style');
  style.textContent = `
.memo { display: grid; gap: 8px; }
.panel-in > .memo { background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius, 16px); padding: 14px 16px; }
.memo .memo-head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.memo .memo-head h3 { margin: 0; }
.memo-st { font-size: .72rem; color: var(--muted); }
.memo-st.off { color: var(--warn, #b25a12); }
.memo textarea {
  width: 100%; min-height: 84px; resize: vertical; field-sizing: content; max-height: 60vh;
  font: inherit; font-size: .92rem; line-height: 1.6; color: var(--ink); background: var(--bg);
  border: 1px solid var(--line); border-radius: 10px; padding: 8px 10px;
}
.memo textarea:focus { outline: 2px solid var(--accent); outline-offset: 1px; border-color: transparent; }
.memo form { display: flex; gap: 6px; flex-wrap: wrap; }
.memo input { flex: 1 1 160px; min-width: 0; min-height: 38px; font: inherit; font-size: .9rem; color: var(--ink); background: var(--bg); border: 1px solid var(--line); border-radius: 10px; padding: 4px 10px; }
.memo button { min-height: 38px; padding: 0 14px; border-radius: 10px; border: 1px solid var(--line); background: var(--surface); color: var(--ink); font: inherit; font-size: .85rem; cursor: pointer; }
.memo button.pri { background: var(--accent); border-color: var(--accent); color: #fff; font-weight: 700; }
.memo .memo-foot { display: flex; justify-content: flex-end; gap: 6px; }
.memo .memo-foot button { min-height: 28px; padding: 0 10px; font-size: .74rem; color: var(--muted); }
.memo p { margin: 0; font-size: .82rem; color: var(--muted); }`;
  document.head.appendChild(style);

  // 메모 칸 하나를 그림 (공유 코드가 없으면 코드 입력 칸)
  function build(box) {
    const key = fieldKey(box.dataset.memo), title = box.dataset.memoTitle || '메모';
    box.classList.add('memo');
    box.dataset.memoReady = '1';
    if (!code) {
      box.innerHTML = `<div class="memo-head"><h3></h3></div>
        <p>둘이 함께 보는 메모입니다. 공유 코드를 한 번 입력하면 이 기기에서 사이트의 모든 메모가 열립니다.</p>
        <form><input type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="공유 코드 (20자 이상)" aria-label="공유 코드"><button class="pri">열기</button></form>`;
      box.querySelector('h3').textContent = title;
      box.querySelector('form').addEventListener('submit', e => {
        e.preventDefault();
        const v = box.querySelector('input').value.trim();
        if (v.length < MIN_CODE) { box.querySelector('p').textContent = `공유 코드는 ${MIN_CODE}자 이상이어야 합니다.`; return; }
        setCode(v);
      });
      return;
    }
    box.innerHTML = `<div class="memo-head"><h3></h3><span class="memo-st"></span></div>
      <textarea rows="3" placeholder="여기에 쓰면 함께 보는 사람에게도 보여요"></textarea>
      <div class="memo-foot"><button type="button" data-act="name">내 이름</button><button type="button" data-act="code">공유 코드 변경</button></div>`;
    box.querySelector('h3').textContent = title;
    const ta = box.querySelector('textarea');
    ta.dataset.key = key;
    ta.value = notes[key]?.text || '';
    ta.addEventListener('input', () => {
      notes[key] = pending[key] = { text: ta.value, at: Date.now(), by: me() };
      saveLocal();
      box.querySelector('.memo-st').textContent = '저장 중…';
      clearTimeout(saveTimer);
      saveTimer = setTimeout(push, 800);
    });
    ta.addEventListener('blur', () => { if (Object.keys(pending).length) push(); else render(); });
    box.querySelector('[data-act="code"]').addEventListener('click', () => {
      if (!confirm('이 기기에서 공유 코드를 지우고 다시 입력할까요? (메모는 서버에 그대로 있습니다)')) return;
      setCode('');
    });
    // 마지막 수정자로 보일 이름 (비우면 기기 이름)
    box.querySelector('[data-act="name"]').addEventListener('click', () => {
      const v = prompt(`메모를 고치면 "마지막 수정"에 보일 이름을 정하세요.
비워 두면 기기 이름(${deviceName()})으로 보입니다.`, ls.get('name') || '');
      if (v === null) return;
      if (v.trim()) ls.set('name', v.trim().slice(0, 20)); else ls.del('name');
      render();
    });
    status(box);
  }
  function status(box) {
    const ta = box.querySelector('textarea'), st = box.querySelector('.memo-st');
    if (!ta || !st) return;
    const k = ta.dataset.key, n = notes[k];
    st.classList.toggle('off', !online || !!pending[k]);
    st.textContent = pending[k] ? (online ? '저장 중…' : '오프라인 · 이 기기에 임시 저장') : !online ? '오프라인 · 연결되면 다시 불러옴' : n?.at ? `마지막 수정 ${fmt(n.at)}${n.by ? ` · ${n.by}${n.by === me() ? ' (나)' : ''}` : ''}` : '';
  }
  // 받아온 내용 반영 (쓰는 중인 칸은 그대로)
  function render() {
    document.querySelectorAll('[data-memo]').forEach(box => {
      if (!box.dataset.memoReady) return build(box);
      const ta = box.querySelector('textarea');
      if (ta && document.activeElement !== ta && !pending[ta.dataset.key]) ta.value = notes[ta.dataset.key]?.text || '';
      status(box);
    });
  }
  function setCode(v) {
    code = v;
    if (v) ls.set('code', v); else ls.del('code');
    notes = {}; pending = {}; saveLocal();
    document.querySelectorAll('[data-memo]').forEach(b => { delete b.dataset.memoReady; });
    render();
    pull();
  }

  // 패널이 다시 그려지면 새 메모 자리를 채움
  new MutationObserver(() => {
    if (!document.querySelector('[data-memo]:not([data-memo-ready])')) return;
    render();
    if (Date.now() - lastFetch > 5000) pull();
  }).observe(document.body, { childList: true, subtree: true });
  render();
  pull();
  setInterval(() => { if (document.visibilityState === 'visible' && document.querySelector('[data-memo]')) pull(); }, POLL_MS);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') pull(); });
  addEventListener('online', () => { online = true; push(); pull(); });
})();
