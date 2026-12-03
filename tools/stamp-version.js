// 배포 번호 기록: version.json과 배포되는 모든 페이지의 APP_VERSION을 같은 값(한국 시간 배포 시각)으로 맞춤
// 실행: 루트에서 `node tools/stamp-version.js` (deploy.ps1이 빌드 후 자동 실행. 여행지 index.html은 빌드 결과물이라 빌드 뒤에 실행할 것)
// `node tools/stamp-version.js keep`: 새 번호 대신 version.json의 현재 번호를 다시 기록 (빌드로 dev가 된 페이지를 되돌려 실제 변경 여부를 판단할 때)
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');

const vf = path.join(root, 'version.json');
// 빌드 직후에는 Windows에서 파일이 잠깐 잠겨(백신·편집기 감시 등) 쓰기가 실패할 수 있어 잠시 쉬었다가 다시 시도
function writeRetry(f, data) {
  for (let i = 0; ; i++) {
    try { return fs.writeFileSync(f, data); } catch (e) {
      if (i >= 9 || !['UNKNOWN', 'EBUSY', 'EPERM', 'EACCES'].includes(e.code)) throw e;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 300 * (i + 1));
    }
  }
}
const keep = process.argv[2] === 'keep';
if (keep && !fs.existsSync(vf)) { console.log('version.json 없음 - 건너뜀'); process.exit(0); }
const kst = new Date(Date.now() + 9 * 3600e3).toISOString(); // 2026-12-03T22:10:05.000Z 형태
const v = keep ? JSON.parse(fs.readFileSync(vf, 'utf8')).v : kst.slice(0, 19).replace(/[-:]/g, '').replace('T', '-'); // 20261203-221005
// 여행지 폴더의 빌드 결과 페이지 전부 (index.html, la.html 등 · 편집용 *.src.html 제외)
const pages = ['index.html', ...fs.readdirSync(path.join(root, 'trips')).flatMap(d => fs.existsSync(path.join(root, 'trips', d, 'index.html'))
  ? fs.readdirSync(path.join(root, 'trips', d)).filter(f => f.endsWith('.html') && !f.endsWith('.src.html')).map(f => `trips/${d}/${f}`) : [])];
for (const p of pages) {
  const f = path.join(root, p);
  const s = fs.readFileSync(f, 'utf8');
  const out = s.replace(/const APP_VERSION = '[^']*';/, `const APP_VERSION = '${v}';`)
    .replace(/(memo|budget|fx)\.js\?v=[^"']*/g, `$1.js?v=${v}`); // 공용 스크립트(공유 메모·예산 계산기·환율) 캐시 갱신
  if (out === s && !s.includes(`const APP_VERSION = '${v}';`)) throw new Error('APP_VERSION 줄을 찾지 못했습니다: ' + p);
  writeRetry(f, out);
}
writeRetry(path.join(root, 'version.json'), JSON.stringify({ v }) + '\n');
console.log(`배포 번호 ${v} 기록 (${pages.length}개 페이지)`);
