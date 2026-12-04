// 빌드: index.src.html의 자리표시자에 데이터를 넣고 문서 골격으로 감싸 경유지별 페이지를 만든다.
//   뉴욕 경유 variants/ny.js → index.html, LA 경유 variants/la.js → la.html
//   /*CITY*/ 줄 ← 경유지 데이터 파일, {{키}} ← 그 파일 TRIP의 값(헤더·문서 머리), {{viaOptions}} ← 경유지 선택 목록
// 실행: 이 폴더에서 `node build.js`
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const dir = __dirname;
const read = f => fs.readFileSync(path.join(dir, f), 'utf8');
// 경유지 목록 (첫 번째가 메인 목록에서 여는 기본 페이지)
const VARIANTS = [
  { id: 'ny', label: '뉴욕', out: 'index.html' },
  { id: 'la', label: 'LA', out: 'la.html' },
];

// 지도 경계(Natural Earth) · 스팟별 사진 메타데이터를 한 줄 JSON으로 압축
const region = JSON.stringify(JSON.parse(read('data/region.json')));
const photos = JSON.stringify(JSON.parse(read('img/spots.json')));
const src = read('index.src.html').replace(/\r?\n$/, '').split(/\r?\n/);
const head = [
  '<!doctype html>',
  '<html lang="ko">',
  '<head>',
  '<meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">',
  '<link rel="apple-touch-icon" href="../../icon-180.png">',
  '<link rel="icon" type="image/png" href="../../icon-512.png">',
  '<link rel="manifest" href="../../manifest.webmanifest">',
  '<meta name="apple-mobile-web-app-capable" content="yes">',
  '<meta name="mobile-web-app-capable" content="yes">',
  '<meta name="apple-mobile-web-app-title" content="신혼여행지">',
];

for (const v of VARIANTS) {
  const city = read(`variants/${v.id}.js`).replace(/\r?\n$/, '');
  const trip = vm.runInNewContext(city + '\n;TRIP', {});
  const options = VARIANTS.map(o => `<option value="${o.out}"${o === v ? ' selected' : ''}>${o.label}</option>`).join('');
  let found = 0;
  const body = src.map(line => {
    if (line === 'const REGION = /*REGION*/null;') return found++, `const REGION = ${region};`;
    if (line === 'const SPOT_PHOTOS = /*CREDITS*/{};') return found++, `const SPOT_PHOTOS = ${photos};`;
    if (line === '/*CITY*/') return found++, city;
    return line.replace(/\{\{(\w+)\}\}/g, (m, k) => {
      if (k === 'viaOptions') return options;
      if (typeof trip[k] !== 'string') throw new Error(`${v.id}: TRIP.${k} 없음`);
      return trip[k];
    });
  });
  if (found !== 3) throw new Error('데이터 자리표시자를 찾지 못했습니다');
  fs.writeFileSync(path.join(dir, v.out), [...head, ...body.join('\n').split('\n'), '', '</html>', ''].join('\r\n'));
  console.log(`${v.out} 생성 완료 (${v.label})`);
}
