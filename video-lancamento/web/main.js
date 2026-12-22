// vídeo de lançamento do teo — cada quadro é função do tempo t (segundos). renderAt(t) desenha o quadro.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// as texturas de canvas precisam da fonte da marca já carregada
await Promise.all(['500', '600', '700'].map((w) => document.fonts.load(`${w} 40px M`)));

// ---------- utilidades de tempo ----------
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, k) => a + (b - a) * k;
const prog = (t, a, b) => clamp((t - a) / (b - a));
const eio = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
const eout = (k) => 1 - Math.pow(1 - k, 3);
const ein = (k) => k * k * k;
const back = (k) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2); };
const pop = (t, a, d = 0.45) => back(prog(t, a, a + d)); // entrada com leve "pulo"
const rnd = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

// ---------- cores da marca ----------
const C = {
  primary: '#FF5C00', cream: '#FFF3EA', creamDeep: '#FFE6D5', bg: '#FFFAF6', text: '#1A1A1A',
  soft: '#6E6660', faint: '#A8A09A', line: '#F1E8E1', income: '#1F9D6B', incomeSoft: '#E8F6EF',
};

// ---------- renderer / cena ----------
const canvas = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(1080, 1920, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setClearColor(0x000000, 0);

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

const camera = new THREE.PerspectiveCamera(32, 1080 / 1920, 0.1, 100);

const hemi = new THREE.HemisphereLight(0xffffff, 0x223044, 0.6);
scene.add(hemi);
const key = new THREE.DirectionalLight(0xffffff, 2.2);
key.position.set(2.5, 3.5, 4);
scene.add(key);
const rim = new THREE.DirectionalLight(0x88aaff, 2.5);
rim.position.set(-3, 1.5, -3);
scene.add(rim);
const glow = new THREE.PointLight(0xff5c00, 0, 4, 2);
scene.add(glow);

// ---------- texturas de canvas ----------
function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
function font(g, size, weight = 600) { g.font = `${weight} ${size}px M`; }
function canvasTex(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }

// ---------- celular ----------
const PW = 1.0, PH = 2.1, PD = 0.085;
const phone = new THREE.Group();
scene.add(phone);
const bodyMat = new THREE.MeshPhysicalMaterial({ color: 0x8f8b85, metalness: 1, roughness: 0.34, clearcoat: 0.6, clearcoatRoughness: 0.25 });
phone.add(new THREE.Mesh(new RoundedBoxGeometry(PW, PH, PD, 8, 0.13), bodyMat));
// moldura preta da tela
const bezel = new THREE.Mesh(new THREE.PlaneGeometry(PW - 0.035, PH - 0.035), new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.4 }));
bezel.position.z = PD / 2 + 0.0008;
phone.add(bezel);
// tela (ui desenhada em canvas)
const SW = 780, SH = 1690;
const screenCanvas = makeCanvas(SW, SH);
const sg = screenCanvas.getContext('2d');
const screenTex = canvasTex(screenCanvas);
const screenMat = new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false });
const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(PW - 0.07, PH - 0.07), screenMat);
screenMesh.position.z = PD / 2 + 0.0016;
phone.add(screenMesh);
// vidro com reflexo
const glass = new THREE.Mesh(new THREE.PlaneGeometry(PW - 0.035, PH - 0.035),
  new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0, roughness: 0.02, transparent: true, opacity: 0.12, clearcoat: 1, envMapIntensity: 1.6 }));
glass.position.z = PD / 2 + 0.003;
phone.add(glass);
// câmera traseira
const backMat = new THREE.MeshPhysicalMaterial({ color: 0xb9b4ad, metalness: 0.2, roughness: 0.55, clearcoat: 0.3 });
const backPanel = new THREE.Mesh(new THREE.PlaneGeometry(PW - 0.03, PH - 0.03), backMat);
backPanel.position.z = -PD / 2 - 0.0008; backPanel.rotation.y = Math.PI; phone.add(backPanel);
const camBump = new THREE.Mesh(new RoundedBoxGeometry(0.4, 0.4, 0.03, 4, 0.1), new THREE.MeshPhysicalMaterial({ color: 0xc9c4bd, metalness: 0.3, roughness: 0.2, clearcoat: 1 }));
camBump.position.set(-0.24, 0.78, -PD / 2 - 0.012);
phone.add(camBump);
const lensMat = new THREE.MeshPhysicalMaterial({ color: 0x0a0c10, metalness: 0.2, roughness: 0.05, clearcoat: 1, iridescence: 0.6 });
const ringMat = new THREE.MeshPhysicalMaterial({ color: 0x8f8b85, metalness: 1, roughness: 0.2 });
[[-0.33, 0.87], [-0.33, 0.69], [-0.15, 0.78]].forEach(([x, y]) => {
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.035, 48), ringMat); ring.rotation.x = Math.PI / 2; ring.position.set(x, y, -PD / 2 - 0.03); phone.add(ring);
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.04, 48), lensMat); lens.rotation.x = Math.PI / 2; lens.position.set(x, y, -PD / 2 - 0.033); phone.add(lens);
});
// botões laterais (ação + volume à esquerda, lateral à direita)
const btnMat = new THREE.MeshPhysicalMaterial({ color: 0x8f8b85, metalness: 1, roughness: 0.3 });
[[-1, 0.62, 0.09], [-1, 0.42, 0.16], [-1, 0.2, 0.16], [1, 0.4, 0.24]].forEach(([sd, y, h]) => {
  const b = new THREE.Mesh(new RoundedBoxGeometry(0.02, h, 0.04, 2, 0.008), btnMat); b.position.set(sd * (PW / 2 + 0.006), y, 0); phone.add(b);
});
// ilha da câmera frontal
const island = new THREE.Mesh(new RoundedBoxGeometry(0.15, 0.042, 0.004, 4, 0.02), new THREE.MeshBasicMaterial({ color: 0x000000 }));
island.position.set(0, PH / 2 - 0.075, PD / 2 + 0.0035);
phone.add(island);

