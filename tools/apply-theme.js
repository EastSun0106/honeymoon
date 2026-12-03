// 테마 CSS(tools/theme-rose.css)를 메인 index.html과 각 여행지 index.src.html의 <style> 끝에 넣음
// 실행: 루트에서 `node tools/apply-theme.js` (테마 표시 주석 사이를 통째로 바꾸므로 여러 번 실행해도 안전). 그 뒤 여행지 빌드 필요
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const css = fs.readFileSync(path.join(__dirname, 'theme-rose.css'), 'utf8').trim();
const START = '/* THEME:START */', END = '/* THEME:END */';
const FONT_OLD = 'family=Noto+Sans+KR:wght@400;500;700&family=IBM+Plex+Mono:wght@500&display=swap';
const FONT_NEW = 'family=Noto+Sans+KR:wght@400;500;700&family=Noto+Serif+KR:wght@700&family=IBM+Plex+Mono:wght@500&display=swap';
const pages = ['index.html', ...fs.readdirSync(path.join(root, 'trips'))
  .map(d => `trips/${d}/index.src.html`).filter(p => fs.existsSync(path.join(root, p)))];
for (const p of pages) {
  const f = path.join(root, p);
  let s = fs.readFileSync(f, 'utf8');
  const block = `${START}\n${css}\n${END}\n`;
  const a = s.indexOf(START);
  if (a >= 0) s = s.slice(0, a) + block + s.slice(s.indexOf(END) + END.length + 1);
  else {
    const i = s.indexOf('</style>');
    if (i < 0) throw new Error('</style> 없음: ' + p);
    s = s.slice(0, i) + block + s.slice(i);
  }
  s = s.replace(FONT_OLD, FONT_NEW);
  fs.writeFileSync(f, s);
  console.log('테마 적용: ' + p);
}
