// 52Hz 버츄얼 시험판 (웹) — exe 와 같은 리깅을 WebGL 로 그림
import { HEART, loadHand, renderHand, pasteHand, makePose, orient, spinZ, facing, mixPose, filterPose, copyPose } from './hand.js?v=0102i';
import { faceBox, HandTracker } from './handtrack.js?v=0102i';
import { packFace, makePuff, puffScore, genProf, genScore, lipAmt } from './puff.js?v=0102i';
let CX0 = 100, CY0 = 40;
const CW = 824, CH = 984;                                     // 화면 비율
let VW = CW, VH = CH;                                         // 지금 보이는 넓이 (게임패드를 들면 팔이 보이게 뒤로 물러남)
const VIEW_BUST = [100, 40, 824], VIEW_PAD = [-48, 48, 1120], VIEW_FULL = [-301, 62, 1626], VIEW_FEET = [-772, 62, 2568], VIEW_HAND = [-148, 26, 1320];
let fullBody = true, fullK = 1, feet = true, feetK = 1;         // 전신 보기: 신발까지 → 무릎 위까지 → 상반신
// 새 모델 원본 그림(1728폭) 좌표 → 화면 좌표
const mx_ = (X) => 0.9 * X - 265.6, my_ = (Y) => 0.9 * Y - 48.7;
// 팔: 팔꿈치, 내린 손목, 패드 든 손목 (원본 좌표, 오른쪽은 좌우 뒤집기)
const ARM = { elbow: [478, 1482], wrist: [300, 1850], hold: [668, 1372] };
const PAD = { art: 0.95, y: 1383 };                           // 패드 그림 배율, 손목(그림 아랫변) 높이
let showPad = false;
const FX0 = 296, FY0 = 430, FW = 432, FH = 320;
const NECK_BASE = [512, 790], NECK_TOP = [512, 722], NECK_LEN = 85;    // 목 아래·위 관절
const AV = '?v=0102i';                    // 그림 판 번호 (바꾸면 새로 받음)
const SHOW_BACKHAIR = true;              // 뒷머리·밑머리 레이어 (몸·목 뒤에 그림)
// 몸통: 고개를 따라 조금 늦게 돌고 기울고, 팔은 어깨에 매달려 흔들림
const B3 = { yaw: 0.36, z: 92, hipY: 1400, dist: 2600 };      // 몸을 최대로 돌릴 때 각도, 가슴 두께, 허리 관절 높이
const ARM2 = { sh: [545, 1100], elbow: [478, 1482], wrist: [289, 1864], restS: 0.05, restE: 0.2, restW: 0.04 };   // 원본 좌표, 편하게 내린 각도(안쪽으로)
// 손 들기: 팔뚝+손목 길이, 소매 끝에서 손목까지, 손 크기, 내 얼굴 기준 손 자리 → 그림 자리 (원본 좌표)
const SLEEVE = [46, 88, 104, 94, 46];     // 옆으로 든 위팔 소매의 반 굵기: 어깨(위쪽), 가운데, 팔꿈치, 어깨(겨드랑이 쪽), 어깨 안쪽으로 겹치는 길이
const LIFT = { up: 0.90, side: 0.30, fore: 0.98, low: 215 };   // 든 팔: 윗팔 길이 비율(옆으로 들수록 side만큼 더 짧게), 아랫팔 길이 비율, 팔꿈치가 어깨보다 최소 이만큼 아래
const HAND = { reach: 474, cuff: 64, size: 2.42, cx: 864, cy: 645, kx: 232, ky: 285 };
// 머리카락 가닥 [끝, 뿌리, 굵기, 무리]
const dd = (list) => list.map(([a, b, w, g]) => [[mx_(a[0] * 1.0416), my_(a[1] * 1.0416)], [mx_(b[0] * 1.0416), my_(b[1] * 1.0416)], w, g]);
// 돌린 그림: 이 각도에서 그대로, SWITCH 각도에서 정면 그림과 겹쳐지도록 휘어짐
const TKEY = 0.52, SWITCH_ON = 0.25, SWITCH_OFF = 0.19, SWITCH = 0.22;
const tdx = (x, xa) => 0.9375 * (829 + (x - xa) * 0.682) - 265.6, tdy = (y) => 0.9375 * (247 + (y - 296) * 0.682) - 48.7;
const fdx = (x) => 0.9375 * x - 265.6, fdy = (y) => 0.9375 * y - 48.7;
const TXA = { L: 825, R: 831 };
const tt = (sd, list) => list.map(([a, b, w, g]) => [[tdx(a[0], TXA[sd]), tdy(a[1])], [tdx(b[0], TXA[sd]), tdy(b[1])], w, g]);
const STRANDS = {
  crown: dd([[[585, 265], [700, 290], 18, 'flick'], [[1170, 435], [1050, 390], 18, 'flick'], [[925, 170], [862, 285], 16, 'ahoge'],
    [[525, 565], [610, 390], 24, 'side'], [[555, 610], [620, 420], 24, 'side'], [[524, 662], [610, 500], 26, 'side'],
    [[1133, 590], [1070, 400], 24, 'side'], [[1137, 640], [1070, 480], 26, 'side']]),
  bangC: dd([[[778, 610], [775, 380], 26, 'bang'], [[830, 655], [810, 380], 26, 'bang'], [[884, 662], [850, 380], 28, 'bang'], [[905, 610], [905, 400], 24, 'bang']]),
  bangL: dd([[[692, 725], [625, 430], 32, 'bang2'], [[665, 605], [705, 400], 28, 'bang2']]),
  bangR: dd([[[972, 727], [1040, 430], 32, 'bang2'], [[1008, 612], [955, 400], 28, 'bang2']]),
  sideL: dd([[[545, 850], [590, 600], 28, 'side'], [[610, 890], [610, 610], 28, 'side'], [[712, 888], [640, 620], 28, 'side']]),
  sideR: dd([[[958, 912], [1020, 620], 28, 'side'], [[1010, 895], [1045, 610], 28, 'side']]),
  turnL: tt('L', [[[767, 893], [700, 480], 40, 'bang'], [[637, 848], [610, 500], 36, 'bang'], [[513, 832], [560, 520], 36, 'bang2'], [[553, 995], [470, 560], 40, 'bang2'],
    [[898, 996], [1000, 560], 44, 'bang2'], [[950, 828], [880, 520], 36, 'bang2'], [[607, 1251], [500, 880], 42, 'side'], [[478, 1207], [450, 880], 40, 'side'],
    [[912, 1270], [1010, 850], 46, 'side'], [[1050, 1250], [1090, 850], 42, 'side'], [[1230, 1202], [1220, 850], 44, 'side'], [[1300, 1050], [1230, 850], 34, 'side'],
    [[1297, 868], [1210, 640], 34, 'side'], [[1278, 800], [1220, 560], 32, 'side'], [[387, 856], [460, 640], 32, 'side'], [[403, 783], [470, 520], 32, 'side'], [[450, 340], [570, 390], 24, 'flick'], [[1345, 555], [1200, 480], 26, 'flick']]),
  turnR: tt('R', [[[1022, 890], [930, 480], 40, 'bang'], [[882, 823], [850, 500], 36, 'bang'], [[708, 830], [770, 520], 36, 'bang2'], [[760, 997], [640, 560], 44, 'bang2'],
    [[1102, 996], [1180, 560], 40, 'bang2'], [[1145, 830], [1100, 520], 36, 'bang2'], [[742, 1270], [650, 850], 46, 'side'], [[600, 1250], [570, 850], 42, 'side'],
    [[440, 1237], [440, 850], 44, 'side'], [[357, 1060], [430, 850], 34, 'side'], [[363, 868], [450, 640], 34, 'side'], [[383, 798], [440, 560], 32, 'side'],
    [[1048, 1252], [1150, 880], 42, 'side'], [[1177, 1207], [1200, 880], 40, 'side'], [[1270, 856], [1200, 640], 32, 'side'], [[1255, 785], [1190, 520], 32, 'side'], [[1205, 340], [1090, 390], 24, 'flick'], [[315, 555], [460, 480], 26, 'flick']]),
  fox: [
    [[186, 671], [238, 744], 24, 'ear'], [[345, 619], [338, 734], 24, 'ear'],
    [[156, 794], [250, 830], 36, 'tail'], [[169, 858], [256, 840], 36, 'tail'], [[189, 890], [266, 848], 34, 'tail'],
  ],
  backhair: dd([[[545, 850], [590, 600], 30, 'back'], [[630, 890], [620, 620], 28, 'back'], [[745, 890], [700, 640], 26, 'back'],
    [[925, 890], [965, 640], 26, 'back'], [[1010, 890], [1020, 620], 28, 'back'], [[1075, 885], [1055, 600], 28, 'backout'], [[1128, 860], [1095, 590], 30, 'backout']]),
};
// 무리별 [스프링 세기, 감쇠, 따라가는 정도, 최대 이동, 혼자 살랑 크기, 살랑 빠르기]
const STRAND_MIX = 110;                  // 이 거리 안의 가닥끼리 움직임 섞기 (따로 놀면 접혀 보임)
const STRAND_WIDE = 2.8;                 // 가닥 영향 넓이(제곱 배율)
const STRAND_OWN = 0.6;                  // 가닥 자기 움직임 비율 (나머지는 이웃 가닥 따라감)
const STRAND_GROUP = { side: [52, 5.2, 1.15, 20, 1.5, 1.05], bang: [60, 6, 0.8, 11, 1.0, 1.15], bang2: [55, 5.6, 0.95, 14, 1.2, 1.08],
  flick: [60, 3.5, 0.5, 7, 0.5, 1.4], ahoge: [55, 2.2, 1.5, 20, 1.8, 1.9], back: [48, 5, 0.8, 12, 0.8, 0.85], backout: [50, 5, 1.05, 18, 1.4, 0.95],
  ear: [45, 3.8, 1.8, 13, 1.1, 1.15], tail: [36, 3.4, 1.3, 12, 1.6, 1] };
// 2.5D 머리: 점마다 앞뒤 깊이(z)를 주고 진짜로 돌린 다음 원근을 넣음
const H3 = { cx: 512, cy: 455, yaw: 0.52, pitch: 0.20, dist: 1500 };   // 회전 중심, 최대로 돌릴 때 각도(라디안), 카메라 거리
const arc = (d, r) => { const u = d / r; return Math.sqrt(Math.max(0, 1 - u * u)); };
function depthOf(name, qx, qy) {
  const dx = qx - H3.cx, dy = qy - H3.cy;
  if (name === 'backhair') {                                  // 뒷머리는 앞머리 껍질과 똑같이 돌아서 밖으로 안 삐져나옴, 목 뒤만 제자리 가까이
    const low = sstep(60, 200, dy) * (1 - sstep(90, 215, Math.abs(dx)));
    return depthOf('hair', qx, qy) * (1 - 0.85 * low);
  }
  if (name === 'hair') {                                      // 앞·옆·바깥머리가 한 겹의 둥근 껍질
    const v = dy < 0 ? Math.max(0.3, arc(dy, 365)) : 1 - 0.3 * sstep(120, 350, dy);
    return 168 * arc(dx, 318) * v;
  }
  const v = dy < 0 ? Math.max(0.3, arc(dy, 380)) : 1 - 0.16 * sstep(120, 285, dy);
  const face = 150 * arc(dx, 238) * v;                        // 얼굴: 머리보다 납작한 앞면
  if (name === 'head') return face;
  return face + 24 * Math.exp(-((dx / 20) ** 2) - (((qy - 618) / 26) ** 2)) + 7 * Math.exp(-((dx / 40) ** 2) - (((qy - 672) / 26) ** 2));   // 코, 입
}
// 같은 자리 짝: [정면 그림 점, 왼쪽 돌린 그림 점, 오른쪽 돌린 그림 점]
const PAIR_HAIR = [
  [[865, 295], [803, 368], null], [[737, 497], [577, 680], [826, 660]], [[928, 505], [835, 655], [1080, 675]], [[883, 660], [767, 893], [1022, 890]],
  [[898, 560], [780, 750], [1040, 745]], [[787, 628], [637, 848], [882, 823]], [[826, 650], [690, 882], [950, 880]], [[902, 602], [787, 812], [1037, 820]],
  [[660, 615], [513, 832], [708, 830]], [[997, 610], [950, 828], [1145, 830]], [[692, 725], [553, 995], [760, 997]], [[692, 705], [553, 963], [757, 956]],
  [[965, 728], [898, 996], [1102, 996]], [[968, 703], [903, 956], [1103, 963]], [[655, 640], [508, 850], [688, 850]], [[1008, 640], [972, 850], [1150, 850]],
  [[958, 912], [912, 1270], [1048, 1252]], [[701, 908], [607, 1251], [742, 1270]], 
  [[1097, 868], [1230, 1202], [1177, 1207]], [[1137, 640], [1297, 868], [1270, 856]], [[524, 662], [387, 856], [363, 868]], [[1130, 590], [1278, 800], [1255, 785]],
  [[528, 565], [403, 783], [383, 798]], [[1168, 437], [1345, 555], null], [[585, 268], [450, 340], null], 
  [[610, 355], null, [530, 396]], [[578, 385], null, [480, 458]], [[670, 295], null, [667, 317]], [[709, 277], null, [735, 298]], [[749, 260], null, [806, 302]], [[925, 254], null, [1024, 346]], [[965, 272], null, [1072, 375]], [[1007, 296], null, [1114, 418]], [[1040, 326], null, [1150, 459]], [[1070, 362], null, [1184, 502]], [[1098, 397], null, [1212, 536]],
  [[972, 276], [967, 307], null], [[1012, 298], [1028, 333], null], [[1044, 328], [1096, 364], null], [[1071, 362], [1156, 415], null], [[1098, 397], [1198, 482], null], [[614, 351], [506, 463], null], [[581, 385], [474, 502], null],
  [[600, 385], [470, 480], null], [[740, 262], [640, 345], null], [[812, 247], [755, 300], null],
];
const PAIR_HEAD = [
  [[829, 838], [717, 1161], [936, 1161]], [[693, 750], [558, 1033], [693, 1033]], [[965, 750], [978, 1033], [1097, 1033]], [[756, 806], [644, 1116], [800, 1116]],
  [[902, 806], [852, 1116], [1013, 1116]], [[718, 778], [593, 1075], [733, 1075]], [[940, 778], [928, 1075], [1063, 1075]],
];
// 바뀌는 순간 돌린 머리 윤곽을 정면 머리 윤곽에 맞추는 값: 머리 가운데에서 5도마다 [밀어 줄 길이, 돌린 머리 반지름]
const OUTLINE = {L:[[-9,-10,-12,-14,-17,-18,-16,-11,-6,-3,-3,-3,-2,1,2,1,0,0,-1,-5,-9,-11,-9,-7,-6,-4,2,13,24,28,24,17,11,6,2,-4,-12,-12,-5,1,4,4,4,4,3,1,0,-1,-1,-1,-2,-2,-1,0,1,2,2,2,0,-1,-2,-3,-2,-2,-1,-1,0,0,-3,-7,-9,-9],[276,272,273,277,284,296,315,339,362,376,379,376,367,358,349,339,326,316,311,313,321,330,340,353,362,365,360,343,319,300,286,277,271,268,268,273,283,289,288,286,283,280,278,279,286,293,292,286,282,281,281,281,280,278,276,275,275,277,278,279,279,278,276,275,275,279,284,290,295,293,289,283]],R:[[-1,2,3,2,1,0,0,0,0,-1,-2,-4,-6,-8,-7,-5,-2,0,0,0,1,2,4,5,4,1,-4,-15,-25,-30,-28,-25,-22,-20,-18,-15,-8,0,6,8,7,5,2,0,-1,-1,0,1,0,-2,-3,-2,1,2,2,-1,-5,-6,-5,-4,-3,-3,-3,-2,-1,0,1,1,0,-3,-4,-4],[288,279,277,283,293,306,324,345,365,376,375,370,361,349,335,323,314,309,309,315,324,335,343,349,355,362,366,363,351,330,306,287,276,269,265,264,267,271,272,270,266,264,264,263,261,260,262,266,269,270,270,270,271,272,274,279,284,288,291,293,294,294,294,294,294,295,296,296,297,297,296,294]]};
const FLICKS = [['h_flickL', 690, 292, 4, 3], ['h_flickR', 1050, 405, -32, 2]];   // 붙는 자리(정면 그림), 미세 조정
const YAW_MAX = 0.64;                    // 고개를 좌우로 돌리는 한계 (1 = 그림이 다 돌아간 30도)
const HAIR_FRONT = ['h_crown', 'h_sideL', 'h_sideR', 'h_bangL', 'h_bangR', 'h_bangC'];
const HAIR_KEY = { h_crown: 'crown', h_sideL: 'sideL', h_sideR: 'sideR', h_bangL: 'bangL', h_bangR: 'bangR', h_bangC: 'bangC' };
const MODEL_URLS = ['https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task', './face_landmarker.task'];
const SAMPLE_URL = 'https://storage.googleapis.com/mediapipe-assets/business-person.png';
const BGS = [['초록', [0, 1, 0, 1]], ['파랑', [0, 0, 1, 1]], ['흰색', [1, 1, 1, 1]], ['투명', [0, 0, 0, 0]]];

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const sstep = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
const statusEl = $('status');
let statusMsg = '';
function setStatus(m) { statusMsg = m; statusEl.textContent = m; }

// ------------------------------------------------------------ 이미지 불러오기
function loadImg(src, cors) {
  return new Promise((res, rej) => {
    const im = new Image();
    if (cors) im.crossOrigin = 'anonymous';
    im.onload = () => res(im);
    im.onerror = () => rej(new Error('그림 불러오기 실패: ' + src));
    im.src = src;
  });
}

// ------------------------------------------------------------ WebGL
const canvas = $('view');
const glOpts = { premultipliedAlpha: true, alpha: true, antialias: true, stencil: true, preserveDrawingBuffer: true };
let gl = canvas.getContext('webgl2', glOpts);
const GL2 = !!gl;
if (!gl) gl = canvas.getContext('webgl', glOpts) || canvas.getContext('experimental-webgl', glOpts);
if (!gl) setStatus('이 브라우저는 WebGL 을 못 써요 (크롬 최신 버전 권장)');

function shader(type, src) {
  const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}
const prog = gl.createProgram();
gl.attachShader(prog, shader(gl.VERTEX_SHADER, `
attribute vec2 a_pos; attribute vec2 a_uv; varying vec2 v_uv; uniform vec4 u_view;
void main(){ vec2 n=(a_pos-u_view.xy)/u_view.zw; gl_Position=vec4(n.x*2.0-1.0,1.0-n.y*2.0,0.0,1.0); v_uv=a_uv; }`));
gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, `
precision mediump float; varying vec2 v_uv; uniform sampler2D u_tex; uniform float u_alpha; uniform float u_mode; uniform vec3 u_sh; uniform float u_bl; uniform vec4 u_dir; uniform vec2 u_yr;
void main(){ vec4 c=texture2D(u_tex,v_uv);
  if(u_mode>2.5){                                            // 턱 밑면 띠: 턱선에서 안쪽으로 정해진 폭만큼
    float a1=texture2D(u_tex,v_uv+u_dir.xy).a, a2=texture2D(u_tex,v_uv+u_dir.zw).a;
    float k=c.a*(1.0-min(a1,a2))*smoothstep(u_yr.x,u_yr.y,v_uv.y);
    gl_FragColor=vec4(mix(vec3(1.0),u_sh,k),1.0); return; }
  if(u_mode>1.5){ float a=texture2D(u_tex,v_uv,u_bl).a*u_alpha; gl_FragColor=vec4(mix(vec3(1.0),u_sh,a),1.0); return; }
  if(u_mode>1.1){ float m=min(min(texture2D(u_tex,v_uv+vec2(u_dir.x,0.0)).a,texture2D(u_tex,v_uv-vec2(u_dir.x,0.0)).a),min(texture2D(u_tex,v_uv+vec2(0.0,u_dir.y)).a,texture2D(u_tex,v_uv-vec2(0.0,u_dir.y)).a)); if(m<0.6) discard; }
  if(u_mode>0.5&&c.a<0.6) discard;
  gl_FragColor=c*u_alpha; }`));
gl.linkProgram(prog);
gl.useProgram(prog);
const aPos = gl.getAttribLocation(prog, 'a_pos');
const aUV = gl.getAttribLocation(prog, 'a_uv');
const uView = gl.getUniformLocation(prog, 'u_view'), uAlpha = gl.getUniformLocation(prog, 'u_alpha'), uMode = gl.getUniformLocation(prog, 'u_mode'), uSh = gl.getUniformLocation(prog, 'u_sh'), uBl = gl.getUniformLocation(prog, 'u_bl'), uDir = gl.getUniformLocation(prog, 'u_dir'), uYr = gl.getUniformLocation(prog, 'u_yr');
gl.uniform4f(uView, CX0, CY0, CW, CH); gl.uniform1f(uAlpha, 1);
gl.uniform1i(gl.getUniformLocation(prog, 'u_tex'), 0);
gl.enable(gl.BLEND);
gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

function makeTex(src) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  if (GL2) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); }
  else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  return t;
}
function updateTex(t, src) {
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  if (t.w === src.width && t.h === src.height) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, src);
  else { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); t.w = src.width; t.h = src.height; }
  if (GL2) gl.generateMipmap(gl.TEXTURE_2D);
}

class Mesh {
  // rows/cols: 격자 꼭짓점 수. ys/vs 를 따로 주면 그 줄 위치·텍스처 좌표 사용
  // cells: 그림이 있는 칸 표시 (16진수). 빈 칸은 점도 삼각형도 안 만듦
  constructor(x, y, w, h, nx, ny, rowY = null, rowV = null, cells = null) {
    this.nx = nx; this.ny = ny;
    this.q = new Float32Array(nx * ny * 2);
    let uv = new Float32Array(nx * ny * 2);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const k = (j * nx + i) * 2;
      const u = i / (nx - 1), v = rowV ? rowV[j] : j / (ny - 1);
      this.q[k] = x + w * u; this.q[k + 1] = rowY ? rowY[j] : y + h * v;
      uv[k] = u; uv[k + 1] = v;
    }
    const idx = [];
    const NC = (nx - 1) * (ny - 1), full = (n) => !cells || cells.length !== Math.ceil(NC / 4) || (parseInt(cells[n >> 2], 16) >> (3 - (n & 3))) & 1;
    for (let j = 0, n = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++, n++) {
      if (!full(n)) continue;
      const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
    { // 쓰는 점만 남기기
      const map = new Int32Array(nx * ny).fill(-1), used = []; for (const v of idx) if (map[v] < 0) map[v] = 0;
      for (let v = 0; v < map.length; v++) if (map[v] === 0) { map[v] = used.length; used.push(v); }
      const q2 = new Float32Array(used.length * 2), uv2 = new Float32Array(used.length * 2); used.forEach((v, k) => { q2[2 * k] = this.q[2 * v]; q2[2 * k + 1] = this.q[2 * v + 1]; uv2[2 * k] = uv[2 * v]; uv2[2 * k + 1] = uv[2 * v + 1]; });
      for (let k = 0; k < idx.length; k++) idx[k] = map[idx[k]];
      this.q = q2; uv = uv2; this.pos = new Float32Array(q2.length); this.dirty = true;
    }
    this.n = idx.length;
    this.ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    this.ub = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.ub);
    gl.bufferData(gl.ARRAY_BUFFER, uv, gl.STATIC_DRAW);
    this.pb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.pb);
    gl.bufferData(gl.ARRAY_BUFFER, this.pos.byteLength, gl.DYNAMIC_DRAW);
  }
  draw(tex) {
    gl.bindBuffer(gl.ARRAY_BUFFER, this.pb);
    if (this.dirty) { gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.pos); this.dirty = false; }
    gl.enableVertexAttribArray(aPos); gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.ub);
    gl.enableVertexAttribArray(aUV); gl.vertexAttribPointer(aUV, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ib);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.drawElements(gl.TRIANGLES, this.n, gl.UNSIGNED_SHORT, 0);
  }
}

// 2x3 행렬 [a,b,c,d,e,f] : x'=a x+b y+c, y'=d x+e y+f
const mmul = (A, B) => [A[0] * B[0] + A[1] * B[3], A[0] * B[1] + A[1] * B[4], A[0] * B[2] + A[1] * B[5] + A[2],
  A[3] * B[0] + A[4] * B[3], A[3] * B[1] + A[4] * B[4], A[3] * B[2] + A[4] * B[5] + A[5]];
const mrot = (a, px, py) => { const c = Math.cos(a), s = Math.sin(a); return [c, -s, px - c * px + s * py, s, c, py - s * px - c * py]; };
const mtr = (x, y) => [1, 0, x, 0, 1, y];
const mapp = (M, x, y) => [M[0] * x + M[1] * y + M[2], M[3] * x + M[4] * y + M[5]];