// ---------- objetos da correria ----------
const chaos = []; // {mesh, t0, orbit params}
function addChaos(mesh, t0, i, opts = {}) {
  mesh.userData = { t0, i, lane: opts.lane, r: opts.r ?? lerp(0.95, 1.45, rnd(i)), a0: rnd(i + 3) * Math.PI * 2, y0: opts.y ?? lerp(-1.0, 1.0, rnd(i + 7)),
    sp: lerp(0.35, 0.7, rnd(i + 11)) * (rnd(i + 13) > 0.5 ? 1 : -1), spin: lerp(0.6, 1.6, rnd(i + 17)), s: opts.s ?? 1 };
  mesh.scale.setScalar(0.0001);
  scene.add(mesh);
  chaos.push(mesh);
}
// bolhas de notificação 3d (uma por palavra)
function notifTexture(title, body, icon) {
  const c = makeCanvas(640, 170), g = c.getContext('2d');
  rr(g, 4, 4, 632, 162, 40); g.fillStyle = 'rgba(245,246,250,0.96)'; g.fill();
  rr(g, 28, 33, 104, 104, 26); g.fillStyle = icon; g.fill();
  g.fillStyle = C.text; font(g, 38, 700); g.fillText(title, 160, 76);
  g.fillStyle = '#4a4f59'; font(g, 34, 500); g.fillText(body, 160, 126);
  return canvasTex(c);
}
const notifGeo = new RoundedBoxGeometry(0.9, 0.24, 0.02, 4, 0.06);
function notifMesh(title, body, icon) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.24), new THREE.MeshBasicMaterial({ map: notifTexture(title, body, icon), transparent: true, toneMapped: false }));
  return m;
}
[[0.05, 'alarme · 07:40', 'acorda!', '#FF9F0A'], [0.85, 'trabalho · 08:55', 'reunião em 5 min', '#5E5CE6'],
 [1.65, 'conta de luz · 12:10', 'vence hoje', '#FF453A'], [2.3, 'pix · 13:02', 'você enviou r$ 120,00', '#30B0A0'],
 [3.3, 'boleto · 15:40', 'internet vence amanhã', '#8E8E93'], [4.1, 'pix recebido · 17:26', 'r$ 50,00', '#30B0A0'],
 [5.0, 'cartão · 21:11', 'sua fatura fecha amanhã', '#5E5CE6'], [6.2, 'aluguel · 23:52', 'vence dia 5', '#FF453A']]
  .forEach(([t0, a, b, col], k) => addChaos(notifMesh(a, b, col), t0, k * 5 + 1, { lane: k }));
// boletos
function boletoTex(name, value) {
  const c = makeCanvas(420, 600), g = c.getContext('2d');
  g.fillStyle = '#fbfaf7'; g.fillRect(0, 0, 420, 600);
  g.fillStyle = '#222'; font(g, 30, 700); g.fillText('boleto', 32, 64);
  font(g, 24, 500); g.fillStyle = '#666'; g.fillText(name, 32, 104);
  g.fillStyle = '#e8e4dc'; for (let i = 0; i < 6; i++) g.fillRect(32, 150 + i * 44, 356 - (i % 3) * 60, 16);
  g.fillStyle = '#222'; font(g, 40, 700); g.fillText(value, 32, 460);
  font(g, 22, 600); g.fillStyle = '#D93A2B'; g.fillText('vence hoje', 32, 500);
  for (let x = 32; x < 388; x += 4) { if (rnd(x) > 0.45) { g.fillStyle = '#111'; g.fillRect(x, 528, rnd(x + 1) > 0.5 ? 3 : 2, 46); } }
  return canvasTex(c);
}
[['internet', 'r$ 99,90'], ['aluguel', 'r$ 1.450,00'], ['água', 'r$ 64,30'], ['condomínio', 'r$ 520,00'], ['escola', 'r$ 890,00']].forEach(([n, v], k) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.66), new THREE.MeshStandardMaterial({ map: boletoTex(n, v), roughness: 0.85, side: THREE.DoubleSide }));
  addChaos(m, 3.05 + k * 0.25, 40 + k * 3);
});
// moedas (pix)
const coinGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.022, 48);
const coinMat = new THREE.MeshPhysicalMaterial({ color: 0xffd08a, metalness: 1, roughness: 0.15, envMapIntensity: 2.5, clearcoat: 0.6 });
for (let k = 0; k < 5; k++) { const m = new THREE.Mesh(coinGeo, coinMat); addChaos(m, 3.95 + k * 0.07, 60 + k * 2, { r: lerp(0.8, 1.3, rnd(k + 90)) }); }
// cartões
function cardTex(bg, fg, label, num) {
  const c = makeCanvas(860, 540), g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 860, 540); gr.addColorStop(0, bg[0]); gr.addColorStop(1, bg[1]);
  g.fillStyle = gr; g.fillRect(0, 0, 860, 540);
  rr(g, 70, 170, 120, 90, 16); g.fillStyle = 'rgba(255,215,140,0.9)'; g.fill();
  g.fillStyle = fg; font(g, 52, 700); g.fillText(label, 70, 110);
  font(g, 46, 600); g.fillText(num, 70, 420);
  return canvasTex(c);
}
const cardGeo = new RoundedBoxGeometry(0.86, 0.54, 0.018, 4, 0.045);
function cardMesh(tex) {
  const side = new THREE.MeshPhysicalMaterial({ color: 0x222222, metalness: 0.6, roughness: 0.3 });
  const face = new THREE.MeshPhysicalMaterial({ map: tex, metalness: 0.25, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.08 });
  const g = new THREE.Group();
  g.add(new THREE.Mesh(cardGeo, side));
  const f = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.52), face); f.position.z = 0.0095; g.add(f);
  const b = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.52), face); b.position.z = -0.0095; b.rotation.y = Math.PI; g.add(b);
  return g;
}
[[['#3b3f49', '#16181d'], '#ffffff', 'crédito', '•••• 4821'], [['#6b2fd1', '#3a137a'], '#ffffff', 'débito', '•••• 0917'], [['#ffffff', '#d9dde3'], '#1A1A1A', 'black', '•••• 3366']]
  .forEach(([bg, fg, l, n], k) => addChaos(cardMesh(cardTex(bg, fg, l, n)), 4.9 + k * 0.15, 80 + k * 4));

// ---------- vidro líquido ----------
const liquidMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0, roughness: 0.0, transmission: 1, thickness: 0.4, ior: 1.5, attenuationColor: new THREE.Color(0xfff1e6), attenuationDistance: 2,
  iridescence: 0.35, iridescenceIOR: 1.3, clearcoat: 1, clearcoatRoughness: 0.0, envMapIntensity: 0.55, specularIntensity: 1 });
function pill(w, h, d) { const g = new RoundedBoxGeometry(w, h, d, 10, Math.min(h, d) / 2 - 0.001); return g; }
const tabGlass = new THREE.Mesh(pill(PW - 0.2, 0.15, 0.05), liquidMat);
tabGlass.position.set(0, -PH / 2 + 0.17, PD / 2 + 0.03); tabGlass.scale.setScalar(0.0001); phone.add(tabGlass);
const lens = new THREE.Mesh(new THREE.SphereGeometry(0.3, 64, 48), liquidMat); // gota de vidro
lens.scale.setScalar(0.0001); phone.add(lens);
const SWEEPS = [15.0, 20.6, 24.0, 25.9, 28.0];

// ---------- botão "+" ----------
const plus = new THREE.Group();
const plusDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.12, 96),
  new THREE.MeshPhysicalMaterial({ color: 0xff5c00, emissive: 0xff5c00, emissiveIntensity: 0.04, metalness: 0.0, roughness: 0.35, clearcoat: 1 }));
