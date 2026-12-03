// 지도 경계 추출: world-atlas TopoJSON(countries-50m)에서 미국 본토 동부와 멕시코를 GeoJSON으로 변환해 data/region.json 생성
// 실행: 여행지 폴더에서 `node tools/extract-region.js`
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
// 알래스카·하와이 등 멀리 떨어진 영토는 제외 (지도 범위: 서경 105°~60°, 북위 10°~50°)
const inView = poly => poly[0].some(p => p[0] > -105 && p[0] < -60 && p[1] > 10 && p[1] < 50);

const us = polysOf(geoms.find(g => g.id === '840')).filter(inView);
const mx = polysOf(geoms.find(g => g.id === '484')).filter(inView);

const feature = (iso, name, polys) => ({ type: 'Feature', properties: { iso, name }, geometry: { type: 'MultiPolygon', coordinates: polys } });
const fc = { type: 'FeatureCollection', features: [feature('US', 'United States', us), feature('MX', 'Mexico', mx)] };
fs.mkdirSync(path.join(dir, 'data'), { recursive: true });
fs.writeFileSync(path.join(dir, 'data/region.json'), JSON.stringify(fc));
console.log(`US ${us.length}개 · MX ${mx.length}개 폴리곤, ${(JSON.stringify(fc).length / 1024).toFixed(0)}KB`);