// ------------------------------------------------------------ 리그
const R = {};
async function loadRig() {
  const metaP = fetch('assets/meta.json' + AV).then((r) => r.json()), handP = fetch('assets/hand.bin' + AV).then((r) => r.arrayBuffer());
  const names = ['torso', 'jacket', 'armL', 'armR', 'armUL', 'armUR', 'foreL', 'foreR', 'foreHL', 'foreHR', 'armUHL', 'armUHR', 'handL', 'handR', 'head', ...HAIR_FRONT, 'bird', 'bird_blink', 'brows', 'face_static',
    'h_ahoge', 'h_flickL', 'h_flickR', 't_headL', 't_headR', 't_hairL', 't_hairR', 't_backL', 't_backR', 't_earL', 't_earR', 't_earbL', 't_earbR', 'backhair', 'smile_eyes', 'smile_blush', 'lowerlash', 'neck', 'collar', 'mouth0', 'mouth_puff', 'hands', 'mouth1', 'mouth2', 'mouth3', 'mouth4', 'mouth5'];
  for (const s of ['L', 'R']) for (const k of ['white', 'iris', 'lash', 'hl']) names.push(`eye${s}_${k}`);
  const [meta, ...imgs] = await Promise.all([metaP, ...names.map((n) => loadImg(`assets/${n}.webp${AV}`))]);
  R.meta = meta; const CE = meta.cells || {};
  R.img = {}; names.forEach((n, i) => (R.img[n] = imgs[i]));
  const P = meta.parts;
  R.tex = {};
  for (const n of ['torso', 'jacket', 'armL', 'armR', 'armUL', 'armUR', 'foreL', 'foreR', 'handL', 'handR', 'neck', 'collar', 'backhair', 'head', 'h_ahoge', 'h_flickL', 'h_flickR', 't_headL', 't_headR', 't_hairL', 't_hairR', 't_backL', 't_backR', 't_earL', 't_earR', 't_earbL', 't_earbR', ...HAIR_FRONT, 'bird', 'bird_blink']) R.tex[n] = makeTex(R.img[n]);
  { const [x, y, w, h] = P.neck; R.mNeck = new Mesh(x, y, w, h, 10, 24, null, null, CE.neck); }
  { const [x, y, w, h] = P.collar; R.mCollar = new Mesh(x, y, w, h, 24, 4, null, null, CE.collar); }
  for (const [n, a, b] of [['torso', 30, 74], ['jacket', 38, 44], ['armL', 14, 34], ['armR', 14, 34], ['armUL', 10, 18], ['armUR', 10, 18], ['foreL', 10, 10], ['foreR', 10, 10], ['handL', 8, 10], ['handR', 8, 10]]) { const [x, y, w, h] = P[n]; R['m_' + n] = new Mesh(x, y, w, h, a, b, null, null, CE[n]); }
  // 머리카락은 가닥마다 따로 휘게 촘촘한 격자
  for (const [n, g] of [['backhair', 36], ['head', 28], ['h_crown', 46], ['h_sideL', 26], ['h_sideR', 26], ['h_bangL', 34], ['h_bangR', 34], ['h_bangC', 32], ['h_ahoge', 12], ['h_flickL', 12], ['h_flickR', 12], ['t_headL', 26], ['t_headR', 26], ['t_hairL', 52], ['t_hairR', 52], ['t_backL', 20], ['t_backR', 20], ['t_earL', 7], ['t_earR', 7], ['t_earbL', 7], ['t_earbR', 7]]) { const [x, y, w, h] = P[n]; R['m_' + n] = new Mesh(x, y, w, h, g, g, null, null, CE[n]); }
  { const [x, y, w, h] = P.bird; R.mBird = new Mesh(x, y, w, h, 30, 32, null, null, CE.bird); }
  for (const n of ['foreHL', 'foreHR', 'armUHL', 'armUHR']) R.tex[n] = makeTex(R.img[n]);
  // 위팔 소매 그림의 테두리: 어깨→팔꿈치 줄을 따라 [가운데 치우침, 반 굵기]
  R.sleeve = {};
  for (const s of ['L', 'R']) {
    const im = R.img['armUH' + s], c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }), [px, py] = P['armU' + s]; c.width = im.width; c.height = im.height; x.drawImage(im, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data, S = ARM2.sh, E = ARM2.elbow, r0 = Math.hypot(E[0] - S[0], E[1] - S[1]), ax = (E[0] - S[0]) / r0, ay = (E[1] - S[1]) / r0, T = [];
    for (let i = 0; i <= 40; i++) T.push([1e9, -1e9]);
    for (let j = 0; j < c.height; j++) for (let i = 0; i < c.width; i++) if (d[(j * c.width + i) * 4 + 3] > 128) {
      let X = i + (px + 265.6) / 0.9; const Y = j + (py + 48.7) / 0.9; if (s === 'R') X = 1727 - X;
      const u = ((X - S[0]) * ax + (Y - S[1]) * ay) / 388 * 40, p = -(X - S[0]) * ay + (Y - S[1]) * ax, k = Math.round(u); if (k >= 0 && k <= 40) { T[k][0] = Math.min(T[k][0], p); T[k][1] = Math.max(T[k][1], p); }
    }
    for (let i = 39; i >= 0; i--) if (T[i][0] > 1e8 || T[i][1] - T[i][0] < 80) T[i] = T[i + 1];
    R.sleeve[s] = T.map(([a, b]) => [(a + b) / 2, Math.max(30, (b - a) / 2)]);
  }
  await loadHand(gl, handP); gl.useProgram(prog);
  R.tex.hands = makeTex(R.img.hands);
  { const k = PAD.art * 0.9, w = 773 * k, h = 234 * k; R.mHands = new Mesh(512 - (388 / 773) * w, my_(PAD.y) - h, w, h, 14, 6); }
  R.mFace = new Mesh(FX0, FY0, FW, FH, 24, 18);
  for (const sd of ['L', 'R']) { prepDepth(R['m_t_head' + sd], 'head', sd); prepDepth(R['m_t_hair' + sd], 'hair', sd); prepDepth(R['m_t_back' + sd], 'hair', sd); prepDepth(R['m_t_ear' + sd], 'hair', sd); prepDepth(R['m_t_earb' + sd], 'hair', sd); }   // 미리 계산 (처음 돌릴 때 안 끊기게)
  // 얼굴 합성용 캔버스
  R.fc = document.createElement('canvas');
  R.fctx = R.fc.getContext('2d');
  R.mc = document.createElement('canvas');                 // 입 섞기용
  R.mctx = R.mc.getContext('2d');
  R.eyeC = {};
  for (const sd of ['L', 'R']) { const e = meta.eyes[sd]; R.eyeC[sd] = [e.x + e.iris[0], e.y + e.iris[1]]; }
  R.fs = 0;
  R.texFace = null;
  // 눈 정보 (열마다 위·아래 경계, 감을 때 이동량)
  R.eyes = {};
  for (const s of ['L', 'R']) {
    const e = meta.eyes[s];
    const top = e.top.slice(), bot = e.bot.slice();
    for (let x = 0; x < e.w; x++) {
      if (x < e.xl) { top[x] = e.top[e.xl]; bot[x] = e.bot[e.xl]; }
      if (x > e.xr) { top[x] = e.top[e.xr]; bot[x] = e.bot[e.xr]; }
    }
    R.eyes[s] = { ...e, top, bot, ox: e.x - FX0, oy: e.y - FY0 };
  }
  const m = meta.mouth;
  R.mouth = { cx: m.cx - FX0, ty: m.top - FY0 + 1, w: m.w };
}

function drawMouth(ctx, o) {
  const { cx, ty } = R.mouth;
  const w = R.mouth.w * (0.62 + 0.30 * o);
  const h = 3 + 30 * o;
  const n = 40, top = [], bot = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = cx + (t - 0.5) * w;
    const yt = ty + (1 - (2 * t - 1) ** 2) * 2.2 * (1 - 0.4 * o);
    const yb = ty + Math.pow(Math.sin(Math.PI * t), 0.9) * h;
    top.push([x, yt]); bot.push([x, Math.max(yb, yt)]);
  }
  const path = new Path2D();
  path.moveTo(top[0][0], top[0][1]);
  for (const p of top) path.lineTo(p[0], p[1]);
  for (let i = bot.length - 1; i >= 0; i--) path.lineTo(bot[i][0], bot[i][1]);
  path.closePath();
  ctx.save();
  ctx.fillStyle = 'rgb(120,38,58)'; ctx.fill(path);
  ctx.clip(path);
  ctx.fillStyle = 'rgb(236,120,132)';
  ctx.beginPath(); ctx.ellipse(cx, ty + h * 0.98, w * 0.34, Math.max(h * 0.38, 0.5), 0, 0, Math.PI * 2); ctx.fill();
  if (o > 0.35) {
    ctx.globalAlpha = Math.min(1, (o - 0.35) * 4);
    ctx.fillStyle = 'rgb(255,250,250)';
    ctx.beginPath(); ctx.ellipse(cx, ty, w * 0.30, h * 0.16, 0, 0, Math.PI); ctx.fill();
  }
  ctx.restore();
  ctx.save();
  ctx.globalAlpha = 0.9; ctx.strokeStyle = 'rgb(92,30,48)'; ctx.lineWidth = 1.6; ctx.lineJoin = 'round';
  ctx.stroke(path);
  ctx.restore();
}

// 입 그림 6장 비율: [다문, 조금, 크게, 이, 우, 오]
function mouthWeights(mo, rnd, wide) {
  const o = clamp(mo, 0, 1);
  let wc, wh, wo;
  if (o <= 0.5) { const u = o / 0.5; wc = 1 - u; wh = u; wo = 0; }
  else { const u = (o - 0.5) / 0.5; wc = 0; wh = 1 - u; wo = u; }
  const g = sstep(0.05, 0.25, o);
  const rr = clamp(rnd, 0, 1) * g;
  const ii = clamp(wide, 0, 1) * g * (1 - sstep(0.5, 0.8, o)) * (1 - rr);
  const aa = 1 - rr - ii, uo = sstep(0.2, 0.55, o);
  return [wc * aa, wh * aa, wo * aa, ii, rr * (1 - uo), rr * uo];
}