plusDisc.rotation.x = Math.PI / 2;
plus.add(plusDisc);
const plusBarMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.6 });
const pb1 = new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.06, 0.04, 3, 0.02), plusBarMat); pb1.position.z = 0.07; plus.add(pb1);
const pb2 = pb1.clone(); pb2.rotation.z = Math.PI / 2; plus.add(pb2);
plus.scale.setScalar(0.0001);
scene.add(plus);

// ---------- horizonte: fita de luz em volta do celular ----------
const ribbonPts = [];
const DAYS = 31;
const balance = (d) => { // saldo fictício do mês: cai, salário no dia 5, contas, termina positivo
  let v = 0.15 - d * 0.012; if (d >= 5) v += 0.55; if (d >= 10) v -= 0.18; if (d >= 20) v -= 0.12; return v;
};
for (let i = 0; i <= 120; i++) {
  const k = i / 120, d = k * (DAYS - 1);
  const a = lerp(-Math.PI * 0.95, Math.PI * 1.05, k);
  ribbonPts.push(new THREE.Vector3(Math.sin(a) * 0.95, lerp(-0.85, 0.35, k) + balance(d) * 0.9, Math.cos(a) * 0.62));
}
const ribbonCurve = new THREE.CatmullRomCurve3(ribbonPts);
const ribbonGeo = new THREE.TubeGeometry(ribbonCurve, 400, 0.028, 12, false);
const ribbon = new THREE.Mesh(ribbonGeo, new THREE.MeshStandardMaterial({ color: 0x1f9d6b, emissive: 0x2fd08f, emissiveIntensity: 2.2, roughness: 0.3 }));
scene.add(ribbon);
const ribbonIdx = ribbonGeo.index.count;
const dayDots = [];
const dotGeo = new THREE.SphereGeometry(0.03, 24, 16);
for (let d = 0; d < DAYS; d += 2) {
  const m = new THREE.Mesh(dotGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x2fd08f, emissiveIntensity: 0.8 }));
  m.userData.k = d / (DAYS - 1);
  m.position.copy(ribbonCurve.getPoint(m.userData.k));
  scene.add(m); dayDots.push(m);
}

// ---------- extrato (arquivo), cartão teo, caixinha ----------
function fileTex() {
  const c = makeCanvas(400, 520), g = c.getContext('2d');
  rr(g, 0, 0, 400, 520, 36); g.fillStyle = '#ffffff'; g.fill();
  rr(g, 40, 50, 120, 120, 28); g.fillStyle = C.cream; g.fill();
  g.fillStyle = C.primary; font(g, 46, 700); g.fillText('ofx', 58, 128);
  g.fillStyle = C.text; font(g, 40, 700); g.fillText('extrato', 40, 250);
  g.fillStyle = C.soft; font(g, 28, 500); g.fillText('dezembro', 40, 296);
  g.fillStyle = C.line; for (let i = 0; i < 4; i++) { rr(g, 40, 340 + i * 40, 320 - i * 40, 16, 8); g.fill(); }
  return canvasTex(c);
}
const fileDoc = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.55), new THREE.MeshStandardMaterial({ map: fileTex(), transparent: true, roughness: 0.6, side: THREE.DoubleSide }));
fileDoc.scale.setScalar(0.0001); scene.add(fileDoc);

function teoCardFront() {
  const c = makeCanvas(860, 540), g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 860, 540); gr.addColorStop(0, '#ff7a2e'); gr.addColorStop(1, '#e24f00');
  g.fillStyle = gr; g.fillRect(0, 0, 860, 540);
  rr(g, 70, 170, 120, 90, 16); g.fillStyle = 'rgba(255,230,190,0.95)'; g.fill();
  g.fillStyle = '#fff'; font(g, 46, 600); g.fillText('fatura de dezembro', 70, 110); g.fillText('•••• 2048', 70, 440);
  return canvasTex(c);
}
function teoCardBack() {
  const c = makeCanvas(860, 540), g = c.getContext('2d');
  g.fillStyle = '#FFF3EA'; g.fillRect(0, 0, 860, 540);
  g.beginPath(); g.arc(430, 210, 90, 0, Math.PI * 2); g.fillStyle = C.income; g.fill();
  g.strokeStyle = '#fff'; g.lineWidth = 22; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(385, 212); g.lineTo(420, 247); g.lineTo(480, 180); g.stroke();
  g.fillStyle = C.text; font(g, 60, 700); g.textAlign = 'center'; g.fillText('fatura paga', 430, 400);
  g.fillStyle = C.soft; font(g, 36, 500); g.fillText('sem contar duas vezes', 430, 455);
  return canvasTex(c);
}
const teoCard = new THREE.Group();
{
  teoCard.add(new THREE.Mesh(cardGeo, new THREE.MeshPhysicalMaterial({ color: 0xdddddd, metalness: 0.5, roughness: 0.3 })));
  const f = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.52), new THREE.MeshPhysicalMaterial({ map: teoCardFront(), roughness: 0.3, clearcoat: 1, metalness: 0.2 }));
  f.position.z = 0.0095; teoCard.add(f);
  const b = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.52), new THREE.MeshPhysicalMaterial({ map: teoCardBack(), roughness: 0.5, clearcoat: 0.6 }));
  b.position.z = -0.0095; b.rotation.y = Math.PI; teoCard.add(b);
}
teoCard.scale.setScalar(0.0001); scene.add(teoCard);

const jar = new THREE.Group();
const jarGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.56, 64, 1, true),
  new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.03, metalness: 0, transparent: true, opacity: 0.28, clearcoat: 1, side: THREE.DoubleSide, envMapIntensity: 2 }));
jar.add(jarGlass);
const jarBase = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.245, 0.03, 64), new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.1, transparent: true, opacity: 0.5 }));
jarBase.position.y = -0.28; jar.add(jarBase);
const jarLid = new THREE.Mesh(new THREE.CylinderGeometry(0.255, 0.255, 0.06, 64), new THREE.MeshPhysicalMaterial({ color: 0xff5c00, roughness: 0.3, clearcoat: 1 }));
jarLid.position.y = 0.31; jar.add(jarLid);
const jarFill = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1, 64), new THREE.MeshPhysicalMaterial({ color: 0xffb37a, emissive: 0xff7a2e, emissiveIntensity: 0.25, roughness: 0.35, transparent: true, opacity: 0.92 }));
jar.add(jarFill);
const jarCoins = [];
for (let k = 0; k < 4; k++) { const m = new THREE.Mesh(coinGeo, coinMat); m.scale.setScalar(0.6); jar.add(m); jarCoins.push(m); }
jar.scale.setScalar(0.0001); scene.add(jar);

