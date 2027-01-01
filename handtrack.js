// 두 손 추적: 몸(팔꿈치·손목)을 같이 봐서 왼손·오른손을 정하고, 손이 겹쳐서 안 보이면 손목 자리를 따라 잘라서 다시 찾음
import { poseFrom } from './hand.js?v=0102a';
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

// ---- 손 하트 알아보기. on: 이미 하트 중이면 느슨하게 봐서 깜빡이지 않게
const palmOf = (P) => Math.max(dist(P[9], P[0]), dist(P[5], P[17]), 1);
// 두 손: 검지·중지 끝끼리, 엄지 끝끼리 만나고 가운데가 비고, 손가락이 위로 둥글게 굽음
export function twoHeart(a, b, on) {
  const pal = (palmOf(a) + palmOf(b)) / 2, k = on ? 1.5 : 1, wd = dist(a[0], b[0]) || 1, ex = (b[0][0] - a[0][0]) / wd, ey = (b[0][1] - a[0][1]) / wd;
  let nx = ey, ny = -ex; if (ny > 0) { nx = -nx; ny = -ny; }                          // 손목을 이은 줄의 위쪽
  const mx = (a[0][0] + b[0][0]) / 2, my = (a[0][1] + b[0][1]) / 2, h = (i) => (((a[i][0] + b[i][0]) / 2 - mx) * nx + ((a[i][1] + b[i][1]) / 2 - my) * ny) / pal;
  const dI = Math.min(dist(a[8], b[8]), dist(a[12], b[12])) / pal, dT = dist(a[4], b[4]) / pal, tip = Math.min(h(8), h(12)), bend = Math.max(h(6) - h(8), h(10) - h(12));
  return dI < 0.7 * k && dT < 0.75 * k && wd / pal > (on ? 1.0 : 1.25) && tip - h(4) > (on ? 0.15 : 0.28) && bend > (on ? -0.1 : 0.03);
}
// 한 손: 손 모양 수천 개로 배운 작은 판별기 (손 점 사이 거리와 마디 굽힘 → 하트일 확률)
const NET = {"mu":[0.58,0.436,0.409,0.495,0.576,0.482,0.459,0.665,0.513,0.513,0.325,0.665,1.253,1.224,1.192,1.051,0.959,0.72,0.677,0.502,0.714,0.588,0.789,0.838,0.726,0.494,0.513,0.471,0.497,0.673,0.659,0.612,0.566,0.595,0.562,0.599,0.378,0.876,1.535,1.276,1.401,1.262,1.149,0.871,0.772,0.602,0.934,0.778,1.026,1.15,0.7,0.6,0.857,0.899,0.884,0.622,0.566,0.8,0.615,0.433,0.781,0.423,0.512,0.836,0.517,0.592,0.677],"sd":[0.298,0.258,0.232,0.192,0.335,0.262,0.187,0.341,0.3,0.262,0.258,0.185,0.379,0.181,0.435,0.396,0.305,0.234,0.197,0.173,0.182,0.219,0.28,0.246,0.33,0.299,0.413,0.341,0.284,0.338,0.414,0.325,0.26,0.427,0.35,0.311,0.321,0.382,0.482,0.338,0.545,0.521,0.444,0.441,0.408,0.321,0.403,0.394,0.44,0.417,0.4,0.362,0.14,0.118,0.154,0.278,0.339,0.185,0.25,0.343,0.229,0.357,0.365,0.17,0.291,0.297,0.266],"A":[[-0.122,-0.0,-0.076,-0.041,-0.103,-0.05,0.176,-0.106,-0.081,-0.068,-0.085,-0.005,-0.024,-0.125,0.085,-0.019,-0.036,0.051,0.026,0.274,0.004,-0.128,-0.175,0.062,-0.203,0.123,-0.144,-0.055,-0.172,-0.105,-0.146,-0.086,0.263,-0.078,-0.11,-0.142,0.038,0.042,0.02,-0.232,0.22,0.124,0.182,0.226,0.034,0.084,-0.091,-0.352,-0.358,-0.111,-0.249,0.152,-0.004,0.073,-0.467,0.02,0.062,-0.024,0.072,-0.01,-0.182,0.194,-0.2,-0.08,-0.059,-0.12,0.227],[-0.081,0.085,0.199,0.178,-0.038,0.03,0.141,-0.161,0.151,0.192,0.081,-0.34,0.195,-0.084,0.23,0.236,0.341,-0.149,-0.054,0.006,-0.091,0.163,0.07,0.287,-0.198,0.209,0.069,-0.1,-0.126,-0.329,-0.154,-0.318,-0.266,0.105,-0.096,-0.206,0.084,-0.22,-0.044,-0.023,-0.059,-0.094,-0.449,0.049,0.187,0.159,-0.174,-0.295,-0.226,-0.021,0.137,0.084,-0.013,0.147,-0.009,0.001,0.058,0.096,0.042,0.028,-0.1,-0.018,0.059,-0.198,0.091,0.095,0.033],[0.133,0.059,0.04,0.088,-0.064,-0.006,0.139,-0.105,-0.123,0.107,-0.139,0.163,-0.147,-0.134,-0.155,-0.08,0.062,-0.036,0.071,0.216,0.19,-0.03,-0.137,0.035,-0.203,-0.162,-0.095,-0.061,-0.081,-0.057,0.047,0.114,0.058,0.043,0.08,-0.059,-0.018,-0.065,0.071,0.134,0.084,0.066,0.199,-0.037,-0.118,0.039,-0.25,-0.263,0.019,-0.092,0.062,0.022,-0.114,-0.507,-0.192,-0.073,-0.052,0.069,0.201,-0.243,0.019,-0.108,0.25,-0.081,0.085,0.14,-0.089],[-0.041,-0.037,-0.072,0.05,-0.234,-0.079,0.056,0.078,0.021,-0.123,0.079,0.152,0.003,-0.105,-0.165,-0.116,0.1,0.013,-0.108,0.161,0.12,0.014,-0.039,0.098,-0.198,-0.107,-0.108,0.027,0.036,-0.073,-0.002,0.223,0.292,0.025,0.029,-0.031,0.132,0.095,0.2,0.185,-0.143,-0.066,0.233,-0.48,-0.422,-0.126,-0.121,-0.228,-0.142,-0.169,-0.121,-0.055,0.038,0.245,0.028,0.122,0.026,-0.037,-0.073,-0.064,-0.222,0.317,-0.304,-0.225,-0.106,0.092,0.082],[-0.058,0.045,0.057,0.029,0.045,0.125,0.256,-0.009,-0.003,0.109,0.119,0.204,0.139,-0.147,0.056,0.01,0.126,-0.024,-0.031,0.016,0.012,-0.024,-0.222,-0.168,0.049,0.174,0.298,0.225,0.293,-0.029,0.202,0.203,0.293,0.053,0.039,0.116,0.233,0.184,0.253,-0.058,0.12,0.174,0.171,0.023,0.063,0.072,0.113,-0.053,-0.098,0.074,-0.026,0.251,0.003,-0.019,0.08,0.026,0.091,0.11,0.104,-0.047,0.115,0.072,0.168,-0.095,0.09,-0.051,0.136],[-0.318,-0.167,0.15,0.167,-0.096,-0.108,-0.149,-0.187,-0.09,0.004,-0.035,-0.061,0.232,0.124,0.17,0.085,0.119,-0.118,0.018,0.101,-0.048,0.043,0.204,0.182,-0.16,-0.015,-0.149,-0.073,0.339,0.233,-0.179,-0.416,-0.496,0.042,-0.125,-0.001,-0.02,0.005,0.189,0.42,-0.024,-0.137,-0.168,-0.099,-0.074,0.19,-0.014,0.121,-0.02,-0.103,0.008,-0.103,-0.08,0.056,-0.031,0.005,-0.008,0.077,0.19,0.037,0.319,-0.06,0.069,0.155,0.162,-0.022,0.028],[0.003,0.066,-0.04,0.129,-0.24,-0.161,-0.096,0.045,0.075,-0.094,-0.16,-0.069,-0.36,0.17,-0.074,0.054,0.183,0.086,0.049,0.287,0.082,-0.036,-0.075,-0.112,-0.12,-0.351,-0.127,-0.076,-0.217,0.149,-0.335,-0.147,-0.023,0.079,0.211,0.125,-0.145,-0.288,-0.359,0.076,-0.051,0.072,0.193,-0.163,-0.037,0.164,-0.327,0.14,0.09,-0.203,0.02,-0.289,0.065,-0.05,-0.054,-0.083,-0.08,-0.028,0.015,-0.184,-0.126,0.213,0.058,-0.221,0.254,0.145,-0.134],[-0.015,-0.036,-0.048,-0.03,-0.103,-0.032,0.16,0.116,0.176,-0.015,-0.178,0.241,-0.076,-0.076,-0.135,-0.079,-0.073,0.131,0.094,0.206,0.247,-0.136,-0.172,-0.087,-0.037,-0.237,-0.265,-0.043,-0.245,-0.202,-0.084,0.125,-0.064,-0.013,0.189,-0.101,0.17,-0.0,0.129,0.048,-0.089,-0.116,0.079,-0.387,-0.467,-0.276,-0.15,-0.31,0.189,0.201,0.005,0.245,-0.158,0.047,0.099,0.165,-0.059,0.232,0.07,-0.085,0.176,0.127,0.006,-0.197,0.003,0.103,-0.082],[-0.149,0.0,-0.025,0.072,-0.022,0.079,0.065,-0.038,-0.027,0.001,-0.049,0.032,0.043,-0.094,0.157,-0.043,-0.105,0.203,0.006,0.038,-0.095,0.016,0.132,0.023,-0.043,0.032,0.2,0.148,0.026,-0.191,0.073,0.024,0.199,-0.006,0.065,0.012,-0.203,-0.208,0.117,0.085,0.303,0.246,0.168,-0.002,-0.123,-0.239,-0.16,-0.195,-0.116,-0.154,-0.152,-0.088,-0.113,-0.209,-0.292,0.147,0.412,-0.35,-0.156,0.044,0.166,-0.077,0.057,0.016,-0.095,0.052,0.094],[0.148,0.052,-0.09,-0.212,-0.083,-0.032,0.049,0.117,0.153,0.153,0.052,-0.07,-0.431,-0.527,-0.302,-0.107,-0.105,-0.129,0.096,-0.095,-0.047,-0.15,-0.205,-0.168,0.002,-0.211,-0.232,-0.053,-0.033,0.015,-0.113,0.223,0.377,-0.114,-0.023,-0.084,-0.073,-0.127,-0.08,-0.019,0.014,0.083,0.147,-0.074,-0.002,-0.029,-0.033,-0.109,-0.025,0.125,0.019,0.033,-0.157,-0.027,-0.032,-0.086,-0.025,-0.288,-0.067,-0.24,-0.059,0.036,-0.062,-0.01,-0.075,-0.115,0.18],[0.171,-0.091,-0.078,0.003,0.058,0.03,0.083,0.077,-0.097,-0.014,-0.027,0.277,0.035,-0.006,0.063,-0.014,-0.076,0.208,0.116,-0.067,0.343,0.039,-0.064,0.142,-0.076,-0.041,-0.059,-0.057,0.06,0.07,0.024,0.069,0.073,-0.118,-0.093,-0.043,0.013,0.073,0.137,0.209,0.068,-0.062,-0.041,-0.033,-0.129,-0.164,0.142,0.093,0.155,0.179,-0.113,0.066,0.095,-0.112,-0.081,-0.19,0.133,-0.005,-0.144,0.2,0.103,-0.004,-0.081,0.074,-0.395,0.31,-0.473],[0.121,0.092,-0.07,-0.082,-0.048,0.098,0.033,0.024,0.127,0.097,0.164,-0.264,-0.283,-0.212,-0.157,-0.173,-0.13,0.004,0.072,0.016,0.046,0.025,-0.026,0.218,-0.009,0.023,0.244,0.1,-0.123,0.031,0.118,0.054,-0.086,0.319,0.188,-0.104,0.081,-0.118,-0.267,-0.262,-0.193,-0.423,-0.56,0.093,-0.031,-0.252,-0.009,0.085,-0.072,-0.115,0.212,-0.0,0.235,0.066,-0.107,0.019,0.162,-0.25,-0.132,-0.232,-0.032,-0.099,-0.206,-0.028,-0.187,-0.133,-0.177],[-0.134,-0.074,0.015,-0.011,-0.052,0.084,0.086,0.085,0.139,0.323,0.02,0.149,-0.047,-0.023,-0.064,0.098,-0.024,0.072,0.114,-0.192,0.189,0.212,0.314,0.191,0.05,-0.1,-0.366,-0.217,0.032,0.003,-0.05,0.188,0.283,-0.203,-0.079,0.051,-0.041,-0.023,0.075,0.12,0.071,0.135,0.114,-0.133,-0.156,-0.292,-0.069,-0.036,0.02,-0.027,-0.235,-0.197,0.207,0.025,0.149,-0.032,0.312,-0.121,0.197,-0.083,0.076,0.07,0.116,0.208,0.051,-0.167,0.057],[-0.195,-0.036,0.127,-0.113,0.015,0.133,0.026,-0.001,0.066,0.037,0.213,-0.325,0.121,0.025,0.145,0.077,0.18,0.039,0.052,0.191,-0.119,-0.12,-0.151,-0.027,0.041,0.144,-0.023,-0.005,-0.162,0.15,0.126,0.002,-0.406,0.253,0.075,-0.353,0.229,0.026,-0.081,0.052,-0.065,-0.146,0.001,0.063,0.071,0.227,0.001,0.139,0.305,0.173,0.557,0.314,-0.131,-0.074,-0.07,0.032,-0.086,0.197,0.271,0.152,-0.014,-0.097,-0.109,-0.099,-0.034,0.013,0.018],[0.022,-0.082,-0.24,-0.109,-0.017,-0.028,0.001,-0.023,-0.072,-0.329,-0.126,0.119,0.038,0.062,0.057,-0.036,0.175,-0.046,-0.018,0.064,-0.073,-0.328,-0.267,-0.013,-0.152,-0.141,0.259,0.14,-0.04,0.026,0.091,0.018,-0.018,0.196,0.22,0.014,-0.033,-0.045,-0.04,0.064,0.006,0.054,0.19,-0.135,-0.142,-0.057,-0.227,-0.057,0.081,-0.13,0.105,-0.101,-0.112,0.052,-0.05,0.125,0.09,0.106,0.081,-0.268,0.095,0.137,-0.161,-0.058,0.16,0.023,-0.001],[-0.166,0.141,0.176,-0.078,-0.038,0.03,-0.126,-0.237,-0.054,0.197,-0.037,-0.093,-0.189,-0.09,-0.088,-0.102,0.159,-0.009,0.018,-0.032,0.01,-0.108,-0.141,-0.032,-0.044,0.213,-0.168,0.074,0.183,0.21,0.078,0.031,-0.275,-0.053,0.114,0.038,0.007,0.023,-0.18,-0.16,0.055,-0.052,0.186,0.286,0.146,0.313,-0.052,-0.043,-0.128,-0.128,0.094,0.247,0.004,0.004,-0.087,-0.352,-0.181,-0.014,0.063,0.107,0.243,-0.236,0.187,0.239,0.426,0.212,-0.218],[-0.079,-0.089,0.006,-0.012,0.073,0.084,0.204,-0.128,-0.114,-0.186,0.102,-0.24,0.349,0.155,0.302,0.072,0.163,-0.032,-0.269,-0.072,-0.066,-0.01,0.07,0.314,-0.052,0.24,0.316,0.068,0.019,0.02,0.042,-0.266,-0.26,0.187,-0.11,-0.003,0.037,0.114,-0.124,-0.27,-0.15,-0.234,-0.295,0.208,0.239,0.333,0.224,0.171,0.026,0.143,0.107,0.119,-0.075,-0.089,-0.261,-0.065,-0.075,0.137,-0.196,0.145,-0.22,0.135,0.058,-0.467,-0.026,0.011,-0.034],[0.026,-0.036,-0.026,0.085,-0.042,0.016,-0.064,0.119,-0.079,-0.018,0.144,0.058,0.124,0.061,-0.041,0.109,-0.05,-0.045,-0.106,-0.15,-0.067,0.098,0.025,-0.132,0.102,0.034,-0.08,0.041,0.165,0.017,-0.043,0.08,0.164,-0.076,-0.053,0.032,0.103,0.069,0.069,0.018,-0.157,-0.068,-0.094,-0.288,-0.192,-0.223,0.052,0.063,0.118,0.078,-0.069,-0.094,-0.232,0.296,0.024,0.145,0.135,-0.07,-0.106,-0.062,0.01,-0.03,0.214,0.072,-0.271,-0.044,0.035],[0.052,0.014,-0.003,-0.04,-0.115,-0.058,0.013,0.103,0.118,0.132,0.018,0.03,-0.125,-0.029,0.018,0.026,-0.071,0.075,0.113,0.211,0.135,-0.036,0.097,0.364,-0.008,-0.045,0.154,0.236,0.337,0.131,-0.025,-0.122,0.062,0.263,0.159,0.061,0.035,0.084,-0.14,-0.057,-0.112,-0.212,-0.461,0.185,0.171,0.023,-0.094,0.028,-0.195,-0.3,0.183,-0.059,0.157,-0.076,0.145,-0.126,0.118,0.109,0.079,-0.256,0.23,-0.006,0.028,-0.025,-0.202,0.067,-0.109],[-0.069,0.035,-0.065,-0.11,0.167,0.201,0.028,0.05,0.065,-0.037,0.01,-0.126,0.107,-0.091,0.057,0.002,-0.088,-0.001,0.124,-0.027,-0.128,-0.065,0.085,0.12,-0.03,-0.033,-0.036,0.033,0.043,-0.003,0.203,0.287,0.202,-0.038,-0.118,-0.158,-0.268,0.15,0.223,0.11,0.264,0.151,0.036,0.33,0.212,0.051,0.05,-0.094,-0.261,-0.173,-0.196,-0.289,0.247,0.122,0.113,-0.179,0.01,0.145,0.137,0.207,0.061,-0.022,0.18,0.224,0.006,-0.077,0.223],[-0.041,-0.149,-0.059,0.022,-0.066,-0.026,-0.094,-0.009,-0.096,0.075,0.02,0.093,-0.08,-0.103,-0.206,-0.091,-0.087,-0.084,0.068,0.134,0.171,0.057,0.046,0.194,-0.06,-0.12,-0.118,-0.047,0.09,0.186,0.137,0.076,-0.206,0.102,-0.061,-0.301,0.042,0.352,-0.169,-0.12,-0.309,-0.398,-0.325,0.128,0.051,0.086,0.046,-0.062,-0.075,-0.158,0.25,-0.105,-0.001,-0.11,-0.05,-0.087,0.176,-0.123,0.111,-0.262,-0.145,-0.067,0.087,0.033,-0.283,0.013,0.023],[0.049,0.072,0.083,0.086,0.046,-0.002,-0.099,-0.056,0.004,0.042,-0.125,-0.096,0.108,0.128,0.184,0.141,0.03,-0.019,0.002,0.226,-0.091,0.064,0.161,0.123,-0.054,-0.061,-0.053,-0.028,0.163,0.064,0.025,-0.038,-0.029,-0.089,-0.089,0.014,-0.258,0.15,0.103,0.052,0.182,0.155,0.044,0.24,0.247,0.266,0.098,-0.071,-0.178,-0.034,-0.134,-0.166,0.064,0.088,0.048,0.057,-0.033,-0.06,0.144,0.188,0.131,0.206,0.125,0.064,-0.057,0.155,0.195],[0.135,0.038,-0.154,-0.087,0.148,-0.002,-0.146,0.044,0.056,-0.244,-0.024,0.058,0.132,0.226,0.103,0.01,-0.003,0.127,-0.016,0.046,0.016,-0.159,0.035,0.153,0.046,0.055,0.19,0.064,-0.239,-0.1,0.073,-0.015,-0.095,0.05,0.006,-0.189,-0.079,-0.096,0.191,0.33,0.156,0.135,0.004,-0.074,-0.064,-0.095,-0.117,-0.033,-0.157,-0.197,0.01,-0.054,0.404,-0.118,0.308,-0.139,0.108,0.01,-0.073,0.124,0.282,-0.062,-0.008,0.074,0.049,0.048,-0.016],[0.083,0.013,-0.083,-0.063,0.125,0.044,-0.197,0.114,0.114,0.035,-0.162,-0.048,-0.204,-0.032,-0.056,0.006,-0.166,0.163,0.092,-0.147,0.015,0.001,0.038,-0.045,0.097,-0.306,-0.158,-0.076,-0.456,0.061,0.066,0.215,-0.154,0.061,0.214,-0.056,-0.324,-0.146,-0.376,-0.073,0.013,-0.006,0.097,-0.01,-0.169,-0.324,-0.206,0.066,0.273,-0.075,0.253,-0.153,0.077,0.021,-0.135,-0.414,-0.057,0.038,-0.134,-0.085,-0.04,-0.115,-0.072,-0.037,-0.091,-0.192,-0.198]],"a":[0.351,-0.337,-1.04,-0.852,-1.125,0.314,-1.151,-0.972,1.115,-0.022,-0.219,-1.167,-0.475,-0.759,0.508,-1.108,0.86,-1.201,-0.763,-0.079,0.569,0.241,-0.143,1.101],"B":[-1.046,-1.35,0.995,1.215,-1.214,1.148,-1.28,1.202,-1.095,1.037,0.923,-1.309,0.966,1.199,-0.813,1.143,-1.238,0.846,-1.063,0.935,0.967,0.684,-0.873,1.352],"b":-0.909,"pairs":[[4,8],[4,7],[4,6],[4,5],[3,8],[3,7],[3,6],[4,12],[4,11],[4,10],[8,12],[8,5],[8,0],[4,0],[12,0],[16,0],[20,0],[12,9],[16,13],[20,17],[8,9],[4,9],[4,17],[8,17],[4,16],[8,16]]};
const CHAIN = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [0, 9, 10, 11, 12], [0, 13, 14, 15, 16], [0, 17, 18, 19, 20]];
export function oneHeart(P, w) {
  const d3 = (i, j) => hyp(w[i].x - w[j].x, w[i].y - w[j].y, w[i].z - w[j].z), p3 = Math.max(d3(9, 0), d3(5, 17), 1e-3), p2 = palmOf(P), x = [];
  for (const [i, j] of NET.pairs) x.push(d3(i, j) / p3); for (const [i, j] of NET.pairs) x.push(Math.min(3, dist(P[i], P[j]) / p2));
  const v = (i, j) => [w[j].x - w[i].x, w[j].y - w[i].y, w[j].z - w[i].z];
  for (const c of CHAIN) for (let i = 0; i < 3; i++) { const a = v(c[i], c[i + 1]), b = v(c[i + 1], c[i + 2]); x.push((a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / Math.max(hyp(...a) * hyp(...b), 1e-9)); }
  let o = NET.b; for (let k = 0; k < NET.A.length; k++) { let t = NET.a[k]; const r = NET.A[k]; for (let i = 0; i < x.length; i++) t += r[i] * (x[i] - NET.mu[i]) / NET.sd[i]; o += NET.B[k] * Math.tanh(t); }
  return 1 / (1 + Math.exp(-o));
}

// 얼굴 자리 (거울 화면, 너비 기준 비율): 손 자리를 얼굴 크기로 재는 데 씀. at(i) = 얼굴 점 i
export function faceBox(b, at, W, now) {
  const l = at(234), r = at(454), u = at(10), d = at(152), fw = Math.max(dist(l, r), dist(u, d) * 0.72) / W, k = now - b.t > 1500 ? 1 : 0.35;
  b.x += ((l[0] + r[0]) / 2 / W - b.x) * k; b.y += ((u[1] + d[1]) / 2 / W - b.y) * k; b.w += (fw - b.w) * k * 0.6; b.t = now;
}
export class HandTracker {
  constructor() {
    this.on = true; this.err = ''; this.loading = null; this.full = null; this.pose = null; this.crop = null; this.ms = 0; this.seen = null; this.seenT = 0; this.pts = null; this.body = null;
    this.prev = { L: null, R: null }; this.back = { L: null, R: null }; this.cv = typeof document === 'undefined' ? new OffscreenCanvas(Z, Z) : document.createElement('canvas'); this.cv.width = this.cv.height = Z; this.cx = this.cv.getContext('2d', { willReadFrequently: false });
    this.skip = 0; this.n = 0; this.acc = { L: null, R: null }; this.cand = { L: null, R: null }; this.front = 'R'; this.stat = { full: 0, crop: 0, hold: 0 };
  }
  // 파일만 먼저 한꺼번에 받아 두기
  fetch() { if (!this.files) { this.files = [get(HAND), get(POSE), get(['./roi_detector.tflite'])]; for (const p of this.files) p.catch(() => {}); } return this.files; }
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
      const [fh, fp, fr] = this.fetch(), hb = await fh;
      this.full = await make(HandLandmarker, hb, { runningMode: 'VIDEO', numHands: 2, minHandDetectionConfidence: 0.45, minHandPresenceConfidence: 0.45, minTrackingConfidence: 0.45 });
      // 여기부터는 없어도 돌아감 (있으면 왼손·오른손 구분과 겹친 손이 좋아짐)
      try { this.pose = await make(PoseLandmarker, await fp, { runningMode: 'VIDEO', numPoses: 1, minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5 }); } catch (e) { this.err2 = '몸: ' + e.message; }
      try {
        const z = unzip(hb), det = await fr;
        this.crop = await make(HandLandmarker, zip([['hand_detector.tflite', det], ['hand_landmarks_detector.tflite', z['hand_landmarks_detector.tflite']]]), { runningMode: 'IMAGE', numHands: 1, minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5 }, true);
      } catch (e) { this.err2 = (this.err2 || '') + ' 겹친 손: ' + e.message; }
    this.files = null; })().catch((e) => { this.files = null; this.err = e.message; note('손 인식 불러오기 실패: ' + e.message, 5000); }).finally(() => { this.loading = null; });
    return this.loading;
  }
  clear() { this.seen = null; this.pts = null; this.body = null; this.prev = { L: null, R: null }; this.back = { L: null, R: null }; this.acc = { L: null, R: null }; this.cand = { L: null, R: null }; this.two = 0; this.one = null; this.oneOn = null; }

  // el: 카메라 그림, face: 얼굴 자리 (거울 화면, 너비 기준 비율)
  update(el, W, H, now, face) {
    if (!this.on || !this.full) { if (!this.on) this.clear(); return false; }
    if (this.skip-- > 0) return false;
    const t0 = performance.now(); this.n++; this.H = H;
    try { this.step(el, W, H, now, face); } catch (e) { this.err2 = e.message; }
    this.ms += (performance.now() - t0 - this.ms) * 0.15;
    this.skip = this.active ? (this.ms > 40 ? 1 : 0) : 2;                 // 느린 기기에서는 띄엄띄엄
    return true;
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
  // 손 하트: 두 손 → 한가운데 자리와 기울기, 한 손 → 손끝 자리와 기울기
  hearts(out, seen, now, W, face, fw) {
    const dt = clamp((now - (this.gt || now)) / 1000, 0, 0.2), a = out.L, b = out.R, sx = (x) => (1 - x / W - face.x) / face.w, sy = (y) => (y / W - face.y) / face.w; this.gt = now;
    const on = (this.two || 0) > 0.5, hit = a && b ? twoHeart(a.P, b.P, on) : null;
    if (hit) {
      this.two = Math.min(1, (this.two || 0) + dt / 0.13); this.twoT = now;
      const c = [4, 8, 12].map((i) => [(a.P[i][0] + b.P[i][0]) / 2, (a.P[i][1] + b.P[i][1]) / 2]), ty = Math.min(c[1][1], c[2][1]) === c[1][1] ? c[1] : c[2];
      this.hc = { x: (c[0][0] + ty[0]) / 2, y: (c[0][1] + ty[1]) / 2, tilt: Math.atan2(b.P[0][1] - a.P[0][1], a.P[0][0] - b.P[0][0]), L: a.P[0].slice(), R: b.P[0].slice() };
    } else if (hit === false || now - (this.twoT || 0) > 900) this.two = Math.max(0, (this.two || 0) - dt / 0.22);
    else if (this.hc) for (const s of SIDES) if (out[s]) { this.hc.x += (out[s].P[0][0] - this.hc[s][0]); this.hc.y += (out[s].P[0][1] - this.hc[s][1]); this.hc[s] = out[s].P[0].slice(); break; }      // 한 손이 잠깐 가려져도 하트는 유지
    if (this.two > 0.5 && this.hc) {
      seen.two = { x: sx(this.hc.x), y: sy(this.hc.y), tilt: clamp(this.hc.tilt, -0.6, 0.6) };
      for (const s of SIDES) if (!seen[s]) { seen[s] = { held: true, sure: 1, out: 0, down: 0 }; (this.was = this.was || {})[s] = now; }
    }
    this.one = this.one || { L: 0, R: 0 }; this.oneOn = this.oneOn || { L: false, R: false };
    for (const s of SIDES) {
      const h = out[s]; if (!h) { if (!seen[s] || now - (this.oneT || 0) > 700) { this.one[s] = 0; this.oneOn[s] = false; } if (!this.oneOn[s]) continue; }
      if (h) { const P = h.P, inside = [0, 4, 8, 12].every((i) => P[i][0] > 0 && P[i][0] < W && P[i][1] > 0 && P[i][1] < this.H * 0.98), up = P[0][1] - (P[4][1] + P[8][1]) / 2 > -0.1 * palmOf(P);     // 화면에 잘린 손, 아래로 늘어진 손은 빼고
        this.one[s] += ((inside && up ? oneHeart(P, h.w) : 0) - this.one[s]) * (1 - Math.exp(-dt / 0.11)); this.oneOn[s] = !seen.two && this.one[s] > (this.oneOn[s] ? 0.4 : 0.74); this.oneT = now; }
      if (!this.oneOn[s] || !seen[s] || !h) continue;
      const sg = s === 'R' ? 1 : -1, mx = (h.P[4][0] + h.P[8][0]) / 2, my = (h.P[4][1] + h.P[8][1]) / 2, vx = -(mx - h.P[0][0]) * sg, vy = -(my - h.P[0][1]);
      seen[s].heart = { out: sx(mx) * sg, down: sy(my), roll: hyp(vx, vy) > 0.35 * palmOf(h.P) ? clamp(Math.atan2(vy, vx) - Math.PI / 2 - 0.33, -0.6, 0.6) : 0 };
    }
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
    this.hearts(out, seen, now, W, face, fw);
    this.active = n > 0 || !!(seen.L || seen.R);
    if (seen.L && seen.R) {                                     // 겹쳤을 때 앞에 있는 손: 안 보이는 쪽이 뒤, 둘 다 보이면 몸에서 본 깊이
      const a = seen.L.held && !seen.R.held ? 1 : seen.R.held && !seen.L.held ? -1 : seen.L.z !== undefined ? clamp((seen.L.z - seen.R.z) / S * 4, -1, 1) : 0;
      this.fz = (this.fz || 0) * 0.85 + a * 0.15; if (this.fz > 0.25) this.front = 'R'; else if (this.fz < -0.25) this.front = 'L';
    }
    if (seen.L || seen.R) { this.seen = seen; this.seenT = now; } else this.seen = null;
  }
}
