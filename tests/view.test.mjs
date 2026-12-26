import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { groups, stationInfo } from '../src/catalog.js';
import { transform, pose, dwell } from '../src/motion.js';

const file = path => readFileSync(new URL('../' + path, import.meta.url));
const raw = file('assets/wheel8.glb');
const end = 20 + raw.readUInt32LE(12);
const doc = JSON.parse(raw.subarray(20, end));
const byRole = role => doc.nodes.filter(n => n.extras.role === role);
const one = role => byRole(role)[0];
const radians = d => d * Math.PI / 180;
const near = (x, y, tol = 1e-6) => assert.ok(Math.abs(x-y) <= tol, x + ' vs ' + y);
const avg = a => a.reduce((s, n) => s+n, 0)/a.length;
const cache = new Map();
function vertices(n) {
  if (cache.has(n)) return cache.get(n);
  const p = doc.meshes[n.mesh].primitives[0];
  const a = doc.accessors[p.attributes.POSITION];
  const v = doc.bufferViews[a.bufferView];
  assert.equal(a.type, 'VEC3');
  assert.equal(a.componentType, 5126);
  assert.equal(p.indices, undefined);
  assert(!n.matrix && !n.translation && !n.rotation && !n.scale && !v.byteStride);
  const start = end + 8 + v.byteOffset + (a.byteOffset || 0);
  const points = Array.from({length:a.count}, (_,i) =>
    [0,1,2].map(j => raw.readFloatLE(start + 12*i + 4*j)));
  cache.set(n, points);
  return points;
}
const wrap = d => (d % 360 + 360) % 360;
const axis = pts => wrap(Math.atan2(avg(pts.map(p=>p[1])),avg(pts.map(p=>p[0]))) * 180 / Math.PI);
const diff = (a,b) => Math.abs(wrap(a - b + 180) - 180);
const limits = (pts,k) => [Math.min(...pts.map(p=>p[k])),Math.max(...pts.map(p=>p[k]))];
const radius = p => Math.hypot(p[0],p[1]);

test('MIT accompanies the generator, standalone HTML and embedded GLB', () => {
  const license = file('LICENSE').toString().replaceAll('\r\n','\n');
  assert.equal(JSON.parse(file('package.json')).license, 'MIT');
  assert.equal(doc.asset.extras.license, 'MIT');
  assert.equal(doc.asset.extras.licenseText,license);
  assert.ok(license.includes(doc.asset.copyright));
  const page = file('index.html').toString().replaceAll('\r\n','\n');
  assert.ok(page.includes(license));
  assert.ok(page.includes(file('THIRD_PARTY_LICENSES.txt').toString().replaceAll('\r\n','\n')));
});

test('the entire scene consists of the catalogued parts, without external data', () => {
  assert.equal(doc.nodes.length,42);
  assert.equal(new Set(doc.nodes.map(n=>n.name)).size,42);
  assert.equal(doc.scenes.length,1);
  assert.equal(doc.scenes[0].extras,undefined);
  assert.equal(doc.images,undefined);
  assert.equal(doc.buffers.length,1);
  assert.equal(doc.buffers[0].uri,undefined);
  assert.deepEqual(doc.scenes[0].nodes, doc.nodes.map((_,i)=>i));
  for (const n of doc.nodes) {
    assert.equal(groups.filter(g => g.roles.includes(n.extras.role) && g.id===n.extras.partId).length,1);
    assert.ok(Object.keys(n.extras).every(k => ['partId','role','station','side','index','angle'].includes(k)));
    assert.ok(vertices(n).every(p=>p.every(Number.isFinite)));
  }
  assert.deepEqual(groups.map(g=>doc.nodes.filter(n=>g.roles.includes(n.extras.role)).length),[3,3,6,8,16,3,2,1]);
});

// Measure the cheeks and dividers themselves. Do not infer axes from mesh names.
test('each dwell aligns the 8 pocket openings with the fixed ports', () => {
  const pockets = byRole('pocket');
  const dirs = pockets.map(n=>axis(vertices(n).slice(0,72)));
  const reject = axis(vertices(one('chute')));
  const push = axis(vertices(one('shoe')));
  near(diff(reject,270),0);
  near(diff(push,0),0);
  assert.equal(pockets.length,8);
  for (const [i, n] of pockets.entries()) {
    const a = wrap(180 + i*45);
    assert.equal(n.extras.station,i+1);
    assert.equal(stationInfo(i+1).angle,a);
    assert.equal(n.extras.angle,a);
    near(diff(dirs[i],a),0,1e-5);
    near(diff(axis(vertices(byRole('divider')[i])),a+22.5),0,1e-5);
  }
  for (let beat=0; beat<8; beat++) {
    near(dwell(beat),beat*45);
    for (const [index,goal] of [[0,180],[2,reject],[4,push]]) {
      const source = (index-beat+8)%8;
      const rotation = transform(pockets[source].extras,0,{...pose(0),turn:dwell(beat)}).spin;
      near(diff(dirs[source]+rotation*180/Math.PI,goal),0,1e-5);
    }
  }
});