// ---------- confete (alívio) ----------
const CONF = 70;
const confGeo = new THREE.SphereGeometry(0.022, 12, 8);
const confColors = [0xff5c00, 0xffb37a, 0xffffff, 0x1f9d6b, 0xffd19a];
const confetti = [];
for (let i = 0; i < CONF; i++) {
  const m = new THREE.Mesh(confGeo, new THREE.MeshStandardMaterial({ color: confColors[i % 5], emissive: confColors[i % 5], emissiveIntensity: 0.35, roughness: 0.4 }));
  const th = rnd(i + 500) * Math.PI * 2, ph = lerp(-0.3, 1.2, rnd(i + 600));
  m.userData.v = new THREE.Vector3(Math.cos(th) * Math.cos(ph), Math.sin(ph) + 0.3, Math.sin(th) * Math.cos(ph) * 0.6).multiplyScalar(lerp(1.3, 2.6, rnd(i + 700)));
  m.scale.setScalar(0.0001); scene.add(m); confetti.push(m);
}

// ---------- câmera: quadros-chave com movimento suave ----------
const camKeys = [
  [0, [-1.6, 0.4, 5.2], [-1.3, 0.5, 0]], [8.6, [1.2, 0.5, 5.0], [1.0, 0.55, 0]],
  [10.6, [0, 0.55, 5.0], [0, 0.5, 0]], [11.2, [0, 0.55, 5.0], [0, 0.5, 0]], [12.3, [0, 0.50, 5.00], [0, 0.52, 0]],
  [15.0, [0.15, 0.50, 4.76], [0, 0.52, 0]], [17.5, [-0.9, 1.05, 5.61], [0, 0.47, 0]], [20.6, [0.2, 0.60, 5.37], [0, 0.57, 0]],
  [24.0, [0.0, 0.55, 5.73], [0, 0.52, 0]], [28.0, [0.0, 0.55, 5.25], [0, 0.57, 0]], [30.6, [0, 0.55, 6.83], [0, 0.27, 0]], [35, [0, 0.60, 7.32], [0, 0.22, 0]],
];
function camAt(t) {
  let i = 0; while (i < camKeys.length - 2 && t > camKeys[i + 1][0]) i++;
  const [ta, pa, la] = camKeys[i], [tb, pb, lb] = camKeys[i + 1];
  const k = i === 0 ? prog(t, ta, tb) : eio(prog(t, ta, tb));
  camera.position.set(lerp(pa[0], pb[0], k), lerp(pa[1], pb[1], k), lerp(pa[2], pb[2], k));
  camera.lookAt(lerp(la[0], lb[0], k), lerp(la[1], lb[1], k), lerp(la[2], lb[2], k));
}