// 입을 그림 대신 코드로 그려서 벌림·너비·오므림·입꼬리(좌우 따로)·윗입술/아랫입술·치우침이 이어지게
let MOUTH_PROC = true;
function drawMouthProc(ctx, p, ox, oy) {
  const joy = p.joy || 0, pout = p.pout || 0, sad = p.sad || 0;       // 표정
  const o = clamp(p.mouth, 0, 1) * (1 - 0.35 * pout), rnd = clamp(p.m_round || 0, 0, 1) * (1 - 0.5 * pout), wd = clamp(p.m_wide || 0, 0, 1) * (1 - pout);
  const sm = Math.max(clamp(p.m_smile || 0, 0, 1) * (1 - Math.max(pout, sad)), joy), fr = Math.max(clamp(p.m_frown || 0, 0, 1) * (1 - joy) * (1 - pout), sad * 0.9), sa = clamp(p.m_sa || 0, -1, 1) * (1 - 0.8 * joy);
  const up = clamp(p.m_up || 0, 0, 1), pr = clamp(p.m_press || 0, 0, 1), mx = clamp(p.m_x || 0, -1, 1) * (1 - 0.7 * joy), po = pout * Math.min(1, o * 3);
  const cx = 512 + 7 * mx - ox, SC = 0.6, yc = 669.5 + 1.5 * joy * (1 - Math.min(1, o * 4)) - 1.5 * pout - joy * (1 - pr) * o * 12 - oy;    // 기쁨: 벌릴수록 윗입술이 들려서 턱 쪽으로 안 처짐
  const hw = SC * Math.max(14, ((30 - 11 * rnd) + 12 * o * (1 - rnd) + 20 * wd * (1 - rnd) + 5 * sm * (1 - rnd) + 11 * joy * (1 - 0.5 * rnd) - 9 * pout + 6 * po - sad) * (1 - 0.1 * pr));
  const H = pr > 0.5 ? 1.2 : SC * o * 56 * (1 + 0.1 * rnd) + 1.6;       // 턱이 벌어진 정도
  const uf = 0.28 + 0.12 * rnd;                                      // 윗입술이 차지하는 비율
  const hu = H * uf + 5 * up * (1 - pr), hl = H * (1 - uf);
  const Ht = hu + hl;
  const sL = clamp(sm - sa * 0.5, 0, 1), sR = clamp(sm + sa * 0.5, 0, 1);
  const liftOf = (s) => (-10 * s * (1 - 0.25 * joy) - 3 * wd * (1 - joy)) * (1 - (0.4 + 0.25 * joy) * o) + (9 + 3 * sad) * fr * (1 - 0.3 * o) + 2 * pout + 3.5 * po;   // 음수 = 입꼬리 올라감
  const Lx = cx - hw, Rx = cx + hw, Ty = yc - hu, By = yc + hl, k = 0.5523;
  const shut = 1 - 0.3 * (1 - sstep(2.4, 8, Ht)), cL = yc + liftOf(sL) * shut, cR = yc + liftOf(sR) * shut;
  // 열린 입 조절점 13개: 보통 / 기쁨(윗선은 완만하게 처진 선, 아래는 둥근 D) / 삐짐(작은 ㅅ자)
  const C = [Lx, cL, Lx, cL + (Ty - cL) * k, cx - hw * k, Ty, cx, Ty, cx + hw * k, Ty, Rx, cR + (Ty - cR) * k, Rx, cR,
    Rx, cR + (By - cR) * k, cx + hw * k, By, cx, By, cx - hw * k, By, Lx, cL + (By - cL) * k, Lx, cL];
  const mixC = (T, w) => { for (let i = 0; i < 26; i++) C[i] += (T[i] - C[i]) * w; };
  if (joy > 0) {
    const J = (cL + cR) / 2 + 3.2 * (1 - 0.3 * o), B = By + 5 * joy * o;
    mixC([Lx, cL, Lx + hw * 0.34, cL + (J - cL) * 0.72, cx - hw * 0.42, J, cx, J, cx + hw * 0.42, J, Rx - hw * 0.34, cR + (J - cR) * 0.72, Rx, cR,
      Rx - hw * 0.07, cR + (B - cR) * 0.6, cx + hw * 0.56, B, cx, B, cx - hw * 0.56, B, Lx + hw * 0.07, cL + (B - cL) * 0.6, Lx, cL], joy);
  }
  if (pout > 0) {
    const B = By - 1.2;
    mixC([Lx, cL, Lx + hw * 0.04, cL + (Ty - cL) * 0.62, cx - hw * 0.66, Ty, cx, Ty, cx + hw * 0.66, Ty, Rx - hw * 0.04, cR + (Ty - cR) * 0.62, Rx, cR,
      Rx, cR + (By - cR) * 1.1, cx + hw * 0.66, B, cx, B, cx - hw * 0.66, B, Lx, cL + (By - cL) * 1.1, Lx, cL], pout);
  }
  const path = (dy = 0) => {
    ctx.beginPath(); ctx.moveTo(C[0], C[1] + dy);
    for (let i = 2; i < 26; i += 6) ctx.bezierCurveTo(C[i], C[i + 1] + dy, C[i + 2], C[i + 3] + dy, C[i + 4], C[i + 5] + dy);
    ctx.closePath();
  };
  const closedA = 1 - sstep(2.4, 4.6, Ht);                          // 거의 닫힘: 선으로
  ctx.save();
  if (closedA > 0) {
    ctx.globalAlpha *= closedA;
    ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(196,62,74,0.9)'; ctx.lineWidth = 1.7 + 1.1 * pr;
    const ex = Math.max(joy, pout), gap = 3.2 * (1 - pr) * (1 - ex), cm = yc + 0.9 + ((cL + cR) / 2 - yc) * 0.12 - 2.4 * pout + 1.6 * joy, bd = 0.46 - 0.08 * joy, sg_ = 0.9 * (1 - ex);
    ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(Lx, cL); ctx.quadraticCurveTo(Lx + (cx - Lx) * bd, cm + (cL - cm) * 0.04 + sg_, cx - gap, cm);
    if (gap > 0.05) ctx.moveTo(cx + gap, cm);
    ctx.quadraticCurveTo(Rx + (cx - Rx) * bd, cm + (cR - cm) * 0.04 + sg_, Rx, cR); ctx.stroke();
    if (pout > 0.02) {                                                // 삐짐: 부푼 볼에 눌려 입 양끝에 생긴 작은 자국
      ctx.globalAlpha *= Math.min(1, pout * 1.5); ctx.lineWidth = 1.5; ctx.beginPath();
      for (const [g, x, y] of [[-1, Lx, cL], [1, Rx, cR]]) { const X = x + g * 0.6, Y = y - 0.3; ctx.moveTo(X + g * 1.1 * pout, Y - 3.1 * pout); ctx.quadraticCurveTo(X - g * 1.3 * pout, Y, X + g * 1.5 * pout, Y + 3.1 * pout); }
      ctx.stroke();
    }
    ctx.restore(); ctx.save(); ctx.globalAlpha *= 1;
  }
  const openA = sstep(2.4, 4.6, Ht);
  if (openA > 0) {
    ctx.globalAlpha *= openA;
    if (Ht > 5) { ctx.save(); ctx.filter = 'blur(2.5px)'; path(3.5); ctx.fillStyle = 'rgba(150,90,95,0.28)'; ctx.fill(); ctx.restore(); path(2.2); ctx.fillStyle = 'rgba(214,150,155,0.9)'; ctx.fill(); }   // 아랫입술 두께
    path();
    const g = ctx.createLinearGradient(0, Ty, 0, By);
    g.addColorStop(0, '#74344a'); g.addColorStop(1, '#a8566a');
    ctx.fillStyle = g; ctx.fill();
    if (Ht > 7) {
      ctx.save(); path(); ctx.clip();
      const th = Math.min(Ht * 0.22, 13) * (1 - 0.55 * rnd);        // 윗니
      const ga = ctx.globalAlpha; ctx.fillStyle = '#f0e8ea';
      if (joy < 1) { ctx.globalAlpha = ga * (1 - joy) * (1 - pout); ctx.beginPath(); ctx.ellipse(cx, Ty - 1, hw * 0.96, th + 1, 0, 0, Math.PI * 2); ctx.fill(); }
      if (joy > 0) {                                                  // 기쁨: 윗입술 선을 따라가는 이
        const b = th * 1.05, e = b * 0.45;
        ctx.globalAlpha = ga * joy * (1 - pout); ctx.beginPath(); ctx.moveTo(C[0], C[1] - 2); ctx.bezierCurveTo(C[2], C[3] - 2, C[4], C[5] - 2, C[6], C[7] - 2); ctx.bezierCurveTo(C[8], C[9] - 2, C[10], C[11] - 2, C[12], C[13] - 2);
        ctx.lineTo(C[12], C[13] + e); ctx.bezierCurveTo(C[10], C[11] + b * 0.95, C[8], C[9] + b, C[6], C[7] + b); ctx.bezierCurveTo(C[4], C[5] + b, C[2], C[3] + b * 0.95, C[0], C[1] + e); ctx.closePath(); ctx.fill();
      }
      ctx.globalAlpha = ga;
      const sw = Math.max(joy, sm);                                  // 웃는 정도
      if (wd > 0.5 && Ht > 11 && sw < 0.95) {                        // 옆으로 크게 벌리면(이) 아랫니도. 웃을 땐 안 보임
        ctx.globalAlpha = ga * (1 - sw); ctx.fillStyle = '#f0e8ea'; ctx.beginPath(); ctx.ellipse(cx, By + 1, hw * 0.86, Math.min(hl * 0.3, 8), 0, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = ga;
      if (Ht > 11) {                                                // 혀: 아는 낮게, 이는 위로 올라옴, 우·오는 작게. 웃을 땐 바닥에 낮게 깔림
        const wt = wd * (1 - sw), up_ = 1 - sstep(11, 20, Ht), mix = (u, v) => u + (v - u) * sw;
        const tc = By - hl * (0.30 + 0.12 * wt - 0.06 * o), th_ = hl * (0.55 + 0.2 * wt - 0.15 * rnd), Bs = By + 5 * joy * o, hs = 0.30 * (Bs - Math.min(Ty, C[7]));
        const tw = hw * mix(0.66 - 0.28 * rnd, 0.50 - 0.16 * rnd), ry = mix(th_, hs * 1.35), cy = mix(tc + th_ * 0.35, Bs + hs * 0.35) + up_ * mix(th_ * 0.9, hs), top = cy - ry;   // 벌어지는 만큼 아래에서 서서히 나타남
        ctx.fillStyle = '#d98a96'; ctx.beginPath(); ctx.ellipse(cx, cy, tw, ry, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = `rgba(160,70,85,${0.5 - 0.25 * sw})`; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(cx, top + ry * mix(0.2, 0.3)); ctx.lineTo(cx, top + ry * mix(0.9, 0.7)); ctx.stroke();
      }
      const sh = ctx.createLinearGradient(0, Ty, 0, By);
      sh.addColorStop(0, 'rgba(40,10,25,0.45)'); sh.addColorStop(0.35, 'rgba(40,10,25,0)'); sh.addColorStop(1, 'rgba(40,10,25,0.12)');
      ctx.fillStyle = sh; ctx.fillRect(Lx - 4, Ty - 4, hw * 2 + 8, Ht + 8);
      ctx.restore();
    }
    path();
    ctx.lineJoin = 'round'; ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(96,40,58,0.8)'; ctx.stroke();
  }
  ctx.restore();
}

// 슬픔: 아래 눈꺼풀에 고인 눈물 (살짝 일렁임)
function drawTears(ctx, k, t, cls) {
  for (const s of ['L', 'R']) {
    const e = R.eyes[s], a = k * (1 - sstep(0.5, 0.9, cls[s])); if (a < 0.01) continue;
    const X = [], Y = [], Q = [], A = 8.5 + 0.8 * Math.sin(t * 2.3);
    for (let x = 0; x < e.w; x++) { const u = e.exT[x]; if (u > 0.16 && u < 0.97) { const q = (u - 0.16) / 0.81; X.push(x + 0.5); Q.push(q); Y.push([e.bot[x], Math.sin(Math.PI * q ** 0.75) * A]); } }
    if (X.length < 6) continue;
    ctx.save(); ctx.translate(e.ox, e.oy); ctx.globalAlpha = a; const n = X.length;
    ctx.beginPath(); for (let i = 0; i < n; i++) ctx.lineTo(X[i], Y[i][0] - Y[i][1]); for (let i = n - 1; i >= 0; i--) ctx.lineTo(X[i], Y[i][0] + 1.2); ctx.closePath();
    ctx.fillStyle = 'rgba(190,212,252,0.68)'; ctx.fill();
    ctx.beginPath(); for (let i = 2; i < n - 2; i++) ctx.lineTo(X[i], Y[i][0] - Y[i][1]); ctx.lineWidth = 1.1; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    for (const [u, r] of [[0.78, 3.4], [0.64, 1.7]]) { let i = 0; for (let j = 1; j < n; j++) if (Math.abs(Q[j] - u) < Math.abs(Q[i] - u)) i = j; ctx.beginPath(); ctx.arc(X[i], Y[i][0] - Y[i][1] * 0.45, r, 0, 7); ctx.fill(); }
    ctx.restore();
  }
}
function composeFace(p, fs) {
  const c = R.fc, ctx = R.fctx;
  const W = Math.round(FW * fs), H = Math.round(FH * fs);
  if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.setTransform(fs, 0, 0, fs, 0, 0);
  ctx.imageSmoothingEnabled = true;
  const I = R.img, P = R.meta.parts;
  const es = clamp(p.smile_eye || 0, 0, 1);
  const closeBySmile = 1 - sstep(0, 0.5, es);              // 눈웃음이면 원래 눈은 감김
  const lashA = 1 - sstep(0.38, 0.62, es);                  // 감긴 속눈썹은 눈웃음 눈으로 바뀌며 사라짐
  const UP = (R.meta.eye_up || 9) * 0.85;
  const cls = {}, wids = {};
  for (const s of ['L', 'R']) {
    const oRaw = clamp(p['eye_' + s], 0, 1.3);
    const o = Math.min(Math.min(oRaw, 1), closeBySmile);
    // 크게 뜨기(1 넘음) + 위를 보면 윗눈꺼풀 살짝 올라감
    wids[s] = Math.min((Math.max(0, oRaw - 1) / 0.3 + Math.max(0, -p.gaze_y) * 0.35) * sstep(0.85, 1, o), 1.2);
    // 아래를 보면 윗눈꺼풀 살짝 내려옴
    cls[s] = clamp(1 - o * 1.0 + Math.max(0, p.gaze_y) * 0.12, 0, 1);   // 평소 눈꺼풀 살짝 내려옴
  }
  // 표정 눈꺼풀: 삐짐 = 평평하게 내려옴(안쪽 더), 슬픔 = 바깥쪽이 처짐, 기쁨 = 살짝 더 뜨고 아래 눈꺼풀이 올라옴
  const joy = p.joy || 0, pout = p.pout || 0, sad = p.sad || 0, exOn = joy + pout + sad > 0, slant = {}, low = {};
  if (exOn) for (const s of ['L', 'R']) {
    const e = R.eyes[s], op = 1 - cls[s];
    if (!e.exT) { e.exT = new Float32Array(e.w); for (let x = 0; x < e.w; x++) e.exT[x] = clamp((s === 'R' ? x - e.xl : e.xr - x) / (e.xr - e.xl), -0.12, 1.12); e.sl = new Float32Array(e.w); e.lw = new Float32Array(e.w); }
    slant[s] = e.sl; low[s] = e.lw;
    for (let x = 0; x < e.w; x++) {
      const t = e.exT[x];
      e.sl[x] = op * (pout * (5 + 9 * Math.max(1 - t, 0) ** 1.2) + sad * (18 * Math.max(t, 0) ** 1.4 + 1) - joy * 3);
      e.lw[x] = op * (joy * 9 + pout * 4) * clamp(1 - (2 * t - 1) ** 2, 0, 1);
    }
  }
  // 얼굴 바탕(볼·코·주근깨·쌍꺼풀) 먼저, 그 위에 눈
  ctx.drawImage(I.face_static, P.face_static[0] - FX0, P.face_static[1] - FY0, P.face_static[2], P.face_static[3]);
  for (const s of ['L', 'R']) {
    const e = R.eyes[s];
    const cl = cls[s], up = wids[s] * UP;
    const fade = 1 - sstep(0.8, 1, cl);                     // 다 감으면 흰자 가장자리도 안 보이게
    if (fade < 0.003) continue;
    const sl = slant[s], lw = low[s], lid = sl ? (x) => e.top[x] + cl * e.D[x] + cl * 2.5 - up + sl[x] : (x) => e.top[x] + cl * e.D[x] + cl * 2.5 - up;
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.translate(e.ox, e.oy);
    let path = new Path2D();
    path.moveTo(0, e.h);
    for (let x = 0; x < e.w; x++) path.lineTo(x + 0.5, lid(x));
    if (joy + pout > 0) { const ex = 1.5 + 14 * (1 - Math.min(1, (joy + pout) * 3)); for (let x = e.w - 1; x >= 0; x--) { const X = clamp(x, e.xl, e.xr); path.lineTo(x + 0.5, e.bot[X] - lw[x] + ex); } } else path.lineTo(e.w, e.h);
    path.closePath();
    ctx.clip(path);
    ctx.drawImage(I[`eye${s}_white`], 0, 0, e.w, e.h);
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.translate(e.ox, e.oy);
    path = new Path2D();
    const x0 = Math.max(0, e.xl - 1), x1 = Math.min(e.w - 1, e.xr + 1);
    path.moveTo(x0, lid(x0));
    for (let x = x0; x <= x1; x++) path.lineTo(x + 0.5, lid(x));
    for (let x = x1; x >= x0; x--) path.lineTo(x + 0.5, e.bot[x] + 0.5 - (lw ? lw[x] : 0));
    path.closePath();
    ctx.clip(path);
    const gx = p.gaze_x * 11, gy = p.gaze_y * 9;
    ctx.drawImage(I[`eye${s}_iris`], gx, gy, e.w, e.h);
    // 하이라이트: 눈동자보다 살짝 늦게 따라오며 반짝
    ctx.drawImage(I[`eye${s}_hl`], gx + (p.hl_x || 0), gy + (p.hl_y || 0), e.w, e.h);
    ctx.restore();
  }
  const ab = sstep(0.15, 0.9, es);
  if (ab > 0.003) { ctx.globalAlpha = ab; ctx.drawImage(I.smile_blush, P.smile_blush[0] - FX0, P.smile_blush[1] - FY0, P.smile_blush[2], P.smile_blush[3]); ctx.globalAlpha = 1; }
  if (lashA > 0.003) {
    ctx.globalAlpha = lashA;
    ctx.drawImage(I.lowerlash, P.lowerlash[0] - FX0, P.lowerlash[1] - FY0 - (7 * joy + 3 * pout) * (1 - Math.max(cls.L, cls.R)), P.lowerlash[2], P.lowerlash[3]);
    if (sad > 0) drawTears(ctx, sad, p.time || 0, cls);
    for (const s of ['L', 'R']) {
      const e = R.eyes[s];
      const cl = cls[s], up = wids[s] * UP;
      const im = I[`eye${s}_lash`];
      if (exOn) {                                               // 표정: 4칸씩 기울여 이어 붙임
        const sl = slant[s], dyAt = (x) => { const X = Math.min(x, e.w - 1); return cl * (e.D[Math.min(X + 1, e.w - 1)] + 4) - up + sl[X]; };
        for (let x = 0; x < e.w; x += 4) {
          const w = Math.min(4, e.w - x), d0 = dyAt(x), g = (dyAt(x + w) - d0) / w;
          ctx.save(); ctx.transform(1, g, 0, 1, e.ox + x, e.oy + d0); ctx.drawImage(im, x * 2, 0, Math.min(w + 0.5, e.w - x) * 2, e.h * 2, 0, 0, Math.min(w + 0.5, e.w - x), e.h); ctx.restore();
        }
      } else if (cl < 0.003 && up < 0.05) ctx.drawImage(im, e.ox, e.oy, e.w, e.h);
      else {
        const st = 1;
        for (let x = 0; x < e.w; x += st) {
          const dy = cl * (e.D[Math.min(x + 1, e.w - 1)] + 4) - up;
          ctx.drawImage(im, x * 2, 0, st * 2, e.h * 2, e.ox + x, e.oy + dy, st + 0.6, e.h);
        }
      }
    }
    ctx.globalAlpha = 1;
  }
  const aS = sstep(0.3, 0.65, es);
  if (aS > 0.003) {
    // 눈웃음 눈: 위아래로 납작했다가 펴지며 나타남 (그림 가운데 기준)
    const k = sstep(0.3, 0.9, es), sy = 0.4 + 0.6 * k;
    const [ex, ey, ew, eh] = P.smile_eyes;
    const cy = ey - FY0 + eh / 2, dy = (1 - k) * 12;
    ctx.save();
    ctx.globalAlpha = aS;
    ctx.translate(0, cy + dy); ctx.scale(1, sy);
    ctx.drawImage(I.smile_eyes, ex - FX0, -eh / 2, ew, eh);
    ctx.restore();
  }
  for (const s of [0, 1]) {                                   // 눈썹: 양쪽 따로 기울기
    const [x, y, w, h] = P.brows, cx = x - FX0 + w * (s ? 0.74 : 0.26), ba = (p.brow_a || 0) * (1 - 0.6 * Math.max(pout, sad)), cy = y - FY0 + h / 2 - (p.brow + 0.35 * es) * 7 + Math.max(0, ba) * 3 - 11 * joy + 10 * pout - 5 * sad;
    ctx.save(); ctx.translate(cx + (s ? -4 : 4) * pout, cy); ctx.rotate((s ? -1 : 1) * (ba * 0.16 + 0.30 * pout - 0.40 * sad));
    ctx.drawImage(I.brows, s ? I.brows.width / 2 : 0, 0, I.brows.width / 2, I.brows.height, x - FX0 + (s ? w / 2 : 0) - cx, -h / 2, w / 2, h); ctx.restore();
  }
  // 입: 코드로 그린 입(슬라임처럼 이어짐) / 그림 6장 섞기(볼빵빵일 때·전환 버튼)
  const procA = ((MOUTH_PROC || joy + pout + sad > 0.3) && (p.puff || 0) < 0.5) ? 1 : 0;
  if (procA > 0) { ctx.globalAlpha = procA; drawMouthProc(ctx, p, FX0, FY0); ctx.globalAlpha = 1; }
  if (procA < 1) {
    ctx.globalAlpha = 1 - procA;
  const Wm = mouthWeights(p.mouth, p.m_round || 0, p.m_wide || 0);
  const B = R.meta.mouth_boxes, [mx, my] = R.meta.mouth_sprites;
  const tot = Wm.reduce((a, b) => a + b, 0);
  const tb = [0, 1, 2, 3].map((j) => Wm.reduce((acc, w, k) => acc + w * B[k][j], 0) / tot);
  // 잔상 없이: 한 번에 한 장만 그리고, 크기·위치는 섞인 값(tb)으로 이어지게
  const S = 1 - Wm[0];
  if (S < 0.12) ctx.drawImage((p.puff || 0) > 0.5 ? I.mouth_puff : I.mouth0, mx - FX0, my - FY0);
  else {
    let k = 1;
    for (let i = 2; i <= 5; i++) if (Wm[i] > Wm[k]) k = i;
    const prev = R.mouthK || 1;
    if (prev >= 1 && Wm[prev] > Wm[k] - 0.1) k = prev;       // 비슷할 때는 그대로 (깜빡임 방지)
    R.mouthK = k;
    const b = B[k];
    const tcx = (tb[0] + tb[2]) / 2, tty = tb[1], tw = Math.max(tb[2] - tb[0], 1), th = Math.max(tb[3] - tb[1], 1);
    ctx.save();
    ctx.translate(tcx - FX0, tty - FY0);
    ctx.scale(tw / (b[2] - b[0]), th / (b[3] - b[1]));
    ctx.drawImage(I['mouth' + k], mx - (b[0] + b[2]) / 2, my - b[1]);
    ctx.restore();
  }
    ctx.globalAlpha = 1;
  }
  if (!R.texFace) R.texFace = makeTex(c); else updateTex(R.texFace, c);
}

const PO = [0, 0];                                            // 투영 결과 (매번 새로 안 만들게)
function projector(name, A, B) {
  const cA = Math.cos(A), sA = Math.sin(A), cB = Math.cos(B), sB = Math.sin(B), D = H3.dist;
  const shell = name === 'hair' || name === 'backhair' ? 1 : 0.6;   // 둥근 겉모양은 돌려도 폭이 거의 그대로
  return (qx, qy, z) => {
    const dx = qx - H3.cx, dy = qy - H3.cy, u = Math.min(1, Math.abs(dx) / 300);
    const X = dx * (cA + (1 - cA) * u * shell) + z * sA, Z1 = z * cA - dx * sA;
    const Y = dy * (cB + (1 - cB) * 0.7) + Z1 * sB, Z = Z1 * cB - dy * sB;
    const p3 = (D - z) / (D - Z);                             // 원근: 정면일 때는 그림 그대로
    PO[0] = H3.cx + X * p3; PO[1] = H3.cy + Y * p3; PO[2] = p3;
  };
}
// 점마다 깊이 준비. 돌린 그림은 '정면이었다면 어디였을지'를 거꾸로 찾아 둠 → 어느 각도로든 다시 돌릴 수 있음
function prepDepth(mesh, name, turn) {
  const q = mesh.q, n = q.length / 2; mesh.z = new Float32Array(n);
  if (!turn) { for (let m = 0; m < n; m++) mesh.z[m] = depthOf(name, q[2 * m], q[2 * m + 1]); return; }
  for (const k of ['bx', 'by', 'ex', 'rx', 'ry']) mesh[k] = new Float32Array(n);
  const sg = turn === 'L' ? -1 : 1, pk = projector(name, sg * TKEY, 0), ps = projector(name, sg * SWITCH, 0);
  const inv = (x, y) => {                                      // 돌린 그림 점 → 정면 점
    let by = y, best = null;
    for (let it = 0; it < 3; it++) {
      let lo = null, hi = null, px = -1e9, pd = 0; best = null;
      for (let d = -330; d <= 330; d += 6) {
        pk(H3.cx + d, by, depthOf(name, H3.cx + d, by)); const X = PO[0];
        if (X < px) { if (d > 0) break; px = X; pd = d; lo = null; continue; }   // 접히는 곳(안 보이는 뒤쪽)은 건너뜀
        if (lo === null) { lo = [X, d]; if (x <= X) { best = [d, x - X]; } }
        else if (best === null && x <= X && X > px) best = [pd + (d - pd) * (x - px) / (X - px), 0];
        px = X; pd = d; hi = [X, d];
      }
      if (best === null) best = [hi[1], x - hi[0]];
      pk(H3.cx + best[0], by, depthOf(name, H3.cx + best[0], by));
      by = H3.cy + (y - H3.cy) / PO[2];
    }
    return [H3.cx + best[0], by, best[1]];
  };
  const pairs = (name === 'hair' ? PAIR_HAIR : PAIR_HEAD).filter((p) => p[sg < 0 ? 1 : 2]).map((p) => {
    const f = [fdx(p[0][0]), fdy(p[0][1])], tp = p[sg < 0 ? 1 : 2], T = [tdx(tp[0], TXA[turn]), tdy(tp[1])];
    ps(f[0], f[1], depthOf(name, f[0], f[1])); const F = [PO[0], PO[1]];
    const v = inv(T[0], T[1]); ps(v[0], v[1], depthOf(name, v[0], v[1]));
    return [T[0], T[1], clamp(F[0] - PO[0] - v[2], -45, 45), clamp(F[1] - PO[1], -40, 40)];
  });
  for (let m = 0; m < n; m++) {
    const x = q[2 * m], y = q[2 * m + 1], v = inv(x, y);
    mesh.bx[m] = v[0]; mesh.by[m] = v[1]; mesh.ex[m] = v[2]; mesh.z[m] = depthOf(name, v[0], v[1]);
    let sw = 0.02, sx = 0, sy = 0;
    for (const p of pairs) { const d2_ = (x - p[0]) ** 2 + (y - p[1]) ** 2, w = 1 / (1 + (d2_ / 1400)) ** 1.5; sw += w; sx += w * p[2]; sy += w * p[3]; }
    mesh.rx[m] = sx / sw; mesh.ry[m] = sy / sw;
    if (name === 'hair') {
      ps(v[0], v[1], mesh.z[m]); const X = PO[0] + mesh.ex[m] + mesh.rx[m] - H3.cx, Y = PO[1] + mesh.ry[m] - H3.cy, r = Math.hypot(X, Y) || 1, a = ((Math.atan2(Y, X) / (Math.PI / 36)) + 72) % 72, i = Math.floor(a) % 72, j = (i + 1) % 72, t = a - Math.floor(a), O = OUTLINE[turn];
      const d = (O[0][i] * (1 - t) + O[0][j] * t) * sstep(0.62, 1, r / (O[1][i] * (1 - t) + O[1][j] * t)); mesh.rx[m] += X / r * d; mesh.ry[m] += Y / r * d;
    }
  }
}
const yawAngle = (yaw) => Math.tanh(yaw * 0.95) / Math.tanh(0.95) * H3.yaw;
function warpHead(mesh, name, st, extra, turn, key, offs, rollH) {
  const SM = key ? strandMap(mesh, key) : null, OF = offs && offs[key];
  const ca = Math.cos(st.roll), sa = Math.sin(st.roll);
  const [px, py] = st.pivot, [tx, ty] = st.t;
  const q = mesh.q, o = mesh.pos; mesh.dirty = true;
  // 끝까지 돌려도 과하게 늘어나지 않게 부드럽게 멈춤
  const A = yawAngle(st.yaw), B = Math.tanh(st.pitch * 0.9) / Math.tanh(0.9) * H3.pitch;
  const pr = projector(name, A, B);
  if (!mesh.z) prepDepth(mesh, name, turn);
  const res = turn ? st.res : 0;   // 정면 그림과 겹치게 휘는 정도
  for (let k = 0; k < q.length; k += 2) {
    const qx = q[k], qy = q[k + 1], m = k / 2;
    let x, y;
    if (turn) {
      pr(mesh.bx[m], mesh.by[m], mesh.z[m]);
      x = PO[0] + mesh.ex[m] + mesh.rx[m] * res; y = PO[1] + mesh.ry[m] * res;
    } else { pr(qx, qy, mesh.z[m]); x = PO[0]; y = PO[1]; }
    if (SM) { strandAt(SM, OF, rollH, m); x += SO[0]; y += SO[1]; }
    if (extra) { const e = turn ? extra(mesh.bx[m] + mesh.ex[m] + mesh.rx[m] * res, mesh.by[m] + mesh.ry[m] * res) : extra(qx, qy); x += e[0]; y += e[1]; }      // 돌린 그림도 정면 기준 자리로
    const rx = x - px, ry = y - py;
    o[k] = ca * rx - sa * ry + px + tx;
    o[k + 1] = sa * rx + ca * ry + py + ty;
  }
}
function cheekAmt(p) { return (p.puff || 0) + 0.62 * (p.pout || 0) * (1 - (p.puff || 0)) + 0.16 * Math.max(clamp(p.m_smile || 0, 0, 1), clamp(p.m_wide || 0, 0, 1) * clamp(p.mouth * 3, 0, 1)); }
function puffD(qx, qy, puff) {                               // 볼빵빵: 양볼이 바깥으로 부풀음
  if (puff < 0.003) return [0, 0];
  let dx = 0, dy = 0;
  for (const sd of ['L', 'R']) {
    const e = R.eyeC[sd], sg = e[0] < 512 ? -1 : 1, cx = e[0] + sg * 6, cy = 655;
    const rx = qx - cx, ry = qy - cy, g = Math.exp(-(rx * rx + ry * ry) / (2 * 40 * 40)) * puff;
    dx += (rx * 0.6 + sg * 18) * g; dy += ry * 0.45 * g;
  }
  return [dx, dy];
}
function warpAffine(mesh, M) {
  const q = mesh.q, o = mesh.pos; mesh.dirty = true;
  for (let k = 0; k < q.length; k += 2) {
    o[k] = M[0] * q[k] + M[1] * q[k + 1] + M[2];
    o[k + 1] = M[3] * q[k] + M[4] * q[k + 1] + M[5];
  }
}

// 가닥별 변형을 부드럽게 합친 이동량. 어느 가닥이 얼마나 끄는지는 점마다 안 변하므로 한 번만 계산해 둠
function strandMap(mesh, key) {
  const memo = mesh.sw || (mesh.sw = {}); if (memo[key]) return memo[key];
  const q = mesh.q, n = q.length / 2, L = STRANDS[key], at = new Uint32Array(n + 1), id = [], wt = [], tilt = new Float32Array(n);
  for (let m = 0; m < n; m++) {
    const X = q[2 * m], Y = q[2 * m + 1], b = id.length; let sw = 0, sr = 0;
    for (let i = 0; i < L.length; i++) {
      const [tip, root, wd] = L[i];
      const vx = tip[0] - root[0], vy = tip[1] - root[1];
      const tt = ((X - root[0]) * vx + (Y - root[1]) * vy) / (vx * vx + vy * vy);
      if (tt <= 0) continue;
      const tc = tt > 1 ? 1 : tt;
      const px = root[0] + tt * vx, py = root[1] + tt * vy;            // 끝 너머로는 계속 이어지게 (끝에서 접히지 않게)
      const d = ((X - px) ** 2 + (Y - py) ** 2) / (wd * wd * STRAND_WIDE);
      if (d > 9) continue;
      const w = Math.exp(-d) * tc ** 1.6;
      id.push(i); wt.push(w); sw += w; sr += w * (Y - root[1]) * 0.15;      // 갸웃하면 끝이 아래로 처짐
    }
    const k = Math.max(1, sw); for (let c = b; c < wt.length; c++) wt[c] /= k; tilt[m] = sr / k; at[m + 1] = id.length;
  }
  return (memo[key] = { at, id: Uint8Array.from(id), wt: Float32Array.from(wt), tilt });
}
const SO = [0, 0];                                             // 결과 (매번 새로 안 만들게)
function strandAt(S, O, rollH, m) {
  let x = 0, y = 0;
  if (O) { const { at, id, wt } = S; for (let c = at[m], e = at[m + 1]; c < e; c++) { const o = O[id[c]], w = wt[c]; x += w * o[0]; y += w * o[1]; } x += rollH * S.tilt[m]; }
  SO[0] = x; SO[1] = y; return SO;
}

// 팔: 어깨 → 팔꿈치 → 손목 순서로 매달려 흔들림. 게임패드를 들면 팔뚝이 접혀 올라오고 소매 끝에서 패드 잡은 손이 나옴
const rotP = (x, y, px, py, a) => { const c = Math.cos(a), s = Math.sin(a), dx = x - px, dy = y - py; return [px + c * dx - s * dy, py + s * dx + c * dy]; };
function drawArms(p, B) {
  const k = p.pad || 0, e = sstep(0, 1, k), S = ARM2.sh, E = ARM2.elbow, W = ARM2.wrist, W1 = ARM.hold;
  const ang = p.arm || { L: [ARM2.restS, ARM2.restE, ARM2.restW], R: [ARM2.restS, ARM2.restE, ARM2.restW] };
  const dl = Math.hypot(W[0] - E[0], W[1] - E[1]), dux = (W[0] - E[0]) / dl, duy = (W[1] - E[1]) / dl;
  // q(원본 좌표, 왼팔 기준) → 자세 잡은 자리 → 몸을 따라간 자리
  const run = (mesh, right, pose) => {
    const q = mesh.q, o = mesh.pos; mesh.dirty = true;
    for (let i = 0; i < q.length; i += 2) {
      let X = (q[i] + 265.6) / 0.9; const Y = (q[i + 1] + 48.7) / 0.9;
      if (right) X = 1727 - X;
      const r = pose(X, Y); if (right) r[0] = 1727 - r[0];
      const v = B.arm(mx_(r[0]), my_(r[1]), right, sstep(1120, 1310, Y)); o[i] = v[0]; o[i + 1] = v[1];
    }
  };
  R.lateArms = [];
  for (const s of ['L', 'R']) {
    const right = s === 'R', [as, ae, aw] = ang[s], hd = p.hands && p.hands[s];
    const shoulder = (P, w) => rotP(P[0], P[1], S[0], S[1], -as * (1 - e) * w);
    if (k <= 0.001 && hd && hd.u > 0.001) { raiseArm(p, B, s, hd, run, as, ae); continue; }
    if (k <= 0.001) {
      run(R['m_hand' + s], right, (X, Y) => { let P = rotP(X, Y, W[0], W[1], -aw); P = rotP(P[0], P[1], E[0], E[1], -ae); return shoulder(P, 1); });
      R['m_hand' + s].draw(R.tex['hand' + s]);
      run(R['m_arm' + s], right, (X, Y) => { const u = (X - E[0]) * dux + (Y - E[1]) * duy; return shoulder(rotP(X, Y, E[0], E[1], -ae * sstep(-150, 150, u)), sstep(1140, 1340, Y)); });
      R['m_arm' + s].draw(R.tex['arm' + s]);
    } else {
      run(R['m_armU' + s], right, (X, Y) => shoulder([X, Y], sstep(1140, 1340, Y))); R['m_armU' + s].draw(R.tex['armU' + s]);
    }
  }
  if (k <= 0.001) return;
  // 패드 들기
  const A0 = Math.atan2(ARM.wrist[1] - E[1], ARM.wrist[0] - E[0]), A1 = Math.atan2(W1[1] - E[1], W1[0] - E[0]);
  const l0 = Math.hypot(ARM.wrist[0] - E[0], ARM.wrist[1] - E[1]), l1 = Math.hypot(W1[0] - E[0], W1[1] - E[1]);
  const sL = 1 + (l1 / l0 - 1) * e, sC = 1 - 0.2 * e, ux = Math.cos(A0), uy = Math.sin(A0);
  const handA = 1 - sstep(0.385, 0.415, e), padA = sstep(0.5, 0.54, e), tuck = sstep(0.06, 0.42, e) * 120;
  let wyL = 0;
  for (const s of ['L', 'R']) {
    const right = s === 'R', [as, ae, aw] = ang[s], E2 = rotP(E[0], E[1], S[0], S[1], -as * (1 - e));
    const th = A0 - (as + ae) * (1 - e) + (A1 - A0) * e, vx = Math.cos(th), vy = Math.sin(th);
    const put = (X, Y) => { const dx = X - E[0], dy = Y - E[1], u = (dx * ux + dy * uy) * sL, v = (-dx * uy + dy * ux) * sC; return [E2[0] + u * vx - v * vy, E2[1] + u * vy + v * vx]; };
    if (handA > 0.01) {                                         // 편 손은 소매 안으로 쏙
      run(R['m_hand' + s], right, (X, Y) => { const P = rotP(X - dux * tuck, Y - duy * tuck, W[0], W[1], -aw); return put(P[0], P[1]); });
      gl.uniform1f(uAlpha, handA); R['m_hand' + s].draw(R.tex['hand' + s]); gl.uniform1f(uAlpha, 1);
    }
    run(R['m_fore' + s], right, put);
    if (!right) wyL = E2[1] + vy * l0 * sL;
  }
  if (padA > 0.01) {
    R.mHands.dirty = true; const q = R.mHands.q, o = R.mHands.pos, ddy = (wyL - W1[1]) * 0.9;
    for (let i = 0; i < q.length; i += 2) { const r = B.at(q[i], q[i + 1] + ddy, 512, 1010); o[i] = r[0]; o[i + 1] = r[1]; }
    gl.uniform1f(uAlpha, padA); R.mHands.draw(R.tex.hands); gl.uniform1f(uAlpha, 1);
  }
  for (const s of ['L', 'R']) R['m_fore' + s].draw(R.tex['fore' + s]);
}

const markStencil = (f) => {
  gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.ALWAYS, 1, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE); gl.colorMask(false, false, false, false); gl.uniform1f(uMode, 1);
  f(); gl.colorMask(true, true, true, true); gl.uniform1f(uMode, 0); gl.disable(gl.STENCIL_TEST);
};
// 손 들기: 카메라 속 손 자리를 따라 팔꿈치가 접히고, 소매 끝에서 손가락이 따로 움직이는 손이 나옴
function raiseArm(p, B, s, hd, run, as, ae) {
  const right = s === 'R', S = ARM2.sh, E = ARM2.elbow, e = sstep(0, 1, hd.u);
  const A0 = Math.atan2(ARM.wrist[1] - E[1], ARM.wrist[0] - E[0]), l0 = Math.hypot(ARM.wrist[0] - E[0], ARM.wrist[1] - E[1]), L2 = l0 + HAND.cuff;
  // 내린 팔의 팔꿈치·손목
  const Er = rotP(E[0], E[1], S[0], S[1], -as), ar = A0 - as - ae, Wr = [Er[0] + Math.cos(ar) * L2, Er[1] + Math.sin(ar) * L2];
  // 든 팔은 내린 팔보다 짧게 (앞으로 나온 만큼 짧아 보여야 자연스러움)
  const RE = HAND.reach * (1 - (1 - LIFT.fore) * e), T2 = hd.two || 0;
  // 다른 버튜얼처럼 팔꿈치는 몸 옆에 낮게 붙이고 팔뚝이 접혀 올라옴 (팔꿈치를 옆으로 치켜들면 어색함)
  const ik = (W) => {                                          // 손목 자리 → [팔꿈치, 팔뚝 방향, 팔뚝 길이]
    const L1 = Math.hypot(E[0] - S[0], E[1] - S[1]), hx = S[0] - 52 + 0.30 * clamp(W[0] - S[0], -260, 60), hy = S[1] + L1 * LIFT.up - 0.22 * clamp(1050 - W[1], 0, 300);
    let ex = Er[0] + (hx - Er[0]) * e, ey = Er[1] + (hy - Er[1]) * e, d;
    if (hd.fore && hd.fore[3] > 0.01) {                         // 카메라에서 본 팔뚝 방향 쪽으로 팔꿈치를 옮김
      const fl = Math.hypot(hd.fore[0], hd.fore[1]) || 1, c = 0.62 * hd.fore[3] * e * clamp((hd.fore[2] - 0.35) / 0.4, 0.15, 1), r = RE * clamp(hd.fore[2], 0.6, 1); ex += (W[0] - hd.fore[0] / fl * r - ex) * c; ey += (W[1] - hd.fore[1] / fl * r - ey) * c; ex = Math.min(ex, S[0] + 60);
    }
    d = Math.hypot(W[0] - ex, W[1] - ey); if (d > RE) { const q = d - RE; ex += (W[0] - ex) / d * q; ey += (W[1] - ey) / d * q; }
    ey += (Math.max(ey, S[1] + LIFT.low) - ey) * e;
    const r = Math.hypot(ex - S[0], ey - S[1]), m = L1 * (1 + (LIFT.up - LIFT.side * Math.abs(ex - S[0]) / Math.max(r, 1) - 1) * e); if (r > m) { ex = S[0] + (ex - S[0]) * m / r; ey = S[1] + (ey - S[1]) * m / r; }
    d = Math.hypot(W[0] - ex, W[1] - ey);
    return [[ex, ey], Math.atan2(W[1] - ey, W[0] - ex), clamp(d, L2 * (0.62 - 0.2 * T2), L2 * (1.04 - (1.04 - LIFT.fore * 1.06) * e * (1 - T2) + 0.3 * T2))];
  };
  const T = hd.pos, bow = Math.sin(Math.PI * e) * 150, W = [Wr[0] + (T[0] - Wr[0]) * e - bow, Wr[1] + (T[1] - Wr[1]) * e];
  const [E2, th, len] = ik(W), fin = ik(T)[1];
  { // 위팔: 어깨에서 팔꿈치 쪽으로 돌고, 앞으로 뻗으면 짧아 보임
    const r0 = Math.hypot(E[0] - S[0], E[1] - S[1]), ax = (E[0] - S[0]) / r0, ay = (E[1] - S[1]) / r0, rr = Math.hypot(E2[0] - S[0], E2[1] - S[1]) / r0;
    const al = Math.atan2(E2[1] - S[1], E2[0] - S[0]) - Math.atan2(ay, ax);
    // 옆으로 들면 소매가 어깨에서 꼬여 가늘어지므로, 많이 돌릴수록 굵기를 정해 둔 통으로 다시 폄
    const lift = sstep(0.30, 0.85, Math.abs(al)) * e, ed = R.sleeve[s], shr = 1 - 0.17 * sstep(0.12, 0.36, e), bx0 = Math.cos(al) * ax - Math.sin(al) * ay, by0 = Math.sin(al) * ax + Math.cos(al) * ay;
    run(R['m_armU' + s], right, (X, Y) => {
      const dx = X - S[0], dy = Y - S[1], u = dx * ax + dy * ay, p0 = -dx * ay + dy * ax, v = p0 * (1 - 0.24 * sstep(0.12, 0.36, e) * sstep(90, 380, u)), u1 = u > 0 ? u * rr * shr : u;
      const r = rotP(S[0] + u1 * ax - v * ay, S[1] + u1 * ay + v * ax, S[0], S[1], al * sstep(1130, 1330, Y));
      if (lift > 0) {
        const k = clamp(u / 388, 0.07, 0.97), g = k * (ed.length - 1), n = Math.min(ed.length - 2, Math.floor(g)), f = g - n, c = ed[n][0] + (ed[n + 1][0] - ed[n][0]) * f, h = ed[n][1] + (ed[n + 1][1] - ed[n][1]) * f;
        const q = p0 - c, b0 = q > 0 ? SLEEVE[0] : SLEEVE[3], w = q * (b0 + (SLEEVE[1] - b0) * sstep(0.02, q > 0 ? 0.6 : 0.42, k) + (SLEEVE[2] - SLEEVE[1]) * sstep(0.45, 1, k)) * (1 - 0.42 * sstep(0.62, 0.97, k)) / h, u2 = -SLEEVE[4] + (u - 27) * (rr * 388 * (1 - 0.32 * sstep(0.12, 0.36, e)) + SLEEVE[4]) / 361;
        r[0] += (S[0] + 8 + u2 * bx0 - w * by0 - r[0]) * lift; r[1] += (S[1] + 6 + u2 * by0 + w * bx0 - r[1]) * lift;
      }
      return r;
    });
    const hi = sstep(0.12, 0.36, e); if (hi < 1) R['m_armU' + s].draw(R.tex['armU' + s]);
    gl.uniform1f(uAlpha, hi); if (hi > 0) R['m_armU' + s].draw(R.tex['armUH' + s]); gl.uniform1f(uAlpha, 1);
  }
  R.lateArms.push([s, () => {
    const vx = Math.cos(th), vy = Math.sin(th), sL = (len - HAND.cuff) / l0, ux = Math.cos(A0), uy = Math.sin(A0), sC = 1 - 0.08 * e;
    const put = (X, Y) => { const dx = X - E[0], dy = Y - E[1], u = (dx * ux + dy * uy) * sL, v = (-dx * uy + dy * ux) * sC; return [E2[0] + u * vx - v * vy, E2[1] + u * vy + v * vx]; };
    const nw = sstep(0.10, 0.42, e);
    if (e < 0.13) {                                           // 내린 손 그림은 소매 안으로
      const tuck = sstep(0, 0.13, e) * 270; run(R['m_hand' + s], right, (X, Y) => put(X - ux * tuck, Y - uy * tuck));
      R['m_hand' + s].draw(R.tex['hand' + s]);
    }
    const VW4 = [CX0, CY0, VW, VH], hand = nw > 0, hi = sstep(0.12, 0.36, e), flip = (X, Y) => { const dx = X - E[0], dy = Y - E[1], u = (dx * ux + dy * uy) * sL, v = (dx * uy - dy * ux) * sC; return [E2[0] + u * vx - v * vy, E2[1] + u * vy + v * vx]; };
    if (hand) {
      const l = len - (1 - nw) * 235, wx = E2[0] + vx * l, wy = E2[1] + vy * l, X = right ? 1727 - wx : wx, r = B.arm(mx_(X), my_(wy), right, 1);
      const X1 = right ? 1727 - (wx + vx * 10) : wx + vx * 10, r1 = B.arm(mx_(X1), my_(wy + vy * 10), right, 1), k2 = hd.two || 0;
      if (k2 > 0) { const g = B.at(mx_(X), my_(wy), 512, 1010); for (const i of [0, 1]) { const d = (g[i] - r[i]) * k2; r[i] += d; r1[i] += d; } }      // 두 손 하트는 몸 한가운데에 같이 붙여서 안 벌어지게
      const roll = th - fin + (right ? -1 : 1) * p.body_roll * k2;                                    // 팔이 올라오는 동안 손도 팔뚝을 따라 돎 (왼쪽 기준 화면각 → 손 좌표각)
      let HR = hd.pose.R; const hl = Math.hypot(HR[1], HR[4]);
      if (hl > 0.35) { // 손목이 꺾일 수 있는 만큼만
        const d0 = Math.atan2(-HR[4], -HR[1]) - fin, d = Math.atan2(Math.sin(d0), Math.cos(d0)), over = Math.abs(d) - (1.15 + 0.7 * (hd.fore ? hd.fore[3] * clamp((0.95 - hd.fore[2]) / 0.35, 0, 1) : 0.3)) - 3 * k2 - (hd.one ? 3 : 0); if (over > 0) HR = spinZ(HR, -Math.sign(d) * over * sstep(0.35, 0.7, hl));
      }
      renderHand(s, { ...hd.pose, R: spinZ(HR, roll) }, r, HAND.size * hd.size, [r1[0] - r[0], r1[1] - r[1]], 2.1, canvas.width / VW); gl.useProgram(prog); gl.activeTexture(gl.TEXTURE0);
    }
    if (hi < 1) run(R['m_fore' + s], right, put); else run(R['m_fore' + s], right, flip);
    // 몸에 드리우는 그림자 (캐릭터 위에만)
    const mul = (on) => { if (on) gl.blendFuncSeparate(gl.ZERO, gl.SRC_COLOR, gl.ZERO, gl.ONE); else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); };
    if (hi > 0) {
      gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.EQUAL, 1, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP); mul(true);
      gl.uniform1f(uMode, 2); gl.uniform1f(uBl, 2.6); gl.uniform1f(uAlpha, hi); gl.uniform3f(uSh, 0.80, 0.72, 0.86); gl.uniform4f(uView, CX0 - 4, CY0 - 15, VW, VH);
      R['m_fore' + s].draw(R.tex['foreH' + s]); gl.uniform4f(uView, CX0, CY0, VW, VH); gl.uniform1f(uMode, 0); gl.uniform1f(uAlpha, 1);
      if (hand) pasteHand(s, VW4, prog, [4, 12, 2.4, 0.80, 0.70, 0.80]);
      mul(false); gl.disable(gl.STENCIL_TEST);
    }
    if (hand) pasteHand(s, VW4, prog);
    if (hi < 1) R['m_fore' + s].draw(R.tex['fore' + s]);
    if (hi > 0) { if (hi < 1) run(R['m_fore' + s], right, flip); gl.uniform1f(uAlpha, hi); R['m_fore' + s].draw(R.tex['foreH' + s]); gl.uniform1f(uAlpha, 1); }
    // 다른 팔 그림자가 이 팔 위에도 지게 표시
    markStencil(() => { R['m_fore' + s].draw(R.tex['foreH' + s]); if (hand) pasteHand(s, VW4, prog, null, true); });
  }]);
}

