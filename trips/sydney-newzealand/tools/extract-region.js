// 지도 경계 추출: world-atlas TopoJSON(countries-50m)에서 호주·뉴질랜드를 GeoJSON으로 변환해 data/region.json 생성
// 뉴질랜드는 북섬(NI)·남섬(SI)으로 나눠 각각 별도 피처로 저장 (패널·지도 색 구분용)
// 실행: 이 폴더의 상위(여행지 폴더)에서 `node tools/extract-region.js`
const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname, '..');
const topo = JSON.parse(fs.readFileSync(path.join(dir, '../eastern-europe/data/countries-50m.json'), 'utf8'));
const [sx, sy] = topo.transform.scale, [tx, ty] = topo.transform.translate;

// 양자화·델타 인코딩된 arc를 경위도 좌표로 복원
const arcs = topo.arcs.map(arc => {
  let x = 0, y = 0;
  return arc.map(([dx, dy]) => { x += dx; y += dy; return [x * sx + tx, y * sy + ty]; });
});
const r3 = v => Math.round(v * 1000) / 1000;
function ring(ids) {
  const out = [];
  ids.forEach((id, i) => {
    const a = id < 0 ? arcs[~id].slice().reverse() : arcs[id];
    a.forEach((p, j) => { if (i === 0 || j > 0) out.push([r3(p[0]), r3(p[1])]); });
  });
  return out;
}
const geoms = topo.objects.countries.geometries;
const polysOf = g => (g.type === 'Polygon' ? [g.arcs] : g.arcs).map(rings => rings.map(ring));
const centroidLat = poly => poly[0].reduce((a, p) => a + p[1], 0) / poly[0].length;
const inView = poly => poly[0].every(p => p[0] > 110 && p[0] < 179.5); // 채텀 제도(날짜변경선 근처) 제외

const au = polysOf(geoms.find(g => g.id === '036')).filter(inView);
const nz = polysOf(geoms.find(g => g.id === '554')).filter(inView);
// 쿡 해협(약 남위 41.3도) 기준으로 북섬·남섬 분리 (스튜어트섬 등 남쪽 섬은 남섬에 포함)
const ni = nz.filter(p => centroidLat(p) > -41.3);
const si = nz.filter(p => centroidLat(p) <= -41.3);

const feature = (iso, name, polys) => ({ type: 'Feature', properties: { iso, name }, geometry: { type: 'MultiPolygon', coordinates: polys } });
const fc = { type: 'FeatureCollection', features: [feature('AU', 'Australia', au), feature('SI', 'New Zealand South Island', si), feature('NI', 'New Zealand North Island', ni)] };
fs.mkdirSync(path.join(dir, 'data'), { recursive: true });
fs.writeFileSync(path.join(dir, 'data/region.json'), JSON.stringify(fc));
console.log(`AU ${au.length}개 · SI ${si.length}개 · NI ${ni.length}개 폴리곤, ${(JSON.stringify(fc).length / 1024).toFixed(0)}KB`);