// ---------- ui da tela ----------
const MONTH_CLOCK = (t) => { // o dia voa: 07:40 -> 23:58
  const m = Math.floor(lerp(7 * 60 + 40, 23 * 60 + 58, eio(prog(t, 0, 8.4))));
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};
const lockNotifs = [
  [0.05, 'alarme', 'acorda! 07:40', '#FF9F0A'], [0.85, 'trabalho', 'reunião em 5 min', '#5E5CE6'],
  [1.65, 'conta de luz', 'vence hoje', '#FF453A'], [2.3, 'pix', 'você enviou r$ 120,00', '#30B0A0'],
  [3.05, 'boleto', 'internet vence amanhã', '#8E8E93'], [3.95, 'pix recebido', 'r$ 50,00', '#30B0A0'],
  [4.9, 'cartão', 'sua fatura fecha amanhã', '#5E5CE6'], [5.5, 'aluguel', 'vence dia 5', '#FF453A'],
];
function drawLock(t) {
  const g = sg;
  const gr = g.createLinearGradient(0, 0, 0, SH); gr.addColorStop(0, '#1d2433'); gr.addColorStop(1, '#0a0c12');
  g.fillStyle = gr; g.fillRect(0, 0, SW, SH);
  g.fillStyle = 'rgba(255,255,255,0.75)'; font(g, 34, 600); g.textAlign = 'center'; g.fillText('segunda, 21 de dezembro', SW / 2, 230);
  g.fillStyle = '#fff'; font(g, 170, 600); g.fillText(MONTH_CLOCK(t), SW / 2, 410); g.textAlign = 'left';
  const shown = lockNotifs.filter((n) => t >= n[0]);
  shown.reverse().slice(0, 7).forEach((n, idx) => {
    const k = eout(prog(t, n[0], n[0] + 0.3));
    const y = 520 + idx * 150 - (1 - k) * 60;
    g.globalAlpha = k * (1 - idx * 0.08);
    rr(g, 40, y, SW - 80, 132, 36); g.fillStyle = 'rgba(255,255,255,0.16)'; g.fill();
    rr(g, 66, y + 28, 76, 76, 20); g.fillStyle = n[3]; g.fill();
    g.fillStyle = '#fff'; font(g, 32, 700); g.fillText(n[1], 166, y + 60);
    g.fillStyle = 'rgba(255,255,255,0.8)'; font(g, 30, 500); g.fillText(n[2], 166, y + 102);
    g.globalAlpha = 1;
  });
}
function appChrome(g, title, tab) {
  g.fillStyle = C.bg; g.fillRect(0, 0, SW, SH);
  // manchas de cor suaves atrás do vidro
  [[120, 380, 380, 'rgba(255,92,0,0.22)'], [690, 900, 420, 'rgba(255,179,122,0.30)'], [200, 1400, 400, 'rgba(255,214,180,0.45)']].forEach(([x, y, r, c]) => {
    const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, c); gr.addColorStop(1, 'rgba(255,250,246,0)'); g.fillStyle = gr; g.fillRect(0, 0, SW, SH);
  });
  g.fillStyle = C.text; font(g, 30, 600); g.fillText('9:41', 60, 76);
  if (title) { font(g, 54, 700); g.fillText(title, 50, 200); }
  // barra inferior com o "+"

  const tabs = ['início', 'horizonte', '', 'extrato', 'metas'];
  tabs.forEach((n, i) => {
    if (!n) return;
    const x = 78 + i * 156;
    g.fillStyle = i === tab ? C.primary : C.faint;
    g.beginPath(); g.arc(x, SH - 112, 14, 0, Math.PI * 2); g.fill();
    font(g, 24, 600); g.textAlign = 'center'; g.fillText(n, x, SH - 64); g.textAlign = 'left';
  });
  g.beginPath(); g.arc(SW / 2, SH - 120, 58, 0, Math.PI * 2); g.fillStyle = C.primary; g.fill();
  g.fillStyle = '#fff'; g.fillRect(SW / 2 - 24, SH - 124, 48, 8); g.fillRect(SW / 2 - 4, SH - 144, 8, 48);
}
function card(g, x, y, w, h, fill = '#fff') { // cartão de vidro: translúcido, brilho na borda de cima
  g.save(); g.shadowColor = 'rgba(120,70,30,0.10)'; g.shadowBlur = 30; g.shadowOffsetY = 8;
  rr(g, x, y, w, h, 34); g.fillStyle = fill === '#fff' ? 'rgba(255,255,255,0.62)' : fill; g.fill(); g.restore();
  const hl = g.createLinearGradient(0, y, 0, y + h); hl.addColorStop(0, 'rgba(255,255,255,0.95)'); hl.addColorStop(0.35, 'rgba(255,255,255,0.15)'); hl.addColorStop(1, 'rgba(255,255,255,0.55)');
  rr(g, x + 1.5, y + 1.5, w - 3, h - 3, 33); g.strokeStyle = hl; g.lineWidth = 3; g.stroke();
  const sh = g.createLinearGradient(x, y, x + w * 0.6, y + h * 0.6); sh.addColorStop(0, 'rgba(255,255,255,0.35)'); sh.addColorStop(1, 'rgba(255,255,255,0)');
  rr(g, x, y, w, h, 34); g.fillStyle = sh; g.fill();
}
function chip(g, x, y, label, on) {
  font(g, 30, 600); const w = g.measureText(label).width + 56;
  rr(g, x, y, w, 70, 35); g.fillStyle = on ? C.primary : '#fff'; g.fill();
  if (!on) { g.strokeStyle = C.line; g.lineWidth = 3; g.stroke(); }
  g.fillStyle = on ? '#fff' : C.text; g.fillText(label, x + 28, y + 46);
  return w;
}
function money(v) { const s = Math.abs(v).toFixed(2).split('.'); return `r$ ${s[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${s[1]}`; }
function tapRing(g, x, y, t, t0) {
  const k = prog(t, t0, t0 + 0.4); if (k <= 0 || k >= 1) return;
  g.beginPath(); g.arc(x, y, 30 + k * 70, 0, Math.PI * 2); g.fillStyle = `rgba(255,92,0,${0.25 * (1 - k)})`; g.fill();
}
function drawNova(t) {
  const g = sg; appChrome(g, null, -1);
  g.fillStyle = C.text; font(g, 46, 700); g.fillText('nova movimentação', 50, 190);
  // despesa / receita
  rr(g, 50, 240, SW - 100, 84, 42); g.fillStyle = C.muted || '#F2F2F2'; g.fill();
  rr(g, 56, 246, (SW - 112) / 2, 72, 36); g.fillStyle = '#fff'; g.fill();
  font(g, 32, 600); g.textAlign = 'center'; g.fillStyle = C.text; g.fillText('despesa', 50 + (SW - 100) / 4, 294);
  g.fillStyle = C.soft; g.fillText('receita', 50 + 3 * (SW - 100) / 4, 294);
  // valor digitado
  const digits = '3290'; const n = Math.floor(clamp((t - 12.6) / 0.22, 0, 4));
  const cents = n === 0 ? 0 : parseInt(digits.slice(0, n), 10);
  g.fillStyle = n ? C.text : C.faint; font(g, 128, 700); g.fillText(money(cents / 100), SW / 2, 520);
  g.fillStyle = C.soft; font(g, 30, 500); g.fillText('mercado', SW / 2, 590); g.textAlign = 'left';
  g.fillStyle = C.text; font(g, 34, 700); g.fillText('onde foi?', 50, 720);
  const on1 = t > 13.65; let x = 50;
  x += chip(g, x, 750, 'conta principal', on1) + 16; chip(g, x, 750, 'cartão', false);
  tapRing(g, 190, 785, t, 13.65);
  g.fillStyle = C.text; font(g, 34, 700); g.fillText('categoria', 50, 920);
  const on2 = t > 14.0; x = 50;
  x += chip(g, x, 950, 'mercado', on2) + 16; x += chip(g, x, 950, 'casa', false) + 16; chip(g, x, 950, 'lazer', false);
  tapRing(g, 130, 985, t, 14.0);
  // salvar
  const press = t > 14.35 && t < 14.5 ? 0.96 : 1;
  g.save(); g.translate(SW / 2, 1290); g.scale(press, press);
  rr(g, -(SW - 100) / 2, -55, SW - 100, 110, 55); g.fillStyle = C.primary; g.fill();
  g.fillStyle = '#fff'; font(g, 38, 700); g.textAlign = 'center'; g.fillText('salvar', 0, 13); g.textAlign = 'left'; g.restore();
  tapRing(g, SW / 2, 1290, t, 14.35);
  // aviso
  const tk = eout(prog(t, 14.5, 14.8));
  if (tk > 0) {
    g.globalAlpha = tk; card(g, 40, 1360 - tk * 30, SW - 80, 110, C.text);
    g.fillStyle = '#fff'; font(g, 30, 600); g.fillText('anotado! vai aparecer no seu horizonte.', 80, 1428 - tk * 30); g.globalAlpha = 1;
  }
}
function drawHorizonte(t) {
  const g = sg; appChrome(g, 'horizonte', 1);
  card(g, 40, 250, SW - 80, 230);
  g.fillStyle = C.soft; font(g, 30, 600); g.fillText('fim do mês', 80, 320);
  g.fillStyle = C.income; font(g, 84, 700); g.fillText(money(1240), 80, 420);
  const rows = [['seg, 22', 'mercado', -32.9, 1987.1], ['ter, 23', 'luz', -148.3, 1838.8], ['qua, 24', 'ceia de natal', -220, 1618.8],
    ['sex, 26', 'freela', 600, 2218.8], ['seg, 29', 'internet', -99.9, 2118.9], ['qua, 31', 'aluguel', -878.9, 1240]];
  rows.forEach((r, i) => {
    const k = eout(prog(t, 15.3 + i * 0.32, 15.7 + i * 0.32)); if (k <= 0) return;
    const y = 530 + i * 150 + (1 - k) * 40;
    g.globalAlpha = k; card(g, 40, y, SW - 80, 128);
    g.fillStyle = C.soft; font(g, 26, 600); g.fillText(r[0], 76, y + 50);
    g.fillStyle = C.text; font(g, 32, 600); g.fillText(r[1], 76, y + 96);
    g.textAlign = 'right'; g.fillStyle = r[2] > 0 ? C.income : C.text; font(g, 30, 600); g.fillText((r[2] > 0 ? '+ ' : '− ') + money(r[2]), SW - 76, y + 50);
    g.fillStyle = C.income; font(g, 30, 700); g.fillText(money(r[3]), SW - 76, y + 96); g.textAlign = 'left'; g.globalAlpha = 1;
  });
}
function drawInicio(t, mode) {
  const g = sg; appChrome(g, null, 0);
  g.fillStyle = C.text; font(g, 54, 700); g.fillText('bom dia!', 50, 220);
  card(g, 40, 290, SW - 80, 210);
  g.fillStyle = C.soft; font(g, 30, 600); g.fillText('disponível nas contas', 80, 360);
  g.fillStyle = C.text; font(g, 76, 700); g.fillText(money(2380), 80, 450);
  // "hoje ainda dá pra gastar" com rolo de números (o truque aparece só aqui)
  card(g, 40, 540, SW - 80, 330, C.cream);
  g.fillStyle = C.soft; font(g, 32, 600); g.fillText('hoje ainda dá pra gastar', 80, 620);
  const target = 87.4, rk = mode === 'roll' ? eout(prog(t, 21.0, 22.2)) : 1;
  const v = target * rk;
  g.save(); rr(g, 70, 650, SW - 140, 150, 20); g.clip();
  const roll = (1 - rk) * 60;
  g.fillStyle = C.primary; font(g, 120, 700); g.fillText(money(v), 80, 770 + roll);
  g.restore();
  g.fillStyle = C.soft; font(g, 28, 500); g.fillText('pra fechar o mês no azul', 80, 840);
  if (mode === 'ok') {
    const k = pop(t, 29.3, 0.5);
    if (k > 0) {
      g.save(); g.translate(SW / 2, 1150); g.scale(k, k);
      g.beginPath(); g.arc(0, 0, 120, 0, Math.PI * 2); g.fillStyle = C.income; g.fill();
      g.strokeStyle = '#fff'; g.lineWidth = 26; g.lineCap = 'round'; g.lineJoin = 'round';
      g.beginPath(); g.moveTo(-52, 4); g.lineTo(-12, 44); g.lineTo(58, -36); g.stroke(); g.restore();
      g.globalAlpha = clamp(k); g.fillStyle = C.text; font(g, 48, 700); g.textAlign = 'center'; g.fillText('tudo em dia', SW / 2, 1340);
      g.fillStyle = C.soft; font(g, 30, 500); g.fillText('nenhuma conta esquecida', SW / 2, 1392); g.textAlign = 'left'; g.globalAlpha = 1;
    }
  } else {
    const rows = [['mercado', -32.9], ['salário', 4200], ['farmácia', -27.5]];
    rows.forEach((r, i) => {
      const y = 920 + i * 140; card(g, 40, y, SW - 80, 120);
      g.fillStyle = C.text; font(g, 32, 600); g.fillText(r[0], 80, y + 72);
      g.textAlign = 'right'; g.fillStyle = r[1] > 0 ? C.income : C.text; g.fillText((r[1] > 0 ? '+ ' : '− ') + money(r[1]), SW - 80, y + 72); g.textAlign = 'left';
    });
  }
}
function drawExtrato(t) {
  const g = sg; appChrome(g, 'extrato', 3);
  rr(g, 50, 240, SW - 100, 90, 45); g.fillStyle = C.cream; g.fill();
  g.fillStyle = C.primary; font(g, 32, 700); g.textAlign = 'center'; g.fillText('importar extrato do banco', SW / 2, 298); g.textAlign = 'left';
  const rows = [['uber', -18.4], ['padaria', -12], ['pix · aluguel', -1450], ['spotify', -21.9], ['mercado', -186.3], ['salário', 4200]];
  rows.forEach((r, i) => {
    const k = eout(prog(t, 24.75 + i * 0.12, 25.1 + i * 0.12)); if (k <= 0) return;
    const y = 380 + i * 140 + (1 - k) * 30;
    g.globalAlpha = k; card(g, 40, y, SW - 80, 120);
    g.fillStyle = C.text; font(g, 32, 600); g.fillText(r[0], 80, y + 58);
    g.fillStyle = C.income; font(g, 24, 600); g.fillText('importado ✓', 80, y + 96);
    g.textAlign = 'right'; g.fillStyle = r[1] > 0 ? C.income : C.text; font(g, 32, 600); g.fillText((r[1] > 0 ? '+ ' : '− ') + money(r[1]), SW - 80, y + 72); g.textAlign = 'left'; g.globalAlpha = 1;
  });
}
function drawMetas(t) {
  const g = sg; appChrome(g, 'metas', 4);
  card(g, 40, 250, SW - 80, 400);
  g.fillStyle = C.text; font(g, 44, 700); g.fillText('viagem pra praia', 80, 340);
  const p = 0.38 + 0.34 * eout(prog(t, 26.6, 27.6));
  g.fillStyle = C.soft; font(g, 30, 500); g.fillText(`${money(2600 * p)} de ${money(2600)}`, 80, 400);
  rr(g, 80, 450, SW - 160, 36, 18); g.fillStyle = C.creamDeep; g.fill();
  rr(g, 80, 450, (SW - 160) * p, 36, 18); g.fillStyle = C.primary; g.fill();
  g.fillStyle = C.primary; font(g, 60, 700); g.fillText(`${Math.round(p * 100)}%`, 80, 590);
  card(g, 40, 700, SW - 80, 200);
  g.fillStyle = C.text; font(g, 40, 700); g.fillText('reserva', 80, 780);
  rr(g, 80, 820, SW - 160, 30, 15); g.fillStyle = C.creamDeep; g.fill();
  rr(g, 80, 820, (SW - 160) * 0.55, 30, 15); g.fillStyle = C.primary; g.fill();
}
function roundMask() { // cantos arredondados da tela
  sg.globalCompositeOperation = 'destination-in'; rr(sg, 0, 0, SW, SH, 88); sg.fill(); sg.globalCompositeOperation = 'source-over';
}
function drawScreen(t) {
  sg.clearRect(0, 0, SW, SH);
  if (t < 15.0) drawNova(Math.max(t, 12.2));
  else if (t < 20.6) drawHorizonte(t);
  else if (t < 24.0) drawInicio(t, 'roll');
  else if (t < 25.9) drawExtrato(t);
  else if (t < 28.0) drawMetas(t);
  else drawInicio(t, 'ok');
  // fade para preto ao apagar (8.4–8.6) e ao acender (12.15–12.5)
  const off = 1 - prog(t, 12.1, 12.7);
  if (off > 0) { sg.fillStyle = `rgba(0,0,0,${off})`; sg.fillRect(0, 0, SW, SH); }
  // transição de tela: leve brilho
  roundMask();
  screenTex.needsUpdate = true;
}