// 몸통 변형: 허리에서 휘어 기울고, 가슴은 둥글게 돌고, 숨 쉴 때 어깨가 오르내림
function bodyRig(p) {
  const A = clamp(p.body_yaw || 0, -1, 1) * B3.yaw, ro = p.body_roll, br = p.breath || 0, bp = p.body_pitch || 0, hx = p.hip_x || 0, lagc = p.cloth || 0;
  const FO = [0, 0], F = (qx, qy, jk) => {                          // 결과는 FO 하나를 돌려 씀
    const dx = qx - 512, up = 1 - sstep(840, 1230, qy);          // 어깨·가슴 위쪽일수록 1
    const Ay = A * (1 - 0.6 * sstep(1080, 1480, qy)) * (1 - sstep(1650, 2010, qy)), sA = Math.sin(Ay), cA = Math.cos(Ay);
    const v = 0.72 + 0.28 * Math.exp(-(((qy - 980) / 190) ** 2)), a = clamp(Math.abs(dx) / 340, 0, 1), z = B3.z * v * Math.sqrt(1 - a * a);
    const X = dx * (1 - (1 - cA) * 0.8) + z * sA, dz = z * (cA - 1) - dx * sA, pz = B3.dist / (B3.dist - dz);
    let x = 512 + X * pz * (1 + 0.007 * br * Math.exp(-(((qy - 960) / 170) ** 2)) + 0.010 * bp * up), y = 1000 + (qy - 1000) * pz;
    y += (-5.5 * br + 7 * bp) * up;
    // 겉옷 자락은 몸보다 늦게
    if (jk) { const c = sstep(1100, 1620, qy) * sstep(70, 160, Math.abs(dx)); x += lagc * c; y -= Math.abs(lagc) * 0.12 * c; }
    // 허리에서 기울기 + 골반은 반대로 살짝
    const w = 1 - sstep(1040, 1500, qy), c1 = Math.cos(ro * w), s1 = Math.sin(ro * w), rx = x - 512, ry = y - B3.hipY;
    x = 512 + c1 * rx - s1 * ry; y = B3.hipY + s1 * rx + c1 * ry;
    x += p.body_x * (1 - sstep(1180, 1900, qy)) + hx * Math.exp(-(((qy - 1430) / 260) ** 2)) * (1 - sstep(1650, 2000, qy));
    FO[0] = x; FO[1] = y; return FO;
  };
  // 한 점(ax, ay)에 붙어 통째로 따라가기
  const memo = {};
  const at = (qx, qy, ax, ay) => { const k = ax + ',' + ay, f = memo[k] || (memo[k] = F(ax, ay).slice()), c = Math.cos(ro), s = Math.sin(ro), dx = qx - ax, dy = qy - ay; return [f[0] + c * dx - s * dy, f[1] + s * dx + c * dy]; };
  const shx = mx_(ARM2.sh[0]), shy = my_(ARM2.sh[1]), shR = mx_(1727 - ARM2.sh[0]);
  const arm = (qx, qy, right, w) => { const a = at(qx, qy, right ? shR : shx, shy); if (w >= 1) return a; const b = F(qx, qy, true); return [b[0] + (a[0] - b[0]) * w, b[1] + (a[1] - b[1]) * w]; };
  return { F, at, arm };
}

function render(p, t, bg) {
  { // 게임패드를 들면 천천히 뒤로 물러나서 팔까지 보이게
    const k = sstep(0, 1, p.pad || 0), f = sstep(0, 1, fullK);
    const h = sstep(0, 1, p.handK || 0) * (1 - k);
    const v = [0, 1, 2].map((i) => { const u = VIEW_BUST[i] + (VIEW_PAD[i] - VIEW_BUST[i]) * k + (VIEW_HAND[i] - VIEW_BUST[i]) * h; return u + (VIEW_FULL[i] + (VIEW_FEET[i] - VIEW_FULL[i]) * sstep(0, 1, feetK) - u) * f; });
    CX0 = v[0]; CY0 = v[1]; VW = v[2]; VH = VW * CH / CW;
    gl.uniform4f(uView, CX0, CY0, VW, VH);
  }
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.clearColor(bg[0], bg[1], bg[2], bg[3]);
  gl.disable(gl.STENCIL_TEST); gl.clear(gl.COLOR_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
  // 몸
  const broll = p.body_roll, B = bodyRig(p), bodyF = B.F;
  const warpBody = (mesh, jk) => {
    const q = mesh.q, o = mesh.pos; mesh.dirty = true;
    for (let k = 0; k < q.length; k += 2) { const r = bodyF(q[k], q[k + 1], jk); o[k] = r[0]; o[k + 1] = r[1]; }
  };
  // 관절: 목 아래(어깨) 관절에서 목이 곧게 기울고, 목 위 관절에서 머리가 돎
  // 옆으로 옮기기는 대부분 상체가 기울어서 하고, 목은 나머지만 살짝 기움
  const phi = clamp(0.35 * p.head_roll + 0.3 * (p.head_x - p.body_x) / NECK_LEN + 0.03 * (p.yaw - (p.body_yaw || 0)), -0.22, 0.22);
  const nb = bodyF(NECK_BASE[0], NECK_BASE[1]).slice();
  const MN = mmul(mtr(nb[0] - NECK_BASE[0], nb[1] - NECK_BASE[1]), mrot(broll + phi, NECK_BASE[0], NECK_BASE[1]));   // 목(곧은 막대)의 변환 (몸을 통째로 따라감)
  const ntp = mapp(MN, NECK_TOP[0], NECK_TOP[1]);                    // 목 위 관절의 새 위치
  const st = {
    pivot: NECK_TOP,
    t: [ntp[0] - NECK_TOP[0] + p.yaw * 3, ntp[1] - NECK_TOP[1] + p.pitch * 5 + p.head_y * 0.3],
    res: 1 - (p.turnM === undefined ? sstep(SWITCH, TKEY, Math.abs(yawAngle(p.yaw))) : p.turnM),
    roll: p.head_roll + broll + (p.drag || 0), yaw: p.yaw, pitch: p.pitch + (p.dip || 0),
  };
  st.t[1] += (p.dip || 0) * 26;
  const rollH = p.head_roll + broll + (p.drag || 0);
  // 뒷머리 (머리 뒤, 반대쪽으로 살짝 + 끝 흔들림)
  // 밑머리: 가닥이 벌어지거나 반동으로 흔들려도 빈틈이 안 보이게
  if (SHOW_BACKHAIR) {
    warpHead(R.m_backhair, 'backhair', st, null, undefined, 'backhair', p.strands, rollH);
    R.m_backhair.draw(R.tex.backhair);
  }
  // 돌린 그림 섞는 정도: 앞 절반은 돌린 그림이 나타나고, 뒤 절반은 정면 그림이 사라짐
  const tw = p.turnW || 0, sd = p.turnS || 'L', tA = clamp(tw * 2, 0, 1), fA = clamp(2 - tw * 2, 0, 1);
  const drawA = (mesh, tex, a) => { if (a > 0.004) { gl.uniform1f(uAlpha, a); mesh.draw(tex); gl.uniform1f(uAlpha, 1); } };
  if (tA > 0) { warpHead(R['m_t_back' + sd], 'hair', st, null, sd, 'turn' + sd, p.strands, rollH); drawA(R['m_t_back' + sd], R.tex['t_back' + sd], tA); }
  warpBody(R.m_torso); R.m_torso.draw(R.tex.torso);
  warpBody(R.m_jacket, true); R.m_jacket.draw(R.tex.jacket);
  // 목: 곧게 기울고, 맨 아래 옷깃 근처만 살처럼 살짝 이어짐
  {
    const q = R.mNeck.q, o = R.mNeck.pos; R.mNeck.dirty = true;
    for (let k = 0; k < q.length; k += 2) {
      const qx = q[k], qy = q[k + 1];
      const [bx, by] = bodyF(qx, qy);
      const nx = MN[0] * qx + MN[1] * qy + MN[2], ny = MN[3] * qx + MN[4] * qy + MN[5];
      const w = sstep(790, 762, qy);                                    // 762 위는 곧은 목, 아래는 몸
      o[k] = bx + (nx - bx) * w; o[k + 1] = by + (ny - by) * w;
    }
    R.mNeck.draw(R.tex.neck);
    warpBody(R.mCollar); R.mCollar.draw(R.tex.collar);
  }
  const jaw = clamp(p.mouth, 0, 1) * 7;                      // 입 벌리면 턱 내려감
  const headX = (qx, qy) => { const d = puffD(qx, qy, cheekAmt(p)); return [d[0], d[1] + jaw * sstep(682, 733, qy)]; };
  const headM = tw > 0.5 ? R['m_t_head' + sd] : R.m_head, headT = tw > 0.5 ? R.tex['t_head' + sd] : R.tex.head;
  if (fA > 0) warpHead(R.m_head, 'head', st, headX);
  if (tA > 0) warpHead(R['m_t_head' + sd], 'head', st, headX, sd);
  const multiply = (on) => { if (on) gl.blendFuncSeparate(gl.ZERO, gl.SRC_COLOR, gl.ZERO, gl.ONE); else { gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.uniform1f(uMode, 0); gl.uniform1f(uAlpha, 1); } };
  // 턱이 목에 드리우는 딱 떨어지는 그림자 (목 안에만, 고개를 따라 움직임)
  gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.ALWAYS, 2, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
  gl.colorMask(false, false, false, false); gl.uniform1f(uMode, 1); R.mNeck.draw(R.tex.neck); gl.stencilFunc(gl.ALWAYS, 0, 255); R.mCollar.draw(R.tex.collar);
  gl.colorMask(true, true, true, true); gl.stencilFunc(gl.EQUAL, 2, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);
  multiply(true); gl.uniform1f(uMode, 2); gl.uniform1f(uBl, -1); gl.uniform3f(uSh, 0.949, 0.806, 0.876);
  gl.uniform4f(uView, CX0 + p.yaw * 7, CY0 - 22 + p.pitch * 8, VW, VH); headM.draw(headT);
  gl.uniform4f(uView, CX0, CY0, VW, VH); multiply(false); gl.disable(gl.STENCIL_TEST);
  if (fA > 0) drawA(R.m_head, R.tex.head, fA);
  if (tA > 0) drawA(R['m_t_head' + sd], R.tex['t_head' + sd], tA);
  // 얼굴 모양을 표시해 두고, 그 안에만 앞머리 그림자가 지게
  gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.ALWAYS, 1, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
  gl.colorMask(false, false, false, false); gl.uniform1f(uMode, 1.2);
  { const pt = R.meta.parts[tw > 0.5 ? 't_head' + sd : 'head']; gl.uniform4f(uDir, 3.6 / pt[2], 3.6 / pt[3], 0, 0); }
  headM.draw(headT);
  gl.colorMask(true, true, true, true); gl.uniform1f(uMode, 0); gl.disable(gl.STENCIL_TEST);
  const fs = clamp(Math.ceil(canvas.width / VW * 1.5 * 4) / 4, 1, 2);   // 얼굴 그림 선명도: 화면에 보이는 크기만큼만
  composeFace(p, fs);
  // 얼굴: 먼 쪽 눈 좁히기 + 코 더 움직이기 + 턱
  const ya = yawAngle(p.yaw) / TKEY, qL = 0.20 * Math.max(0, -ya), qR = 0.20 * Math.max(0, ya), EC = R.eyeC;   // 먼 쪽 = 돌린 방향 쪽 눈
  warpHead(R.mFace, 'face', st, (qx, qy) => {
    let dx = 0;
    if (qL > 0) dx -= qL * (qx - EC.L[0]) * Math.exp(-(((qx - EC.L[0]) / 75) ** 2) - (((qy - EC.L[1]) / 60) ** 2));
    dx += (qL * 40) * Math.exp(-(((qx - EC.L[0]) / 70) ** 2) - (((qy - EC.L[1]) / 70) ** 2)) - (qR * 40) * Math.exp(-(((qx - EC.R[0]) / 70) ** 2) - (((qy - EC.R[1]) / 70) ** 2));
    if (qR > 0) dx -= qR * (qx - EC.R[0]) * Math.exp(-(((qx - EC.R[0]) / 75) ** 2) - (((qy - EC.R[1]) / 60) ** 2));
    const d = puffD(qx, qy, cheekAmt(p));
    return [dx + d[0], d[1] + jaw * sstep(682, 733, qy)];
  });
  // 돌렸을 때 먼 쪽 눈이 얼굴 밖으로 안 나가게 얼굴 모양 안에만
  gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.EQUAL, 1, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);
  R.mFace.draw(R.texFace); gl.disable(gl.STENCIL_TEST);
  { // 턱 두께: 턱 밑면이 보이는 만큼 띠로 (돌리면 가까운 쪽이 넓어지고, 고개를 들면 아래가 넓어짐)
    const pt = R.meta.parts[tw > 0.5 ? 't_head' + sd : 'head'], t = clamp(yawAngle(p.yaw) / TKEY, -1.1, 1.1), up = clamp(-p.pitch, -0.7, 1);
    const wR = Math.max(0, 6 - 11 * t), wL = Math.max(0, 6 + 11 * t);                 // 화면 오른쪽·왼쪽 턱의 띠 폭
    const h = 5.5 + 3 * Math.abs(t) + 6 * up, u = (v) => v / pt[2], v = (q) => q / pt[3];
    multiply(true); gl.uniform1f(uMode, 3); gl.uniform3f(uSh, 0.95, 0.815, 0.79);
    gl.uniform4f(uDir, u(wR), v(h * Math.min(1, wR / 6)), -u(wL), v(h * Math.min(1, wL / 6)));
    gl.uniform2f(uYr, (598 - pt[1]) / pt[3], (650 - pt[1]) / pt[3]);
    headM.draw(headT); multiply(false);
  }
  // 앞머리·옆머리·바깥머리: 조각마다 따로 흔들림
  if (fA > 0) for (const n of HAIR_FRONT) {
    warpHead(R['m_' + n], 'hair', st, null, undefined, HAIR_KEY[n], p.strands, rollH);
  }
  if (tA > 0) warpHead(R['m_t_hair' + sd], 'hair', st, null, sd, 'turn' + sd, p.strands, rollH);
  { // 정수리 삐죽 머리: 정면 것을 계속 쓰고, 돌린 그림의 가르마 자리로 따라감
    warpHead(R.m_h_ahoge, 'hair', st, null, undefined, 'crown', p.strands, rollH);
    if (tA > 0) {
      const near = (m, x, y) => { let b = 0, bd = 1e9; for (let k = 0; k < m.q.length; k += 2) { const d = (m.q[k] - x) ** 2 + (m.q[k + 1] - y) ** 2; if (d < bd) { bd = d; b = k; } } return b; };
      const T = R['m_t_hair' + sd], a = R.m_h_ahoge, tx = sd === 'L' ? 781 : 879;
      if (T.root === undefined) { T.root = near(T, tdx(tx, TXA[sd]), tdy(300)); T.rootD = [T.q[T.root] - tdx(tx, TXA[sd]), T.q[T.root + 1] - tdy(300)]; }
      if (a.root === undefined) { a.root = near(a, fdx(858), fdy(252)); a.rootD = [a.q[a.root] - fdx(858), a.q[a.root + 1] - fdy(252)]; }
      const w = sstep(0, 1, tw), ex = (T.pos[T.root] - T.rootD[0] - a.pos[a.root] + a.rootD[0]) * w, ey = (T.pos[T.root + 1] - T.rootD[1] - a.pos[a.root + 1] + a.rootD[1]) * w;
      a.dirty = true; for (let k = 0; k < a.pos.length; k += 2) { a.pos[k] += ex; a.pos[k + 1] += ey; }
    }
  }
  gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.EQUAL, 1, 255); 
  gl.blendFuncSeparate(gl.ZERO, gl.SRC_COLOR, gl.ZERO, gl.ONE); gl.uniform1f(uMode, 2); gl.uniform1f(uAlpha, 0.8); gl.uniform1f(uBl, 1.5); gl.uniform3f(uSh, 0.965, 0.80, 0.80);
  gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);
  gl.uniform4f(uView, CX0 - 3 - p.yaw * 4, CY0 - 12 - p.pitch * 4, VW, VH);        // 그림자는 살짝 아래로
  if (tw > 0.5) R['m_t_hair' + sd].draw(R.tex['t_hair' + sd]); else for (const n of ['h_bangL', 'h_bangR', 'h_bangC']) R['m_' + n].draw(R.tex[n]);
  gl.uniform4f(uView, CX0, CY0, VW, VH); gl.uniform1f(uMode, 0); gl.uniform1f(uAlpha, 1);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.STENCIL_TEST);
  if (fA > 0) for (const n of HAIR_FRONT) drawA(R['m_' + n], R.tex[n], fA);
  if (tA > 0) { // 귀: 고개를 돌릴수록 옆머리 뒤에서 조금씩 나옴 (갑자기 생기지 않게). 귀 자리 뒤에는 머리카락
    const k = sstep(0.004, 0.33, 1 - st.res), o = (sd === 'L' ? -44 : 44) * (1 - k);
    warpHead(R['m_t_earb' + sd], 'hair', st, null, sd, 'turn' + sd, p.strands, rollH); drawA(R['m_t_earb' + sd], R.tex['t_earb' + sd], tA);
    warpHead(R['m_t_ear' + sd], 'hair', st, () => [o, 0], sd, 'turn' + sd, p.strands, rollH); drawA(R['m_t_ear' + sd], R.tex['t_ear' + sd], tA * sstep(0.03, 0.12, k));
    drawA(R['m_t_hair' + sd], R.tex['t_hair' + sd], tA);
  }
  if (tA > 0 && sd === 'R') for (const [n, ax, ay, ddx, ddy] of FLICKS) {
    const m = R['m_' + n], T = R.m_t_hairR;
    if (m.near === undefined) { let bd = 1e9; for (let k = 0; k < T.bx.length; k++) { const d = (T.bx[k] - fdx(ax)) ** 2 + (T.by[k] - fdy(ay)) ** 2; if (d < bd) { bd = d; m.near = k; } } }
    const res = st.res, ex = (T.ex[m.near] + ddx) * (1 - res), ey = ddy * (1 - res);
    const off = [ex, ey]; warpHead(m, 'hair', st, () => off, undefined, 'crown', p.strands, rollH);
    drawA(m, R.tex[n], tA);
  }
  R.m_h_ahoge.draw(R.tex.h_ahoge);
  drawArms(p, B);
  // 여우: 어깨에 발을 붙이고, 몸이 움직이면 윗몸만 살짝 늦게 따라옴
  const [bx, by, bw, bh] = R.meta.parts.bird;
  const fx = bx + bw * 0.42, fy = by + bh * 0.86, sq = p.bird_sq || 0, lean = p.fox_lean || 0;
  { // 여우 귀·꼬리는 앞머리처럼 흔들림
    const q = R.mBird.q, o = R.mBird.pos, FM = strandMap(R.mBird, 'fox'); R.mBird.dirty = true;
    for (let k = 0; k < q.length; k += 2) {
      const d = strandAt(FM, p.strands && p.strands.fox, 0, k / 2);
      let ux = q[k] + d[0], uy = q[k + 1] + d[1]; const h = clamp((fy - uy) / (bh * 0.86), 0, 1.2);
      ux = fx + (ux - fx) * (1 + sq * 0.5) + lean * h * h * bh; uy = fy + (uy - fy) * (1 - sq);
      const r = B.at(ux, uy, fx, fy); o[k] = r[0]; o[k + 1] = r[1];
    }
    R.mBird.draw(p.fox_blink ? R.tex.bird_blink : R.tex.bird);
  }
  if (R.lateArms.length) {
    gl.clearStencil(0); gl.clear(gl.STENCIL_BUFFER_BIT);
    markStencil(() => {
      R.m_torso.draw(R.tex.torso); R.m_jacket.draw(R.tex.jacket); R.mNeck.draw(R.tex.neck); headM.draw(headT); R.mBird.draw(R.tex.bird); for (const a of R.lateArms) R['m_armU' + a[0]].draw(R.tex['armUH' + a[0]]);
      if (tw > 0.5) { R['m_t_hair' + sd].draw(R.tex['t_hair' + sd]); R['m_t_back' + sd].draw(R.tex['t_back' + sd]); } else for (const n of HAIR_FRONT) R['m_' + n].draw(R.tex[n]);
    });
  }
  R.lateArms.sort((a) => (a[0] === p.handFront ? 1 : -1)); for (const f of R.lateArms) f[1]();     // 든 팔과 손은 맨 앞 (겹치면 앞 손이 나중에)
}

