// LinkCam engine — page caméra du téléphone.
//
// Copyright (C) 2026 Patrick Indeherberg (DartLink). Dérivé d'InstaDarts
// (https://github.com/Instadarts/instadarts), AGPL-3.0-only. Voir NOTICE.md.
//
// Ce fichier relie la vision d'InstaDarts (inchangée pour l'essentiel) à l'écran DartLink.
// Il n'envoie à DartLink que deux sortes de messages, sur une connexion PeerJS :
//   { t: "dart", label: "T20" | "S5" | "D16" | "SB" | "DB" | "miss" }
//   { t: "takeout" }               — les fléchettes ont été retirées
// Aucune image ne quitte le téléphone.

import Peer, { type DataConnection } from 'peerjs';
import { createVisionRuntime, type VisionRuntime } from '../client/vision/visionRuntime';
import { ThrowWindows, type WindowResult } from '../server/scoring/throwWindow';
import { DartTracker, type ScoredDart } from '../server/scoring/tracker';
import { lensForCamera, loadSettings, saveSettings, setLensForCamera } from '../client/lib/scorerStorage';

const ENGINE_VERSION = '0.1.1';
const DEVICE = 'phone';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const video = $<HTMLVideoElement>('video');
const camSel = $<HTMLSelectElement>('cam');
const startBtn = $<HTMLButtonElement>('start');
const lens = $<HTMLInputElement>('lens');
const lensV = $('lensV');
const zoom = $<HTMLInputElement>('zoom');
const zoomRow = $('zoomRow');
const zoomV = $('zoomV');
const statusEl = $('status');
const linkEl = $('link');
const boardEl = $('board');
const listEl = $('list');
const mini = $('mini') as unknown as SVGSVGElement;

function setStatus(text: string, tone: '' | 'ok' | 'warn' = '') {
  statusEl.textContent = text;
  statusEl.className = 'status' + (tone ? ' ' + tone : '');
}

// ---------------------------------------------------------------- liaison DartLink (PeerJS)

const params = new URLSearchParams(location.search);
let code = (params.get('cam') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
let peer: Peer | null = null;
let conn: DataConnection | null = null;
let retry: ReturnType<typeof setTimeout> | null = null;

function setLink(ok: boolean, text: string) {
  linkEl.textContent = text;
  linkEl.className = 'pill ' + (ok ? 'ok' : 'warn');
}

function send(msg: Record<string, unknown>) {
  if (conn && conn.open) conn.send(msg);
}

function connect() {
  if (!code) {
    $('codeRow').hidden = false;
    setLink(false, 'DartLink : entrez le code');
    return;
  }
  $('codeRow').hidden = true;
  if (retry) { clearTimeout(retry); retry = null; }
  setLink(false, 'DartLink : connexion…');
  const go = () => {
    conn = peer!.connect('dlcam-' + code, { reliable: true });
    conn.on('open', () => {
      setLink(true, 'DartLink relié · ' + code);
      send({ t: 'hello', engine: 'linkcam', v: ENGINE_VERSION });
    });
    conn.on('close', () => { setLink(false, 'DartLink : coupé, nouvel essai…'); later(); });
    conn.on('error', () => later());
  };
  if (peer && !peer.destroyed && peer.open) { go(); return; }
  peer?.destroy();
  peer = new Peer();
  peer.on('open', go);
  peer.on('error', () => { setLink(false, 'DartLink : introuvable, nouvel essai…'); later(); });
}

function later() {
  if (retry) return;
  retry = setTimeout(() => { retry = null; connect(); }, 4000);
}

$('codeGo').addEventListener('click', () => {
  code = $<HTMLInputElement>('code').value.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!code) return;
  const u = new URL(location.href);
  u.searchParams.set('cam', code);
  history.replaceState(null, '', u);
  connect();
});

// ---------------------------------------------------------------- comptage (1 caméra)

const tracker = new DartTracker();
let visit: ScoredDart[] = [];
let emptyWindows = 0;

const windows = new ThrowWindows({ expectedCameras: () => 1, onClose: onWindow });

function onWindow(result: WindowResult) {
  const tips = result.reports.flatMap((r) => r.tips);
  if (tips.length === 0) {
    // Cible vide après des fléchettes : c'est un retrait. Avec une seule fléchette vue,
    // on attend deux vues vides de suite, pour ne pas confondre avec une main devant.
    if (tracker.count > 0) {
      emptyWindows++;
      if (emptyWindows >= (tracker.count >= 2 ? 1 : 2)) takeout();
    }
    return;
  }
  emptyWindows = 0;
  for (const d of tracker.ingest(result.reports)) {
    visit.push(d);
    send({ t: 'dart', label: d.score.label });
  }
  draw();
}

function takeout() {
  tracker.reset();
  visit = [];
  emptyWindows = 0;
  send({ t: 'takeout' });
  draw();
}

$('reset').addEventListener('click', takeout);

// ---------------------------------------------------------------- dessin

function draw() {
  listEl.innerHTML = visit.slice(-3).map((d) => `<li>${d.score.label === 'miss' ? 'Raté' : d.score.label}</li>`).join('');
  const dots = visit.slice(-3).map((d) => {
    // Coordonnées cible 0…1 000 000, y vers le haut, centre 500 000.
    const x = 100 + ((d.x - 500000) / 500000) * 95;
    const y = 100 - ((d.y - 500000) / 500000) * 95;
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5" fill="#ff2bd6" stroke="#fff" stroke-width="1.5"/>`;
  }).join('');
  mini.innerHTML =
    '<circle cx="100" cy="100" r="95" fill="#0d0f2a" stroke="#2b3157"/>' +
    '<circle cx="100" cy="100" r="74" fill="none" stroke="#2ef2ff55"/>' +
    '<circle cx="100" cy="100" r="47" fill="none" stroke="#2ef2ff55"/>' +
    '<circle cx="100" cy="100" r="6" fill="none" stroke="#2ef2ff88"/>' + dots;
}

