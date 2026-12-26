/*
 * recognizer.js — التعرف على الإشارات من نقاط اليد (21 نقطة من MediaPipe).
 *
 * كل شيء هنا قواعد حسابية على شكل اليد وحركتها، بلا نموذج آخر وبلا بيانات تدريب.
 * لذلك يعمل التطبيق فقط على الإشارات العشر المعلنة في data/signs.json،
 * ويرفض أي وضع غير واضح بدل التخمين.
 */

export const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17]
];

const P = {
  wrist: 0, tCmc: 1, tMcp: 2, tIp: 3, tTip: 4,
  iMcp: 5, iPip: 6, iDip: 7, iTip: 8,
  mMcp: 9, mPip: 10, mDip: 11, mTip: 12,
  rMcp: 13, rPip: 14, rDip: 15, rTip: 16,
  pMcp: 17, pPip: 18, pDip: 19, pTip: 20
};

const FINGERS = {
  index: { mcp: P.iMcp, pip: P.iPip, dip: P.iDip, tip: P.iTip },
  middle: { mcp: P.mMcp, pip: P.mPip, dip: P.mDip, tip: P.mTip },
  ring: { mcp: P.rMcp, pip: P.rPip, dip: P.rDip, tip: P.rTip },
  pinky: { mcp: P.pMcp, pip: P.pPip, dip: P.pDip, tip: P.pTip }
};

function dist(a, b) {
  const dx = a.x - b.x, dy = a.y - b.y, dz = (a.z || 0) - (b.z || 0);
  return Math.hypot(dx, dy, dz);
}

/** الزاوية عند b بالدرجات، بين الشعاعين b→a و b→c. */
function angleAt(a, b, c) {
  const ux = a.x - b.x, uy = a.y - b.y, uz = (a.z || 0) - (b.z || 0);
  const vx = c.x - b.x, vy = c.y - b.y, vz = (c.z || 0) - (b.z || 0);
  const nu = Math.hypot(ux, uy, uz) || 1e-6;
  const nv = Math.hypot(vx, vy, vz) || 1e-6;
  const cos = (ux * vx + uy * vy + uz * vz) / (nu * nv);
  return Math.acos(Math.max(-1, Math.min(1, cos))) * 180 / Math.PI;
}

/** 1 = مفرود، 0 = مثني، -1 = غير واضح. */
function fingerState(lm, f) {
  const wrist = lm[P.wrist];
  const straight = Math.min(
    angleAt(lm[f.mcp], lm[f.pip], lm[f.dip]),
    angleAt(lm[f.pip], lm[f.dip], lm[f.tip])
  );
  const far = dist(wrist, lm[f.tip]) > dist(wrist, lm[f.pip]) * 1.02;
  if (straight > 150 && far) return 1;
  if (straight < 130 && !far) return 0;
  return -1;
}

/** 1 = مفرود، 0 = مثني، -1 = غير واضح. الإبهام له هندسة مختلفة. */
function thumbState(lm, scale) {
  const openAngle = angleAt(lm[P.tCmc], lm[P.tIp], lm[P.tTip]);
  // في القبضة يلتف الإبهام أمام الأصابع فيقترب من الخنصر؛ وحين يُرفع يبتعد كثيراً.
  const reach = dist(lm[P.tTip], lm[P.pMcp]) / scale;
  if (openAngle > 145 && reach > 0.78) return 1;
  if (openAngle < 135 || reach < 0.62) return 0;
  return -1;
}

/** هل راحة اليد نحو الكاميرا؟ (أطراف الأصابع أقرب من الرسغ) */
function palmFacingCamera(lm) {
  const tips = [P.iTip, P.mTip, P.rTip, P.pTip];
  const meanTipZ = tips.reduce((s, i) => s + (lm[i].z || 0), 0) / tips.length;
  return meanTipZ < (lm[P.wrist].z || 0) - 0.008;
}

function spreadRatio(lm, scale) {
  const pairs = [[P.iTip, P.mTip], [P.mTip, P.rTip], [P.rTip, P.pTip]];
  return pairs.reduce((s, [a, b]) => s + dist(lm[a], lm[b]), 0) / pairs.length / scale;
}

/**
 * يصنّف وضع يد واحد.
 * @returns {{id:string}|null} معرّف الإشارة من data/signs.json، أو null إذا لم يتطابق بشكل واضح.
 */
