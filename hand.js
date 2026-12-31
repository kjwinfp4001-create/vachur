// 손: 손가락 하나하나 따로 굽히는 입체 손 (만화 색칠 + 테두리). 좌표: x=새끼 쪽, y=손끝 쪽, z=손바닥 쪽, 손 길이 약 100
const BONES = [{"p":[0.0,0.0,0.0],"R":[1.0,0.0,0.0,0.0,1.0,0.0,0.0,0.0,1.0],"L":0.0},{"p":[0.0,0.0,0.0],"R":[1.0,0.0,0.0,0.0,1.0,0.0,0.0,0.0,1.0],"L":47.0},{"p":[-9.5,10.0,2.5],"R":[0.67993,-0.5724,0.45832,0.64615,0.76319,-0.00542,-0.34669,0.29983,0.88877],"L":18.3439},{"p":[-20.0,24.0,8.0],"R":[0.75037,-0.41403,0.51529,0.47172,0.88149,0.02135,-0.46306,0.22705,0.85675],"L":14.9746},{"p":[-26.2,37.2,11.4],"R":[0.7801,-0.28259,0.5582,0.31776,0.9475,0.0356,-0.53896,0.14961,0.82894],"L":12.0316},{"p":[-14.2,45.5,0.0],"R":[0.99144,-0.13053,0.0,0.13053,0.99144,0.0,0.0,0.0,1.0],"L":24.0},{"p":[-17.3326,69.2947,0.0],"R":[0.99144,-0.13053,0.0,0.13053,0.99144,0.0,0.0,0.0,1.0],"L":15.5},{"p":[-19.3558,84.6621,0.0],"R":[0.99144,-0.13053,0.0,0.13053,0.99144,0.0,0.0,0.0,1.0],"L":13.6},{"p":[-4.6,47.5,-0.6],"R":[0.99985,-0.01745,0.0,0.01745,0.99985,0.0,0.0,0.0,1.0],"L":26.0},{"p":[-5.0538,73.496,-0.6],"R":[0.99985,-0.01745,0.0,0.01745,0.99985,0.0,0.0,0.0,1.0],"L":17.5},{"p":[-5.3592,90.9934,-0.6],"R":[0.99985,-0.01745,0.0,0.01745,0.99985,0.0,0.0,0.0,1.0],"L":14.6},{"p":[5.0,45.5,-0.3],"R":[0.9954,0.09585,0.0,-0.09585,0.9954,0.0,0.0,0.0,1.0],"L":24.0},{"p":[7.3003,69.3895,-0.3],"R":[0.9954,0.09585,0.0,-0.09585,0.9954,0.0,0.0,0.0,1.0],"L":16.5},{"p":[8.8818,85.8135,-0.3],"R":[0.9954,0.09585,0.0,-0.09585,0.9954,0.0,0.0,0.0,1.0],"L":14.0},{"p":[13.8,40.5,0.4],"R":[0.97237,0.23345,0.0,-0.23345,0.97237,0.0,0.0,0.0,1.0],"L":18.6},{"p":[18.1421,58.5861,0.4],"R":[0.97237,0.23345,0.0,-0.23345,0.97237,0.0,0.0,0.0,1.0],"L":12.4},{"p":[21.0368,70.6435,0.4],"R":[0.97237,0.23345,0.0,-0.23345,0.97237,0.0,0.0,0.0,1.0],"L":11.8}];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const lin = (a, s, b, t) => [a[0] * s + b[0] * t, a[1] * s + b[1] * t, a[2] * s + b[2] * t];
// 3x3 행렬 (줄 먼저)
const mul = (A, B) => { const o = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o.push(A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j]); return o; };
const mv = (A, v) => [A[0] * v[0] + A[1] * v[1] + A[2] * v[2], A[3] * v[0] + A[4] * v[1] + A[5] * v[2], A[6] * v[0] + A[7] * v[1] + A[8] * v[2]];
const tr = (A) => [A[0], A[3], A[6], A[1], A[4], A[7], A[2], A[5], A[8]];
const cols = (x, y, z) => [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
const rotX = (a) => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, -s, 0, s, c]; };
const rotY = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 1, 0, -s, 0, c]; };
const rotZ = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, -s, 0, s, c, 0, 0, 0, 1]; };
// a 방향을 b 방향으로 돌리는 가장 짧은 회전
function swing(a, b) {
  const v = cross(a, b), c = dot(a, b), k = 1 / Math.max(1 + c, 1e-3);
  return [1 - k * (v[1] * v[1] + v[2] * v[2]), k * v[0] * v[1] - v[2], k * v[0] * v[2] + v[1], k * v[0] * v[1] + v[2], 1 - k * (v[0] * v[0] + v[2] * v[2]), k * v[1] * v[2] - v[0],
    k * v[0] * v[2] - v[1], k * v[1] * v[2] + v[0], 1 - k * (v[0] * v[0] + v[1] * v[1])];
}
export const rad = (d) => d * Math.PI / 180;
// 자세: R=손바닥 방향, f=손가락 4개 [벌림, 첫·둘째·셋째 마디 굽힘](라디안), th=엄지 마디 방향 3개(손바닥 기준)
const TH = { open: [[-0.52, 0.76, 0.24], [-0.48, 0.86, 0.1], [-0.36, 0.93, 0.02]], fold: [[-0.30, 0.56, 0.77], [0.16, 0.62, 0.77], [0.95, 0.30, 0.02]], up: [[-0.66, 0.66, 0.30], [-0.62, 0.78, 0.02], [-0.42, 0.90, -0.1]],
  side: [[-0.36, 0.82, 0.44], [-0.10, 0.96, 0.26], [0.12, 0.98, 0.15]], ok: [[-0.40, 0.70, 0.58], [-0.12, 0.80, 0.58], [0.05, 0.90, 0.42]] };