test('the two windowed plates are on opposite sides of the rotating parts', () => {
  for (const n of byRole('plate')) {
    const side = n.extras.side;
    const pts = vertices(n);
    near(Math.min(...pts.map(p=>p[2]*side)),.048);
    near(Math.max(...pts.map(p=>p[2]*side)),.062);
    near(Math.min(...pts.map(radius)),.084);
    near(Math.max(...pts.map(radius)),.300);
    // Each spoke occupies 4 angular sectors and lies midway between two openings.
    const spokes = pts.filter(p=>Math.abs(radius(p)-.141)<1e-6||Math.abs(radius(p)-.282)<1e-6);
    const bins = Array(8).fill(0);
    for (const p of spokes) bins[Math.floor(axis([p])/45)]++;
    assert.ok(bins.every(v=>v===bins[0] && v>0));
    const tail=pts.slice(2*128*24);
    assert.equal(tail.length,8*108);
    for (let i=0;i<8;i++) near(diff(axis(tail.slice(108*i,108*i+108)),22.5+45*i),0,1e-5);
  }
  for (const role of ['pocket','caps','sample','shoe','stem']) {
    for (const n of byRole(role)) assert.ok(vertices(n).every(p=>Math.abs(p[2])<.048));
  }
  for (const n of byRole('divider')) near(Math.max(...vertices(n).map(p=>Math.abs(p[2]))),.048);
  near(Math.max(...vertices(one('shaft')).map(radius)),.045);
  near(Math.min(...vertices(one('hub')).map(radius)),.045);
  near(Math.max(...vertices(one('hub')).map(radius)),.084);
});

// Each box primitive emits 12 triangles. Resolve its bounds in the component's
// local frame, then test in XY with the separating-axis theorem and in Z
// with disjoint intervals. The cylinder is enclosed in a conservative box.
const primitiveCache = new Map();
function boxes(n,k,state) {
  const m = transform(n.extras,k,state);
  const a = radians(n.extras.angle ?? (n.extras.role==='divider' ? 180+45*(n.extras.index-1)+22.5 : 0));
  if (!primitiveCache.has(n)) {
    const src = vertices(n);
    const count = n.extras.role==='stem' ? src.length : 36;
    assert.equal(src.length%count,0);
    const pieces = [];
    for(let i=0;i<src.length;i+=count){
      const local = src.slice(i,i+count).map(([x,y,z])=>
        [x*Math.cos(a)+y*Math.sin(a),y*Math.cos(a)-x*Math.sin(a),z]);
      const intervals=[0,1,2].map(j=>limits(local,j));
      pieces.push({c:intervals.map(([v,w])=>(v+w)/2),h:intervals.map(([v,w])=>(w-v)/2)});
    }
    primitiveCache.set(n,pieces);
  }
  const cs = Math.cos(m.spin+a), sn = Math.sin(m.spin+a);
  return primitiveCache.get(n).map(({c:[u,v,z],h:[hx,hy,hz]})=>({
    x:m.xyz[0]+u*m.stretch*cs-v*sn, y:m.xyz[1]+u*m.stretch*sn+v*cs, z:z+m.xyz[2],
    hx:hx*m.stretch, hy, hz, cs, sn, name:n.name,
  }));
}
function clash(a,b) {
  const eps = 2e-7;
  if (Math.abs(a.z-b.z) >= a.hz+b.hz-eps) return false;
  const dx=b.x-a.x, dy=b.y-a.y;
  const c=Math.abs(a.cs*b.cs+a.sn*b.sn),s=Math.abs(a.sn*b.cs-a.cs*b.sn);
  return Math.abs(dx*a.cs+dy*a.sn)<a.hx+c*b.hx+s*b.hy-eps &&
    Math.abs(dy*a.cs-dx*a.sn)<a.hy+s*b.hx+c*b.hy-eps &&
    Math.abs(dx*b.cs+dy*b.sn)<b.hx+c*a.hx+s*a.hy-eps &&
    Math.abs(dy*b.cs-dx*b.sn)<b.hy+s*a.hx+c*a.hy-eps;
}
function checkGeometry(k,state) {
  const get = role => byRole(role).flatMap(n=>boxes(n,k,state));
  const rotor = [...get('pocket'),...get('divider')];
  const fixed = [...get('chute'),...get('mouth'),...get('bracket')];
  const sample = get('sample')[0], stem = get('stem')[0], shoe = get('shoe')[0];
  const check = (a,b) => {
    if (clash(a,b)) assert.fail(a.name+' intersects '+b.name+' at '+JSON.stringify({k,state}));
  };
  for (const a of [shoe,stem,sample]) {
    for (const b of rotor) check(a,b);
    for (const b of fixed) check(a,b);
  }
  check(sample,shoe);
  check(sample,stem);
  near(stem.x + stem.hx,shoe.x - shoe.hx);
  assert.ok(stem.x-stem.hx>.084);
  if (state) {
    near(stem.x-stem.hx,.087);
    near(shoe.x+shoe.hx,state.front);
    if (state.turn % 45 !== 0) {
      assert.ok(Math.hypot(shoe.x+shoe.hx,shoe.hy)<.1215);
    }
  } else {
    for (let i=0;i<rotor.length;i++) {
      for (let j=0;j<i;j++) check(rotor[i],rotor[j]);
      for (const f of fixed) check(rotor[i],f);
    }
  }
  return {sample,shoe};
}