export function classifyHand(lm) {
  if (!Array.isArray(lm) || lm.length < 21) return null;
  const scale = dist(lm[P.wrist], lm[P.mMcp]);
  if (!(scale > 0.02)) return null; // اليد صغيرة جداً أو بعيدة

  const thumb = thumbState(lm, scale);
  const index = fingerState(lm, FINGERS.index);
  const middle = fingerState(lm, FINGERS.middle);
  const ring = fingerState(lm, FINGERS.ring);
  const pinky = fingerState(lm, FINGERS.pinky);

  const fingers = { index, middle, ring, pinky };
  const allExtended = index === 1 && middle === 1 && ring === 1 && pinky === 1;
  const allCurled = index === 0 && middle === 0 && ring === 0 && pinky === 0;

  // 1) علامة OK: الإبهام والسبابة يتلامسان، والوسطى والبنصر والخنصر مفرودة.
  const thumbIndexGap = dist(lm[P.tTip], lm[P.iTip]) / scale;
  if (thumbIndexGap < 0.34 && middle === 1 && ring === 1 && pinky === 1) {
    return { id: 'ok' };
  }

  // 2) كف مفتوح (مرحبا) وكف بأصابع ملتصقة (توقف): يحتاجان راحة اليد نحو الكاميرا.
  if (allExtended) {
    if (!palmFacingCamera(lm)) return null; // ظهر اليد: لا نعرف أي إشارة
    const spread = spreadRatio(lm, scale);
    if (spread > 0.34) return { id: 'hello' };
    if (spread < 0.24) return { id: 'stop' };
    return null; // بين الاثنين: غير واضح
  }

  // 3) إبهام لأعلى (نعم): الأصابع مثنية والإبهام مرفوع نحو الأعلى.
  if (allCurled && thumb === 1) {
    const pointingUp = lm[P.tTip].y < lm[P.wrist].y - 0.08;
    if (pointingUp) return { id: 'yes' };
    return null; // إبهام مفرود لكن ليس للأعلى: غير معروف
  }

  // 4) إبهام وخنصر (اتصل بي).
  if (thumb === 1 && index === 0 && middle === 0 && ring === 0 && pinky === 1) {
    return { id: 'callme' };
  }

  // 5) علامة النصر (اثنان): سبابة ووسطى مفرودتان ومتباعدتان.
  if (index === 1 && middle === 1 && ring === 0 && pinky === 0) {
    const gap = dist(lm[P.iTip], lm[P.mTip]) / scale;
    return gap > 0.24 ? { id: 'two' } : null;
  }

  // 6) ثلاثة أصابع.
  if (index === 1 && middle === 1 && ring === 1 && pinky === 0) {
    return { id: 'three' };
  }

  // 7) سبابة واحدة (واحد).
  if (index === 1 && middle === 0 && ring === 0 && pinky === 0) {
    return { id: 'one' };
  }

  // 8) قبضة (لا).
  if (allCurled && thumb !== 1) {
    return { id: 'no' };
  }

  return null;
}

/**
 * يتابع حركة اليد عبر الإطارات ليكتشف التلويح (إلى اللقاء).
 * التلويح = كف مفتوح يغيّر اتجاهه أفقياً مرتين على الأقل داخل نافذة زمنية قصيرة.
 */
export class WaveDetector {
  constructor({ windowMs = 1400, amplitude = 0.06, minReversals = 2 } = {}) {
    this.windowMs = windowMs;
    this.amplitude = amplitude;
    this.minReversals = minReversals;
    this.samples = [];
  }

  reset() {
    this.samples = [];
  }

  /** @returns {boolean} صحيح في اللحظة التي يكتمل فيها التلويح. */
  update(handPresent, isOpenPalm, x, now) {
    if (!handPresent || !isOpenPalm) {
      this.reset();
      return false;
    }
    this.samples.push({ t: now, x });
    while (this.samples.length && now - this.samples[0].t > this.windowMs) this.samples.shift();
    if (this.samples.length < 6) return false;

    let reversals = 0;
    let dir = 0;
    let minX = Infinity;
    let maxX = -Infinity;
    for (let i = 0; i < this.samples.length; i++) {
      const xv = this.samples[i].x;
      if (xv < minX) minX = xv;
      if (xv > maxX) maxX = xv;
      if (i === 0) continue;
      const dx = xv - this.samples[i - 1].x;
      if (Math.abs(dx) < 0.003) continue; // ضجيج
      const d = Math.sign(dx);
      if (dir !== 0 && d !== dir) reversals++;
      dir = d;
    }
    if (reversals >= this.minReversals && maxX - minX > this.amplitude) {
      this.reset();
      return true;
    }
    return false;
  }
}

/**
 * يثبّت النتيجة: لا يُعلن إشارة إلا إذا تكررت في عدة إطارات متتالية.
 * يمنع الوميض ويقلل الأخطاء على حساب نصف ثانية من الانتظار.
 */
export class Stabilizer {
  constructor({ frames = 7, cooldownMs = 1500 } = {}) {
    this.frames = frames;
    this.cooldownMs = cooldownMs;
    this.candidate = null;
    this.count = 0;
    this.lastEmit = 0;
    this.lastEmittedId = null;
  }

  reset() {
    this.candidate = null;
    this.count = 0;
  }

  /**
   * @returns {{id:string, progress:number}|null} عند تثبيت إشارة جديدة.
   */
  push(id, now) {
    if (!id) { this.reset(); return null; }
    if (id === this.candidate) this.count++;
    else { this.candidate = id; this.count = 1; }

    const progress = Math.min(1, this.count / this.frames);
    const cooled = now - this.lastEmit > this.cooldownMs;
    const changed = id !== this.lastEmittedId || now - this.lastEmit > this.cooldownMs * 2;
    if (this.count >= this.frames && cooled && changed) {
      this.lastEmit = now;
      this.lastEmittedId = id;
      this.count = 0;
      return { id, progress: 1 };
    }
    return { id, progress };
  }
}