// ------------------------------------------------------------ 움직임
// 손목이 갈 수 있는 자리: 얼굴 높이·옆 끝으로 갈수록 덜 따라가서 팔이 늘어나지 않음
function handSoft(T) {
  if (T[1] < 1040) T[1] = 1040 - 235 * Math.tanh((1040 - T[1]) / 300);
  if (T[0] < 470) T[0] = 470 - 250 * Math.tanh((470 - T[0]) / 330);
  T[0] = Math.min(T[0], 1010); T[1] = Math.min(T[1], 1640);
}
function restParams() {
  return { acc: 0, puff: 0, joy: 0, pout: 0, sad: 0, time: 0, pad: 0, turnW: 0, turnS: 'L', smile_eye: 0, m_smile: 0, m_frown: 0, m_x: 0, m_sa: 0, m_up: 0, m_press: 0, m_round: 0, m_wide: 0, hl_x: 0, hl_y: 0, body_yaw: 0, body_pitch: 0, hip_x: 0, cloth: 0, fox_lean: 0, arm: null, strands: null, yaw: 0, pitch: 0, head_roll: 0, head_x: 0, head_y: 0, body_x: 0, body_roll: 0, breath: 0,
    eye_L: 1, eye_R: 1, m_smile: 0, gaze_x: 0, gaze_y: 0, brow: 0, brow_a: 0, mouth: 0,
    hair_dx: 0, hair_dy: 0, rib_dx: 0, rib_dy: 0, bird_hop: 0, bird_sq: 0, bird_rot: 0 };
}
// 떨림 거르기 [가만히 있을 때 세기(Hz), 움직일수록 풀어 주는 정도]
const CAM_CUT = { yaw: [1.3, 5, 0.5], pitch: [1.1, 5, 0.5], head_roll: [1.3, 26, 0.12], head_x: [1.2, 0.16, 18], head_y: [1.2, 0.16, 18], gaze_x: [2.2, 5, 9], gaze_y: [2.0, 5, 9], brow: [1.6, 4, 9] }, LEAD = 0.75;      // 셋째: 이보다 빠를 때만 LEAD만큼 앞질러 봄(늦음 줄이기)
const CAM_FAST = { eye_L: 1, eye_R: 1, mouth: 1, m_press: 1, m_round: 1, m_wide: 1, m_up: 1 };      // 깜빡임·입은 늦으면 안 되니 빨리
const NKEYS = ['yaw', 'pitch', 'roll', 'cx', 'cy', 'gx', 'gy', 'brow', 'earL', 'earR', 'smile', 'cornerY', 'mouthW', 'bd', 'bi'];
class Motion {
  constructor() {
    this.p = restParams(); this.neutral = null; this.calib = [];
    this.idleGaze = [0, 0]; this.nextGaze = 0; this.nextBlink = 2; this.blinkT = -1;
    this.hair = [0, 0, 0, 0]; this.rib = [0, 0, 0, 0];
    this.birdNext = 3; this.birdT = -1; this.birdHops = 0; this.birdDir = 1; this.trackW = 0;
    this.puffLock = false;                                   // 볼빵빵 고정
    this.face = '';                                          // 고른 표정: '' | 'joy' | 'pout' | 'sad'
    this.auto = true; this.af = { joy: 0, jOn: false, jT: 0, pOn: false, pT: 0, pf: 0, g: 0, P: 0, raw: null, h: [], rest: null, on: 0 };      // 내 표정 따라 기쁨·볼빵빵
    this.eyeV = { eye_L: 0, eye_R: 0 }; this.hl = [0, 0, 0, 0];
    this.voice = null;                                       // [크기, 오, 이] 마이크
    this.sp = null;                                          // 가닥마다 스프링
    this.rs = null; this.tw = null; this.hs = null;          // 추적값 사이 잇기
  }
  // 손: 새 추적값이 오면 떨림을 거르고, 다음 값이 올 때까지 남은 시간에 고르게 나눠 움직임 (추적이 1초에 10번이어도 안 끊겨 보임)
  handSample(h, q, T, tg, size, now, dt) {
    const c = h.c || (h.c = { q: null, t: now, iv: 0.07, end: 0, v: [0, 0], g: null });
    if (q !== c.q || !c.g) {
      const gap = Math.max(now - c.t, 1e-3), fresh = !c.g || gap > 0.5; if (!fresh) c.iv += (Math.min(gap, 0.25) - c.iv) * (gap > c.iv ? 0.35 : 0.2);
      if (fresh) { c.g = { T: T.slice(), pose: copyPose(tg), size }; c.v = [0, 0]; if (!c.now || h.u <= 0) c.now = { T: T.slice(), pose: copyPose(tg), size }; }
      else {
        const sp = Math.hypot(c.v[0], c.v[1]), a = 1 - Math.exp(-gap * 6.283 * (1.5 + 0.011 * sp));
        for (const i of [0, 1]) { c.v[i] += ((T[i] - c.g.T[i]) / gap - c.v[i]) * (1 - Math.exp(-gap * 14)); c.g.T[i] += (T[i] - c.g.T[i]) * a; }
        filterPose(c.g.pose, tg, gap); c.g.size += (size - c.g.size) * (1 - Math.exp(-gap / 0.3));
      }
      c.q = q; c.t = now; c.end = now + Math.min(c.iv, 0.2) * 1.06;
    }
    const k = Math.min(1, dt / Math.max(c.end - now, dt)), n = c.now;
    const ld = LEAD * Math.min(c.iv, 0.18) * (1 - Math.exp(-((Math.hypot(c.v[0], c.v[1]) / 120) ** 2)));
    for (const i of [0, 1]) n.T[i] += (c.g.T[i] + c.v[i] * ld - n.T[i]) * k; n.size += (c.g.size - n.size) * k; mixPose(n.pose, c.g.pose, k);
    return n;
  }
  recalibrate() { this.neutral = null; this.calib = []; this.skip = 0; }
  // 볼 부풂 기본 기준 만들기 (pts: 무표정 때 얼굴 점들)
  setPuffBase(pts) { const a = this.af; this.gen = pts.length > 3 ? genProf(pts) : null; a.h = []; a.rest = null; a.pOn = false; a.pT = a.on = 0; }
  // 평소 얼굴: 최근 12초 동안 입 다물고 편히 있던 때의 점수. 가만히 있는 얼굴은 점수가 어떻든 '안 부푼 얼굴'로 봄
  puffRest(now, raw, P, S, l, turn) {
    const a = this.af, h = a.h, last = h[h.length - 1];
    if (last && raw.sz && turn < 0.2 && Math.abs(raw.sz / a.rest0 - 1) > 0.14) { h.length = 0; a.rest = null; }            // 폰을 확 당기거나 밀면 새로 봄
    if (h.length && now - h[h.length - 1].t < 0.1) return;
    if (!h.length) a.rest0 = raw.sz || 1;
    h.push({ t: now, P, S, l }); while (h[0].t < now - 12) h.shift();
    if (h.length < 9) return;
    const at = (f, q) => { const v = h.map(f).sort((x, y) => x - y); return v[Math.floor((v.length - 1) * q)]; }, c = (o) => o.S + 0.5 * o.l;
    a.rest = { P: at((o) => o.P, 0.4), S: at((o) => o.S, 0.4), l: at((o) => o.l, 0.4), sp: clamp(at(c, 0.75) - at(c, 0.25) - 0.15, 0, 0.25) };
    a.rest0 += (raw.sz - a.rest0) * 0.1 || 0;
    { const v = h.filter((o) => o.t > now - 2.5).map((o) => o.P).sort((x, y) => x - y); if (v.length > 12) a.rest.P = Math.min(a.rest.P, v[Math.floor(v.length * 0.6)]); }      // 내 기준 점수가 내려앉으면 빨리 따라감
  }
  // 내 표정 → 기쁨·볼빵빵. 잠깐 스치는 표정·말하는 입에는 안 켜지게, 조금 이어질 때만 켜고 끄는 선은 더 낮게
  autoFace(raw, n, smile, dt, now) {
    const a = this.af, hold = (on, up, down, tUp, tDown, key) => { a[key] = (on ? down : up) ? a[key] + dt : 0; return a[key] >= (on ? tDown : tUp) ? (a[key] = 0, !on) : on; };
    const turn = Math.abs(raw.yaw - n.yaw), my = faceProf && faceProf.pf;
    if (raw !== a.raw) {
      a.raw = raw; a.pf = a.g = a.P = 0;
      if (raw.f3 && this.gen) {
        const P = my ? puffScore(raw.f3, my) : 0, S = puffScore(raw.f3, this.gen), l = lipAmt(raw);
        if (!a.pOn && turn < 0.35 && (raw.jaw || 0) < 0.12 && (raw.smile || 0) < 0.3 && (raw.funnel || 0) < 0.15) this.puffRest(now, raw, P, S, l, turn);
        const o = a.rest; if (o) { a.P = P; a.pf = P - o.P; a.g = genScore(raw, S - o.S, l - o.l) - o.sp; }
      }
    }
    // 켜기: 평소보다 확 부풀었을 때만 (내 얼굴로 잰 기준이 있으면 그 기준으로도 부푼 얼굴이어야 함). 끄기: 입을 벌리거나 볼이 꺼졌을 때
    const shut = (raw.jaw || 0) < 0.25 && (raw.mg || 0) < 0.05, side = turn > 0.22;
    const up = my ? (a.P > 0.25 || a.g > 0.5) && (a.pf > 0.55 || a.g > 0.8) : a.g > 0.56, low = side ? a.pf < 0.1 && a.g < 0.12 : a.pf < 0.36 && a.g < (my ? 0.5 : 0.32);
    a.pOn = hold(a.pOn, up && shut && turn < 0.6, low || !shut, (my && a.pf > 0.55 ? 0.18 : 0.35) + (side ? 0.15 : 0), shut ? (side ? 0.9 : 0.15) : 0.1, 'pT');
    a.on = a.pOn ? a.on + dt : 0;
    if (a.on > (a.P > 0.5 ? 30 : 12)) { a.pOn = false; a.on = a.pT = 0; a.h = []; a.rest = null; }      // 너무 오래 켜져 있으면 잘못 본 것: 지금 얼굴을 평소 얼굴로
    a.jOn = hold(a.jOn, smile > 0.5, smile < 0.3, 0.2, 0.15, 'jT');
    a.joy = a.jOn && !a.pOn ? sstep(0.25, 0.7, smile) : 0;
  }
  ease(k, target, dt, tau) { this.p[k] += (target - this.p[k]) * (1 - Math.exp(-dt / Math.max(tau, 1e-4))); }
  spring(s, ax, ay, k, c, dt) {
    for (let i = 0; i < 2; i++) {
      const h = dt / 2;
      s[2] += (k * (ax - s[0]) - c * s[2]) * h; s[3] += (k * (ay - s[1]) - c * s[3]) * h;
      s[0] += s[2] * h; s[1] += s[3] * h;
    }
  }
  update(raw, have, now, t, dt, mirror) {
    const p = this.p;
    if (!this.ip) this.ip = { yaw: [0, 0, 0], pitch: [0, 0, 0], head_roll: [0, 0, 0], head_x: [0, 0, 0], next: now + 1.2, at: 0, pend: null, look: [0, 0] };
    const ip = this.ip, rnd = (a, b) => a + Math.random() * (b - a);
    if (now > ip.next) {
      const r = Math.random(), sd = Math.random() < 0.5 ? -1 : 1;
      ip.pend = r < 0.42 ? [rnd(-0.1, 0.1), rnd(-0.08, 0.1), rnd(-0.03, 0.03), rnd(-4, 4)]
        : r < 0.78 ? [sd * rnd(0.22, 0.6), rnd(-0.16, 0.2), sd * rnd(-0.02, 0.05), sd * rnd(0, 8)] : [sd * rnd(0, 0.16), rnd(-0.05, 0.16), sd * rnd(0.05, 0.12), sd * rnd(2, 9)];
      ip.look = [clamp(ip.pend[0] * 1.5, -0.8, 0.8), clamp(ip.pend[1] * 1.6, -0.4, 0.4)];
      ip.at = now + 0.16; ip.next = now + rnd(2.2, 5.6);          // 눈이 먼저, 고개는 조금 뒤에
      if (!have && this.blinkT < 0 && Math.abs(ip.pend[0] - ip.yaw[0]) > 0.25 && Math.random() < 0.6) this.blinkT = now;
    }
    if (ip.pend && now > ip.at) { ip.yaw[2] = ip.pend[0]; ip.pitch[2] = ip.pend[1]; ip.head_roll[2] = ip.pend[2]; ip.head_x[2] = ip.pend[3]; ip.pend = null; }
    for (const k of ['yaw', 'pitch', 'head_roll', 'head_x']) { const a = ip[k]; for (let i = 0; i < 2; i++) { const h = dt / 2; a[1] += (16 * (a[2] - a[0]) - 6.6 * a[1]) * h; a[0] += a[1] * h; } }
    if (now > this.nextGaze) {
      this.idleGaze = Math.random() < 0.55 ? [0, 0] : [rnd(-0.28, 0.28), rnd(-0.18, 0.14)];
      this.nextGaze = now + rnd(0.7, 2.6);
    }
    const lk = Math.max(0, 1 - Math.max(0, now - ip.at) / 1.6);      // 고개가 다 돌면 눈은 다시 가운데로
    const idle = { yaw: ip.yaw[0] + 0.02 * Math.sin(t * 0.6), pitch: ip.pitch[0] + 0.018 * Math.sin(t * 0.47 + 1),
      head_roll: ip.head_roll[0] + 0.006 * Math.sin(t * 0.4 + 0.5), head_x: ip.head_x[0] + 1.2 * Math.sin(t * 0.33), head_y: 0,
      gaze_x: clamp(ip.look[0] * lk + this.idleGaze[0], -0.9, 0.9), gaze_y: clamp(ip.look[1] * lk + this.idleGaze[1], -0.5, 0.5), brow: 0, brow_a: 0, mouth: 0, smile_eye: 0, m_round: 0, m_wide: 0, m_smile: 0, m_frown: 0, m_x: 0, m_sa: 0, m_up: 0, m_press: 0 };
    if (now > this.nextBlink && this.blinkT < 0) this.blinkT = now;
    let bo = 1;
    if (this.blinkT >= 0) {
      const e = now - this.blinkT;
      if (e < 0.07) bo = 1 - e / 0.07; else if (e < 0.13) bo = 0; else if (e < 0.26) bo = (e - 0.13) / 0.13;
      else { this.blinkT = -1; this.nextBlink = now + 1.8 + Math.random() * 3.7; if (Math.random() < 0.15) this.nextBlink = now + 0.25; }
    }
    idle.eye_L = idle.eye_R = bo;
    const sg = mirror ? 1 : -1;
    let cam = null;
    if (have) {
      if (!this.neutral) {
        // 표정을 짓고 있는 순간은 기준으로 안 삼음 (계속 그러면 그게 평소 얼굴)
        const plain = (raw.jaw || 0) < 0.25 && (raw.smile || 0) < 0.5 && (raw.pucker || 0) < 0.45 && (raw.rollU || 0) < 0.4;
        if (raw !== this.lastCal) { this.lastCal = raw; if (plain || (this.skip = (this.skip || 0) + 1) > 25) this.calib.push(raw); }
        if (this.calib.length >= 12) {
          this.neutral = {};
          for (const k of NKEYS) { const a = this.calib.map((c) => c[k]).sort((x, y) => x - y); this.neutral[k] = a[a.length >> 1]; }
          this.setPuffBase(this.calib.map((c) => c.f3).filter(Boolean));
        }
      }
      const n = this.neutral || raw;
      const wide = 0.3 * sstep(0.15, 0.5, raw.wide || 0);          // 놀라면 눈 크게
      const { cL, cR, wink } = eyeClose(raw, n);
      let oL = 1 - cL, oR = 1 - cR;
      const sg1 = smileGate(raw, n);
      this.autoFace(raw, n, sg1.smile / (faceProf && faceProf.smile ? 0.8 : 1), dt, now);
      oL += wide * sstep(0.9, 1, oL); oR += wide * sstep(0.9, 1, oR);
      if (!mirror) [oL, oR] = [oR, oL];
      cam = {
        yaw: clamp((raw.yaw - n.yaw) / 0.5, -1.2, 1.2) * sg,
        pitch: clamp((raw.pitch - n.pitch) / 0.16, -1.2, 1.2),
        head_roll: clamp(raw.roll - n.roll, -0.3, 0.3) * 0.85 * sg,
        head_x: clamp((raw.cx - n.cx) * 170, -32, 32) * sg,
        head_y: clamp((raw.cy - n.cy) * 110, -22, 22),
        gaze_x: clamp((raw.gx - n.gx) / 0.30, -1, 1) * sg,
        gaze_y: clamp((raw.gy - n.gy) * 2.2, -1, 1),
        brow: clamp((raw.brow - n.brow) * 2.2, -0.6, 1), brow_a: clamp(((raw.bd || 0) - (n.bd || 0)) * 1.5 - ((raw.bi || 0) - (n.bi || 0)) * 1.2, -1, 1),
        mouth: Math.max(sstep(0.04, 0.42, raw.jaw), sstep(0.012, 0.11, raw.mg)),
        eye_L: oL, eye_R: oR,
        smile_eye: 0,
        m_smile: sstep(0.15, 0.7, sg1.smile),
        m_frown: sstep(0.15, 0.6, raw.frown || 0),
        m_x: clamp((raw.mx || 0) * 2.2, -1, 1) * sg,
        m_sa: clamp((sstep(0.1, 0.7, raw.smR || 0) - sstep(0.1, 0.7, raw.smL || 0)) * sg1.k, -1, 1) * sg,
        m_up: sstep(0.1, 0.5, raw.up || 0),
        m_press: sstep(0.2, 0.7, raw.press || 0) * (1 - sstep(0.1, 0.3, raw.jaw || 0)),
        m_round: sstep(0.15, 0.5, Math.max(raw.funnel || 0, raw.pucker || 0)),
        m_wide: sstep(0.25, 0.6, Math.max(sg1.smile, sg1.stretch * 1.3)),
      };
    }
    if (have) {
      const c = this.rs || (this.rs = { raw: null, t: now, iv: 0.05, end: 0, f: {} });
      if (raw !== c.raw || !this.tw) {                          // 새 추적값: 떨림만 걸러 내고 목표로 삼음
        const gap = now - c.t, fresh = !this.tw || gap > 0.5; if (!fresh && c.raw) c.iv += (Math.min(gap, 0.25) - c.iv) * (gap > c.iv ? 0.35 : 0.2);
        for (const k in CAM_CUT) { const o = c.f[k], x = cam[k]; if (fresh || !o) { c.f[k] = [x, 0]; continue; } o[1] += ((x - o[0]) / gap - o[1]) * (1 - Math.exp(-gap * 14)); const [lo, up] = CAM_CUT[k]; o[0] += (x - o[0]) * (1 - Math.exp(-gap * 6.283 * (lo + up * Math.abs(o[1])))); }
        c.raw = raw; c.t = now; c.end = now + Math.min(c.iv, 0.16) * 1.06; if (fresh) this.tw = { ...cam };
      }
      const left = c.end - now, all = Math.min(1, dt / Math.max(left, dt)), fast = Math.min(1, dt / Math.max(left - Math.max(0, c.iv - 0.045), dt));
      for (const k in cam) { const o = c.f[k], g = o ? o[0] + o[1] * LEAD * Math.min(c.iv, 0.16) * (1 - Math.exp(-((o[1] / CAM_CUT[k][2]) ** 2))) : cam[k]; this.tw[k] += (g - this.tw[k]) * (CAM_FAST[k] ? fast : all); }
      cam = this.tw;
    } else { this.tw = null; this.af.jOn = this.af.pOn = false; this.af.joy = this.af.jT = this.af.pT = 0; }
    this.trackW += ((have ? 1 : 0) - this.trackW) * (1 - Math.exp(-dt / (have ? 0.25 : 0.8)));
    const w = this.trackW, tgt = {};
    for (const k in idle) tgt[k] = have ? idle[k] * (1 - w) + cam[k] * w : idle[k];
    if (have && w > 0.6) { tgt.eye_L = cam.eye_L; tgt.eye_R = cam.eye_R; }
    tgt.yaw = YAW_MAX * Math.tanh(tgt.yaw / YAW_MAX);           // 끝에서 딱 막히지 않고 서서히 멈춤
    // 표정: 서서히 바뀌고, 고개·눈은 내 움직임 위에 살짝만 얹음
    p.time = t;
    const puffOn = this.puffLock || (this.auto && this.af.pOn), au = this.auto && !this.face && !puffOn;      // 볼빵빵은 어느 표정에서나, 기쁨은 고른 표정이 없을 때만
    for (const k of ['joy', 'pout', 'sad']) { const g = this.face === k ? 1 : au && k === 'joy' ? this.af.joy : 0, v = p[k] + (g - p[k]) * (1 - Math.exp(-dt / (g ? 0.11 : 0.14))); p[k] = Math.abs(v - g) < 0.002 ? g : v; }
    if (p.joy + p.pout + p.sad > 0) {
      const { joy, pout, sad } = p, k = 1 - sstep(0.15, 0.7, Math.abs(tgt.yaw));      // 이미 고개를 돌렸으면 덜 얹음
      tgt.yaw -= 0.2 * pout * k; const jh = this.face === 'joy' ? joy : 0; tgt.head_roll += (-0.03 * jh - 0.05 * pout + 0.03 * sad) * (0.4 + 0.6 * k); tgt.pitch += -0.05 * jh + 0.05 * pout + 0.16 * sad;
      tgt.gaze_x = clamp(tgt.gaze_x * (1 - 0.35 * pout) + 0.6 * pout * k, -1, 1); tgt.gaze_y = clamp(tgt.gaze_y - 0.05 * pout + 0.35 * sad, -1, 1);
    }
    tgt.puff = puffOn ? 1 : 0;
    if (puffOn) { tgt.mouth = 0; tgt.m_round = 0; tgt.m_wide = 0; tgt.m_smile = 0; tgt.m_frown = 0; tgt.m_up = 0; tgt.m_press = 0; }
    // 마이크: 카메라 입과 목소리 입 중 큰 쪽
    if (this.voice && !puffOn) {
      const [lv, vr, vw, vp] = this.voice;
      if (vp > tgt.m_press) tgt.m_press = vp;                 // ㅁㅂㅍ: 소리 사이 입술 딱 붙임
      if (lv > tgt.mouth) {
        tgt.mouth = lv * 0.9;
        const g = sstep(0.05, 0.3, lv);
        tgt.m_round = Math.max(tgt.m_round, vr * g);
        tgt.m_wide = Math.max(tgt.m_wide, vw * g * (1 - vr));
      }
    }
    const taus = { yaw: 0.05, pitch: 0.05, head_roll: 0.055, head_x: 0.07, head_y: 0.07, gaze_x: 0.035, gaze_y: 0.045,
      brow: 0.08, brow_a: 0.1, mouth: 0.05, eye_L: 0.025, eye_R: 0.025, smile_eye: 0.18, m_round: 0.07, m_wide: 0.07, m_smile: 0.1, m_frown: 0.12, m_x: 0.1, m_sa: 0.1, m_up: 0.08, m_press: 0.04, puff: 0.12 };
    const calm = { yaw: 0.07, pitch: 0.09, head_roll: 0.022, head_x: 3, head_y: 3, gaze_x: 0.12, gaze_y: 0.14, brow: 0.12 };   // 이보다 작은 움직임은 떨림으로 봄
    for (const k in taus) if (k !== 'eye_L' && k !== 'eye_R') { const c = calm[k], e = c ? (tgt[k] - p[k]) / c : 9; this.ease(k, tgt[k], dt, taus[k] * (1 + 1.3 * Math.exp(-e * e))); }
    // 눈 뜨고 감기: 살짝 튕기는 스프링 (깜빡임 끝에 통통)
    for (const k of ['eye_L', 'eye_R']) {
      let v = this.eyeV[k];
      for (let i = 0; i < 3; i++) { const h = dt / 3; v += (1400 * (tgt[k] - p[k]) - 42 * v) * h; p[k] += v * h; }
      p[k] = clamp(p[k], 0, 1.3); this.eyeV[k] = v;
    }
    // 하이라이트: 눈동자보다 살짝 늦게 따라옴 + 반짝
    { const hx = p.gaze_x * 11 + p.yaw * 6, hy = p.gaze_y * 9 + p.pitch * 3;
      this.spring(this.hl, hx, hy, 140, 9, dt);
      p.hl_x = clamp((this.hl[0] - hx) * 0.6, -4, 4) + 0.35 * Math.sin(t * 2.7);
      p.hl_y = clamp((this.hl[1] - hy) * 0.6, -3, 3) + 0.25 * Math.sin(t * 2.1 + 1); }
    // 상체: 고개보다 한 박자 늦게 따라오고, 멈출 때 살짝 지나쳤다 돌아옴
    { const hv = (s) => { const h = this.hd && this.hd[s]; return h && h.pos && h.u > 0 ? [sstep(0, 1, h.u), (864 - h.pos[0] - 300) / 300, (1040 - h.pos[1]) / 235] : [0, 0, 0]; }, L = hv('L'), Q = hv('R');
      const lx = (Q[0] * clamp(Q[1], -1, 1) - L[0] * clamp(L[1], -1, 1)), up = L[0] * (0.6 + 0.4 * clamp(L[2], 0, 1)) - Q[0] * (0.6 + 0.4 * clamp(Q[2], 0, 1));
      this.arm2 = [lx, up]; }
    if (!this.bs) this.bs = { body_x: [0, 0], body_roll: [0, 0], body_yaw: [0, 0], body_pitch: [0, 0], hip_x: [0, 0] };
    const bt = { body_x: [p.head_x * 0.85 + p.yaw * 8 + this.arm2[0] * 5, 95, 13], body_roll: [p.head_roll * 0.30 + p.yaw * 0.022 + p.head_x * 0.0016 + this.arm2[1] * 0.017, 62, 9.5],
      body_yaw: [clamp(p.yaw * 0.95 + p.head_x * 0.004 + this.arm2[0] * 0.07, -0.9, 0.9), 52, 8.8], body_pitch: [p.pitch * 0.55, 60, 10], hip_x: [-p.head_roll * 26 - p.yaw * 5 - p.head_x * 0.18, 34, 8] };
    for (const k in bt) {
      const b = this.bs[k], [g, kk, cc] = bt[k];
      for (let i = 0; i < 3; i++) { const h = dt / 3; b[1] += (kk * (g - b[0]) - cc * b[1]) * h; b[0] += b[1] * h; }
      p[k] = b[0];
    }
    { // 돌린 그림으로 바꿀지: 켜는 각도와 끄는 각도를 달리해서 경계에서 깜빡이지 않게
      const a = yawAngle(p.yaw), va = this.pa === undefined || dt <= 0 ? 0 : clamp((a - this.pa) / dt, -6, 6); this.pa = a;
      this.va = (this.va || 0) + (va - (this.va || 0)) * Math.min(1, dt * 25);
      const side = a < 0 ? 'L' : 'R', aa = Math.abs(a), ahead = aa + Math.sign(a) * this.va * 0.05;
      if (p.turnW <= 0) p.turnS = side;
      this.turnOn = side === p.turnS && (this.turnOn ? ahead > SWITCH_OFF : ahead > SWITCH_ON);
      p.turnW = clamp(p.turnW + (this.turnOn ? dt : -dt) / 0.42 * (1 + 2.3 * Math.abs(this.va)), 0, 1);      // 천천히 돌리면 천천히 바뀜
      // 바뀌는 동안은 정면 그림과 같은 모양으로 있다가, 다 바뀐 다음에 옆모습으로 서서히 변함 (두 그림이 겹쳐 비쳐 보이지 않게)
      { const m = this.turnOn && p.turnW >= 1 ? sstep(SWITCH, TKEY, aa) : 0, o = p.turnM || 0; p.turnM = o + (m - o) * (1 - Math.exp(-dt / (m < o ? 0.03 : 0.10))); }
      // 고개는 옆으로만 미끄러지지 않고 살짝 숙이며 아래로 둥글게 돌고, 정수리는 턱보다 조금 늦게 따라옴
      if (!this.tn) this.tn = [0, 0, 0, 0]; const T = this.tn, gd = 0.115 * Math.tanh(Math.abs(this.va) * 0.55), gr = clamp(-0.050 * this.va, -0.075, 0.075);
      for (let i = 0; i < 3; i++) { const h = dt / 3; T[1] += (170 * (gd - T[0]) - 21 * T[1]) * h; T[0] += T[1] * h; T[3] += (120 * (gr - T[2]) - 13 * T[3]) * h; T[2] += T[3] * h; }
      p.dip = T[0]; p.drag = T[2];
    }
    fullK += clamp((fullBody ? 1 : 0) - fullK, -dt / 0.5, dt / 0.5); feetK += clamp((feet ? 1 : 0) - feetK, -dt / 0.5, dt / 0.5);
    p.pad += clamp((showPad ? 1 : 0) - p.pad, -dt / 0.6, dt / 0.6);
    { // 손: 보이면 팔이 올라오고, 안 보이면 잠깐 기다렸다 내려감
      if (!this.hd) this.hd = { L: { u: 0, pos: null, pose: null, size: 1, gone: 9 }, R: { u: 0, pos: null, pose: null, size: 1, gone: 9 } };
      const show = p.pad < 0.01 && !showPad ? this.handIn : null; let kk = 0;
      for (const s of ['L', 'R']) {
        const h = this.hd[s], q = show && show[mirror ? s : s === 'L' ? 'R' : 'L'];
        if (q && !q.pose && (show.two || q.heart)) q.pose = { ...(show.two ? HEART.two : HEART.one) };
        // 손가락은 못 봤지만 손목이 확실히 보이면 편한 손 모양으로 올림
        if (q && !q.pose && !(h.pose && h.u > 0)) { h.wait = (h.wait || 0) + dt; if (h.wait > 0.5 && q.sure > 0.85 && q.down < 2.3) q.pose = makePose('relax', facing(q.dir)); } else h.wait = 0;
        if (q && (q.pose || (h.pose && h.u > 0))) {
          h.gone = 0;
          const T = [HAND.cx - HAND.kx * q.out, HAND.cy + HAND.ky * (q.down < 1.5 ? q.down : 1.5 + (q.down - 1.5) * 0.66)]; handSoft(T);
          let tg = q.pose; if (tg) h.last = tg; else { const b = h.last || h.pose; tg = { R: spinZ(b.R, clamp(q.turn || 0, -1.2, 1.2)), f: b.f, th: b.th }; }   // 가려진 손: 손가락은 그대로, 자리와 각도만 몸을 따라감
          // 손 하트: 모양은 정해 둔 하트로, 자리와 기울기는 카메라대로
          const two = show.two, hk = HAND.size * 1.12 / 0.9; h.one = !!q.heart && !two;
          if (two) {
            const D = -HEART.two.tip[0] * hk, yc = (HEART.two.tip[1] + HEART.two.thumb[1]) / 2 * hk, ml = mirror ? 1 : -1, tl = two.tilt * ml, c = Math.cos(tl), sn = Math.sin(tl), sg = s === 'R' ? 1 : -1;
            const CX = 864 + HAND.kx * clamp(two.x * ml, -1.1, 1.1), CY = clamp(HAND.cy + HAND.ky * (two.y < 1.5 ? two.y : 1.5 + (two.y - 1.5) * 0.66), 560, 1330), X = CX + c * D * sg - sn * yc, Y = CY + sn * D * sg + c * yc;
            T[0] = s === 'R' ? 1727 - X : X; T[1] = Y; tg = { ...HEART.two, R: spinZ(HEART.two.R, -tl * sg) };
          } else if (q.heart) {
            const m = [(HEART.one.tip[0] + HEART.one.thumb[0]) / 2 * hk, (HEART.one.tip[1] + HEART.one.thumb[1]) / 2 * hk], g = q.heart;
            T[0] = HAND.cx - HAND.kx * g.out + m[0]; T[1] = Math.min(HAND.cy + HAND.ky * (g.down < 1.5 ? g.down : 1.5 + (g.down - 1.5) * 0.66) + m[1], 1500); handSoft(T); tg = { ...HEART.one, R: spinZ(HEART.one.R, g.roll) };
          }
          h.two = clamp((h.two || 0) + (two ? dt : -dt) / 0.2, 0, 1);
          if (h.u <= 0 || !h.pose) { h.pos = T.slice(); h.pose = { R: tg.R.slice(), f: tg.f.map((v) => v.slice()), th: tg.th.map((v) => v.slice()) }; h.size = q.size || 1; h.fore = null; }
          const n = this.handSample(h, show, T, tg, two || h.one ? 1.12 : q.size || h.size, now, dt), a = 1 - Math.exp(-dt / (q.held ? 0.08 : 0.045));
          h.pos[0] += (n.T[0] - h.pos[0]) * a; h.pos[1] += (n.T[1] - h.pos[1]) * a; h.size += (n.size - h.size) * a;
          if (q.fore) { const v = [q.fore[0], q.fore[1], q.foreK, q.foreC]; if (!h.fore) h.fore = v; else { const k = 1 - Math.exp(-dt / 0.11); for (let i = 0; i < 4; i++) h.fore[i] += (v[i] - h.fore[i]) * k; } } else if (h.fore) h.fore[3] *= Math.exp(-dt / 0.3);
          mixPose(h.pose, n.pose, 1 - Math.exp(-dt / 0.04));
        } else h.gone += dt;
        const up = h.pose && h.gone < 0.35 && !showPad;
        h.u = clamp(h.u + (up ? dt / 0.42 : -dt / (showPad ? 0.3 : 0.5)), 0, 1); kk = Math.max(kk, h.u);
      }
      p.hands = this.hd; p.handFront = this.handFront || 'R'; p.handK = (p.handK || 0) + clamp((kk > 0 && (this.handIn || kk > 0.5) ? 1 : 0) - (p.handK || 0), -dt / 0.7, dt / 0.5);
      if (kk > 0 && showPad) p.pad = 0;                         // 손을 다 내린 다음에 패드를 듦
    }
    { const u = (t / 3.9) % 1; p.breath = u < 0.42 ? -Math.cos(Math.PI * u / 0.42) : Math.cos(Math.PI * (u - 0.42) / 0.58); }   // 들이쉬기는 빠르게, 내쉬기는 천천히
    { // 팔: 어깨 → 팔꿈치 → 손목 순서로 늦게 따라오는 추
      const S = p.body_x + p.body_yaw * 26 - p.body_roll * 520;                 // 어깨가 옆으로 간 거리
      if (!this.as) this.as = [[S, 0], [S, 0], [S, 0], [S, 0]];
      const sp = [[90, 16], [80, 15], [75, 14], [60, 11]];          // 출렁이지 않게: 살짝 늦게 따라왔다가 되튐 거의 없이 멈춤
      let from = S; const lag = [];
      for (let n = 0; n < 4; n++) {
        const a = this.as[n], tg = n === 3 ? S : from;
        for (let i = 0; i < 3; i++) { const h = dt / 3; a[1] += (sp[n][0] * (tg - a[0]) - sp[n][1] * a[1]) * h; a[0] += a[1] * h; }
        lag.push(a[0] - tg); if (n < 2) from = a[0];
      }
      const ro = p.body_roll, by = p.body_yaw, br = p.breath, q = (k, f, h) => Math.sin(t * f + h) * k;
      const mk = (g) => [                                          // g: 왼팔 +1, 오른팔 -1 (안쪽으로 접는 각도가 +)
        clamp(ARM2.restS + g * (lag[0] * 0.0024 + ro * 0.62 + by * 0.02) - 0.004 * br + q(0.002, 0.7, g), 0, 0.15),
        clamp(ARM2.restE + g * (lag[1] * 0.0030 + ro * 0.20) - 0.005 * br + q(0.004, 0.83, 2 + g), 0.08, 0.34),
        clamp(ARM2.restW + g * lag[2] * 0.0045 + q(0.008, 0.95, 4 + g), -0.12, 0.2)];
      p.arm = { L: mk(1), R: mk(-1) };
      p.cloth = clamp(lag[3] * 0.4, -8, 8);
      if (!this.fl) this.fl = [0, 0];
      const fx = p.body_x + p.body_yaw * 20 - ro * 560;
      for (let i = 0; i < 3; i++) { const h = dt / 3; this.fl[1] += (70 * (fx - this.fl[0]) - 7 * this.fl[1]) * h; this.fl[0] += this.fl[1] * h; }
      if (this.fb === undefined) this.fb = now + 2.5;
      p.fox_blink = now > this.fb && now < this.fb + 0.14 ? 1 : 0; if (now > this.fb + 0.14) this.fb = now + (Math.random() < 0.2 ? 0.16 : 2.4 + Math.random() * 4.5);
      p.fox_lean = clamp((this.fl[0] - fx) * 0.006, -0.12, 0.12) + 0.008 * Math.sin(t * 0.9);
    }
    const ax = p.head_x + p.yaw * 30 + p.body_x, ay = p.head_y + p.pitch * 9;
    this.spring(this.hair, ax, ay, 85, 8.5, dt);
    this.spring(this.rib, ax, ay, 42, 3.6, dt);
    p.hair_dx = clamp((this.hair[0] - ax) * 1.3, -18, 18);
    p.hair_dy = clamp((this.hair[1] - ay) * 1.0, -15, 15);
    p.rib_dx = clamp((this.rib[0] - ax) * 1.7, -38, 38);
    p.rib_dy = clamp((this.rib[1] - ay) * 1.2, -20, 20);
    // 머리카락 가닥마다 스프링: 머리가 움직이면 시간차로 따라옴
    if (!this.sp) { this.sp = {}; for (const k in STRANDS) this.sp[k] = STRANDS[k].map(() => [ax, ay, 0, 0]); }
    const offs = {};
    for (const k in STRANDS) {
      offs[k] = STRANDS[k].map(([, , , grp], i) => {
        let [kk, cc, gain, mx, amp, fq] = STRAND_GROUP[grp];
        const vr = ((i * 37 + (k === 'backhair' ? 5 : k.length)) % 10) / 10;
        kk *= 0.7 + 0.6 * vr; cc *= 0.85 + 0.3 * (1 - vr);         // 가닥마다 반동 속도 다르게
        const s = this.sp[k][i];
        for (let j = 0; j < 3; j++) {
          const h = dt / 3;
          s[2] += (kk * (ax - s[0]) - cc * s[2]) * h; s[3] += (kk * (ay - s[1]) - cc * s[3]) * h;
          s[0] += s[2] * h; s[1] += s[3] * h;
        }
        const ph = i * 1.7 + (k === 'backhair' ? 3 : k.length);
        const dx = clamp((s[0] - ax) * gain, -mx, mx) + amp * Math.sin(t * fq + ph);
        const dy = clamp((s[1] - ay) * gain * 0.6, -mx, mx) + (grp === 'ahoge' || grp === 'flick' ? amp * 0.6 * Math.sin(t * fq * 1.3 + ph) : 0);
        return [dx, dy];
      });
      const L = STRANDS[k], o = offs[k];
      offs[k] = L.map(([ti], i) => {
        let sx = 0, sy = 0, sw = 0;
        L.forEach(([tj], j) => { if (j === i) return; const w = Math.exp(-((ti[0] - tj[0]) ** 2 + (ti[1] - tj[1]) ** 2) / (STRAND_MIX * STRAND_MIX)); sx += w * o[j][0]; sy += w * o[j][1]; sw += w; });
        if (sw < 1e-6) return o[i];
        // 자기 움직임 + 이웃 가닥에 살짝 묶임
        return [STRAND_OWN * o[i][0] + (1 - STRAND_OWN) * sx / sw, STRAND_OWN * o[i][1] + (1 - STRAND_OWN) * sy / sw];
      });
    }
    p.strands = offs;
    let hop = 0, sq = 0, rot = 0;
    if (this.birdT < 0 && now > this.birdNext) {
      this.birdT = now; this.birdHops = Math.random() < 0.35 ? 2 : 1; this.birdDir = Math.random() < 0.5 ? -1 : 1;
    }
    if (this.birdT >= 0) {
      const e = now - this.birdT;
      if (e < 0.10) sq = 0.10 * Math.sin(e / 0.10 * Math.PI / 2);
      else if (e < 0.48) { const ph = (e - 0.10) / 0.38; hop = 15 * Math.sin(ph * Math.PI); sq = -0.07 * Math.sin(ph * Math.PI); rot = 0.10 * this.birdDir * Math.sin(ph * Math.PI); }
      else if (e < 0.66) { const ph = (e - 0.48) / 0.18; sq = 0.11 * Math.sin(ph * Math.PI) * (1 - ph * 0.3); }
      else { this.birdHops--; if (this.birdHops > 0) this.birdT = now; else { this.birdT = -1; this.birdNext = now + 3.5 + Math.random() * 5; } }
    }
    p.bird_hop = hop + 1.2 * Math.sin(t * 2 * Math.PI / 3.8 + 0.4);
    p.bird_sq = sq;
    p.bird_rot = rot - clamp(this.hair[2] * 0.002, -0.08, 0.08);
  }
}

