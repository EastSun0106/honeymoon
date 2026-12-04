// 빌드: index.src.html의 데이터 자리표시자에 JSON을 넣고 문서 골격으로 감싸 index.html을 만든다.
// 실행: 이 폴더에서 `node build.js`
const fs = require('fs');
const path = require('path');

const dir = __dirname;
const read = f => fs.readFileSync(path.join(dir, f), 'utf8');

// 지도 경계(Natural Earth) · 스팟별 사진 메타데이터를 한 줄 JSON으로 압축
const region = JSON.stringify(JSON.parse(read('data/region.json')));
const photos = JSON.stringify(JSON.parse(read('img/spots.json')));

const src = read('index.src.html').replace(/\r?\n$/, '').split(/\r?\n/);
const body = src.map(line => {
  if (line === 'const REGION = /*REGION*/null;') return `const REGION = ${region};`;
  if (line === 'const SPOT_PHOTOS = /*CREDITS*/{};') return `const SPOT_PHOTOS = ${photos};`;
  return line;
});
if (body.join('\n') === src.join('\n')) throw new Error('데이터 자리표시자를 찾지 못했습니다');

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
fs.writeFileSync(path.join(dir, 'index.html'), [...head, ...body, '', '</html>', ''].join('\r\n'));
console.log('index.html 생성 완료');
