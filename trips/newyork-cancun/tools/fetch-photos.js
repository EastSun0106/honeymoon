// 스팟별 사진 수집: Wikimedia Commons 검색 → 최근 1년 미디어 조회수 + 커뮤니티 평가로 점수 → 상위 5장 다운로드
// 결과: img/spots/<관광지>-<스팟>-<순위>.jpg, img/spots.json (빌드 시 SPOT_PHOTOS로 주입)
// 실행: 여행지 폴더에서 `node tools/fetch-photos.js` (Node 18+ 필요, 진행 로그는 표준 출력)
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const dir = path.join(__dirname, '..');
const UA = 'honeymoon-trip-pages/1.0 (personal static travel site; photo credits shown on page)';
const PER_SPOT = 5, CANDIDATES = 25, THUMB_W = 1280;
const RANGE = ['20251201', '20261130'];

// 스팟별 검색어 (index.src.html의 CANCUN_PLACES, variants/*.js의 CITY_PLACES 스팟 순서와 같아야 함)
const QUERIES = {
  midtown: ['Times Square New York', 'Bryant Park New York', 'Grand Central Terminal main concourse', 'Top of the Rock Rockefeller Center', 'Empire State Building'],
  central: ['Columbus Circle New York', 'Bow Bridge Central Park', 'Bethesda Fountain Central Park', 'Belvedere Castle Central Park', 'Metropolitan Museum of Art'],
  downtown: ['Battery Park New York', 'Charging Bull Wall Street', 'National September 11 Memorial', 'Brooklyn Bridge Manhattan', 'Washington Street DUMBO'],
  hollywood: ['TCL Chinese Theatre Hollywood', 'Hollywood Walk of Fame', 'Ovation Hollywood', 'Hollywood Sign Lake Hollywood Park', 'Griffith Observatory'],
  dtla: ['Grand Central Market Los Angeles', 'Angels Flight Los Angeles', 'The Broad museum Los Angeles', 'Walt Disney Concert Hall'],
  santamonica: ['Third Street Promenade Santa Monica', 'Santa Monica Pier', 'Venice Beach Boardwalk', 'Venice Canals Los Angeles'],
  hotelzone: ['Playa Tortugas Cancun', 'La Isla Shopping Village Cancun', 'Secrets The Vine Cancun', 'El Rey ruins Cancun', 'Playa Delfines Cancun'],
  mujeres: ['Puerto Juarez ferry Cancun', 'Isla Mujeres town', 'Playa Norte Isla Mujeres', 'Punta Sur Isla Mujeres'],
  chichen: ['El Castillo Chichen Itza', 'Great Ball Court Chichen Itza', 'El Caracol Chichen Itza', 'Cenote Ik Kil', 'Valladolid Yucatan'],
  tulum: ['Gran Cenote Tulum', 'Tulum ruins El Castillo', 'Playa Paraiso Tulum', 'Tulum town Quintana Roo'],
  playa: ['Quinta Avenida Playa del Carmen', 'Playa del Carmen beach'],
};
const LIKE_CATS = {
  'Category:Featured pictures on Wikimedia Commons': 'featured',
  'Category:Quality images': 'quality',
  'Category:Valued images': 'valued',
  'Category:Pictures of the day': 'potd',
};
const LIKE_WEIGHT = { featured: 3, quality: 1, valued: 1, potd: 1 };

const sleep = ms => new Promise(r => setTimeout(r, ms));
// 요청 사이 최소 간격 (Wikimedia 요청 과다(429) 방지). 429면 Retry-After만큼 쉬고 다시 시도
const MIN_GAP = 1100;
let last = 0;
async function get(url, asJson = true, tries = 5) {
  for (let i = 0; i < tries; i++) {
    const wait = last + MIN_GAP - Date.now();
    if (wait > 0) await sleep(wait);
    last = Date.now();
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, 'Api-User-Agent': UA } });
      if (res.status === 404) return null;
      if (res.status === 429) {
        const ra = Number(res.headers.get('retry-after')) || 30 * (i + 1);
        console.log(`  요청 과다(429) → ${ra}초 대기`);
        await sleep(ra * 1000);
        continue;
      }
      if (res.status >= 500) throw new Error('HTTP ' + res.status);
      if (!res.ok) return null;
      return asJson ? await res.json() : Buffer.from(await res.arrayBuffer());
    } catch (e) { await sleep(3000 * (i + 1)); }
  }
  return null;
}
const strip = h => String(h || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();

// 관광지를 소스에서 그대로 읽어 스팟 수·순서를 확인: 경유 도시별(variants/*.js CITY_PLACES) + 칸쿤 공통(CANCUN_PLACES)
function loadPlaces() {
  const pick = (text, name) => {
    const a = text.indexOf(`const ${name} = [`), b = text.indexOf('\n];', a);
    if (a < 0 || b < 0) throw new Error(name + ' 없음');
    const ctx = {}; vm.runInNewContext(text.slice(a, b + 3).replace(`const ${name}`, 'this.list'), ctx);
    return ctx.list;
  };
  const cities = fs.readdirSync(path.join(dir, 'variants')).sort()
    .flatMap(f => pick(fs.readFileSync(path.join(dir, 'variants', f), 'utf8'), 'CITY_PLACES'));
  return [...cities, ...pick(fs.readFileSync(path.join(dir, 'index.src.html'), 'utf8'), 'CANCUN_PLACES')];
}

async function searchSpot(q) {
  const u = 'https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({
    action: 'query', format: 'json', formatversion: '2', generator: 'search', gsrsearch: `${q} filetype:bitmap`,
    gsrnamespace: '6', gsrlimit: String(CANDIDATES), prop: 'imageinfo|categories', iiprop: 'url|size|mime|extmetadata',
    iiurlwidth: String(THUMB_W), iiextmetadatafilter: 'Artist|LicenseShortName', cllimit: 'max', clcategories: Object.keys(LIKE_CATS).join('|'),
  });
  const j = await get(u);
  const pages = (j && j.query && j.query.pages) || [];
  return pages.map(p => {
    const ii = (p.imageinfo || [])[0] || {};
    const tags = (p.categories || []).map(c => LIKE_CATS[c.title]).filter(Boolean);
    return {
      title: p.title.replace(/^File:/, ''), url: ii.url, thumb: ii.thumburl, w: ii.width, h: ii.height, mime: ii.mime,
      page: ii.descriptionurl, artist: strip(ii.extmetadata && ii.extmetadata.Artist && ii.extmetadata.Artist.value),
      license: strip(ii.extmetadata && ii.extmetadata.LicenseShortName && ii.extmetadata.LicenseShortName.value),
      tags, likes: tags.reduce((a, t) => a + LIKE_WEIGHT[t], 0),
    };
  }).filter(c => c.url && c.thumb && c.mime === 'image/jpeg' && c.w >= 1000 && c.w >= c.h * 0.9); // 가로 사진 위주
}