// ---------- legendas (texto entra palavra por palavra, saindo do desfoque) ----------
const caps = [
  { a: 0.05, b: 0.8, lines: ['acorda.'], size: 150 }, { a: 0.85, b: 1.6, lines: ['trabalha.'], size: 150 },
  { a: 1.65, b: 2.25, lines: ['paga.'], size: 150 }, { a: 2.3, b: 3.0, lines: ['corre!'], size: 150, hi: [0] },
  { a: 3.05, b: 6.0, lines: ['boleto aqui,', 'pix ali…', 'cartão fecha amanhã.'], size: 76, stag: [0, 0.9, 1.85] },
  { a: 6.1, b: 8.6, lines: ['e no fim do mês…'], size: 80 },
  { a: 9.0, b: 10.8, lines: ['vai dar?'], size: 130, y: 650 },
  { a: 11.0, b: 12.2, lines: ['respira.'], size: 110, warm: true },
  { a: 12.25, b: 14.95, lines: ['um gasto', 'em segundos.'], size: 84, warm: true, hi: [1] },
  { a: 15.0, b: 17.2, lines: ['o que entra,', 'o que sai…'], size: 80, warm: true, stag: [0, 1.3] },
  { a: 17.3, b: 20.5, lines: ['seu mês, dia a dia,', 'antes de acontecer.'], size: 70, warm: true, stag: [0, 2.05], hi: [1] },
  { a: 20.75, b: 22.0, lines: ['quanto dá pra', 'gastar hoje.'], size: 84, warm: true },
  { a: 22.05, b: 23.95, lines: ['sem planilha.', 'sem susto.'], size: 84, warm: true, stag: [0, 0.9], hi: [1] },
  { a: 24.05, b: 25.15, lines: ['importa o extrato.'], size: 72, warm: true },
  { a: 25.2, b: 26.45, lines: ['organiza as faturas.'], size: 72, warm: true },
  { a: 26.5, b: 27.95, lines: ['guarda pro', 'que importa.'], size: 80, warm: true, hi: [1] },
  { a: 28.05, b: 29.25, lines: ['e quando você vê…'], size: 76, warm: true },
  { a: 29.3, b: 30.6, lines: ['tá tudo em dia.'], size: 96, warm: true, hi: [0] },
  { a: 31.5, b: 99, lines: ['tudo em ordem.'], size: 64, warm: true, y: 700, soft: true },
];
const capEl = document.getElementById('cap');
function drawCaps(t) {
  const c = caps.find((c) => t >= c.a && t < c.b + 0.3);
  if (!c) { capEl.innerHTML = ''; return; }
  const out = 1 - prog(t, c.b, c.b + 0.3);
  const color = c.warm ? C.text : '#ffffff';
  let html = '';
  c.lines.forEach((ln, li) => {
    const st = c.a + (c.stag ? c.stag[li] : li * 0.18);
    const words = ln.split(' ');
    html += `<span class="line" style="font-size:${c.size}px">`;
    words.forEach((w, wi) => {
      const k = eout(prog(t, st + wi * 0.07, st + wi * 0.07 + 0.42));
      const col = c.hi && c.hi.includes(li) ? C.primary : (c.soft ? C.soft : color);
      const blur = (1 - k) * 14 + (1 - out) * 10;
      html += `<span class="w" style="color:${col};${c.warm ? '' : 'text-shadow:0 4px 30px rgba(0,0,0,0.85),0 0 4px rgba(0,0,0,0.6);'}opacity:${k * out};filter:blur(${blur.toFixed(2)}px);transform:translateY(${((1 - k) * 28 - (1 - out) * 10).toFixed(1)}px)">${w}</span>${wi < words.length - 1 ? ' ' : ''}`;
    });
    html += '</span>';
  });
  capEl.style.top = `${(c.y ?? 440) - 210}px`;
  capEl.innerHTML = html;
}