test('a 32 by 42 mm shoe clears the 36 by 46 mm rear window', () => {
  const p = boxes(byRole('pocket')[4],0,null);
  const shoe = boxes(one('shoe'),0,null)[0];
  assert.equal(p.length,6);
  near(p[2].y-p[2].hy-shoe.hy,.002);
  near(p[4].z-p[4].hz-shoe.hz,.002);
  near(shoe.x+shoe.hx,.198);
  near(p[2].x+p[2].hx,.198);
  const chute=boxes(one('chute'),0,null);
  near(Math.max(...chute.map(b=>b.y+b.hy)),-.304);
});

test('101 disassembly positions keep the shaft, plates, pockets and tools separated', () => {
  for (let j=0;j<=100;j++) {
    const k=j/100;
    checkGeometry(k,null);
    const get=role=>transform(one(role).extras,k).xyz;
    const plateZ = byRole('plate').map(n=>transform(n.extras,k).xyz[2]);
    near(plateZ[0],-plateZ[1]);
    if (k) assert.ok(get('shaft')[2]>get('hub')[2] && plateZ[1]>get('shaft')[2]);
    for(const n of byRole('pocket')) {
      const cap=byRole('caps').find(m=>m.extras.station===n.extras.station);
      assert.deepEqual(transform(n.extras,k),transform(cap.extras,k));
    }
    // At the bracket's innermost corner, either radius or depth clears the plate.
    const bracket=boxes(one('bracket'),k,null)[1];
    assert.ok(-bracket.y-bracket.hy>=.300 || -bracket.z-bracket.hz>.070-plateZ[0]);
  }
});

for (const reject of [false,true]) test((reject?'Reject':'Delivery')+' path, 1001 positions', () => {
  let previous = -1;
  for(let j=0;j<=1000;j++) {
    const t=j/1000;
    const state=pose(t,reject);
    const {sample,shoe}=checkGeometry(0,state);
    assert.ok(state.turn>=previous && state.turn<=(reject?90:180));
    previous=state.turn;
    if (j>=420 && j<=540) near(state.turn,90);
    if (state.travel>0) {
      if (reject) {
        near(sample.x,0);
        near(state.turn,90);
        near(state.front,.117);
      } else {
        near(sample.y,0);
        near(state.turn,180);
        near(shoe.x+shoe.hx,sample.x-sample.hx);
      }
    }
    if(j===0) near(sample.x,-.242);
    if(j===1000) {
      near(sample.x,reject?0:.600);
      near(sample.y,reject?-.612:0);
      near(state.front,reject?.117:.556);
    }
  }
});

test('the displayed station agrees with the loaded sample at each dwell', async () => {
  const {scene} = await new GLTFLoader().parseAsync(new Uint8Array(raw).buffer, '');
  const meshes = [];
  scene.traverse(node => { if (node.isMesh) meshes.push(node); });
  assert.equal(meshes.length, 42);
  const sample = meshes.find(mesh => mesh.userData.role === 'sample');
  sample.geometry.computeBoundingBox();
  for (const [t, station] of [[0,1],[.25,2],[.50,3],[.685,4],[.84,5]]) {
    const state = pose(t);
    const {xyz, spin} = transform(sample.userData, 0, state);
    sample.position.fromArray(xyz);
    sample.rotation.z = spin;
    sample.updateMatrixWorld();
    const center = sample.geometry.boundingBox.clone().applyMatrix4(sample.matrixWorld);
    const angle = Math.atan2(center.min.y + center.max.y, center.min.x + center.max.x);
    near(diff(angle * 180 / Math.PI, stationInfo(station).angle), 0);
    assert.equal(state.station, station);
    assert.ok(state.label.startsWith(String(station).padStart(2, '0')));
  }
});

test('transit has no active port and delivery starts on contact', () => {
  for (const reject of [false, true]) {
    for (let j = 0; j <= 1000; j++) {
      const state = pose(j / 1000, reject);
      const index = state.turn / 45;
      assert.equal(state.station, Number.isInteger(index) ? index + 1 : null);
      if (state.station === null) assert.equal(state.label, '转至 0' + (Math.ceil(index) + 1));
      if (reject) assert.ok(index <= 2);
      if (state.station === 5) {
        assert.equal(state.label, state.travel > 0 ? '05 推出' : '05 待推');
      }
    }
  }
  assert.equal(pose(.50, true).label, '03 分流');
  assert.equal(pose(1, true).label, '03 剔除');
  assert.equal(pose(.84).label, '05 待推');
  assert.equal(pose(1).label, '05 推出');
});

test('a rotating part cannot be indexed while the assembly is exploded', () => {
  assert.throws(()=>transform(one('pocket').extras,.5,pose(.5)),RangeError);
});