async function views(c) {
  const m = c.url.match(/upload\.wikimedia\.org(\/wikipedia\/commons\/[0-9a-f]\/[0-9a-f]{2}\/.+)$/);
  if (!m) return 0;
  const u = `https://wikimedia.org/api/rest_v1/metrics/mediarequests/per-file/all-referers/user/${encodeURIComponent(m[1])}/monthly/${RANGE[0]}/${RANGE[1]}`;
  const j = await get(u);
  return ((j && j.items) || []).reduce((a, it) => a + (it.requests || 0), 0);
}

(async () => {
  const places = loadPlaces();
  fs.mkdirSync(path.join(dir, 'img/spots'), { recursive: true });
  // 이어받기: 중간 저장 파일(없으면 기존 img/spots.json)에 이미 있는 스팟은 건너뜀 → 새로 추가한 관광지만 받음
  const nextPath = path.join(dir, 'img/spots.next.json'), donePath = path.join(dir, 'img/spots.json');
  const out = fs.existsSync(nextPath) ? JSON.parse(fs.readFileSync(nextPath, 'utf8')) : fs.existsSync(donePath) ? JSON.parse(fs.readFileSync(donePath, 'utf8')) : {};
  let done = 0, total = places.reduce((a, p) => a + p.spots.length, 0);
  for (const p of places) {
    const qs = QUERIES[p.id];
    if (!qs || qs.length !== p.spots.length) throw new Error(`검색어 수가 스팟 수와 다름: ${p.id}`);
    out[p.id] = out[p.id] || [];
    const used = new Set(out[p.id].flat().map(x => x.title));
    for (let i = 0; i < p.spots.length; i++) {
      if (out[p.id][i]) { done++; continue; }
      // 후보는 평가(좋아요) 많은 순 → 검색 순위 순으로 상위 8장만 조회수를 확인 (요청 수 절감)
      const cands = (await searchSpot(qs[i])).filter(c => !used.has(c.title))
        .map((c, k) => ({ ...c, rank: k })).sort((a, b) => b.likes - a.likes || a.rank - b.rank).slice(0, 8);
      for (const c of cands) c.views = await views(c);
      cands.sort((a, b) => b.views * (1 + 0.5 * b.likes) - a.views * (1 + 0.5 * a.likes));
      const picked = [];
      for (const c of cands) {
        if (picked.length >= PER_SPOT) break;
        const buf = await get(c.thumb, false);
        if (!buf || buf.length < 20000) continue;
        const file = `img/spots/${p.id}-${i}-${picked.length + 1}.jpg`;
        fs.writeFileSync(path.join(dir, file), buf);
        used.add(c.title);
        picked.push({ file, title: c.title, artist: c.artist || '작자 미상', license: c.license, page: c.page, views: c.views, ...(c.likes ? { likes: c.likes, tags: c.tags } : {}) });
      }
      out[p.id][i] = picked;
      done++;
      console.log(`[${done}/${total}] ${p.id}-${i} ${p.spots[i].name}: ${picked.length}장 (후보 ${cands.length})`);
      fs.writeFileSync(nextPath, JSON.stringify(out, null, 1)); // 중간 저장
    }
  }
  // 완료 후에만 실제 데이터 파일로 교체 (중간에 끊겨도 기존 spots.json은 그대로)
  fs.renameSync(nextPath, path.join(dir, 'img/spots.json'));
  console.log('완료: img/spots.json 갱신');
})().catch(e => { console.error('실패:', e.message); process.exit(1); });
