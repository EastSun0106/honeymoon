// 검색으로 잘못 들어온 사진 제거 (제목 검토 결과). img/spots.json에서 빼고 파일도 삭제
// 실행: 여행지 폴더에서 `node tools/prune-photos.js` (파일 이름 기준이라 여러 번 실행해도 안전)
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..');

// 파일 이름(관광지-스팟-순위) : 제외 이유
const DROP = {
  'midtown-0-3': '호텔 건물', 'midtown-0-4': '표지판',
  'midtown-1-1': '엠파이어 스테이트 (다른 스팟)', 'midtown-1-4': '엠파이어 스테이트 (다른 스팟)', 'midtown-1-5': '새 사진',
  'central-0-1': '1907년 옛 사진',
  'central-4-1': '누드 회화', 'central-4-2': '누드 회화',
  'downtown-0-3': '참새 사진',
  'downtown-1-1': '크레타 미노아 벽화 (무관)', 'downtown-1-2': '크레타 미노아 벽화 (무관)',
  'downtown-3-1': '1909년 공사 사진',
  'downtown-4-3': '맨홀 뚜껑', 'downtown-4-4': '거리 표지판',
  'hotelzone-0-1': '아쿠말 바다거북 (다른 장소)', 'hotelzone-0-2': '아쿠말 바다거북 (다른 장소)', 'hotelzone-0-3': '아쿠말 바다거북 (다른 장소)',
  'hotelzone-0-4': '아쿠말 바다거북 (다른 장소)', 'hotelzone-0-5': '아쿠말 바다거북 (다른 장소)',
  'hotelzone-2-2': '영화관 간판', 'hotelzone-5-2': '홀박스 섬 (다른 장소)',
  'mujeres-1-1': '호텔 광고', 'mujeres-1-2': '크리스마스 장식', 'mujeres-1-5': '치첸이트사 (다른 장소)',
  'chichen-4-3': '개조 자동차 사진',
  'tulum-2-5': '도로 로터리', 'tulum-3-1': '바다거북 (아쿠말)', 'tulum-3-2': '아쿠말 만 (다른 장소)', 'tulum-3-4': '아쿠말 만 (다른 장소)',
  'playa-1-1': '시우다드 델 카르멘 (다른 도시)',
  'hollywood-3-1': 'LA 시내 전경 (다른 스팟)', 'hollywood-3-4': '요세미티 (다른 장소)', 'hollywood-3-5': '실버레이크 저수지 (다른 장소)',
  'dtla-1-2': '1960년 옛 사진', 'dtla-2-2': '새 사진 (무관)', 'dtla-2-4': 'LACMA (다른 미술관)',
  'santamonica-2-2': '건물 이름 불명확', 'santamonica-2-4': '사고 현장 사진',
};

const p = path.join(dir, 'img/spots.json');
const data = JSON.parse(fs.readFileSync(p, 'utf8'));
let removed = 0;
// 숙소에서 뺀 르 블랑 리조트: 예전 스팟 순서(2번째 스팟)로 받은 사진 묶음을 통째로 빼서 뒤 스팟 순서를 현재 소스와 맞춤
const hz = data.hotelzone || [];
if ((hz[1] || []).some(x => /Our Resort|Our Room|Le Blanc/i.test(x.title))) {
  hz.splice(1, 1)[0].forEach(x => { const f = path.join(dir, x.file); if (fs.existsSync(f)) fs.unlinkSync(f); removed++; });
}
// 스팟당 최대 장수: 아티팩트(테스트 페이지)는 버전당 파일 512개 제한이 있어, 경유지 두 버전을 담는 이 폴더는 4장까지만 둠 (순위 낮은 사진부터 제외)
const MAX_PER_SPOT = 4;
for (const [id, spots] of Object.entries(data)) {
  data[id] = spots.map(list => (list || []).filter((x, i, arr) => {
    const kept = arr.slice(0, i).filter(y => !DROP[path.basename(y.file, '.jpg')]).length;
    if (!DROP[path.basename(x.file, '.jpg')] && kept < MAX_PER_SPOT) return true;
    const f = path.join(dir, x.file);
    if (fs.existsSync(f)) fs.unlinkSync(f);
    removed++;
    return false;
  }));
}
fs.writeFileSync(p, JSON.stringify(data, null, 1));
console.log(`${removed}장 제외, 남은 사진 ${Object.values(data).flat(2).length}장`);