const O = [0.10, 0.10, 0.06], FI = [1.35, 1.65, 0.85];
const fin = (sp, a) => [sp, ...a];
const SP = [0.08, 0.01, -0.07, -0.19];
export const POSES = {
  open: { f: SP.map((s) => fin(s, O)), th: TH.open }, relax: { f: [0.05, 0, -0.05, -0.13].map((s, i) => fin(s, [0.22 + 0.07 * i, 0.34 + 0.05 * i, 0.2])), th: TH.side },
  fist: { f: [0.02, 0, -0.02, -0.05].map((s) => fin(s, FI)), th: TH.fold },
  one: { f: [fin(0.02, O), fin(0, FI), fin(-0.02, FI), fin(-0.05, FI)], th: TH.fold }, two: { f: [fin(0.17, O), fin(-0.13, O), fin(-0.02, FI), fin(-0.05, FI)], th: TH.fold },
  three: { f: [fin(0.13, O), fin(0, O), fin(-0.13, O), fin(-0.05, FI)], th: TH.fold }, four: { f: SP.map((s) => fin(s, O)), th: TH.fold },
  up: { f: [0.02, 0, -0.02, -0.05].map((s) => fin(s, FI)), th: TH.up }, ok: { f: [fin(0.0, [0.75, 1.05, 0.55]), fin(0, [0.25, 0.25, 0.1]), fin(-0.08, [0.14, 0.15, 0.08]), fin(-0.2, [0.08, 0.1, 0.06])], th: TH.ok },
};
export const makePose = (n, R) => ({ R: R || rotX(0), f: POSES[n].f.map((v) => v.slice()), th: POSES[n].th.map(norm) });
// 화면에서 도는 만큼 손 전체를 돌리기
export const spinZ = (R, a) => { const c = Math.cos(a), s = Math.sin(a); return [c * R[0] - s * R[3], c * R[1] - s * R[4], c * R[2] - s * R[5], s * R[0] + c * R[3], s * R[1] + c * R[4], s * R[2] + c * R[5], R[6], R[7], R[8]]; };
// 손끝이 d(손 좌표) 쪽을 보고 손등이 비스듬히 보이는 방향
export const facing = (d) => spinZ(orient(2.2, 0, 0), Math.atan2(d[1], d[0]) - Math.PI / 2);
export const orient = (yaw, pitch, roll) => mul(rotZ(roll), mul(rotX(pitch), rotY(yaw)));