// ------------------------------------------------------------ 얼굴 특징 (거울 좌표)
const d2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
// ------------------------------------------------------------ 내 얼굴 맞추기 (표정 재기)
const EKEYS = ['earL', 'earR', 'blinkL', 'blinkR'], SKEYS = ['smile', 'cornerY', 'mouthW', 'stretch', 'jaw', 'mg'];
const SCALE = { blinkL: 0.6, blinkR: 0.6, smile: 0.45, cornerY: 0.06, mouthW: 0.09, stretch: 0.5, jaw: 0.4, mg: 0.09 };
// x를 두 표정(u, v)의 섞임으로 풀기: x ≈ a·u + b·v
function mix2(x, u, v) {
  let uu = 1e-6, vv = 1e-6, uv = 0, xu = 0, xv = 0;
  for (let i = 0; i < x.length; i++) { uu += u[i] * u[i]; vv += v[i] * v[i]; uv += u[i] * v[i]; xu += x[i] * u[i]; xv += x[i] * v[i]; }
  uu *= 1.02; vv *= 1.02;
  const D = uu * vv - uv * uv;
  return { a: (xu * vv - xv * uv) / D, b: (xv * uu - xu * uv) / D, cos: uv / Math.sqrt(uu * vv) };
}
const eyeVec = (r, o) => [(o.earL - r.earL) / o.earL, (o.earR - r.earR) / o.earR, (r.blinkL - o.blinkL) * SCALE.blinkL, (r.blinkR - o.blinkR) * SCALE.blinkR];
const smVec = (r, o) => SKEYS.map((k) => ((r[k] || 0) - o[k]) / SCALE[k]);
// 잰 값 5개(무표정·한쪽 윙크·반대쪽 윙크·아·웃음) → 내 얼굴 기준. 못 쓰는 값이면 bad에 이유
function makeProfile(m) {
  const o = m[0]; let L = eyeVec(m[1], o), R = eyeVec(m[2], o), bad = [];
  if ((L[0] - L[1]) < (R[0] - R[1])) [L, R] = [R, L];          // 어느 쪽을 먼저 감았든 알아서 맞춤
  const dl = L[0] - L[1], dr = R[1] - R[0];
  const wink = dl > 0.06 && dr > 0.06 && dl + dr > 0.2 && mix2(L, L, R).cos < 0.96;
  if (!wink) bad.push('윙크');
  const A = smVec(m[3], o), S = smVec(m[4], o);
  const len = (v) => Math.sqrt(v.reduce((q, z) => q + z * z, 0));
  const smile = len(S) > 0.6 && len(A) > 0.6 && mix2(S, A, S).cos < 0.93;
  if (!smile) bad.push('아·웃음');
  return { v: 1, o, L, R, A, S, wink, smile, bad };
}
function profEyes(raw, f, turn) {
  const { a, b } = mix2(eyeVec(raw, f.o), f.L, f.R);
  const x = Math.max(a, 0), y = Math.max(b, 0), sum = x + y + 1e-6, q = (x - y) / sum;
  const r = clamp((f.L[1] / Math.max(f.L[0], 0.05) + f.R[0] / Math.max(f.R[1], 0.05)) / 2, 0, 0.9);   // 한쪽 감을 때 반대쪽이 따라 감기는 정도
  const wink = sstep(0.24 + 0.2 * turn, 0.55 + 0.2 * turn, Math.abs(q)) * sstep(0.25, 0.5, Math.max(x, y));
  const both = clamp(sum * (1 + r) / 2, 0, 1.2), top = both * (1 - wink) + Math.max(x, y) * wink, low = both * (1 - wink);
  const c = (z) => sstep(0.32, 0.74, z);
  return x > y ? { cL: c(top), cR: c(low), wink } : { cL: c(low), cR: c(top), wink };
}
function profSmile(raw, f) {
  const { a, b } = mix2(smVec(raw, f.o), f.A, f.S);
  const st = Math.max(0, (raw.stretch || 0) - f.o.stretch - Math.max(a, 0) * Math.max(0, f.m3st || 0));
  return { smile: clamp(b, 0, 1.2), open: clamp(a, 0, 1.2), stretch: st };
}
let faceProf = null;
try { const j = JSON.parse(localStorage.getItem('faceProf') || 'null'); if (j && j.v === 1) faceProf = j; } catch (e) { /* 저장 못 읽으면 기본값 */ }
const FC_STEPS = [['😐 무표정으로 정면 보기', '눈 뜨고 입 다물기'], ['😉 한쪽 눈만 감기', '한쪽만 감은 채로 그대로'], ['😉 이번엔 반대쪽 눈만 감기', '그대로 유지'],
  ['😮 웃지 말고 "아" 벌리기', '크게 벌린 채로 그대로'], ['😊 입 다물고 활짝 웃기', '그대로 유지'], ['🐹 볼 빵빵하게 부풀리기', '입 다물고 바람 넣은 채로 그대로']], FN = FC_STEPS.length;
