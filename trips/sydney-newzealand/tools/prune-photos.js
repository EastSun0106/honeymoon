// 검색으로 잘못 들어온 사진 제거 (제목 검토 결과). img/spots.json에서 빼고 파일도 삭제
// 실행: 여행지 폴더에서 `node tools/prune-photos.js`
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..');

// 관광지-스팟-순위 : 제외 이유
const DROP = {
  'sydney-0-3': '크루즈선 중복', 'sydney-0-4': '크루즈선 중복',
  'sydney-1-4': '기념 동판', 'sydney-1-5': '기념 동판',
  'sydney-3-5': '1900년 흑백 사진', 'sydney-4-5': '옛 흑백 사진',
  'bluemtn-0-2': '주차장 표지판', 'bluemtn-0-5': '역 안 작품',
  'bluemtn-3-2': '통신 장비함', 'bluemtn-3-3': '1954년 자동차',
  'queenstown-2-1': '로고 이미지',
  'milford-2-1': '온실 (무관)', 'milford-2-2': '인도 온실 (무관)',
  'milford-4-2': '카라코람 동명 봉우리', 'milford-4-5': '카라코람 동명 봉우리',
  'tekapo-1-3': '지역 배너', 'tekapo-2-1': '봄 야생화 (3월 아님)', 'tekapo-2-3': '봄 루핀 (3월 아님)',
  'tekapo-2-4': '루핀 (3월 아님)', 'tekapo-2-5': '봄 풍경 (3월 아님)',
  'tekapo-3-3': '미국 대학 천문대 (무관)', 'tekapo-3-4': '호주 천문대 (무관)',
  'mtcook-3-1': '뮬러 호수 (다른 호수)',
  'auckland-4-2': '표지판', 'auckland-4-3': '표지판', 'auckland-4-5': '시위 사진',
  'hobbiton-1-4': '고양이 사진', 'hobbiton-1-5': '이끼 근접 사진',
};

const p = path.join(dir, 'img/spots.json');
const data = JSON.parse(fs.readFileSync(p, 'utf8'));
let removed = 0;
for (const [id, spots] of Object.entries(data)) {
  data[id] = spots.map((list, i) => list.filter((x, j) => {
    const key = `${id}-${i}-${j + 1}`;
    if (!DROP[key]) return true;
    const f = path.join(dir, x.file);
    if (fs.existsSync(f)) fs.unlinkSync(f);
    removed++;
    return false;
  }));
}
fs.writeFileSync(p, JSON.stringify(data, null, 1));
console.log(`${removed}장 제외, 남은 사진 ${Object.values(data).flat(2).length}장`);