// 손 하트: 한 손(엄지·검지 엇갈리기), 두 손(손끝끼리 맞대기). tip=검지 끝, thumb=엄지 끝 (손목 기준)
export const HEART = {"one":{"R":[-0.801,-0.503,-0.323,-0.325,-0.089,0.942,-0.503,0.86,-0.092],"f":[[-0.256,1.34,1.475,-0.047],[0,1.45,1.6,0.8],[-0.03,1.5,1.55,0.8],[-0.08,1.5,1.5,0.8]],"th":[[-0.269,0.712,0.649],[-0.265,0.713,0.649],[0.005,0.542,0.84]],"tip":[-7.24,35.615,27.78],"thumb":[-16.647,34.628,40.652]},"two":{"R":[0.254,-0.463,-0.849,0.432,0.84,-0.329,0.865,-0.283,0.414],"f":[[0.02,0.005,1.483,0.944],[0,0.138,1.516,1.001],[-0.02,0.205,1.502,0.736],[-0.05,0.343,0.97,1.001]],"th":[[-0.326,0.313,0.892],[-0.332,0.316,0.889],[-0.456,-0.035,0.889]],"tip":[-52.432,36.498,-19.562],"thumb":[-52.284,-8.454,-10.394]}};
// 손 점 21개(x 오른쪽, y 위, z 앞, 새끼가 +x 쪽인 손) → 자세
const FID = [[5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]];
const wrap = (a) => (a < -2.2 ? a + 2 * Math.PI : a);
export function poseFrom(P) {
  const y0 = norm(lin(sub(P[9], P[0]), 0.6, sub(P[13], P[0]), 0.4));
  let x = sub(P[17], P[5]); x = norm(lin(x, 1, y0, -dot(x, y0)));
  const z = cross(x, y0), R = cols(x, y0, z), Ri = tr(R);
  const f = FID.map((id, k) => {
    const d = [0, 1, 2].map((i) => mv(Ri, norm(sub(P[id[i + 1]], P[id[i]]))));
    const f1 = Math.atan2(d[0][2], d[0][1]), flat = Math.hypot(d[0][1], d[0][2]);
    let sp = -Math.atan2(d[0][0], Math.max(flat, 0.2)) * clamp(Math.cos(f1) * 1.6, 0, 1);       // 굽히면 벌림은 거의 안 보임
    const ang = (v) => Math.atan2(v[2], v[1]);
    const f2 = wrap(((ang(d[1]) - ang(d[0]) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI), f3 = wrap(((ang(d[2]) - ang(d[1]) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
    return [clamp(sp, SP[k] - 0.32, SP[k] + 0.32), clamp(f1, -0.35, 1.65), clamp(f2, -0.05, 1.95), clamp(f3, -0.08, 1.3)];
  });
  for (let k = 0; k < 3; k++) { const lo = f[k + 1][0] - 0.005, m = f[k][0] - lo; if (m < 0) { f[k][0] -= m / 2; f[k + 1][0] += m / 2; } }     // 손가락끼리 꼬이지 않게
  const th = [[1, 2], [2, 3], [3, 4]].map(([a, b]) => { const v = mv(Ri, norm(sub(P[b], P[a]))); return norm([v[0], v[1], v[2]]); });
  { // 주먹 위로 엄지를 접으면 손가락 앞으로 나오게
    const w = clamp((f[0][2] + f[1][2] - 1.6) / 1.2, 0, 1) * clamp((th[2][0] + 0.05) / 0.4, 0, 1);
    if (w > 0) for (let i = 0; i < 3; i++) th[i] = norm(lin(th[i], 1 - w, norm(TH.fold[i]), w)); }
  return { R, f, th };
}
// 자세를 부드럽게 따라가기: 크게 움직이면 바로, 작은 떨림은 눌러 줌
const rate = (d, w, dt) => 1 - Math.exp(-dt / (0.035 + 0.13 * Math.exp(-((d / w) ** 2))));
export function easePose(p, q, dt) {
  const kr = rate(Math.hypot(...p.R.map((v, i) => q.R[i] - v)), 0.22, dt);
  const R = p.R.map((v, i) => v + (q.R[i] - v) * kr), y = norm([R[1], R[4], R[7]]); let x = [R[0], R[3], R[6]]; x = norm(lin(x, 1, y, -dot(x, y))); p.R = cols(x, y, cross(x, y));
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const d = q.f[i][j] - p.f[i][j]; p.f[i][j] += d * rate(d, 0.16, dt); }
  for (let i = 0; i < 3; i++) { const k = rate(Math.hypot(...p.th[i].map((v, j) => q.th[i][j] - v)), 0.16, dt); p.th[i] = norm(lin(p.th[i], 1 - k, q.th[i], k)); }
}
export const copyPose = (p) => ({ R: p.R.slice(), f: p.f.map((v) => v.slice()), th: p.th.map((v) => v.slice()) });
// p를 q 쪽으로 k만큼 (0~1)
export function mixPose(p, q, k) {
  if (k <= 0) return; const R = p.R.map((v, i) => v + (q.R[i] - v) * k), y = norm([R[1], R[4], R[7]]); let x = [R[0], R[3], R[6]]; x = norm(lin(x, 1, y, -dot(x, y))); p.R = cols(x, y, cross(x, y));
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) p.f[i][j] += (q.f[i][j] - p.f[i][j]) * k;
  for (let i = 0; i < 3; i++) p.th[i] = norm(lin(p.th[i], 1 - k, q.th[i], k));
}
// 새로 본 자세(q)를 받아들이되 작은 흔들림은 덜 믿음. gap: 지난번부터 지난 시간(초)
const trust = (d, w, gap) => { const s = Math.min(d / w, 1); return 1 - Math.exp(-gap * (9 + 60 * s * s)); };
export function filterPose(p, q, gap) {
  const k = trust(Math.hypot(...p.R.map((v, i) => q.R[i] - v)), 0.34, gap), R = p.R.map((v, i) => v + (q.R[i] - v) * k), y = norm([R[1], R[4], R[7]]); let x = [R[0], R[3], R[6]]; x = norm(lin(x, 1, y, -dot(x, y))); p.R = cols(x, y, cross(x, y));
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const d = q.f[i][j] - p.f[i][j]; p.f[i][j] += d * trust(Math.abs(d), 0.24, gap); }
  for (let i = 0; i < 3; i++) { const m = trust(Math.hypot(...p.th[i].map((v, j) => q.th[i][j] - v)), 0.24, gap); p.th[i] = norm(lin(p.th[i], 1 - m, q.th[i], m)); }
}
// 뼈마다 [방향, 자리]
function solve(p, stub) {
  const out = new Array(17); out[1] = [p.R, [0, 0, 0]];
  { const x = [p.R[0], p.R[3], p.R[6]]; const xx = norm(lin(x, 1, stub, -dot(x, stub))); out[0] = [cols(xx, stub, cross(xx, stub)), [0, 0, 0]]; }
  let o = mv(p.R, BONES[2].p);
  for (let i = 0; i < 3; i++) {
    const b = BONES[2 + i], y = [b.R[1], b.R[4], b.R[7]], M = mul(p.R, mul(swing(y, p.th[i]), b.R));
    out[2 + i] = [M, o]; o = lin(o, 1, [M[1], M[4], M[7]], b.L);
  }
  for (let k = 0; k < 4; k++) {
    let q = mv(p.R, BONES[5 + 3 * k].p), a = 0; const [sp, ...fl] = p.f[k];
    for (let i = 0; i < 3; i++) { a += fl[i]; const M = mul(p.R, mul(rotZ(sp), rotX(a))); out[5 + 3 * k + i] = [M, q]; q = lin(q, 1, [M[1], M[4], M[7]], BONES[5 + 3 * k + i].L); }
  }
  return out;
}

const VS = `
attribute vec3 a_p; attribute vec3 a_n; attribute vec4 a_bi; attribute vec4 a_bw; attribute vec4 a_ex;
uniform vec4 u_b[51]; uniform vec4 u_view; uniform vec4 u_root; uniform float u_line;
varying vec3 v_n; varying vec3 v_r; varying vec4 v_ex; varying float v_rn;
void main(){
  vec4 p=vec4(a_p*131.068,1.0); vec3 q=vec3(0.0), n=vec3(0.0);
  for(int i=0;i<4;i++){ float w; int b;
    if(i==0){w=a_bw.x;b=int(a_bi.x+0.5);} else if(i==1){w=a_bw.y;b=int(a_bi.y+0.5);} else if(i==2){w=a_bw.z;b=int(a_bi.z+0.5);} else {w=a_bw.w;b=int(a_bi.w+0.5);}
    vec4 r0=u_b[b*3], r1=u_b[b*3+1], r2=u_b[b*3+2];
    q+=w*vec3(dot(r0,p),dot(r1,p),dot(r2,p)); n+=w*vec3(dot(r0.xyz,a_n),dot(r1.xyz,a_n),dot(r2.xyz,a_n)); }
  n=normalize(n); float pk=1.0+q.z*0.0016; q.xy*=pk;
  if(u_line>0.0){ q.xy+=n.xy/max(length(n.xy),0.25)*u_line; q.z-=1.1+max(0.0,a_ex.z*21.0-5.0)*0.28+3.0*max(0.0,a_ex.w); }
  vec2 c=vec2(u_root.x+u_root.w*q.x*u_root.z, u_root.y-q.y*u_root.z), s=(c-u_view.xy)/u_view.zw;
  gl_Position=vec4(s.x*2.0-1.0,1.0-s.y*2.0,-q.z/170.0,1.0);
  v_n=vec3(n.x*u_root.w,n.y,n.z); v_r=p.xyz; v_ex=a_ex; v_rn=a_n.z; }`;
const FS = `
precision highp float; varying vec3 v_n; varying vec3 v_r; varying vec4 v_ex; varying float v_rn; uniform float u_line; uniform float u_px;
const vec3 INK=vec3(0.500,0.137,0.184);
float arc(float d,float w){ return 1.0-smoothstep(w*0.55,w,abs(d)); }
void main(){
  if(u_line>0.0){ gl_FragColor=vec4(INK,1.0); return; }
  vec3 n=normalize(v_n); if(n.z<0.0) n=-n; float d=dot(n,normalize(vec3(-0.42,0.62,0.66)));
  // 색: 게임패드 든 손 그림과 같은 살색 → 분홍 그늘, 손끝·손가락 사이·아래쪽일수록 분홍
  vec3 base=vec3(1.0,0.950,0.905), mid=vec3(1.0,0.878,0.822), low=vec3(0.945,0.715,0.680);
  float tip=clamp(v_ex.y,0.0,1.0), ao=clamp(v_ex.w,0.0,1.0);
  float e1=d-0.10*tip-0.55*ao, e2=d-0.16*tip-0.75*ao;
  vec3 c=mix(mid,base,smoothstep(0.24,0.40,e1)); c=mix(low,c,smoothstep(-0.20,0.06,e2));
  c=mix(c,vec3(0.985,0.770,0.735),0.42*tip*tip); c=mix(c,vec3(0.96,0.76,0.72),0.35*smoothstep(0.35,0.9,ao));
  // 손톱
  float q=v_ex.x; if(q>0.0){ vec3 k=mix(vec3(0.985,0.765,0.745),vec3(1.0,0.90,0.88),smoothstep(0.30,0.55,d)); c=mix(vec3(0.83,0.50,0.50),k,smoothstep(0.08,0.17,q)); }
  // 손금
  if(v_rn>0.25){ float y=v_r.y,x=v_r.x;
    float a=arc(length(vec2(x+22.0,y-12.0))-20.0,0.62)*step(-17.0,x)*smoothstep(6.0,13.0,y)*(1.0-smoothstep(28.0,32.0,y));
    float b=arc(y-34.0-0.0159*(15.0-x)*(15.0-x),0.55)*smoothstep(-8.0,-3.0,x)*(1.0-smoothstep(9.0,14.0,x));
    c=mix(c,vec3(0.90,0.62,0.60),0.75*max(a,b)); }
  // 겹친 자리 선: 옆으로 돌아간 면은 굵기에 맞춰 얇은 선으로
  float g=max(length(vec2(dFdx(n.z),dFdy(n.z))),0.004), e=n.z/g;                 // 옆면 끝까지 남은 화면 거리
  c=mix(INK,c,max(smoothstep(u_px*0.35,u_px*0.8,e),max(smoothstep(0.42,0.5,n.z),smoothstep(0.30,0.42,v_ex.z))));   // 손바닥 쪽은 제외
  gl_FragColor=vec4(c,1.0); }`;

let G = null;
export async function loadHand(gl, data) {
  const buf = await data, dv = new DataView(buf), nv = dv.getUint32(0, true), nf = dv.getUint32(4, true);
  const mk = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
  const v3 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
  if (!v3) gl.getExtension('OES_standard_derivatives');
  const vs = v3 ? '#version 300 es\n' + VS.replace(/attribute/g, 'in').replace(/varying/g, 'out') : VS;
  const fs = v3 ? '#version 300 es\nprecision highp float; out vec4 o_c;' + FS.replace(/varying/g, 'in').replace(/gl_FragColor/g, 'o_c') : '#extension GL_OES_standard_derivatives : enable\n' + FS;
  const pr = gl.createProgram(); gl.attachShader(pr, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, mk(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
  const al = (v) => (v + 3) & ~3; let o = 8; const at = [];
  const add = (name, n, type, size, normd) => { const L = nv * n * size; at.push([gl.getAttribLocation(pr, name), n, type, normd, o]); o = al(o + L); };
  add('a_p', 3, gl.SHORT, 2, true); add('a_n', 3, gl.BYTE, 1, true); add('a_bi', 4, gl.UNSIGNED_BYTE, 1, false); add('a_bw', 4, gl.UNSIGNED_BYTE, 1, true); add('a_ex', 4, gl.BYTE, 1, true);
  const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, buf.slice(0, o), gl.STATIC_DRAW);
  const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, buf.slice(o, o + nf * 6), gl.STATIC_DRAW);
  const U = {}; for (const n of ['u_b', 'u_view', 'u_root', 'u_line', 'u_px']) U[n] = gl.getUniformLocation(pr, n);
  const q = { p: gl.createProgram(), b: gl.createBuffer() };
  gl.attachShader(q.p, mk(gl.VERTEX_SHADER, 'attribute vec2 a; varying vec2 v; uniform vec4 r; void main(){ v=a; gl_Position=vec4(r.xy+a*r.zw,0.0,1.0); }'));
  gl.attachShader(q.p, mk(gl.FRAGMENT_SHADER, 'precision mediump float; varying vec2 v; uniform sampler2D t; uniform vec4 s; uniform float l; void main(){ vec4 c=texture2D(t,v,l); if(s.w>1.5&&c.a<0.6) discard; gl_FragColor=s.w>0.5&&s.w<1.5?vec4(mix(vec3(1.0),s.rgb,c.a),1.0):c; }'));
  gl.linkProgram(q.p); q.a = gl.getAttribLocation(q.p, 'a'); for (const n of ['r', 's', 'l']) q[n] = gl.getUniformLocation(q.p, n);
  gl.bindBuffer(gl.ARRAY_BUFFER, q.b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  const fb = {}; for (const s of ['L', 'R']) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); fb[s] = { t, f: gl.createFramebuffer(), d: gl.createRenderbuffer(), size: 0 };
  }
  G = { gl, pr, at, vb, ib, n: nf * 3, U, m: new Float32Array(17 * 12), q, fb };
}
// 손 하나를 따로 크게 그려 두기 (줄여서 붙이면 테두리가 매끈하고, 그림자로도 씀)
// side 'R' = 화면 오른쪽 손. root=손목 자리(화면 좌표), s=배율, stub=팔뚝에서 손목으로 오는 방향(화면, y 아래), px=화면 1칸의 픽셀 수
export function renderHand(side, pose, root, s, stub, line, px) {
  const { gl, pr, at, U, m } = G, fl = side === 'R' ? 1 : -1, T = G.fb[side];
  const sd = norm([stub[0] * fl, -stub[1], 0]), B = solve(pose, sd), half = 86 * s, cx = root[0] + pose.R[1] * fl * 44 * s, cy = root[1] - pose.R[4] * 44 * s, view = [cx - half, cy - half, half * 2, half * 2];
  const size = px * half * 2 * 1.5 > 640 ? 1024 : 512;
  for (let i = 0; i < 17; i++) {
    const [M, o] = B[i], b = BONES[i], A = mul(M, tr(b.R)), t = sub(o, mv(A, b.p));
    for (let r = 0; r < 3; r++) { m[i * 12 + r * 4] = A[r * 3]; m[i * 12 + r * 4 + 1] = A[r * 3 + 1]; m[i * 12 + r * 4 + 2] = A[r * 3 + 2]; m[i * 12 + r * 4 + 3] = t[r]; }
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, T.f);
  if (T.size !== size) {
    T.size = size; gl.bindTexture(gl.TEXTURE_2D, T.t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindRenderbuffer(gl.RENDERBUFFER, T.d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, size, size);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, T.t, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, T.d);
  }
  gl.viewport(0, 0, size, size); gl.disable(gl.STENCIL_TEST); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.useProgram(pr); gl.bindBuffer(gl.ARRAY_BUFFER, G.vb);
  for (const [l, n, t, nd, o] of at) if (l >= 0) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, t, nd, 0, o); }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, G.ib);
  gl.uniform4fv(U.u_b, m); gl.uniform4f(U.u_view, ...view); gl.uniform4f(U.u_root, root[0], root[1], s, fl);
  gl.frontFace(fl > 0 ? gl.CCW : gl.CW);
  gl.uniform1f(U.u_px, line * size / view[2]);
  gl.uniform1f(U.u_line, 0); gl.disable(gl.CULL_FACE); gl.drawElements(gl.TRIANGLES, G.n, gl.UNSIGNED_SHORT, 0);
  gl.uniform1f(U.u_line, line / s); gl.enable(gl.CULL_FACE); gl.cullFace(gl.FRONT); gl.drawElements(gl.TRIANGLES, G.n, gl.UNSIGNED_SHORT, 0);
  gl.disable(gl.CULL_FACE); gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND);
  for (const [l] of at) if (l >= 0) gl.disableVertexAttribArray(l);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
  gl.bindTexture(gl.TEXTURE_2D, T.t); gl.generateMipmap(gl.TEXTURE_2D);
  T.rect = view; T.lod = Math.log2(size / view[2] / px);
}
// 그려 둔 손 붙이기. shadow 를 주면 [옆, 아래, 번짐, r, g, b] 그림자로
export function pasteHand(side, view, back, shadow, mask) {
  const { gl, q } = G, T = G.fb[side], [x, y, w, h] = T.rect, dx = shadow ? shadow[0] : 0, dy = shadow ? shadow[1] : 0;
  gl.useProgram(q.p); gl.bindBuffer(gl.ARRAY_BUFFER, q.b); gl.enableVertexAttribArray(q.a); gl.vertexAttribPointer(q.a, 2, gl.FLOAT, false, 0, 0);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T.t);
  gl.uniform4f(q.r, (x + dx - view[0]) / view[2] * 2 - 1, 1 - (y + dy + h - view[1]) / view[3] * 2, w / view[2] * 2, h / view[3] * 2);
  gl.uniform4f(q.s, shadow ? shadow[3] : 0, shadow ? shadow[4] : 0, shadow ? shadow[5] : 0, shadow ? 1 : mask ? 2 : 0); gl.uniform1f(q.l, shadow ? shadow[2] : -0.6);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.disableVertexAttribArray(q.a); gl.useProgram(back);
}