// ---------- quadro ----------
const bgWarm = document.getElementById('bgWarm');
const vignette = document.getElementById('vignette');
const logo = document.getElementById('logo');
const tmpV = new THREE.Vector3();
const plusTarget = new THREE.Vector3();

function renderAt(t) {
  const warm = eio(prog(t, 11.1, 12.5));
  const dim = 1 - 0.75 * prog(t, 8.2, 9.2) * (1 - prog(t, 10.9, 11.6));
  bgWarm.style.opacity = warm;
  vignette.style.opacity = (1 - warm) * 0.9 + 0.15;
  document.getElementById('bgDark').style.filter = `brightness(${dim})`;

  // luzes: frias e agitadas -> quentes e calmas
  const cool = new THREE.Color(0x9fb6ff), warmC = new THREE.Color(0xffe0c2);
  key.color.copy(cool).lerp(warmC, warm); key.intensity = lerp(2.4, 2.8, warm) * dim;
  rim.color.set(0x6f8cff).lerp(new THREE.Color(0xffb37a), warm); rim.intensity = lerp(3.0, 1.6, warm) * dim;
  hemi.color.set(0xb8c6ff).lerp(new THREE.Color(0xfff3ea), warm); hemi.groundColor.set(0x1a2233).lerp(new THREE.Color(0xffd9bf), warm);
  hemi.intensity = lerp(0.5, 1.1, warm) * dim;
  renderer.toneMappingExposure = lerp(0.95, 1.05, warm) * (0.55 + 0.45 * dim);
  key.position.set(2.5 + Math.sin(t * 0.4) * 0.8 * (1 - warm), 3.5, 4);

  camAt(t);

  // celular: leve flutuação; afunda para o fim
  const sink = eio(prog(t, 30.4, 32.0)) * 1.4;
  const rise = eout(prog(t, 11.35, 12.75));
  phone.visible = t > 11.2;
  phone.position.set(0, lerp(-4.0, -0.32, rise) + Math.sin(t * 1.1) * 0.025 - sink * 0.55, 0);
  phone.rotation.set(lerp(-0.08, 0.04, warm) + Math.sin(t * 0.7) * 0.03, Math.sin(t * 0.5) * lerp(0.28, 0.12, warm), Math.sin(t * 0.6) * 0.02 * (1 - warm));
  // durante a fita do horizonte, gira um pouco para mostrar a profundidade
  phone.rotation.y += 0.35 * Math.sin(Math.PI * prog(t, 15.2, 20.4));
  phone.rotation.x += (1 - rise) * 0.55; phone.rotation.y += (1 - rise) * -0.5; phone.rotation.z += (1 - rise) * 0.12;

  // vidro líquido: a barra de abas pousa sobre a tela; uma lente atravessa a tela a cada troca
  tabGlass.scale.setScalar(Math.max(0.0001, pop(t, 12.6, 0.6)));
  let sw = -1; for (const s0 of SWEEPS) if (t >= s0 - 0.35 && t < s0 + 0.35) sw = (t - (s0 - 0.35)) / 0.7;
  if (sw >= 0) {
    const e = eio(sw);
    lens.position.set(lerp(-0.85, 0.85, e), lerp(-0.55, 0.45, e), PD / 2 + 0.07);
    const sq = 1 + Math.sin(sw * Math.PI) * 0.35; // estica como gota
    lens.scale.set(sq, 0.75 / sq, 0.28).multiplyScalar(Math.sin(sw * Math.PI) * 1.0 + 0.0001);
  } else lens.scale.setScalar(0.0001);
  drawScreen(t);

  // objetos da correria: nascem na batida, à frente da câmera que passa, e sobem
  const camX = camera.position.x;
  for (const m of chaos) {
    const u = m.userData;
    const k = pop(t, u.t0, 0.5);
    if (u.x === undefined) { // posição fixa no mundo, à frente de onde a câmera estará na batida
      const cx = lerp(-1.6, 1.2, clamp(u.t0 / 8.6));
      u.x = cx + (u.lane !== undefined ? (u.lane % 2 ? 0.55 : -0.55) : lerp(-1.3, 1.3, rnd(u.i + 21)));
      u.z = u.lane !== undefined ? 0.6 : lerp(-1.4, 0.4, rnd(u.i + 23));
      u.rise = lerp(0.32, 0.55, rnd(u.i + 29));
    }
    const age = Math.max(0, t - u.t0);
    const calm = 1 - 0.6 * prog(t, 6.1, 8.6);
    const y = -0.35 + age * u.rise * calm + eout(prog(age, 0, 0.6)) * 0.25 + (t > 8.6 ? ein(prog(t, 8.6, 10.8)) * 3.2 : 0);
    m.position.set(u.x + Math.sin(t * 0.8 + u.i) * 0.04, y, u.z);
    const facing = m.geometry && m.geometry.type === 'PlaneGeometry' && m.material.toneMapped === false;
    if (facing) { m.quaternion.copy(camera.quaternion); m.rotateZ(Math.sin(t + u.i) * 0.05); }
    else m.rotation.set(t * u.spin * 0.5 + u.i, t * u.spin * 0.7 + u.i * 2, t * u.spin * 0.3);
    m.scale.setScalar(Math.max(0.0001, k * u.s * (1 - prog(t, 9.6, 10.8))));
  }

  // botão "+": nasce no "respira", engole a bagunça e vai pro lugar dele na tela
  const pIn = pop(t, 10.95, 0.55);
  const pToScreen = eio(prog(t, 12.05, 12.8));
  const screenPlus = new THREE.Vector3(0, -PH / 2 + 0.035 + (120 / SH) * (PH - 0.07), PD / 2 + 0.02);
  phone.localToWorld(screenPlus);
  const front = new THREE.Vector3(0, -0.1, 1.2);
  plus.position.copy(front).lerp(screenPlus, pToScreen);
  plus.quaternion.copy(phone.quaternion);
  const breathe = 1 + Math.sin(prog(t, 11.0, 12.0) * Math.PI) * 0.12;
  const plusScale = t < 12.85 ? pIn * breathe * lerp(0.62, 0.105, pToScreen) : 0.0001;
  plus.scale.setScalar(Math.max(0.0001, plusScale));
  plus.rotation.z += 0; plusDisc.material.emissiveIntensity = 0.04 + 0.12 * Math.sin(prog(t, 11.0, 12.2) * Math.PI);
  glow.position.copy(plus.position).add(new THREE.Vector3(0, 0, 0.4));
  glow.intensity = t < 12.8 ? 2.5 * pIn * (1 - pToScreen) : 0;

  // fita do horizonte
  const rp = eio(prog(t, 15.6, 19.6));
  const rOut = 1 - prog(t, 20.2, 20.7);
  ribbon.geometry.setDrawRange(0, Math.floor(ribbonIdx * rp / 6) * 6);
  ribbon.visible = rp > 0 && rOut > 0;
  ribbon.scale.setScalar(Math.max(0.0001, rOut));
  ribbon.position.copy(phone.position);
  for (const d of dayDots) {
    const k = pop(t, 15.6 + eio(d.userData.k) * 4.0 * 0.98, 0.35) * rOut;
    d.scale.setScalar(Math.max(0.0001, k));
    d.position.copy(ribbonCurve.getPoint(d.userData.k)).multiplyScalar(rOut).add(phone.position);
  }

  // extrato voando para dentro do celular
  {
    const k = prog(t, 24.05, 24.85);
    const show = t > 24.05 && t < 24.9;
    const p0 = new THREE.Vector3(-1.1, 1.0, 0.9), p1 = phone.position.clone().add(new THREE.Vector3(0, 0.1, 0.1));
    fileDoc.position.copy(p0).lerp(p1, ein(k));
    fileDoc.rotation.set(0.2 * (1 - k), -0.5 * (1 - k), 0.3 * (1 - k));
    fileDoc.scale.setScalar(show ? Math.max(0.0001, pop(t, 24.05, 0.3) * (1 - ein(k) * 0.85)) : 0.0001);
  }
  // cartão teo virando: fatura paga
  {
    const s = pop(t, 25.15, 0.45) * (1 - prog(t, 26.35, 26.6));
    teoCard.scale.setScalar(Math.max(0.0001, s * 1.05));
    teoCard.position.set(0.36, -0.05 + Math.sin(t * 2) * 0.02, 0.75);
    teoCard.rotation.set(-0.12, -0.35 + Math.PI * eio(prog(t, 25.55, 26.15)), 0.06);
  }
  // caixinha enchendo
  {
    const s = pop(t, 26.45, 0.45) * (1 - prog(t, 27.85, 28.1));
    jar.scale.setScalar(Math.max(0.0001, s));
    jar.position.set(-0.4, -0.5, 0.8);
    jar.rotation.set(0.15, t * 0.4, 0);
    const lvl = 0.12 + 0.3 * eout(prog(t, 26.6, 27.6));
    jarFill.scale.set(1, lvl, 1); jarFill.position.y = -0.265 + lvl / 2;
    jarCoins.forEach((c, i) => {
      const a = 26.6 + i * 0.22, k = prog(t, a, a + 0.35);
      c.visible = k > 0 && k < 1;
      c.position.set(Math.sin(i * 2) * 0.06, lerp(0.7, -0.265 + lvl, ein(k)), Math.cos(i * 2) * 0.06);
      c.rotation.set(t * 6 + i, 0, t * 3);
    });
  }
  // confete no "tá tudo em dia"
  for (const m of confetti) {
    const dt = t - 29.35;
    if (dt < 0 || dt > 2.2) { m.scale.setScalar(0.0001); continue; }
    const v = m.userData.v;
    m.position.set(v.x * dt * 0.9, -0.2 + v.y * dt - 1.3 * dt * dt, 0.3 + v.z * dt * 0.9);
    m.scale.setScalar(Math.max(0.0001, Math.min(1, dt * 8) * (1 - prog(dt, 1.4, 2.2))));
  }

  // logo
  const lk = eout(prog(t, 30.8, 31.5));
  logo.style.opacity = lk;
  logo.style.filter = `blur(${((1 - lk) * 16).toFixed(1)}px)`;
  logo.style.transform = `translate(-50%, -50%) translateY(${((1 - lk) * 30).toFixed(1)}px) scale(${lerp(0.94, 1, lk).toFixed(3)})`;

  drawCaps(t);
  renderer.render(scene, camera);
}

window.renderAt = renderAt;
window.ready = document.fonts.load('600 40px M').then(() => document.fonts.load('700 40px M')).then(() => document.fonts.load('500 40px M')).then(() => { renderAt(0); return true; });