const faceCal = {
  on: false, i: 0, t: 0, buf: [], out: [], pts: [], last: null, tries: 0,
  start() { this.on = true; this.i = 0; this.t = 0; this.buf = []; this.out = []; this.pts = []; this.tries = 0; this.last = null; $('fc').style.display = 'block'; $('bFace').classList.add('on'); this.show(); beep(660); },
  stop(msg) { this.on = false; $('fc').style.display = 'none'; $('bFace').classList.remove('on'); if (msg) flash(msg, 5000); },
  show(note) { $('fcN').textContent = `${this.i + 1} / ${FN}`; $('fcT').textContent = FC_STEPS[this.i][0]; $('fcS').textContent = note || FC_STEPS[this.i][1]; },
  step(raw, have, dt) {                                       // 1.6초 준비 + 1.4초 재기, 얼굴이 안 보이면 기다림
    if (!this.on) return;
    if (!have || !raw || raw.earL === undefined) { $('fcS').textContent = '얼굴이 안 보여요. 화면을 봐 주세요'; return; }
    if ($('fcS').textContent.startsWith('얼굴이')) this.show();
    this.t += dt;
    $('fcB').style.width = clamp((this.t - 1.6) / 1.4, 0, 1) * 100 + '%';
    if (this.t > 1.6 && raw !== this.last) { this.buf.push(raw); this.last = raw; }
    if (this.t < 3.0 || this.buf.length < 5) return;
    const med = {};
    for (const k of new Set([...EKEYS, ...SKEYS, ...NKEYS])) { const q = this.buf.map((c) => c[k] || 0).sort((x, y) => x - y); med[k] = q[q.length >> 1]; }
    const pts = this.buf.map((c) => c.f3).filter(Boolean);
    this.t = 0; this.buf = []; $('fcB').style.width = '0%';
    // 바로 확인: 표정이 거의 안 바뀌었으면 한 번 더
    const o = this.out[0]; let ok = true;
    if (this.i === 1 || this.i === 2) { const v = eyeVec(med, o); ok = Math.max(v[0], v[1]) > 0.15; }
    if (this.i === 2 && ok) { const v = eyeVec(med, o), w = eyeVec(this.out[1], o); ok = (v[0] - v[1]) * (w[0] - w[1]) < 0; }
    if (this.i === 3) ok = med.jaw - o.jaw > 0.12 || med.mg - o.mg > 0.03;
    if (this.i === 4) ok = med.smile - o.smile > 0.12 || med.mouthW / o.mouthW > 1.05;
    if (this.i === 5) { const q = makePuff({ neutral: this.pts[0], puff: pts }); ok = !!q && q.size > 0.45 && q.gap > 0.3; }
    if (!ok && this.tries < 2) { this.tries++; this.show(this.i === 2 ? '아까랑 다른 쪽 눈으로 다시 한 번' : '잘 안 보였어요. 조금 더 크게 다시'); beep(330); return; }
    this.out.push(med); this.pts.push(pts); this.tries = 0; this.i++;
    if (this.i < FN) { this.show(); beep(660); return; }
    beep(990);
    const f = makeProfile(this.out); f.m3st = this.out[3].stretch - this.out[0].stretch;
    const [neutral, w1, w2, ah, smile, puff] = this.pts, pf = makePuff({ neutral, w1, w2, ah, smile, puff });
    if (pf && pf.size > 0.45 && pf.gap > 0.3) f.pf = pf; else { if (faceProf && faceProf.pf) f.pf = faceProf.pf; f.bad.push('볼 부풀리기'); }      // 이번에 잘 안 보였으면 전에 잰 값을 그대로 둠
    if (!f.wink && !f.smile && !f.pf) { this.stop('표정 차이가 잘 안 보였어요. 밝은 곳에서 다시 해 주세요'); return; }
    faceProf = f;
    try { localStorage.setItem('faceProf', JSON.stringify(f)); } catch (e) { /* 저장 안 돼도 이번엔 적용됨 */ }
    motion.neutral = { ...this.out[0] }; motion.calib = []; motion.setPuffBase(this.pts[0]);      // 처음에 잰 무표정을 그대로 기준으로 (마지막 단계 표정이 섞이지 않게)
    const miss = f.bad.filter((k) => k !== '볼 부풀리기');
    this.stop(f.bad.length ? '맞춤 완료 (' + [miss.length ? miss.join(', ') + ' — 차이가 작아서 기본 방식' : '', f.bad.includes('볼 부풀리기') ? '볼 부풀리기 — 잘 안 보여서 ' + (f.pf ? '전에 맞춘 값' : '기본 방식') : ''].filter(Boolean).join(' · ') + ')' : '내 얼굴 맞춤 완료 — 웃거나 볼을 부풀려 보세요');
  },
};
let beepCtx = null;
function beep(hz) {
  try {
    beepCtx = beepCtx || new (window.AudioContext || window.webkitAudioContext)();
    const o = beepCtx.createOscillator(), g = beepCtx.createGain(), t = beepCtx.currentTime;
    o.frequency.value = hz; g.gain.setValueAtTime(0.08, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    o.connect(g).connect(beepCtx.destination); o.start(t); o.stop(t + 0.16);
  } catch (e) { /* 소리 없어도 됨 */ }
}

// 눈 한쪽씩: 평소 눈 크기(정면 맞출 때 잰 값)와 비교해서 따로 판단
// 얼굴 인식 점수는 한쪽만 감아도 양쪽이 같이 올라가서, 눈꺼풀 벌어진 정도의 좌우 차이로 윙크를 가려냄
function eyeClose(raw, n) {
  if (faceProf && faceProf.wink && raw.earL !== undefined) return profEyes(raw, faceProf, Math.min(1, Math.abs(raw.yaw - n.yaw) / 0.5));
  let cL = sstep(0.30, 0.66, raw.blinkL), cR = sstep(0.30, 0.66, raw.blinkR);
  if (raw.earL === undefined || !(n.earL > 0.05) || !(n.earR > 0.05)) return { cL, cR, wink: 0 };
  const rL = raw.earL / n.earL, rR = raw.earR / n.earR;
  cL = Math.max(cL, 1 - sstep(0.42, 0.72, rL)); cR = Math.max(cR, 1 - sstep(0.42, 0.72, rR));
  const d = (rL - rR) + 0.5 * (raw.blinkR - raw.blinkL);       // +면 오른쪽이 더 감김
  const turn = Math.abs(raw.yaw - n.yaw) / 0.5;                 // 고개를 많이 돌리면 먼 눈이 작아 보여서 덜 믿음
  const wink = sstep(0.16, 0.34, Math.abs(d) - 0.18 * turn);
  if (wink > 0) {
    const shut = (r) => 1 - sstep(0.60, 0.86, r), open = (r) => 1 - sstep(0.26, 0.48, r);
    if (d > 0) { cR = Math.max(cR, wink * shut(rR)); cL += (Math.min(cL, open(rL)) - cL) * wink; }
    else { cL = Math.max(cL, wink * shut(rL)); cR += (Math.min(cR, open(rR)) - cR) * wink; }
  }
  return { cL, cR, wink };
}
// 입을 벌리면 웃음 점수가 같이 올라가는 것 막기: 벌렸을 땐 입꼬리가 실제로 올라가야 웃음으로 침
function smileGate(raw, n) {
  if (faceProf && faceProf.smile && raw.cornerY !== undefined) {
    const q = profSmile(raw, faceProf), sm = clamp((q.smile - 0.14) / 0.76, 0, 1) * 0.8;
    return { smile: sm, stretch: q.stretch, k: sstep(0.2, 0.6, q.smile), jo: 0, lift: 1 };
  }
  const base = Math.min(n.smile || 0, 0.35), rs = raw.smile || 0;
  const s0 = clamp((rs - base) / (1 - base), 0, 1);             // 평소 표정에서 얼마나 더 웃는지
  const jo = Math.max(sstep(0.05, 0.25, raw.jaw || 0), sstep(0.015, 0.06, raw.mg || 0));
  if (raw.cornerY === undefined || n.cornerY === undefined) return { smile: s0, stretch: raw.stretch || 0, k: 1, jo, lift: 1 };
  const lift = sstep(0.015, 0.06, n.cornerY - raw.cornerY), wide = sstep(0.03, 0.12, raw.mouthW / n.mouthW - 1);
  const k = 1 - jo * (1 - Math.max(lift, wide * 0.8));
  return { smile: s0 * k, stretch: (raw.stretch || 0) * (1 - jo * (1 - wide)), k, jo, lift: Math.max(lift, wide) };
}

function features(P, bs) {
  const a = P[234], b = P[454];
  const [left, right] = a[0] < b[0] ? [a, b] : [b, a];
  const fw = Math.max(right[0] - left[0], 1), midx = (left[0] + right[0]) / 2;
  const nose = P[1];
  const yaw = (nose[0] - midx) / (fw / 2);
  const [eL, eR] = P[33][0] < P[263][0] ? [P[33], P[263]] : [P[263], P[33]];
  const eyeY = (eL[1] + eR[1]) / 2;
  const chin = P[152], top = P[10];
  const pitch = (nose[1] - eyeY) / Math.max(chin[1] - eyeY, 1);
  const roll = Math.atan2(eR[1] - eL[1], eR[0] - eL[0]);
  const eyes = [];
  for (const [c1, c2, u, d] of [[33, 133, 159, 145], [263, 362, 386, 374]]) {
    const C1 = P[c1], C2 = P[c2];
    const ew = Math.max(d2(C1, C2), 1e-3);
    const ear = d2(P[u], P[d]) / ew;
    const cen = [(C1[0] + C2[0]) / 2, (C1[1] + C2[1]) / 2];
    const ir = d2(P[468], cen) < d2(P[473], cen) ? P[468] : P[473];
    eyes.push([cen[0], ear, (ir[0] - cen[0]) / (ew / 2), (c1 === 33 ? bs.eyeBlinkRight : bs.eyeBlinkLeft) || 0]);   // 33번 = 사람의 오른쪽 눈
  }
  eyes.sort((x, y) => x[0] - y[0]);
  // 입꼬리 높이·입 너비 (얼굴 기울기 빼고, 두 눈 사이 거리로 나눔): 진짜 웃음인지 그냥 벌린 건지 가르는 데 씀
  const eyeD = Math.max(d2(eL, eR), 1e-3), ux = (eR[0] - eL[0]) / eyeD, uy = (eR[1] - eL[1]) / eyeD;
  const down = (q) => (-(q[0] - nose[0]) * uy + (q[1] - nose[1]) * ux) / eyeD;
  const cornerY = (down(P[61]) + down(P[291])) / 2, mouthW = d2(P[61], P[291]) / eyeD;
  return {
    f3: P.Z ? packFace(P, P.Z) : null, sz: eyeD / P.W,                              // 볼 부풀림 알아보기에 쓰는 점들
    yaw, pitch, roll, cx: midx / P.W - 0.5, cy: ((top[1] + chin[1]) / 2) / P.H - 0.5,
    blinkL: eyes[0][3], blinkR: eyes[1][3], earL: eyes[0][1], earR: eyes[1][1], cornerY, mouthW, gx: (eyes[0][2] + eyes[1][2]) / 2,
    gy: ((bs.eyeLookDownLeft || 0) + (bs.eyeLookDownRight || 0)) / 2 - ((bs.eyeLookUpLeft || 0) + (bs.eyeLookUpRight || 0)) / 2,
    jaw: bs.jawOpen || 0, mg: d2(P[13], P[14]) / Math.max(d2(P[10], P[152]), 1),
    smile: ((bs.mouthSmileLeft || 0) + (bs.mouthSmileRight || 0)) / 2,
    funnel: bs.mouthFunnel || 0, pucker: bs.mouthPucker || 0, rollU: bs.mouthRollUpper || 0,
    stretch: ((bs.mouthStretchLeft || 0) + (bs.mouthStretchRight || 0)) / 2,
    frown: ((bs.mouthFrownLeft || 0) + (bs.mouthFrownRight || 0)) / 2,
    mx: (bs.mouthRight || 0) - (bs.mouthLeft || 0),                  // 입이 오른쪽(+)·왼쪽(-)으로 치우침
    smL: bs.mouthSmileLeft || 0, smR: bs.mouthSmileRight || 0,
    up: ((bs.mouthUpperUpLeft || 0) + (bs.mouthUpperUpRight || 0)) / 2,
    press: Math.max(bs.mouthClose || 0, ((bs.mouthPressLeft || 0) + (bs.mouthPressRight || 0)) / 2),
    wide: ((bs.eyeWideLeft || 0) + (bs.eyeWideRight || 0)) / 2,
    bd: ((bs.browDownLeft || 0) + (bs.browDownRight || 0)) / 2, bi: bs.browInnerUp || 0,
    brow: (bs.browInnerUp || 0) * 0.6 + ((bs.browOuterUpLeft || 0) + (bs.browOuterUpRight || 0)) / 2 * 0.4
      - ((bs.browDownLeft || 0) + (bs.browDownRight || 0)) / 2 * 0.6,
  };
}

// ------------------------------------------------------------ 추적기
let landmarker = null, lmLoading = null, delegateUsed = '';
// 찾기는 따로 도는 일꾼(tracker.js)에게 맡김. 안 되는 브라우저에서는 예전처럼 여기서 직접
let wk = null;
function startWorker() {
  if (wk === false || typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined' || new URLSearchParams(location.search).get('worker') === '0') return Promise.resolve(false);
  return new Promise((done) => {
    let w = null, over = false; const quit = (m) => { if (over) return; over = true; clearTimeout(tm); if (m) console.warn('일꾼 못 씀: ' + m); try { w && w.terminate(); } catch (_) {} wk = false; delete hands.load; delete hands.fetch; done(false); };
    const tm = setTimeout(() => quit('시간 초과'), 45000);
    try { w = new Worker(new URL('./tracker.js?v=0102i', import.meta.url)); } catch (e) { quit(e.message); return; }
    w.busy = false; w.oops = 0;
    w.onerror = (e) => { if (!over) quit(e.message || '오류'); else dropWorker(); };
    w.onmessage = ({ data: d }) => {
      const now = performance.now();
      if (d.k === 'ready') { over = true; clearTimeout(tm); w.delegate = d.delegate; wk = w; done(true); }
      else if (d.k === 'fail') quit(d.m);
      else if (d.k === 'idle') w.busy = false;
      else if (d.k === 'oops') { w.oops++; setStatus('추적 오류: ' + d.m); if (w.oops > 20) dropWorker(); }
      else if (d.k === 'note') flash(d.m, d.ms);
      else if (d.k === 'hstate') { hands.loading = d.loading; hands.err = d.err; }
      else if (src.kind === 'none' || src.kind === 'demo' || d.now < w.from) return;      // 이미 끈 카메라의 늦은 답
      else if (d.k === 'face') {
        w.oops = 0; let P = null; if (d.P) { P = []; for (let i = 0; i < d.P.length; i += 2) P.push([d.P[i], d.P[i + 1]]); P.W = d.W; P.H = d.H; P.Z = d.Z; }
        gotFace(P, d.bs, now, d.W);
      } else if (d.k === 'hands') { if (hands.on && d.seen) { hands.seen = d.seen; hands.seenT = now; } else hands.seen = null; hands.front = d.front; hands.pts = d.pts; hands.stat = d.stat; }
    };
    hands.fetch = () => {}; hands.load = () => { if (wk) wk.postMessage({ k: 'load' }); };
    w.postMessage({ k: 'init', urls: MODEL_URLS.map((u) => new URL(u, location.href).href), hands: hands.on });
  });
}
function dropWorker() {                                        // 도는 중에 일꾼이 죽으면 여기서 직접 이어서 함
  if (!wk) return; try { wk.terminate(); } catch (_) {} wk = false; landmarker = null; delete hands.load; delete hands.fetch; hands.loading = null; hands.clear();
  getLandmarker().then(() => hands.on && hands.load(flash)).catch((e) => setStatus('얼굴 추적 불러오기 실패: ' + e.message));
}
function sendFrame(now) {
  if (wk.busy || now - lastDetect < 15) return;
  if (src.kind === 'image') { if (now - lastDetect < 30) return; drawSim(now); }
  else { if (video.readyState < 2 || video.currentTime === src.lastVideoTime) return; src.lastVideoTime = video.currentTime; }
  const el = src.el, W = el.videoWidth || el.width, H = el.videoHeight || el.height, w = wk; lastDetect = now; w.busy = true;
  createImageBitmap(el).then((bmp) => { if (wk === w) w.postMessage({ k: 'frame', bmp, now, W, H, hands: hands.on }, [bmp]); }).catch(() => { w.busy = false; });
}
async function getLandmarker() {
  if (landmarker) return landmarker;
  if (lmLoading) return lmLoading;
  lmLoading = (async () => {
    setStatus('얼굴 추적 불러오는 중… (처음엔 몇 초 걸려요)');
    if (await startWorker()) { delegateUsed = wk.delegate; return landmarker = wk; }
    const { FaceLandmarker, FilesetResolver } = await import('./mp/vision_bundle.mjs');
    const fileset = await FilesetResolver.forVisionTasks(new URL('./mp/wasm', location.href).href.replace(/\/$/, ''));
    let lastErr = null;
    for (const url of MODEL_URLS) {
      let buf;
      try {
        const r = await fetch(url);
        if (!r.ok) throw new Error('HTTP ' + r.status);
        buf = new Uint8Array(await r.arrayBuffer());
      } catch (e) { lastErr = e; continue; }
      for (const delegate of ['GPU', 'CPU']) {
        try {
          landmarker = await FaceLandmarker.createFromOptions(fileset, {
            baseOptions: { modelAssetBuffer: buf, delegate },
            runningMode: 'VIDEO', numFaces: 1, outputFaceBlendshapes: true,
            minFaceDetectionConfidence: 0.5, minFacePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
          });
          delegateUsed = delegate;
          return landmarker;
        } catch (e) { lastErr = e; }
      }
    }
    throw lastErr || new Error('모델 불러오기 실패');
  })();
  try { return await lmLoading; } finally { lmLoading = null; }
}

// 손: 두 손과 팔꿈치를 따라감 (handtrack.js)
const hands = new HandTracker();
const face = { x: 0.5, y: 0.42, w: 0.26, t: -1e9 };            // 얼굴 자리 (거울 화면, 너비 기준 비율)

// 입력: camera / sample / file / demo / none
const src = { kind: 'none', el: null, simCanvas: document.createElement('canvas'), lastVideoTime: -1, stream: null };
src.simCanvas.width = 640; src.simCanvas.height = 480;
const video = $('video');
let latest = null, latestT = 0, trackFps = 0, nDet = 0, tDet = performance.now(), lastDetect = 0, noFaceSince = 0;
let lastPts = null;

function stopSource() {
  if (src.stream) { src.stream.getTracks().forEach((t) => t.stop()); src.stream = null; }
  video.pause(); video.removeAttribute('src'); video.srcObject = null;
  src.kind = 'none'; src.el = null; latest = null; hands.clear(); if (wk) { wk.from = performance.now(); wk.postMessage({ k: 'clear' }); }
  for (const id of ['bCam', 'bSample', 'bFile', 'bDemo']) $(id).classList.remove('on');
}

async function startCamera() {
  stopSource();
  if (!window.isSecureContext) { setStatus('카메라는 https 주소에서만 돼요'); return; }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { setStatus('이 브라우저는 카메라를 못 써요'); return; }
  setStatus('카메라 여는 중… (허용 눌러 주세요)');
  try {
    src.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
  } catch (e) {
    const n = e && e.name;
    setStatus(n === 'NotAllowedError' ? '카메라 권한이 거부됐어요 — 주소창 왼쪽 자물쇠 눌러서 카메라 허용'
      : n === 'NotFoundError' ? '카메라를 못 찾았어요 (카메라가 연결돼 있는지 확인)'
      : n === 'NotReadableError' ? '다른 앱(줌·OBS 등)이 카메라를 쓰는 중이에요 — 끄고 다시'
      : '카메라 오류: ' + (n || e));
    return;
  }
  video.srcObject = src.stream;
  try { await video.play(); } catch (e) {}
  src.kind = 'camera'; src.el = video; src.lastVideoTime = -1;
  $('bCam').classList.add('on');
  motion.recalibrate();
  if (hands.on) hands.fetch();                                 // 얼굴 모델을 여는 동안 손 모델도 미리 받음
  getLandmarker().then(() => hands.on && hands.load(flash)).catch((e) => setStatus('얼굴 추적 불러오기 실패: ' + e.message));
}

async function startImage(url, cors, label) {
  stopSource();
  setStatus(label + ' 불러오는 중…');
  try { src.img = await loadImg(url, cors); }
  catch (e) { setStatus('사진을 못 불러왔어요 — "사진·영상 넣기"로 내 사진을 넣어 보세요'); return; }
  src.kind = 'image'; src.el = src.simCanvas; src.t0 = performance.now();
  motion.recalibrate();
  if (hands.on) hands.fetch();                                 // 얼굴 모델을 여는 동안 손 모델도 미리 받음
  getLandmarker().then(() => hands.on && hands.load(flash)).catch((e) => setStatus('얼굴 추적 불러오기 실패: ' + e.message));
}
async function startVideoFile(url) {
  stopSource();
  video.src = url; video.loop = true;
  try { await video.play(); } catch (e) {}
  src.kind = 'video'; src.el = video; src.lastVideoTime = -1;
  motion.recalibrate();
  if (hands.on) hands.fetch();                                 // 얼굴 모델을 여는 동안 손 모델도 미리 받음
  getLandmarker().then(() => hands.on && hands.load(flash)).catch((e) => setStatus('얼굴 추적 불러오기 실패: ' + e.message));
}

function drawSim(now) {
  // 사진을 카메라처럼: 천천히 기울이고 좌우로 움직임
  const c = src.simCanvas, ctx = c.getContext('2d');
  const t = (now - src.t0) / 1000, im = src.img;
  ctx.fillStyle = '#888'; ctx.fillRect(0, 0, c.width, c.height);
  const sc = Math.min(c.width / im.width, c.height / im.height) * 0.95;
  ctx.save();
  ctx.translate(c.width / 2 + 0.06 * c.width * Math.sin(t * 0.9), c.height / 2 + 0.03 * c.height * Math.sin(t * 0.7));
  ctx.rotate((8 * Math.sin(t * 1.5)) * Math.PI / 180);
  ctx.scale(sc, sc);
  ctx.drawImage(im, -im.width / 2, -im.height / 2);
  ctx.restore();
}

let handTurn = false;                                          // 얼굴을 본 다음 차례에는 손만 봄 (한 번에 몰아서 하면 화면이 끊김)
// 얼굴을 찾은(또는 못 찾은) 결과 받기
function gotFace(P, bs, now, W) {
  nDet++;
  if (now - tDet > 1000) { trackFps = nDet * 1000 / (now - tDet); nDet = 0; tDet = now; }
  if (P) {
    if (P.length >= 478) { latest = features(P, bs); latestT = now; lastPts = P; faceBox(face, (i) => P[i], W, now); }
    noFaceSince = 0;
  } else {
    lastPts = null;
    if (!noFaceSince) noFaceSince = now;
  }
}
function detect(now) {
  if (!landmarker || !src.el) return;
  if (wk) { sendFrame(now); return; }
  if (handTurn) {
    handTurn = false; const el = src.el, W = el.videoWidth || el.width, H = el.videoHeight || el.height;
    if ((el !== video || video.readyState >= 2) && hands.update(el, W, H, now, face)) return;
  }
  let W, H;
  if (now - lastDetect < 28) return;
  if (src.kind === 'image') { drawSim(now); W = src.simCanvas.width; H = src.simCanvas.height; }
  else {
    if (video.readyState < 2) return;
    if (video.currentTime === src.lastVideoTime) return;
    src.lastVideoTime = video.currentTime;
    W = video.videoWidth; H = video.videoHeight;
  }
  lastDetect = now;
  let res;
  try { res = landmarker.detectForVideo(src.el, now); } catch (e) { setStatus('추적 오류: ' + e.message); return; }
  const L = res.faceLandmarks && res.faceLandmarks[0], bs = {}; let P = null;
  if (L) { P = L.map((q) => [(1 - q.x) * W, q.y * H]); P.W = W; P.H = H; P.Z = L.map((q) => q.z * W); if (res.faceBlendshapes && res.faceBlendshapes.length) for (const c of res.faceBlendshapes[0].categories) bs[c.categoryName] = c.score; }      // 거울로 뒤집기
  gotFace(P, bs, now, W);
  handTurn = true;
}

// ------------------------------------------------------------ 데모 (가짜 추적값)
function demoRaw(t) {
  t = t % 47;
  const r = { yaw: 0, pitch: 0.45, roll: 0, cx: 0.04 * Math.sin(t * 0.7), cy: 0, blinkL: 0, blinkR: 0, gx: 0, gy: 0.05,
    jaw: 0, mg: 0, brow: 0.1, smile: 0, funnel: 0, pucker: 0, stretch: 0, wide: 0 };
  const bump = (a, b) => (t > a && t < b ? Math.sin((t - a) / (b - a) * Math.PI) : 0);
  if (t >= 1 && t < 4) { r.yaw = 0.45 * Math.sin((t - 1) * 2.1); r.gx = 0.12 * Math.sin((t - 1) * 2.1); }
  if (t >= 4 && t < 6) { r.pitch += 0.12 * Math.sin((t - 4) * 4); r.roll = 0.22 * Math.sin((t - 4) * 1.6); }
  r.jaw = 0.5 * bump(6, 7.4);                                     // 아
  if (t >= 7.6 && t < 8.8) { r.jaw = 0.18 * bump(7.6, 8.8); r.stretch = 0.6 * bump(7.6, 8.8); }   // 이
  if (t >= 9 && t < 10.2) { r.jaw = 0.15 * bump(9, 10.2); r.pucker = 0.8 * bump(9, 10.2); }      // 우
  if (t >= 10.4 && t < 11.8) { r.jaw = 0.45 * bump(10.4, 11.8); r.funnel = 0.8 * bump(10.4, 11.8); } // 오
  if (t >= 12 && t < 14.5) { r.smile = 0.95 * Math.min(1, bump(12, 14.5) * 1.6); r.jaw = 0.45 * bump(12.6, 14); } // 눈웃음
  if (t >= 15 && t < 16) r.blinkL = (t > 15.2 && t < 15.7) ? 1 : 0;
  if (t >= 16 && t < 17) r.blinkL = r.blinkR = (t > 16.2 && t < 16.7) ? 1 : 0;
  if (t >= 17.3 && t < 18.8) r.gy = 0.05 - 0.45 * bump(17.3, 18.8);                          // 위 보기
  if (t >= 19 && t < 20.6) { r.wide = 0.9 * bump(19, 20.6); r.brow = 0.1 + 0.4 * bump(19, 20.6); r.jaw = 0.25 * bump(19.3, 20.4); } // 깜짝
  return r;
}

// 데모용 손: 하나~다섯 세기 → 손 흔들기 → 브이 → 주먹·오케이
function demoHands(t) {
  t = t % 47 - 21; if (t < 0.3 || t > 25.4) return null;
  if (t > 22) return { L: { held: true, sure: 1, out: 0, down: 0 }, R: { held: true, sure: 1, out: 0, down: 0 }, two: { x: 0.15 * Math.sin(t * 1.6), y: 1.75 + 0.06 * Math.sin(t * 3), tilt: 0.12 * Math.sin(t * 1.6) } };
  if (t > 18.4) return { R: { held: true, sure: 1, out: 1.6, down: 1.3, heart: { out: 1.45, down: 0.75 + 0.05 * Math.sin(t * 4), roll: 0.15 * Math.sin(t * 3) } } };
  const H = (n, out, down, yaw = 0, pitch = 0, roll = 0) => ({ pose: makePose(n, orient(yaw, pitch, roll)), out, down, size: 1 });
  if (t < 5) return { R: H(['one', 'two', 'three', 'four', 'open'][Math.min(4, Math.floor((t - 0.3) / 0.9))], 1.75, 1.35, 0.1, 0, -0.06) };
  if (t < 8) return { R: H('open', 1.75 + 0.12 * Math.sin(t * 9), 1.3, 0.1, 0, -0.38 * Math.sin(t * 9)) };
  if (t < 10.4) return { L: H('two', 1.7, 1.1, 0.12, 0, -0.1), R: H('two', 1.7, 1.1, 0.12, 0, -0.1) };
  const c = Math.floor((t - 10.4) * 1.5) % 2;
  if (t < 12.6) return { L: H(c ? 'fist' : 'open', 1.6, 1.5, 0.3, 0, 0), R: H(c ? 'open' : 'fist', 1.6, 1.5, 0.3, 0, 0) };
  if (t > 14.4) {                                              // 두 손 겹치기
    const k = 0.5 - 0.5 * Math.cos((t - 14.4) * 1.6);
    return { L: H('open', 1.15 - 0.55 * k, 2.0, Math.PI, 0, 0.55 + 0.6 * k), R: H('relax', 1.15 - 0.45 * k, 1.85, Math.PI, 0, 0.5 + 0.7 * k) };
  }
  return { L: H('ok', 1.75, 1.35, 0.35, 0, -0.1), R: H('open', 1.9, 1.6, Math.PI * clamp((t - 12.8) / 1.0, 0, 1), 0, 0) };
}

// ------------------------------------------------------------ 화면 맞춤
const view = { s: 1, dpr: 1, cap: 2 };                       // cap: 그림 선명도 한계 (느리면 자동으로 낮춤)
const stage = $('stage'), bar = $('bar');
function layout() {
  const hide = document.body.classList.contains('hide-ui');
  const top = hide ? 0 : bar.offsetHeight;
  const bottom = hide ? 0 : statusEl.offsetHeight + 16;
  stage.style.top = top + 'px'; stage.style.bottom = bottom + 'px';
  const aw = window.innerWidth, ah = window.innerHeight - top - bottom;
  const s = Math.min(aw / CW, ah / CH);
  const cssW = Math.floor(CW * s), cssH = Math.floor(CH * s);
  view.dpr = Math.min(window.devicePixelRatio || 1, view.cap);
  view.s = s;
  canvas.style.width = cssW + 'px'; canvas.style.height = cssH + 'px';
  canvas.width = Math.round(cssW * view.dpr); canvas.height = Math.round(cssH * view.dpr);
  $('preview').style.top = (top + 8) + 'px';
}
window.addEventListener('resize', layout);

// ------------------------------------------------------------ 버튼
const motion = new Motion();
let mirror = true, bgIdx = 0, showPrev = false, accIdx = 0;
$('bCam').onclick = () => (src.kind === 'camera' ? (stopSource(), setStatus('카메라 꺼짐')) : startCamera());
$('bSample').onclick = () => { startImage(SAMPLE_URL, true, '샘플 얼굴'); $('bSample').classList.add('on'); };
$('bFile').onclick = () => $('file').click();
$('file').onchange = (e) => {
  const f = e.target.files[0]; if (!f) return;
  const url = URL.createObjectURL(f);
  if (f.type.startsWith('video')) startVideoFile(url); else startImage(url, false, '사진');
  $('bFile').classList.add('on');
  e.target.value = '';
};
$('bDemo').onclick = () => { const on = src.kind !== 'demo'; stopSource(); if (on) { src.kind = 'demo'; src.t0 = performance.now(); $('bDemo').classList.add('on'); motion.recalibrate(); } };
$('bFace').onclick = () => {
  if (faceCal.on) { faceCal.stop('얼굴 맞추기 그만둠'); return; }
  if (src.kind === 'none' || src.kind === 'demo') { flash('먼저 📷 카메라를 켜 주세요', 3000); return; }
  faceCal.start();
};
$('bCenter').onclick = () => { motion.recalibrate(); flash('정면 다시 맞춤'); };
$('bAuto').onclick = () => { motion.auto = !motion.auto; $('bAuto').classList.toggle('on', motion.auto); flash('내 표정 따라 기쁨·볼빵빵 ' + (motion.auto ? '켬' : '끔')); };
$('bPuff').onclick = () => { motion.puffLock = !motion.puffLock; $('bPuff').classList.toggle('on', motion.puffLock); flash('볼빵빵 ' + (motion.puffLock ? '켬' : '끔')); };
for (const [id, k, name] of [['bJoy', 'joy', '기쁨'], ['bPout', 'pout', '삐짐'], ['bSad', 'sad', '슬픔']]) $(id).onclick = () => {
  motion.face = motion.face === k ? '' : k;
  for (const [i, q] of [['bJoy', 'joy'], ['bPout', 'pout'], ['bSad', 'sad']]) $(i).classList.toggle('on', motion.face === q);
  flash(motion.face ? '표정: ' + name : '표정: 평소');
};
$('bMouth').onclick = () => { MOUTH_PROC = !MOUTH_PROC; $('bMouth').classList.toggle('on', MOUTH_PROC); flash(MOUTH_PROC ? '입: 자유 모양' : '입: 그림 6장'); };
$('bFull').onclick = () => { if (!fullBody) fullBody = feet = true; else if (feet) feet = false; else fullBody = false; $('bFull').classList.toggle('on', fullBody); $('bFull').textContent = fullBody ? (feet ? '🧍 전신' : '🧍 무릎 위') : '🧍 상반신'; flash(fullBody ? (feet ? '전신 (신발까지)' : '무릎 위까지') : '상반신 보기'); };
$('bPad').onclick = () => { showPad = !showPad; $('bPad').classList.toggle('on', showPad); flash('게임패드 ' + (showPad ? '켬' : '끔')); };
$('bHand').onclick = () => { hands.on = !hands.on; $('bHand').classList.toggle('on', hands.on); flash('손 인식 ' + (hands.on ? '켬' : '끔')); if (hands.on && src.el) hands.load(flash); };
$('bMirror').onclick = () => { mirror = !mirror; $('bMirror').classList.toggle('on', !mirror); flash('좌우 반전 ' + (mirror ? '끔' : '켬')); };
$('bBg').onclick = () => {
  bgIdx = (bgIdx + 1) % BGS.length; $('bBg').textContent = '배경: ' + BGS[bgIdx][0];
  stage.classList.toggle('check', BGS[bgIdx][0] === '투명');
};
$('bPrev').onclick = () => { showPrev = !showPrev; $('bPrev').classList.toggle('on', showPrev); $('preview').style.display = showPrev ? 'block' : 'none'; };
$('bHide').onclick = () => { document.body.classList.add('hide-ui'); layout(); };
$('showui').onclick = () => { document.body.classList.remove('hide-ui'); layout(); };
// 마이크 립싱크: 소리 크기 -> 입 벌림, 소리에서 모음(F1·F2)을 찾아 아/이/우/오 입 모양
const mic = { on: false, an: null, buf: null, fbuf: null, floor: -55, lv: 0, rnd: 0, wid: 0, press: 0, lastHigh: undefined, stream: null, ctx: null, fhist: [] };
// LPC로 모음 소리 높낮이(F1, F2) 찾기
function formants(x, sr) {
  const n = x.length; if (n < 256) return null;
  let mean = 0; for (let i = 0; i < n; i++) mean += x[i]; mean /= n;
  const y = new Float64Array(n);
  for (let i = 0; i < n; i++) { const v = x[i] - mean, p = i ? x[i - 1] - mean : v; y[i] = (v - 0.97 * p) * (0.54 - 0.46 * Math.cos(2 * Math.PI * i / (n - 1))); }
  const order = Math.round(sr / 1000) + 2;
  const r = new Float64Array(order + 1);
  for (let k = 0; k <= order; k++) { let a = 0; for (let i = k; i < n; i++) a += y[i] * y[i - k]; r[k] = a; }
  if (r[0] <= 1e-9) return null;
  r[0] *= 1.0001;
  // 레빈슨-더빈
  let a = new Float64Array(order + 1); a[0] = 1; let e = r[0];
  for (let i = 1; i <= order; i++) {
    let acc = r[i]; for (let j = 1; j < i; j++) acc += a[j] * r[i - j];
    const k = -acc / e; const na = a.slice();
    for (let j = 1; j < i; j++) na[j] = a[j] + k * a[i - j];
    na[i] = k; a = na; e *= (1 - k * k); if (e <= 0) return null;
  }
  // 다항식 근 (두란트-커너)
  const m = order; const zr = new Float64Array(m), zi = new Float64Array(m);
  for (let i = 0; i < m; i++) { const ang = 2 * Math.PI * i / m + 0.4; zr[i] = 0.9 * Math.cos(ang); zi[i] = 0.9 * Math.sin(ang); }
  for (let it = 0; it < 80; it++) {
    let maxd = 0;
    for (let i = 0; i < m; i++) {
      let pr = 1, pi = 0;                                         // p(z) = z^m + a1 z^(m-1) + ...
      for (let j = 1; j <= m; j++) { const t = pr * zr[i] - pi * zi[i] + a[j]; pi = pr * zi[i] + pi * zr[i]; pr = t; }
      let dr = 1, di = 0;
      for (let j = 0; j < m; j++) if (j !== i) { const xr = zr[i] - zr[j], xi = zi[i] - zi[j]; const t = dr * xr - di * xi; di = dr * xi + di * xr; dr = t; }
      const den = dr * dr + di * di + 1e-18;
      const qr = (pr * dr + pi * di) / den, qi = (pi * dr - pr * di) / den;
      zr[i] -= qr; zi[i] -= qi; maxd = Math.max(maxd, Math.abs(qr) + Math.abs(qi));
    }
    if (maxd < 1e-7) break;
  }
  const fr = [];
  for (let i = 0; i < m; i++) {
    if (zi[i] <= 0.01) continue;
    const f = Math.atan2(zi[i], zr[i]) * sr / (2 * Math.PI), bw = -sr / Math.PI * Math.log(Math.hypot(zr[i], zi[i]) + 1e-9);
    if (f > 220 && f < 3600 && bw < 450) fr.push(f);
  }
  fr.sort((p, q) => p - q);
  return fr.length >= 2 ? [fr[0], fr[1]] : null;
}
function vowelShape(f1, f2) {          // -> [입 크기 곱, 우/오 쪽, 이 쪽]
  const cl = (v) => clamp(v, 0, 1);
  return [0.4 + 0.6 * cl((f1 - 320) / 450), cl((1250 - f2) / 450) * cl((700 - f1) / 250 + 0.4), cl((f2 - 1750) / 650) * cl((650 - f1) / 250 + 0.3)];
}
async function micToggle() {
  if (mic.on) {
    mic.stream.getTracks().forEach((t) => t.stop()); mic.ctx.close();
    mic.on = false; motion.voice = null; $('bMic').classList.remove('on'); flash('마이크 립싱크 끔'); return;
  }
  try {
    mic.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    mic.ctx = new (window.AudioContext || window.webkitAudioContext)();
    const srcN = mic.ctx.createMediaStreamSource(mic.stream);
    mic.an = mic.ctx.createAnalyser(); mic.an.fftSize = 2048; mic.an.smoothingTimeConstant = 0.3;
    srcN.connect(mic.an);
    mic.buf = new Float32Array(mic.an.fftSize); mic.fbuf = new Float32Array(mic.an.frequencyBinCount);
    mic.on = true; mic.fhist = []; $('bMic').classList.add('on'); flash('마이크 립싱크 켬 — 말하면 입이 움직여요');
  } catch (e) { flash('마이크를 못 열었어요: ' + e.message); }
}
function micUpdate() {
  if (!mic.on) return;
  mic.an.getFloatTimeDomainData(mic.buf);
  const L = mic.buf.length, tail = Math.min(1024, L);
  let s = 0; for (let i = L - tail; i < L; i++) s += mic.buf[i] * mic.buf[i];
  const db = 20 * Math.log10(Math.sqrt(s / tail) + 1e-9);
  mic.floor += (db - mic.floor) * (db < mic.floor ? 0.2 : 0.002);           // 주변 소음은 자동으로 맞춤
  mic.floor = clamp(mic.floor, -75, -25);
  let lv = sstep(0, 1, (db - (mic.floor + 6)) / 26);
  let rnd = 0, wid = 0, opn = 1;
  if (lv > 0.05) {
    // 16kHz 근처로 줄여서 모음 높낮이 찾기
    const d = Math.max(1, Math.round(mic.ctx.sampleRate / 16000)), n = Math.floor(L / d), x = new Float32Array(n);
    for (let i = 0; i < n; i++) { let a = 0; for (let k = 0; k < d; k++) a += mic.buf[i * d + k]; x[i] = a / d; }
    const ff = formants(x, mic.ctx.sampleRate / d);
    if (ff) {
      mic.fhist.push(ff); if (mic.fhist.length > 3) mic.fhist.shift();
      const med = (k) => mic.fhist.map((v) => v[k]).sort((p, q) => p - q)[mic.fhist.length >> 1];
      [opn, rnd, wid] = vowelShape(med(0), med(1));
    } else {
      mic.an.getFloatFrequencyData(mic.fbuf);
      const hz = mic.ctx.sampleRate / mic.an.fftSize;
      let lo = 0, hi = 0;
      for (let i = 0; i < mic.fbuf.length; i++) {
        const f = i * hz, m = Math.pow(10, mic.fbuf[i] / 20);
        if (f > 250 && f < 900) lo += m; else if (f > 1800 && f < 4000) hi += m;
      }
      const r = hi / (lo + 1e-6);
      rnd = clamp((0.12 - r) / 0.08, 0, 1); wid = clamp((r - 0.35) / 0.3, 0, 1); opn = 0.6;
    }
  } else mic.fhist = [];
  lv *= opn;
  mic.lv += (lv - mic.lv) * (lv > mic.lv ? 0.75 : 0.35);                  // 열 땐 빠르게, 닫을 땐 살짝 천천히
  mic.rnd += (rnd - mic.rnd) * 0.4; mic.wid += (wid - mic.wid) * 0.4;
  // ㅁ·ㅂ·ㅍ: 소리가 크다가 갑자기 끊기는 짧은 순간엔 입술을 딱 붙임
  const nowS = performance.now() / 1000;
  if (mic.lv > 0.35) mic.lastHigh = nowS;
  const gap = mic.lastHigh !== undefined && nowS - mic.lastHigh < 0.16 && lv < 0.1;
  mic.press += ((gap ? 1 : 0) - mic.press) * (gap ? 0.6 : 0.3);
  motion.voice = [mic.lv, mic.rnd, mic.wid, mic.press];
}
$('bMic').onclick = micToggle;
let flashMsg = '', flashUntil = 0, puffHint = false;
function flash(m, ms = 1500) { flashMsg = m; flashUntil = performance.now() + ms; }

function drawPreview() {
  if (!showPrev) return;
  const c = $('preview'), ctx = c.getContext('2d');
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, c.width, c.height);
  let el = null, W = 0, H = 0;
  if (src.kind === 'image') { el = src.simCanvas; W = el.width; H = el.height; }
  else if ((src.kind === 'camera' || src.kind === 'video') && video.readyState >= 2) { el = video; W = video.videoWidth; H = video.videoHeight; }
  if (!el || !W) { ctx.fillStyle = '#aaa'; ctx.font = '20px sans-serif'; ctx.fillText('입력 없음', 110, 125); return; }
  const sc = Math.min(c.width / W, c.height / H), dw = W * sc, dh = H * sc, ox = (c.width - dw) / 2, oy = (c.height - dh) / 2;
  ctx.save(); ctx.translate(ox + dw, oy); ctx.scale(-1, 1); ctx.drawImage(el, 0, 0, dw, dh); ctx.restore();
  if (lastPts) {
    ctx.fillStyle = '#7CFF9A';
    for (let i = 0; i < lastPts.length; i += 3) ctx.fillRect(ox + lastPts[i][0] * sc - 1, oy + lastPts[i][1] * sc - 1, 2, 2);
  }
  if (hands.pts) { ctx.fillStyle = '#FFD84A'; for (const h of hands.pts) for (const q of h) ctx.fillRect(ox + q[0] * sc - 2, oy + q[1] * sc - 2, 4, 4); }
}

function statusText(now) {
  if (now < flashUntil) return flashMsg;
  if (lmLoading) return statusMsg;
  if (src.kind === 'none') return '대기 중 — 📷 카메라 켜기, 🧪 샘플 얼굴 시험, ▶ 자동 데모 중 하나를 눌러 보세요';
  if (src.kind === 'demo') return '자동 데모 (고개·몸 돌리기 → 끄덕·갸웃 → 아·이·우·오 → 웃기 → 윙크·깜빡 → 위 보기 → 깜짝 → 손가락 세기·흔들기·브이·두 손 겹치기·손 하트)';
  if (!landmarker) return statusMsg;
  const who = { camera: '카메라', image: '사진(시뮬)', video: '영상' }[src.kind];
  if (latest && now - latestT < 600) return `✅ 추적 중 — ${who} · ${trackFps.toFixed(0)}fps · ${delegateUsed === 'GPU' ? 'GPU' : 'CPU'}`
    + (motion.neutral ? '' : ' · 정면 맞추는 중…') + (!hands.on ? '' : hands.loading ? ' · 손 인식 불러오는 중…' : hands.err ? ' · 손 인식 안 됨' : hands.seen ? ' · ' + ['L', 'R'].filter((k) => hands.seen[k]).map((k) => (k === 'L' ? '왼손' : '오른손') + (hands.seen[k].held ? '(가려짐)' : '')).join('·') + (hands.seen.two || (hands.seen.L || {}).heart || (hands.seen.R || {}).heart ? ' · 손 하트!' : '') : '');
  if (src.kind === 'camera' && video.readyState < 2) return '카메라 화면 기다리는 중…';
  return `얼굴이 안 보여요 (${who}) — 밝은 곳에서 정면으로`;
}

// ------------------------------------------------------------ 반복
let tPrev = performance.now(), t0 = tPrev, lastStatus = '';
const pace = { n: 0, sum: 0, bad: 0 };
function autoQuality(ms) {
  if (ms > 200 || document.hidden) { pace.n = pace.sum = 0; return; }
  pace.sum += ms; if (++pace.n < 90) return;
  const avg = pace.sum / pace.n; pace.n = pace.sum = 0;
  pace.bad = avg > 23 ? pace.bad + 1 : 0;                      // 1초에 43장 아래가 이어지면
  if (pace.bad >= 2 && view.dpr > 1.01) { view.cap = Math.max(1, Math.min(view.dpr, view.cap) - 0.35); pace.bad = 0; layout(); }
}
function frame(now) {
  if (now - tPrev < 10.5 && now > tPrev) { requestAnimationFrame(frame); return; }      // 120Hz 넘는 화면에서는 한 번씩 건너뜀
  autoQuality(now - tPrev);
  const dt = Math.min((now - tPrev) / 1000, 0.1); tPrev = now;
  const t = (now - t0) / 1000;
  let raw = null, have = false;
  if (src.kind === 'demo') { raw = demoRaw((now - src.t0) / 1000); have = true; motion.handIn = hands.on ? demoHands((now - src.t0) / 1000) : null; }
  else {
    detect(now);
    if (latest && now - latestT < 600) { raw = latest; have = true; }
    motion.handIn = hands.seen && now - hands.seenT < 300 ? hands.seen : null; motion.handFront = hands.front;
  }
  faceCal.step(src.kind === 'demo' ? null : raw, have, dt);
  if (!puffHint && have && src.kind === 'camera' && motion.neutral && !faceCal.on) { puffHint = true; if (motion.auto && !(faceProf && faceProf.pf)) flash('🐹 볼을 부풀리면 따라 해요. 잘 안 되면 🙂 내 얼굴 맞추기', 6000); }
  micUpdate();
  motion.update(raw, have, now / 1000, t, dt, mirror);
  motion.p.acc = accIdx;
  render(motion.p, t, BGS[bgIdx][1]);
  drawPreview();
  const s = statusText(now);
  if (s !== lastStatus) { statusEl.textContent = s; lastStatus = s; }
  requestAnimationFrame(frame);
}

// 시험용: 주소 뒤에 ?test=sample / ?test=demo 를 붙이면 바로 시작
window.__vt = { motion, face, hands, features, faceCal, get prof() { return faceProf; }, set prof(v) { faceProf = v; }, get latest() { return latest; }, get status() { return statusEl.textContent; }, render, R };

(async () => {
  try {
    await loadRig();
  } catch (e) { setStatus('파츠 불러오기 실패: ' + e.message); return; }
  layout();
  setStatus('');
  requestAnimationFrame(frame);
  const q = new URLSearchParams(location.search).get('test');
  if (q === 'sample') $('bSample').click();
  if (q === 'demo') $('bDemo').click();
  if (q === 'prev') $('bPrev').click();
})();