// ---------------------------------------------------------------- caméra et vision

let runtime: VisionRuntime | null = null;
let running = false;
let lastSeen = 0;
let frames = 0;
let accel = '';
let lastError = '';
const diag = $('diag');

function getRuntime(): VisionRuntime {
  if (runtime) return runtime;
  runtime = createVisionRuntime({
    video,
    onTips: (tips) => {
      lastSeen = Date.now();
      boardEl.textContent = 'Cible trouvée ✓';
      boardEl.className = 'pill ok';
      windows.add({ deviceId: DEVICE, tips });
    },
    onStatus: (s) => {
      if (s.stage === 'error') { lastError = s.text; setStatus('Erreur : ' + s.text, 'warn'); }
      else if (s.stage === 'model') { accel = s.text; setStatus('Modèle : ' + s.text); }
    },
    onFrame: (f) => {
      // Diagnostic : ce que le modèle voit à chaque analyse.
      frames++;
      const board = new Map<number, number>();
      let tips = 0;
      for (const k of f.keypoints) {
        if (k[3] >= 0 && k[3] <= 7) board.set(k[3], Math.max(board.get(k[3]) ?? 0, k[2]));
        else if (k[3] === 8 && k[2] >= 0.8) tips++;
      }
      const sure = [...board.values()].filter((c) => c >= 0.85).length;
      const best = board.size ? Math.max(...board.values()) : 0;
      diag.textContent = `Analyse n° ${frames} · repères de la cible : ${sure}/8 sûrs (${board.size} vus, meilleur ${Math.round(best * 100)} %) · pointes : ${tips} · ${Math.round(f.ms)} ms · ${f.accelerator}` +
        (f.result ? ' · cible calculée ✓' : ' · cible pas calculée');
    },
  });
  return runtime;
}

async function fillCameras() {
  const rt = getRuntime();
  try {
    // Les noms des caméras n'apparaissent qu'après une première autorisation.
    const s = await navigator.mediaDevices.getUserMedia({ video: true });
    s.getTracks().forEach((t) => t.stop());
  } catch {
    setStatus("Accès à la caméra refusé. Autorisez la caméra pour ce site puis rechargez.", 'warn');
    return;
  }
  const cams = await rt.listCameras();
  const saved = loadSettings().camera;
  const pick = cams.find((c) => c.label === saved) || rt.preferredCamera(cams) || cams[0];
  camSel.innerHTML = cams.map((c, i) =>
    `<option value="${c.deviceId}"${c === pick ? ' selected' : ''}>${c.label || 'Caméra ' + (i + 1)}</option>`).join('');
}

async function start() {
  const rt = getRuntime();
  const id = camSel.value;
  if (!id) { setStatus('Aucune caméra trouvée.', 'warn'); return; }
  startBtn.disabled = true;
  setStatus('Chargement du modèle et de la caméra…');
  try {
    if (running) await rt.stop();
    const info = await rt.start(id);
    running = true;
    saveSettings({ camera: info.label });
    const v = lensForCamera(loadSettings(), info.label);
    lens.value = String(v);
    lensV.textContent = String(v);
    rt.setLensCalibration(v);
    const zr = rt.camera.zoomRange();
    zoomRow.hidden = !zr;
    if (zr) {
      zoom.min = String(zr.min); zoom.max = String(zr.max); zoom.step = String(zr.step);
      zoom.value = String(rt.camera.storedZoom() ?? zr.min);
      zoomV.textContent = '×' + Number(zoom.value).toFixed(1);
    }
    startBtn.textContent = '↻ Changer de caméra';
    setStatus('Comptage actif. Lancez vos fléchettes ; retirez-les en fin de tour.', 'ok');
    void rt.infer();
  } catch (e) {
    setStatus('Impossible de démarrer : ' + (e instanceof Error ? e.message : String(e)), 'warn');
  } finally {
    startBtn.disabled = false;
  }
}

startBtn.addEventListener('click', () => { void start(); });

lens.addEventListener('input', () => {
  const v = Number(lens.value);
  lensV.textContent = String(v);
  runtime?.setLensCalibration(v);
  if (runtime?.camera.label) setLensForCamera(runtime.camera.label, v);
});

zoom.addEventListener('input', () => {
  zoomV.textContent = '×' + Number(zoom.value).toFixed(1);
  void runtime?.camera.applyZoom(Number(zoom.value));
});

// Tant que la cible n'est pas repérée, on analyse une image toutes les 1,5 s
// (sinon l'analyse ne part que sur un mouvement).
setInterval(() => {
  if (running && Date.now() - lastSeen > 3000) void runtime?.infer();
}, 1500);

// Si la cible n'a plus été repérée depuis un moment, on le signale.
setInterval(() => {
  if (running && Date.now() - lastSeen > 8000) {
    boardEl.textContent = 'Cible non repérée';
    boardEl.className = 'pill warn';
  }
}, 2000);

// L'écran du téléphone ne doit pas s'éteindre pendant la partie.
async function keepAwake() {
  try { await (navigator as Navigator & { wakeLock?: { request(t: 'screen'): Promise<unknown> } }).wakeLock?.request('screen'); } catch { /* facultatif */ }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void keepAwake(); });

draw();
connect();
void keepAwake();
void fillCameras();
