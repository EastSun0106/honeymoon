/* 공유 메모: 같은 공유 코드를 입력한 기기끼리 사이트 전체 메모를 함께 봄
   - 저장소: Firebase Firestore(프로젝트 honeymoon-9f88a) REST API. rooms/{공유 코드} 문서 하나에 모든 메모를 notes.<키> = {text, at, title(메모 자리 이름), by(마지막 수정자: 이 기기에서 정한 이름 또는 기기·브라우저)}로 저장
     (보안 규칙: 문서 id가 20자 이상일 때만 읽기·쓰기, 목록 조회·삭제 금지 → 코드를 아는 사람만 접근)
   - 공유 코드는 저장소에 넣지 않고 기기마다 처음 한 번 입력 → localStorage에 기억
   - 페이지는 <div data-memo="키" data-memo-title="제목"></div> 자리만 그리면 이 스크립트가 메모 칸으로 채움(#panel-in 변경 감시)
   - 다른 기기 변경은 20초마다·앱이 다시 앞으로 나올 때 가져옴. 쓰는 중인 칸은 덮어쓰지 않음. 같은 메모를 동시에 고치면 나중 저장이 남음
   - 인터넷이 끊기면 기기에 임시 저장했다가 다시 연결되면 올림
   - 공유 코드가 없는 기기는 접속할 때마다 화면 가운데에 코드+이름(닉네임) 입력 창(.memo-ask)을 띄움(둘 다 필수, 비어 있으면 오류)([나중에]는 이번 접속 동안만 닫음, 입력하면 이 기기에 기억)
   - 새 소식 알림(앱 안, 메모 + 예산 계산기 수정): 이 기기에서 본 메모의 수정 시각을 localStorage(honeymoon:memo:seen)에 기억해 두고, 그보다 새 메모가 있으면 화면 아래 알림 띠와 메인 ☰ 버튼의 빨간 점으로 알림(앱을 열어 둔 동안·다시 열 때만, 폰 푸시는 아님). 이 기기에서 쓰거나 그 메모 화면을 열면 읽음 처리
   - 예산 계산기(budget.js)도 같은 문서에 notes.budget_<키> = {text: 바꾼 값 JSON}으로 공유(HoneyMemo.get/set). 메모 목록·요약은 trip_·place_ 키만 셈 */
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
  // 새 메모 알림: seen = 키 → 이 기기에서 본 수정 시각 (처음 공유 코드를 넣은 기기는 지금 있는 메모를 모두 읽은 것으로 시작)
  let seen = (() => { const s = ls.get('seen'); try { return s ? JSON.parse(s) : null; } catch { return null; } })();
  const shown = new Set(); // 이번에 이미 알린 것 (키@시각)
  const isMemoKey = k => k.startsWith('trip_') || k.startsWith('place_');
  const isBudget = k => k.startsWith('budget_');
  const isTracked = k => isMemoKey(k) || isBudget(k); // 새 소식 알림 대상: 메모 + 예산 계산기(경비 수정)
  const saveSeen = () => ls.set('seen', JSON.stringify(seen));
  const seedSeen = () => { if (seen) return; seen = {}; for (const [k, n] of Object.entries(notes)) if (isTracked(k)) seen[k] = n.at; saveSeen(); };
  const markSeen = k => { if (!seen) return false; const a = notes[k]?.at || 0; if (a > (seen[k] || 0)) { seen[k] = a; saveSeen(); return true; } return false; };
  // 안 본 소식: 메모는 내용이 있는 것, 경비 수정은 되돌린 것('')도 포함. memosOnly면 메모만
  const unreadList = memosOnly => !seen ? [] : Object.entries(notes).filter(([k, n]) => (isMemoKey(k) ? n.text.trim() : !memosOnly && isBudget(k)) && n.at > (seen[k] || 0)).map(([key, n]) => ({ key, ...n })).sort((a, b) => b.at - a.at);
  const tripFolder = (location.pathname.match(/\/trips\/([^/]+)\//) || [])[1]?.replace(/-/g, '_') || ''; // 메인이면 ''
  const inThisTrip = k => !!tripFolder && (k === 'trip_' + tripFolder || k.startsWith('place_' + tripFolder + '_') || k.startsWith('budget_' + tripFolder));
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
  // 공유 코드 + 이름(닉네임) 입력 검사: 비어 있거나 공백뿐이면 오류, 코드는 MIN_CODE자 이상. 문제가 없으면 ''
  const joinError = (c, n) => !String(c).trim() ? '공유 코드를 입력하세요.' : String(c).trim().length < MIN_CODE ? `공유 코드는 ${MIN_CODE}자 이상이어야 합니다.` : !String(n).trim() ? '이름(닉네임)을 입력하세요.' : '';
  const fmt = t => { const d = new Date(+t); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

  /* ── 서버 ── */
  async function pull() {
    if (!code) return;
    lastFetch = Date.now();
    try {
      const r = await fetch(url(), { cache: 'no-store' });
      if (r.status === 404) { online = true; seedSeen(); return render(); } // 아직 메모가 없는 방
      if (!r.ok) throw new Error(r.status);
      const doc = await r.json();
      const f = doc.fields?.notes?.mapValue?.fields || {};
      for (const [k, v] of Object.entries(f)) {
        const x = v.mapValue?.fields || {};
        const remote = { text: x.text?.stringValue ?? '', at: +(x.at?.integerValue ?? 0), by: x.by?.stringValue || '', title: x.title?.stringValue || '' };
        if (pending[k]) continue; // 이 기기에서 고친 게 아직 안 올라감 → 내 것 우선
        if (!notes[k] || remote.at > notes[k].at) notes[k] = remote;
      }
      online = true;
      seedSeen();
      saveLocal();
    } catch { online = false; }
    render();
    if (online) announce();
    if (online && Object.keys(pending).length) push();
  }
  async function push() {
    clearTimeout(saveTimer);
    if (!code) return;
    for (const [k, n] of Object.entries({ ...pending })) {
      try {
        const body = { fields: { notes: { mapValue: { fields: { [k]: { mapValue: { fields: { text: { stringValue: n.text }, at: { integerValue: String(n.at) }, by: { stringValue: n.by || '' }, title: { stringValue: n.title || '' } } } } } } } } };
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
  font: inherit; font-size: 16px; line-height: 1.6; color: var(--ink); background: var(--bg);
  border: 1px solid var(--line); border-radius: 10px; padding: 8px 10px;
}
.memo textarea:focus { outline: 2px solid var(--accent); outline-offset: 1px; border-color: transparent; }
.memo form { display: flex; gap: 6px; flex-wrap: wrap; }
.memo input { flex: 1 1 160px; min-width: 0; min-height: 38px; font: inherit; font-size: 16px; color: var(--ink); background: var(--bg); border: 1px solid var(--line); border-radius: 10px; padding: 4px 10px; }
.memo button { min-height: 38px; padding: 0 14px; border-radius: 10px; border: 1px solid var(--line); background: var(--surface); color: var(--ink); font: inherit; font-size: .85rem; cursor: pointer; }
.memo button.pri { background: var(--accent); border-color: var(--accent); color: #fff; font-weight: 700; }
.memo .memo-foot { display: flex; justify-content: flex-end; gap: 6px; }
.memo .memo-foot button { min-height: 28px; padding: 0 10px; font-size: .74rem; color: var(--muted); }
.memo p { margin: 0; font-size: .82rem; color: var(--muted); }
.memo.memo-flash { box-shadow: 0 0 0 3px var(--accent); transition: box-shadow .4s; }
.memo-ask-bg { position: fixed; inset: 0; z-index: 7000; display: grid; place-items: center; padding: 16px; background: rgba(20, 12, 14, .5); }
.memo-ask { width: min(380px, 100%); display: grid; gap: 10px; padding: 18px 18px 16px; border-radius: 18px; background: var(--surface, #fff); color: var(--ink, #222); box-shadow: 0 16px 48px rgba(0, 0, 0, .35); }
.memo-ask h2 { margin: 0; font-size: 1.1rem; }
.memo-ask p { margin: 0; font-size: .84rem; line-height: 1.5; color: var(--muted, #666); }
.memo-ask p.err { color: var(--warn, #b25a12); }
.memo-ask input { width: 100%; min-height: 42px; font: inherit; font-size: 16px; color: var(--ink, #222); background: var(--bg, #fff); border: 1px solid var(--line, #ccc); border-radius: 10px; padding: 4px 10px; }
.memo-ask input:focus { outline: 2px solid var(--accent, #b9475f); outline-offset: 1px; border-color: transparent; }
.memo-ask div { display: flex; justify-content: flex-end; gap: 8px; }
.memo-ask button { min-height: 40px; padding: 0 16px; border-radius: 10px; border: 1px solid var(--line, #ccc); background: var(--surface, #fff); color: var(--ink, #222); font: inherit; font-size: .9rem; cursor: pointer; }
.memo-ask button.pri { background: var(--accent, #b9475f); border-color: var(--accent, #b9475f); color: #fff; font-weight: 700; }
.memo-toast { position: fixed; z-index: 6000; left: 50%; transform: translateX(-50%); bottom: max(16px, env(safe-area-inset-bottom, 0px)); width: min(440px, calc(100vw - 24px));
  display: flex; align-items: center; gap: 8px; padding: 10px 10px 10px 14px; border-radius: 14px; background: var(--ink, #2a1d1f); color: var(--surface, #fff);
  box-shadow: 0 8px 28px rgba(0, 0, 0, .28); font-size: .86rem; line-height: 1.4; }
.memo-toast span { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.memo-toast button { min-height: 34px; padding: 0 12px; border-radius: 9px; border: 0; font: inherit; font-size: .82rem; cursor: pointer; background: var(--accent, #b9475f); color: #fff; font-weight: 700; }
.memo-toast button.x { background: transparent; color: inherit; opacity: .7; padding: 0 8px; font-weight: 400; }`;
  document.head.appendChild(style);

  // 메모 칸 하나를 그림 (공유 코드가 없으면 코드 입력 칸)
  function build(box) {
    const key = fieldKey(box.dataset.memo), title = box.dataset.memoTitle || '메모';
    box.classList.add('memo');
    box.dataset.memoReady = '1';
    if (!code) {
      box.innerHTML = `<div class="memo-head"><h3></h3></div>
        <p>둘이 함께 보는 메모입니다. 공유 코드를 한 번 입력하면 이 기기에서 사이트의 모든 메모가 열립니다.</p>
        <form><input type="text" data-f="code" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="공유 코드 (20자 이상)" aria-label="공유 코드"><input type="text" data-f="nick" maxlength="20" autocomplete="off" placeholder="이름(닉네임)" aria-label="이름(닉네임)" value=""><button class="pri">열기</button></form>`;
      box.querySelector('[data-f=nick]').value = ls.get('name') || '';
      box.querySelector('h3').textContent = title;
      box.querySelector('form').addEventListener('submit', e => {
        e.preventDefault();
        const c = box.querySelector('[data-f=code]'), n = box.querySelector('[data-f=nick]');
        const er = joinError(c.value, n.value);
        if (er) { box.querySelector('p').textContent = er; (!c.value.trim() || c.value.trim().length < MIN_CODE ? c : n).focus(); return; }
        setCode(c.value.trim(), n.value);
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
      notes[key] = pending[key] = { text: ta.value, at: Date.now(), by: me(), title: title.replace(/ 메모$/, '') };
      markSeen(key);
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
      if (ta && document.visibilityState === 'visible') markSeen(ta.dataset.key); // 지금 보고 있는 메모는 읽음
      status(box);
    });
    // 메인 목록 카드: <div data-memo-sum="여행지키"> → "메모 3개 · 최근 12/4 00:47 · 동일" (내용 있는 여행지·관광지 메모만 셈)
    document.querySelectorAll('[data-memo-sum]').forEach(el => {
      const t = el.dataset.memoSum;
      const list = code ? Object.entries(notes).filter(([k, n]) => (k === 'trip_' + t || k.startsWith('place_' + t + '_')) && n.text.trim()).map(([, n]) => n) : [];
      const last = list.reduce((a, n) => (!a || n.at > a.at ? n : a), null);
      el.textContent = list.length ? `메모 ${list.length}개 · 최근 ${fmt(last.at)}${last.by ? ` · ${last.by}` : ''}` : '';
    });
    notify();
  }
  // 다른 스크립트(메인 메뉴의 메모 모아보기)용: 메모 목록·공유 코드 입력·변경 알림
  const listeners = [];
  window.HoneyMemo = {
    hasCode: () => !!code,
    notes: () => notes,
    setCode: (v, n) => setCode(v, n),
    joinError: (c, n) => joinError(c, n),
    minCode: MIN_CODE,
    onUpdate: fn => listeners.push(fn),
    refresh: () => { if (Date.now() - lastFetch > 3000) pull(); },
    // 메모 칸이 아닌 다른 공유 값(예산 계산기 budget_<키>)용: 같은 문서의 notes.<키>에 글자로 저장 → 오프라인 보관·재전송·마지막 수정자 그대로 씀
    get: k => notes[fieldKey(k)] || null,
    set: (k, text, title) => {
      const key = fieldKey(k);
      notes[key] = pending[key] = { text: String(text), at: Date.now(), by: me(), title: title || '' };
      markSeen(key);
      saveLocal();
      clearTimeout(saveTimer);
      saveTimer = setTimeout(push, 800);
      return notes[key];
    },
    unread: () => unreadList(),               // 메모 + 경비 수정
    unreadMemos: () => unreadList(true),      // 메모만
    isUnread: k => unreadList().some(n => n.key === k),
    markSeen: k => { if (markSeen(fieldKey(k))) notify(); },
    markAllSeen: () => { Object.keys(notes).forEach(k => isTracked(k) && markSeen(k)); notify(); hideToast(); },
    openList: null, // 메인이 메모 모아보기 팝업을 여는 함수를 넣음
    me: () => me(),
    fmt: t => fmt(t),
    isPending: k => !!pending[fieldKey(k)],
    isOnline: () => online,
  };
  const notify = () => listeners.forEach(fn => { try { fn(); } catch {} });
  function setCode(v, name) {
    if (v && name && name.trim()) ls.set('name', name.trim().slice(0, 20)); // 마지막 수정자로 보일 이름
    code = v;
    if (v) ls.set('code', v); else ls.del('code');
    notes = {}; pending = {}; seen = null; ls.del('seen'); hideToast(); hideAsk(); saveLocal();
    document.querySelectorAll('[data-memo]').forEach(b => { delete b.dataset.memoReady; });
    render();
    pull();
  }

  // ── 공유 코드 입력 창: 코드가 없는 기기는 접속할 때 바로 물음 ([나중에]는 이번 접속 동안만 닫음) ──
  let askEl = null;
  const askSkipped = () => { try { return sessionStorage.getItem('honeymoon:memo:skip') === '1'; } catch { return false; } };
  function hideAsk() { askEl?.remove(); askEl = null; }
  function showAsk() {
    if (code || askEl || askSkipped() || !document.body) return;
    askEl = document.createElement('div');
    askEl.className = 'memo-ask-bg';
    askEl.innerHTML = `<form class="memo-ask" role="dialog" aria-modal="true" aria-labelledby="memo-ask-t">
      <h2 id="memo-ask-t">공유 코드 입력</h2>
      <p>둘이 함께 보는 메모와 예산 계산기를 열려면 공유 코드를 입력하세요. 이름은 메모·경비를 고쳤을 때 "마지막 수정자"로 보입니다. 한 번 입력하면 이 기기에 기억합니다.</p>
      <input type="text" data-f="code" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="공유 코드 (${MIN_CODE}자 이상)" aria-label="공유 코드">
      <input type="text" data-f="nick" maxlength="20" autocomplete="off" placeholder="이름(닉네임)" aria-label="이름(닉네임)">
      <p class="err" hidden></p>
      <div><button type="button" data-ask="later">나중에</button><button class="pri">열기</button></div></form>`;
    const form = askEl.querySelector('form'), input = askEl.querySelector('[data-f=code]'), nick = askEl.querySelector('[data-f=nick]'), err = askEl.querySelector('.err');
    nick.value = ls.get('name') || '';
    form.addEventListener('submit', e => {
      e.preventDefault();
      const er = joinError(input.value, nick.value);
      if (er) { err.textContent = er; err.hidden = false; (!input.value.trim() || input.value.trim().length < MIN_CODE ? input : nick).focus(); return; }
      hideAsk(); setCode(input.value.trim(), nick.value);
    });
    askEl.querySelector('[data-ask=later]').addEventListener('click', () => { try { sessionStorage.setItem('honeymoon:memo:skip', '1'); } catch {} hideAsk(); });
    document.body.appendChild(askEl);
    input.focus({ preventScroll: true });
  }

  // ── 새 메모 알림 띠 ──
  let toastEl = null, toastTimer = 0;
  function hideToast() { clearTimeout(toastTimer); toastEl?.remove(); toastEl = null; }
  const memoName = n => isBudget(n.key) ? `${n.title || '여행지'} 예산 계산기` : n.key.startsWith('trip_') ? `${n.title ? n.title + ' ' : ''}여행지 메모` : `${n.title || '관광지'} 메모`;
  const kindOf = list => list.every(n => isBudget(n.key)) ? '경비 수정' : list.some(n => isBudget(n.key)) ? '새 소식' : '새 메모';
  function announce() {
    if (!code || !seen) return;
    const fresh = unreadList().filter(n => !shown.has(n.key + '@' + n.at));
    if (!fresh.length) return;
    fresh.forEach(n => shown.add(n.key + '@' + n.at));
    showToast(unreadList());
  }
  function showToast(list) {
    hideToast();
    const first = list[0];
    const kind = kindOf(list);
    const text = list.length === 1 ? `${kind} · ${memoName(first)} (${first.by || '상대'}, ${fmt(first.at)})`
      : `${kind} ${list.length}개 · 최근 ${memoName(first)} (${first.by || '상대'}, ${fmt(first.at)})`;
    toastEl = document.createElement('div');
    toastEl.className = 'memo-toast'; toastEl.setAttribute('role', 'status');
    toastEl.innerHTML = '<span></span><button type="button" data-t="go">보기</button><button type="button" class="x" data-t="x" aria-label="닫기">✕</button>';
    toastEl.querySelector('span').textContent = text;
    toastEl.addEventListener('click', e => {
      const t = e.target.closest('[data-t]')?.dataset.t;
      if (t === 'x') return hideToast();
      if (t !== 'go') return;
      hideToast();
      const bud = isBudget(first.key);
      if (list.every(n => inThisTrip(n.key)) && typeof showView === 'function') { location.hash = (bud ? '#budget=' : '#memo=') + first.key; goToMemo(); }
      else if (window.HoneyMemo.openList) window.HoneyMemo.openList(list);
      else location.href = (tripFolder ? '../../' : '') + 'index.html' + (bud ? '#budget=' + first.key : '#memos');
    });
    document.body.appendChild(toastEl);
    toastTimer = setTimeout(hideToast, 15000);
  }

  // 메모 모아보기에서 넘어온 주소(#memo=키): 해당 화면을 열고 메모 칸으로 스크롤·강조
  //  - trip_<폴더>: 전체 일정 화면 · place_<폴더>_<관광지>: 그 관광지 화면
  //  - 관광지가 이 페이지에 없으면(뉴욕↔LA 경유 버전) 경유지 선택의 다른 페이지로 한 번만 넘김
  function goToMemo() {
    const m = location.hash.match(/^#(memo|budget)=([A-Za-z0-9_]+)(&tried)?$/);
    if (!m || typeof showView !== 'function') return;
    const key = m[2];
    history.replaceState(null, '', location.pathname + location.search);
    if (m[1] === 'budget') { // 경비 수정 알림: 경비·동선 화면의 예산 계산기로 (다른 경유지 버전의 계산기면 그 페이지로 한 번 넘김)
      showView('cost', true);
      setTimeout(() => {
        const box = [...document.querySelectorAll('[data-budget]')].find(b => fieldKey('budget_' + b.dataset.budget) === key);
        if (!box) {
          const other = [...document.querySelectorAll('#via option')].find(o => !o.selected);
          if (other && !m[3]) location.replace(other.value + '#budget=' + key + '&tried');
          return;
        }
        box.scrollIntoView({ block: 'center', behavior: 'smooth' });
        box.classList.add('memo-flash');
        setTimeout(() => box.classList.remove('memo-flash'), 2200);
      }, 450);
      return;
    }
    if (key.startsWith('place_')) {
      const id = typeof P === 'object' ? Object.keys(P).find(i => key.endsWith('_' + fieldKey(i))) : null;
      if (!id) {
        const other = [...document.querySelectorAll('#via option')].find(o => !o.selected);
        if (other && !m[3]) location.replace(other.value + '#memo=' + key + '&tried');
        return;
      }
      selectPlace(id);
    } else showView('all', true);
    setTimeout(() => {
      const box = [...document.querySelectorAll('[data-memo]')].find(b => fieldKey(b.dataset.memo) === key);
      if (!box) return;
      box.scrollIntoView({ block: 'center', behavior: 'smooth' });
      box.classList.add('memo-flash');
      setTimeout(() => box.classList.remove('memo-flash'), 2200);
    }, 450);
  }

  // 패널이 다시 그려지면 새 메모 자리를 채움
  new MutationObserver(() => {
    if (!document.querySelector('[data-memo]:not([data-memo-ready])')) return;
    render();
    if (Date.now() - lastFetch > 5000) pull();
  }).observe(document.body, { childList: true, subtree: true });
  render();
  pull();
  goToMemo();
  showAsk();
  setInterval(() => { if (document.visibilityState === 'visible' && document.querySelector('[data-memo],[data-memo-sum],[data-budget]')) pull(); }, POLL_MS);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') pull(); });
  addEventListener('online', () => { online = true; push(); pull(); });
})();
