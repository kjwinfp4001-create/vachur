// 얼굴·손 찾기를 화면 그리는 쪽과 따로 돌림: 찾는 동안에도 그림은 안 멈춤 (예전에는 찾을 때마다 화면이 잠깐씩 멈춰 뚝뚝 끊겨 보였음)
const V = new URL(self.location.href).search;
let M = null, files = null, lm = null, hands = null, HT = null, box = { x: 0.5, y: 0.42, w: 0.26, t: -1e9 };
const say = (k, o, t) => self.postMessage({ k, ...o }, t || []);
async function faceModel(urls) {
  let err = null;
  for (const u of urls) {
    let buf; try { const r = await fetch(u); if (!r.ok) throw new Error('HTTP ' + r.status); buf = new Uint8Array(await r.arrayBuffer()); } catch (e) { err = e; continue; }
    for (const delegate of ['GPU', 'CPU']) {
      try {
        const m = await M.FaceLandmarker.createFromOptions(files, { baseOptions: { modelAssetBuffer: buf.slice(), delegate }, runningMode: 'VIDEO', numFaces: 1, outputFaceBlendshapes: true,
          minFaceDetectionConfidence: 0.5, minFacePresenceConfidence: 0.5, minTrackingConfidence: 0.5 });
        return [m, delegate];
      } catch (e) { err = e; }
    }
  }
  throw err || new Error('모델 불러오기 실패');
}
async function init(d) {
  const url = (p) => new URL(p, self.location.href).href;
  if (d.hands) { HT = await import(url('./handtrack.js') + V); hands = new HT.HandTracker(); hands.fetch(); }
  M = await import(url('./mp/vision_bundle.mjs'));
  files = await M.FilesetResolver.forVisionTasks(url('./mp/wasm'));
  const [m, delegate] = await faceModel(d.urls.map((u) => new URL(u, self.location.href).href)); lm = m;
  say('ready', { delegate }); if (d.hands) loadHands();
}
async function loadHands() {
  if (!HT) { HT = await import(new URL('./handtrack.js', self.location.href).href + V); hands = new HT.HandTracker(); }
  if (hands.full || hands.loading) return;
  say('hstate', { loading: true, err: '' });
  await hands.load((m, ms) => say('note', { m, ms })); say('hstate', { loading: false, err: hands.err });
}
function frame(d) {
  const { bmp, now, W, H } = d; let t = performance.now();
  try {
    const res = lm.detectForVideo(bmp, now), L = res.faceLandmarks && res.faceLandmarks[0];
    if (L) {
      const P = new Float32Array(L.length * 2), Z = new Float32Array(L.length), bs = {}; for (let i = 0; i < L.length; i++) { P[2 * i] = (1 - L[i].x) * W; P[2 * i + 1] = L[i].y * H; Z[i] = L[i].z * W; }
      if (res.faceBlendshapes && res.faceBlendshapes.length) for (const c of res.faceBlendshapes[0].categories) bs[c.categoryName] = c.score;
      if (HT && L.length >= 478) HT.faceBox(box, (i) => [P[2 * i], P[2 * i + 1]], W, now);
      say('face', { now, W, H, P, Z, bs, ms: performance.now() - t }, [P.buffer, Z.buffer]);
    } else say('face', { now, P: null, ms: performance.now() - t });
  } catch (e) { say('oops', { m: e.message }); }
  if (hands) {
    hands.on = d.hands; t = performance.now();
    if (hands.update(bmp, W, H, now, box) || !hands.on) say('hands', { now, seen: hands.seen, front: hands.front, pts: hands.pts, stat: hands.stat, ms: performance.now() - t });
  }
  bmp.close(); say('idle', {});
}
self.onmessage = (e) => {
  const d = e.data;
  if (d.k === 'init') init(d).catch((x) => say('fail', { m: x && x.message || String(x) }));
  else if (d.k === 'load') loadHands();
  else if (d.k === 'clear') { if (hands) hands.clear(); box.t = -1e9; }
  else if (d.k === 'frame') { if (lm) frame(d); else { d.bmp.close(); say('idle', {}); } }
};
