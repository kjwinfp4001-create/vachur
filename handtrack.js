// 두 손 추적: 몸(팔꿈치·손목)을 같이 봐서 왼손·오른손을 정하고, 손이 겹쳐서 안 보이면 손목 자리를 따라 잘라서 다시 찾음
import { poseFrom } from './hand.js?v=1231e';
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const hyp = Math.hypot, dist = (a, b) => hyp(a[0] - b[0], a[1] - b[1]);
const HAND = ['./hand_landmarker.task', 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'];
const POSE = ['./pose_landmarker_lite.task', 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task'];
const SIDES = ['L', 'R'], OTHER = { L: 'R', R: 'L' }, BODY = { L: { w: 15, e: 13, s: 11, p: 17, i: 19 }, R: { w: 16, e: 14, s: 12, p: 18, i: 20 } };
const Z = 224;                                                // 잘라 보는 그림 크기

async function get(urls) {
  let err = null;
  for (const u of urls) { try { const r = await fetch(u); if (!r.ok) throw new Error('HTTP ' + r.status); return new Uint8Array(await r.arrayBuffer()); } catch (e) { err = e; } }
  throw err || new Error('모델 없음');
}
// ---- 묶음 파일(zip, 압축 없음) 읽고 쓰기: 손 점 모델에 '가운데에 손이 있다'고 답하는 찾기 모델을 붙임
function unzip(b) {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength), out = {};
  let e = b.length - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  let p = dv.getUint32(e + 16, true);
  for (let n = dv.getUint16(e + 10, true); n > 0; n--) {
    const size = dv.getUint32(p + 24, true), nl = dv.getUint16(p + 28, true), name = new TextDecoder().decode(b.subarray(p + 46, p + 46 + nl)), o = dv.getUint32(p + 42, true);
    if (dv.getUint16(p + 10, true) !== 0) throw new Error('압축된 묶음');
    const d = o + 30 + dv.getUint16(o + 26, true) + dv.getUint16(o + 28, true); out[name] = b.subarray(d, d + size);
    p += 46 + nl + dv.getUint16(p + 30, true) + dv.getUint16(p + 32, true);
  }
  return out;
}
function crc32(b) {
  if (!crc32.t) crc32.t = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
  let c = -1; for (let i = 0; i < b.length; i++) c = crc32.t[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0;
}
function zip(files) {
  const parts = [], cen = []; let off = 0;
  const rec = (sig, name, data, crc, o) => {
    const c = sig === 0x02014b50, b = new Uint8Array((c ? 46 : 30) + name.length), v = new DataView(b.buffer), k = c ? 2 : 0;
    v.setUint32(0, sig, true); v.setUint16(4, 20, true); if (c) v.setUint16(6, 20, true);
    v.setUint16(10 + k, 0, true); v.setUint16(12 + k, 0x21, true); v.setUint32(14 + k, crc, true); v.setUint32(18 + k, data.length, true); v.setUint32(22 + k, data.length, true); v.setUint16(26 + k, name.length, true);
    if (c) v.setUint32(42, o, true);
    b.set(name, c ? 46 : 30); return b;
  };
  for (const [n, d] of files) { const name = new TextEncoder().encode(n), crc = crc32(d), h = rec(0x04034b50, name, d, crc, 0); parts.push(h, d); cen.push(rec(0x02014b50, name, d, crc, off)); off += h.length + d.length; }
  const cs = cen.reduce((a, c) => a + c.length, 0), e = new Uint8Array(22), v = new DataView(e.buffer);
  v.setUint32(0, 0x06054b50, true); v.setUint16(8, files.length, true); v.setUint16(10, files.length, true); v.setUint32(12, cs, true); v.setUint32(16, off, true);
  const all = [...parts, ...cen, e], out = new Uint8Array(off + cs + 22); let p = 0; for (const a of all) { out.set(a, p); p += a.length; } return out;
}

const SWAP = [0, 1, 2, 3, 4, 17, 18, 19, 20, 13, 14, 15, 16, 9, 10, 11, 12, 5, 6, 7, 8], TH0 = [[-0.36, 0.82, 0.44], [-0.10, 0.96, 0.26], [0.12, 0.98, 0.15]];
const turn = (A, B) => Math.acos(clamp((A.reduce((a, v, i) => a + v * B[i], 0) - 1) / 2, -1, 1));   // 두 방향 사이 각도

export class HandTracker {
  constructor() {
    this.on = true; this.err = ''; this.loading = null; this.full = null; this.pose = null; this.crop = null; this.ms = 0; this.seen = null; this.seenT = 0; this.pts = null; this.body = null;
    this.prev = { L: null, R: null }; this.back = { L: null, R: null }; this.cv = document.createElement('canvas'); this.cv.width = this.cv.height = Z; this.cx = this.cv.getContext('2d', { willReadFrequently: false });
    this.skip = 0; this.n = 0; this.acc = { L: null, R: null }; this.cand = { L: null, R: null }; this.front = 'R'; this.stat = { full: 0, crop: 0, hold: 0 };
  }
  load(note) {
    if (this.full || this.loading) return this.loading;
    this.loading = (async () => {
      const { HandLandmarker, PoseLandmarker, FilesetResolver } = await import('./mp/vision_bundle.mjs');
      const fs = await FilesetResolver.forVisionTasks(new URL('./mp/wasm', location.href).href.replace(/\/$/, ''));
      const make = async (C, buf, o, warm) => {
        let err = null;
        for (const delegate of ['GPU', 'CPU']) {
          let m = null; try { m = await C.createFromOptions(fs, { baseOptions: { modelAssetBuffer: buf.slice(), delegate }, ...o }); if (warm) m.detect(this.cv); return m; } catch (e) { err = e; try { m && m.close(); } catch (_) {} }
        }
        throw err;
      };
      const hb = await get(HAND);
      this.full = await make(HandLandmarker, hb, { runningMode: 'VIDEO', numHands: 2, minHandDetectionConfidence: 0.45, minHandPresenceConfidence: 0.45, minTrackingConfidence: 0.45 });
      // 여기부터는 없어도 돌아감 (있으면 왼손·오른손 구분과 겹친 손이 좋아짐)
      try { this.pose = await make(PoseLandmarker, await get(POSE), { runningMode: 'VIDEO', numPoses: 1, minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5 }); } catch (e) { this.err2 = '몸: ' + e.message; }
      try {
        const z = unzip(hb), det = await get(['./roi_detector.tflite']);
        this.crop = await make(HandLandmarker, zip([['hand_detector.tflite', det], ['hand_landmarks_detector.tflite', z['hand_landmarks_detector.tflite']]]), { runningMode: 'IMAGE', numHands: 1, minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5 }, true);
      } catch (e) { this.err2 = (this.err2 || '') + ' 겹친 손: ' + e.message; }
    })().catch((e) => { this.err = e.message; note('손 인식 불러오기 실패: ' + e.message, 5000); }).finally(() => { this.loading = null; });
    return this.loading;
  }
  clear() { this.seen = null; this.pts = null; this.body = null; this.prev = { L: null, R: null }; this.back = { L: null, R: null }; this.acc = { L: null, R: null }; this.cand = { L: null, R: null }; }

  // el: 카메라 그림, face: 얼굴 자리 (거울 화면, 너비 기준 비율)
  update(el, W, H, now, face) {
    if (!this.on || !this.full) { if (!this.on) this.clear(); return; }
    if (this.skip-- > 0) return;
    const t0 = performance.now(); this.n++;
    try { this.step(el, W, H, now, face); } catch (e) { this.err2 = e.message; }
    this.ms += (performance.now() - t0 - this.ms) * 0.15;
    this.skip = this.active ? (this.ms > 34 ? 2 : this.ms > 17 ? 1 : 0) : 2;                 // 느린 기기에서는 띄엄띄엄
  }
  read(res, i, map, ip) {
    const c = ((res.handednesses || res.handedness || [])[i] || [])[0], w = res.worldLandmarks[i]; if (!c || !w) return null;
    // 돌려서 잘라 본 손은 입체 점도 같은 각도로 되돌림
    const ww = ip ? w.map((q) => ({ x: ip[0] * q.x - ip[1] * q.y, y: ip[1] * q.x + ip[0] * q.y, z: q.z })) : w;
    return { P: res.landmarks[i].map(map), w: ww, side: c.categoryName === 'Right' ? 'R' : 'L', sc: c.score };
  }
  runCrop(el, roi) {
    const [cx, cy, sz, ux, uy] = roi, k = Z / sz, c = this.cx, cs = -uy, sn = ux;       // (ux, uy)가 위로 가게 돌려서 자름
    c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#6e6e6e'; c.fillRect(0, 0, Z, Z);
    c.setTransform(k * cs, -k * sn, k * sn, k * cs, Z / 2 - k * (cs * cx + sn * cy), Z / 2 - k * (-sn * cx + cs * cy)); c.drawImage(el, 0, 0);
    this.stat.crop++;
    const res = this.crop.detect(this.cv); if (!res.landmarks || !res.landmarks.length) return null;
    return this.read(res, 0, (q) => { const x = (q.x - 0.5) * sz, y = (q.y - 0.5) * sz; return [cx + cs * x - sn * y, cy + sn * x + cs * y]; }, [cs, sn]);
  }
  roiOf(P) {
    const mx = ((P[6][0] + P[14][0]) / 2 + P[10][0]) / 2 - P[0][0], my = ((P[6][1] + P[14][1]) / 2 + P[10][1]) / 2 - P[0][1], l = hyp(mx, my) || 1, ux = mx / l, uy = my / l;
    let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
    for (const i of [0, 1, 2, 3, 5, 6, 9, 10, 13, 14, 17, 18]) { const a = P[i][0] * ux + P[i][1] * uy, b = -P[i][0] * uy + P[i][1] * ux; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
    const a = (a0 + a1) / 2 + 0.1 * (a1 - a0), b = (b0 + b1) / 2; return [ux * a - uy * b, uy * a + ux * b, 2 * Math.max(a1 - a0, b1 - b0), ux, uy];
  }
  step(el, W, H, now, face) {
    // 1) 몸: 어깨·팔꿈치·손목
    if (this.pose && (this.n % (this.ms > 24 ? 3 : 2) === 0 || !this.body)) {
      const r = this.pose.detectForVideo(el, now), L = r.landmarks && r.landmarks[0];
      if (L) {
        const q = (i) => [L[i].x * W, L[i].y * H, L[i].visibility === undefined ? 1 : L[i].visibility, L[i].z * W], b = this.body && now - this.body.t < 400 ? this.body : null, o = { t: now };
        for (const s of SIDES) { const m = BODY[s], v = {}; for (const k in m) { const a = q(m[k]); if (b) for (let j = 0; j < 4; j++) a[j] = b[s][k][j] + (a[j] - b[s][k][j]) * 0.65; v[k] = a; } o[s] = v; }
        o.S = Math.max(dist(o.L.s, o.R.s), face.w * W * 1.3); this.body = o;
      } else if (this.body && now - this.body.t > 600) this.body = null;
    }
    const B = this.body, S = B ? B.S : face.w * W * 2.1, fx = (1 - face.x) * W;
    // 2) 손 두 개 한꺼번에 찾기
    const res = this.full.detectForVideo(el, now), Hs = [];
    (res.landmarks || []).forEach((_, i) => { const h = this.read(res, i, (q) => [q.x * W, q.y * H]); if (h) Hs.push(h); });
    const palm = (P) => Math.max(dist(P[9], P[0]), dist(P[5], P[17]), 1), gap = (a, b) => a.reduce((s, q, i) => s + dist(q, b[i]), 0) / 21;
    const same = (a, b) => gap(a.P, b.P) < 0.35 * palm(a.P);
    if (Hs.length === 2 && same(Hs[0], Hs[1])) Hs.splice(Hs[0].sc > Hs[1].sc ? 1 : 0, 1);
    const wristD = (h, s) => { const w = B[s].w, c = [(h.P[0][0] + h.P[5][0] + h.P[17][0]) / 3, (h.P[0][1] + h.P[5][1] + h.P[17][1]) / 3]; return Math.min(dist(h.P[0], w), dist(c, w)) / S; };
    const cost = (h, s) => {
      let c = h.side !== s ? 0.45 * (2 * h.sc - 1) : 0;
      if (B) c += 1.3 * Math.min(1, wristD(h, s)) * clamp(B[s].w[2] * 1.6, 0.25, 1); else c += 0.25 * clamp(((s === 'R' ? 1 : -1) * (h.P[0][0] - fx)) / (face.w * W) + 0.5, 0, 1);
      const p = this.prev[s]; if (p) c += Math.min(0.6, gap(h.P, p.P) / S) - 0.3;           // 방금 전 그 손과 가까우면 같은 손
      return c;
    };
    const out = { L: null, R: null };
    { let best = null; const n = Hs.length, opt = n === 0 ? [[]] : n === 1 ? [['L'], ['R']] : [['L', 'R'], ['R', 'L']];
      for (const o of opt) { const c = o.reduce((a, s, i) => a + cost(Hs[i], s), 0); if (!best || c < best[0]) best = [c, o]; }
      best[1].forEach((s, i) => { if (!B || wristD(Hs[i], s) < 0.8 || B[s].w[2] < 0.5) { out[s] = Hs[i]; this.stat.full++; } }); }
    // 3) 못 찾은 손: 방금 전 자리 → 몸에서 본 손목 자리를 똑바로 돌려 잘라서 다시 (겹친 손은 여기서 살아남)
    if (this.crop) for (const s of SIDES) {
      if (out[s]) continue;
      const w = B && B[s].w, inside = w && w[2] > 0.55 && w[0] > -0.02 * W && w[0] < 1.02 * W && w[1] < H * 1.0;
      const ok = (h) => { if (!h || (h.side !== s && h.sc > 0.9)) return false; const o = out[OTHER[s]]; if (o && same(h, o)) return false; const l = palm(h.P) / S; return l > 0.08 && l < 0.7 && (!inside || wristD(h, s) < 0.32); };
      let h = null; const p = this.prev[s];
      if (p && now - p.t < 250) { h = this.runCrop(el, this.roiOf(p.P)); if (!ok(h)) h = null; }
      if (!h && inside && (this.n + (s === 'L' ? 0 : 1)) % 2 === 0) {
        const m = B[s], hx = (m.p[0] + m.i[0]) / 2 - w[0], hy = (m.p[1] + m.i[1]) / 2 - w[1], gx = w[0] - m.e[0], gy = w[1] - m.e[1], hl = hyp(hx, hy) || 1, gl = hyp(gx, gy) || 1;
        let ux = hx / hl * 0.75 + gx / gl * 0.25, uy = hy / hl * 0.75 + gy / gl * 0.25; const ul = hyp(ux, uy) || 1; ux /= ul; uy /= ul;
        const k = (this.n >> 1) % 2 ? 1.45 : 1, len = 0.52 * S; h = this.runCrop(el, [w[0] + ux * len * 0.42, w[1] + uy * len * 0.42, len * 2 * k, ux, uy]);
        if (ok(h)) { h = this.runCrop(el, this.roiOf(h.P)); if (!ok(h)) h = null; } else h = null;
      }
      out[s] = h;
    }
    // 4) 결과: 손목 자리 + 손가락 자세. 손가락은 안 보여도 손목이 보이면 자리만이라도 따라감
    const seen = {}, fw = face.w * W; this.pts = []; let n = 0;
    for (const s of SIDES) {
      const h = out[s], sg = s === 'R' ? 1 : -1, b = B && B[s], q = {};
      const ang = b ? Math.atan2((b.p[1] + b.i[1]) / 2 - b.w[1], (b.p[0] + b.i[0]) / 2 - b.w[0]) : 0;
      let w = null;
      if (h) {
        // 왼손·오른손을 반대로 본 장면: 겉모양은 맞고 손가락 순서와 앞뒤만 뒤집힌 것 → 검지↔새끼 바꾸고 깊이 뒤집기, 엄지는 전 모양 유지
        const bad = h.side !== s, zf = bad ? -1 : 1; let ps = poseFrom((bad ? SWAP.map((k) => h.w[k]) : h.w).map((v) => [-v.x * sg, -v.y, -v.z * zf]));
        const A = this.acc[s]; if (bad) ps.th = A ? A.th : TH0;
        // 한 장 사이에 손이 휙 뒤집히는 건 잘못 본 것 → 몇 장 이어질 때만 받아들임
        if (A && now - A.t < 500 && turn(ps.R, A.R) > 1.15) {
          const c = this.cand[s]; this.cand[s] = { R: ps.R, n: c && now - c.t < 200 && turn(c.R, ps.R) < 0.8 ? c.n + (bad ? 0.5 : 1) : 1, t: now };
          A.no = A.no || now; if (this.cand[s].n < 4 && (now - A.no < 420 || bad) && now - A.no < 900) { ps = null; A.t = Math.max(A.t, now - 300); }
        } else this.cand[s] = null;
        if (ps) { this.acc[s] = { R: ps.R, th: ps.th, t: now }; q.pose = ps; } else { q.held = true; q.sure = 1; }
        const l9 = dist(h.P[9], h.P[0]), w9 = hyp(h.w[9].x - h.w[0].x, h.w[9].y - h.w[0].y) || 1e-3; q.size = clamp(1 + 0.35 * (l9 / w9 * 0.145 / fw - 1), 0.92, 1.14);
        w = h.P[0]; (this.last = this.last || {})[s] = { x: w[0], y: w[1], t: now }; this.prev[s] = { P: h.P, t: now }; this.back[s] = b ? { dx: w[0] - b.w[0], dy: w[1] - b.w[1], ang, t: now } : null; this.pts.push(h.P.map((v) => [W - v[0], v[1]])); n++;
      } else {
        if (this.prev[s] && now - this.prev[s].t > 250) this.prev[s] = null;
        const was = this.was && this.was[s] && now - this.was[s] < 1200, v = b && b.w[2] > (was ? 0.35 : 0.6) && b.w[0] > 0 && b.w[0] < W && b.w[1] < H * (was ? 1.0 : 0.96); if (!v) { this.back[s] = null; continue; }   // 한 번 든 손은 쉽게 안 놓침
        // 다른 손을 이 손으로 잘못 본 경우(손이 하나뿐인데 두 손목이 한 자리): 방금까지 그 근처에 있던 손일 때만 인정
        const oh = out[OTHER[s]], ow = oh ? oh.P[0] : null, L0 = this.last && this.last[s];
        if (ow && Math.min(dist(b.w, ow), dist(b.w, B[OTHER[s]].w)) < 0.25 * S && !(L0 && now - L0.t < 4000 && hyp(L0.x - b.w[0], L0.y - b.w[1]) < 0.55 * S)) { this.back[s] = null; continue; }
        const k = this.back[s], f = k ? Math.exp(-(now - k.t) / 900) : 0; w = [b.w[0] + (k ? k.dx * f : 0), b.w[1] + (k ? k.dy * f : 0)];
        q.held = true; q.sure = b.w[2]; if (k) { let d = ang - k.ang; d = Math.atan2(Math.sin(d), Math.cos(d)); q.turn = d * sg; }
        q.dir = [Math.cos(ang) * -sg, -Math.sin(ang)]; this.stat.hold++;
      }
      q.out = (w[0] / W - (1 - face.x)) / face.w * -sg; q.down = (w[1] / W - face.y) / face.w;
      if (b) { const gx = b.w[0] - b.e[0], gy = b.w[1] - b.e[1], gl = hyp(gx, gy) || 1; q.fore = [gx / gl * sg, gy / gl]; q.foreK = clamp(gl / (0.78 * S), 0.45, 1.05); q.foreC = clamp((b.e[2] - 0.25) / 0.45, 0, 1); q.z = b.w[3]; }
      seen[s] = q; (this.was = this.was || {})[s] = now;
    }
    this.active = n > 0 || !!(seen.L || seen.R);
    if (seen.L && seen.R) {                                     // 겹쳤을 때 앞에 있는 손: 안 보이는 쪽이 뒤, 둘 다 보이면 몸에서 본 깊이
      const a = seen.L.held && !seen.R.held ? 1 : seen.R.held && !seen.L.held ? -1 : seen.L.z !== undefined ? clamp((seen.L.z - seen.R.z) / S * 4, -1, 1) : 0;
      this.fz = (this.fz || 0) * 0.85 + a * 0.15; if (this.fz > 0.25) this.front = 'R'; else if (this.fz < -0.25) this.front = 'L';
    }
    if (seen.L || seen.R) { this.seen = seen; this.seenT = now; } else this.seen = null;
  }
}
