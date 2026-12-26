/*
 * tracker.js — تشغيل MediaPipe Hand Landmarker محلياً داخل الصفحة.
 * ملفات النموذج و WASM موجودة في vendor/mediapipe/ داخل المستودع،
 * وليست من CDN، حتى يعمل التعرف دون اتصال بعد أول تحميل.
 */

let modulePromise = null;

function baseUrl(path) {
  return new URL(path, document.baseURI).href;
}

async function loadVision() {
  if (!modulePromise) {
    modulePromise = import(baseUrl('vendor/mediapipe/vision_bundle.mjs'));
  }
  return modulePromise;
}

/** هل يمكن للمتصفح تشغيل WebGL؟ بدونه لا يعمل مسار GPU في MediaPipe. */
function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch (_) {
    return false;
  }
}

/**
 * ينشئ متتبع اليد ويعيد كائناً بواجهة start/stop.
 * @param {object} opts
 * @param {HTMLVideoElement} opts.video
 * @param {HTMLCanvasElement} [opts.canvas] لرسم الهيكل فوق الصورة
 * @param {(res:{landmarks:Array|null, handedness:string|null}) => void} opts.onResult
 * @param {(state:string, detail?:string) => void} [opts.onStatus]
 */
export async function createHandTracker({ video, canvas, onResult, onStatus }) {
  const status = (s, d) => { try { onStatus && onStatus(s, d); } catch (_) {} };

  status('loading-model');
  const vision = await loadVision();
  const fileset = await vision.FilesetResolver.forVisionTasks(baseUrl('vendor/mediapipe/wasm'));

  const options = (delegate) => ({
    baseOptions: {
      modelAssetPath: baseUrl('vendor/mediapipe/models/hand_landmarker.task'),
      delegate
    },
    runningMode: 'VIDEO',
    numHands: 1,
    minHandDetectionConfidence: 0.5,
    minHandPresenceConfidence: 0.5,
    minTrackingConfidence: 0.5
  });

  let landmarker;
  const build = (delegate) => vision.HandLandmarker.createFromOptions(fileset, options(delegate));
  let delegateUsed = hasWebGL() ? 'GPU' : 'CPU';
  try {
    landmarker = await build(delegateUsed);
  } catch (err) {
    // بعض الهواتف ترفض GPU: نرجع إلى CPU بدل أن نفشل.
    status('fallback-cpu', String(err && err.message || err));
    delegateUsed = 'CPU';
    landmarker = await build('CPU');
  }
  status('model-ready');

  let raf = 0;
  let lastVideoTime = -1;
  let stopped = false;
  let rebuilding = false;

  const ctx = canvas ? canvas.getContext('2d') : null;

  function draw(landmarks) {
    if (!ctx || !canvas) return;
    const w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    if (!landmarks) return;
    ctx.lineWidth = Math.max(2, w / 220);
    ctx.strokeStyle = 'rgba(126, 232, 205, 0.95)';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
    for (const [a, b] of [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]]) {
      ctx.beginPath();
      ctx.moveTo(landmarks[a].x * w, landmarks[a].y * h);
      ctx.lineTo(landmarks[b].x * w, landmarks[b].y * h);
      ctx.stroke();
    }
    for (const p of landmarks) {
      ctx.beginPath();
      ctx.arc(p.x * w, p.y * h, Math.max(2, w / 150), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function loop() {
    if (stopped) return;
    raf = requestAnimationFrame(loop);
    if (!video || video.readyState < 2) return;
    if (video.currentTime === lastVideoTime) return;
    lastVideoTime = video.currentTime;
    try {
      const res = landmarker.detectForVideo(video, performance.now());
      const landmarks = res && res.landmarks && res.landmarks[0] ? res.landmarks[0] : null;
      const handedness = res && res.handednesses && res.handednesses[0] && res.handednesses[0][0]
        ? res.handednesses[0][0].categoryName : null;
      draw(landmarks);
      onResult({ landmarks, handedness });
    } catch (err) {
      const message = String(err && err.message || err);
      // GPU قد ينشئ النموذج ثم يفشل عند أول إطار (متصفح بلا WebGL مثلاً).
      if (delegateUsed === 'GPU' && !rebuilding) {
        rebuilding = true;
        status('fallback-cpu', message);
        build('CPU').then((next) => {
          landmarker = next;
          delegateUsed = 'CPU';
          rebuilding = false;
          status('model-ready');
        }).catch((e2) => {
          status('error', String(e2 && e2.message || e2));
          stop();
        });
        return;
      }
      status('error', message);
      stop();
    }
  }

  function start() {
    stopped = false;
    status('tracking');
    loop();
  }

  function stop() {
    stopped = true;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  return { start, stop, landmarker };
}

/** يطلب الكاميرا ويرجع نتيجة واضحة عن الحالة، لا استثناء غامض. */
export async function openCamera(video) {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    return { ok: false, reason: 'unsupported' };
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
      audio: false
    });
    video.srcObject = stream;
    await video.play().catch(() => {});
    return { ok: true, stream };
  } catch (err) {
    const name = err && err.name ? err.name : '';
    if (name === 'NotAllowedError' || name === 'SecurityError') return { ok: false, reason: 'denied' };
    if (name === 'NotFoundError' || name === 'OverconstrainedError') return { ok: false, reason: 'no-camera' };
    if (name === 'NotReadableError') return { ok: false, reason: 'busy' };
    return { ok: false, reason: 'error', detail: String(err && err.message || err) };
  }
}

export function closeCamera(video) {
  const stream = video && video.srcObject;
  if (stream && stream.getTracks) stream.getTracks().forEach((t) => t.stop());
  if (video) video.srcObject = null;
}
