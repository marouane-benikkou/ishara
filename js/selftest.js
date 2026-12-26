/*
 * selftest.js — اختبار قواعد التعرف على أوضاع يد مُصنّعة حسابياً.
 *
 * هذه ليست بديلاً عن التجربة بكاميرا حقيقية: اليد هنا مرسومة بالمعادلات
 * لتتحقق من أن قواعد التصنيف تفرّق بين الأوضاع كما يُفترض. التجربة
 * الحقيقية تحتاج كاميرا ويداً أمامها.
 */

import { classifyHand, Stabilizer, WaveDetector } from './recognizer.js';

const WRIST = [0.5, 0.88];
const MCP = {
  index: [0.40, 0.585],
  middle: [0.50, 0.56],
  ring: [0.58, 0.575],
  pinky: [0.655, 0.615]
};
const BASE_ANGLE = { index: -16, middle: 0, ring: 12, pinky: 26 };
const LEN = { index: 1.0, middle: 1.0, ring: 0.95, pinky: 0.8 };

function rot(dx, dy, deg) {
  const a = (deg * Math.PI) / 180;
  const c = Math.cos(a), s = Math.sin(a);
  return [dx * c - dy * s, dx * s + dy * c];
}

function buildFinger(name, mcp, curl, angleDeg, z) {
  const l1 = 0.095 * LEN[name];
  const l2 = 0.062 * LEN[name];
  const l3 = 0.05 * LEN[name];
  const a = (angleDeg * Math.PI) / 180;
  const d1 = [Math.sin(a), -Math.cos(a)];
  const d2 = rot(d1[0], d1[1], curl * 110);
  const d3 = rot(d1[0], d1[1], curl * 200);

  const pip = [mcp[0] + d1[0] * l1, mcp[1] + d1[1] * l1];
  const dip = [pip[0] + d2[0] * l2, pip[1] + d2[1] * l2];
  const tip = [dip[0] + d3[0] * l3, dip[1] + d3[1] * l3];
  const zAt = (k) => z * (0.3 + k * 0.7);
  return [
    { x: mcp[0], y: mcp[1], z: zAt(0.1) },
    { x: pip[0], y: pip[1], z: zAt(0.4) },
    { x: dip[0], y: dip[1], z: zAt(0.7) },
    { x: tip[0], y: tip[1], z: zAt(1) }
  ];
}

/**
 * يبني 21 نقطة يد.
 * @param {object} p
 * @param {object} p.curl  درجة انثناء كل إصبع 0..1
 * @param {object} [p.angles] زاوية اتجاه كل إصبع بالدرجات
 * @param {'up'|'side'|'in'} [p.thumb]
 * @param {'front'|'back'} [p.facing]
 * @param {boolean} [p.okRing] تلامس الإبهام والسبابة (علامة OK)
 */
export function buildHand({ curl = {}, angles = {}, thumb = 'side', facing = 'front', okRing = false } = {}) {
  const zSign = facing === 'front' ? -0.06 : 0.06;
  const lm = new Array(21);

  lm[0] = { x: WRIST[0], y: WRIST[1], z: 0 };
  lm[1] = { x: 0.36, y: 0.80, z: 0 };
  lm[2] = { x: 0.32, y: 0.73, z: zSign * 0.3 };
  lm[3] = { x: 0.29, y: 0.64, z: zSign * 0.6 };
  lm[4] = { x: 0.27, y: 0.55, z: zSign };

  const order = ['index', 'middle', 'ring', 'pinky'];
  order.forEach((name, i) => {
    const mcp = MCP[name];
    const c = curl[name] == null ? 0 : curl[name];
    const ang = angles[name] == null ? BASE_ANGLE[name] : angles[name];
    const pts = buildFinger(name, mcp, c, ang, zSign);
    lm[5 + i * 4] = pts[0];
    lm[6 + i * 4] = pts[1];
    lm[7 + i * 4] = pts[2];
    lm[8 + i * 4] = pts[3];
  });

  if (thumb === 'up') {
    lm[1] = { x: 0.36, y: 0.80, z: 0 };
    lm[2] = { x: 0.32, y: 0.72, z: zSign * 0.3 };
    lm[3] = { x: 0.29, y: 0.63, z: zSign * 0.6 };
    lm[4] = { x: 0.27, y: 0.52, z: zSign };
  } else if (thumb === 'side') {
    lm[1] = { x: 0.35, y: 0.80, z: 0 };
    lm[2] = { x: 0.29, y: 0.76, z: zSign * 0.3 };
    lm[3] = { x: 0.23, y: 0.71, z: zSign * 0.6 };
    lm[4] = { x: 0.17, y: 0.66, z: zSign };
  } else if (thumb === 'in') {
    lm[1] = { x: 0.38, y: 0.80, z: 0 };
    lm[2] = { x: 0.41, y: 0.72, z: zSign * 0.3 };
    lm[3] = { x: 0.45, y: 0.66, z: zSign * 0.6 };
    lm[4] = { x: 0.49, y: 0.62, z: zSign };
  }

  if (okRing) {
    // علامة OK: السبابة تنثني حتى يلامس رأسها رأس الإبهام.
    const tip = { x: lm[4].x + 0.02, y: lm[4].y - 0.01, z: lm[4].z };
    lm[7] = { x: (lm[6].x + tip.x) / 2 + 0.01, y: (lm[6].y + tip.y) / 2, z: zSign * 0.8 };
    lm[8] = tip;
  }

  return lm;
}

const FULL = { index: 0, middle: 0, ring: 0, pinky: 0 };
const CURLED = { index: 1, middle: 1, ring: 1, pinky: 1 };

export function runSelfTest() {
  const cases = [
    {
      name: 'كف مفتوح (مرحبا)',
      hand: buildHand({ curl: FULL, thumb: 'side', facing: 'front', angles: { index: -30, middle: -8, ring: 14, pinky: 34 } }),
      expect: 'hello'
    },
    {
      name: 'كف بأصابع ملتصقة (توقف)',
      hand: buildHand({ curl: FULL, thumb: 'side', facing: 'front', angles: { index: 14, middle: 0, ring: -14, pinky: -26 } }),
      expect: 'stop'
    },
    {
      name: 'ظهر اليد: لا نعرف أي إشارة',
      hand: buildHand({ curl: FULL, thumb: 'side', facing: 'back', angles: { index: -30, middle: -8, ring: 14, pinky: 34 } }),
      expect: null
    },
    {
      name: 'إبهام لأعلى (نعم)',
      hand: buildHand({ curl: CURLED, thumb: 'up' }),
      expect: 'yes'
    },
    {
      name: 'قبضة (لا)',
      hand: buildHand({ curl: CURLED, thumb: 'in' }),
      expect: 'no'
    },
    {
      name: 'سبابة واحدة (واحد)',
      hand: buildHand({ curl: { index: 0, middle: 1, ring: 1, pinky: 1 }, thumb: 'in', angles: { index: -6 } }),
      expect: 'one'
    },
    {
      name: 'علامة النصر (اثنان)',
      hand: buildHand({ curl: { index: 0, middle: 0, ring: 1, pinky: 1 }, thumb: 'in', angles: { index: -26, middle: 22 } }),
      expect: 'two'
    },
    {
      name: 'ثلاثة أصابع',
      hand: buildHand({ curl: { index: 0, middle: 0, ring: 0, pinky: 1 }, thumb: 'in', angles: { index: -16, middle: 0, ring: 14 } }),
      expect: 'three'
    },
    {
      name: 'علامة OK (حسناً)',
      hand: buildHand({ curl: { index: 0.9, middle: 0, ring: 0, pinky: 0 }, thumb: 'up', okRing: true }),
      expect: 'ok'
    },
    {
      name: 'إبهام وخنصر (اتصل بي)',
      hand: buildHand({ curl: { index: 1, middle: 1, ring: 1, pinky: 0 }, thumb: 'side', angles: { pinky: 30 } }),
      expect: 'callme'
    },
    {
      name: 'وضع غير واضح: كف نصف مفتوح',
      hand: buildHand({ curl: { index: 0, middle: 1, ring: 0, pinky: 1 }, thumb: 'in' }),
      expect: null
    }
  ];

  return cases.map((c) => {
    let got = null;
    let error = null;
    try {
      const res = classifyHand(c.hand);
      got = res ? res.id : null;
    } catch (err) {
      error = String(err && err.message || err);
    }
    return { name: c.name, expect: c.expect, got, pass: got === c.expect && !error, error };
  }).concat(motionTests());
}

/** اختبار كاشف التلويح ومثبّت الإشارة بالزمن، بلا كاميرا. */
function motionTests() {
  const out = [];

  // تلويح: كف مفتوح يتأرجح يميناً ويساراً.
  const wave = new WaveDetector({ windowMs: 1400, amplitude: 0.06, minReversals: 2 });
  let waved = false;
  let t = 0;
  for (let i = 0; i < 40; i++) {
    t += 40;
    const x = 0.5 + 0.14 * Math.sin(i * 0.6);
    if (wave.update(true, true, x, t)) { waved = true; break; }
  }
  out.push({ name: 'تلويح: كف يتحرك يميناً ويساراً (إلى اللقاء)', expect: true, got: waved, pass: waved === true });

  // يد ثابتة: لا تلويح.
  const still = new WaveDetector({ windowMs: 1400, amplitude: 0.06, minReversals: 2 });
  let falseWave = false;
  t = 0;
  for (let i = 0; i < 40; i++) {
    t += 40;
    if (still.update(true, true, 0.5 + i * 0.0005, t)) { falseWave = true; break; }
  }
  out.push({ name: 'يد ثابتة: لا تلويح', expect: false, got: falseWave, pass: falseWave === false });

  // التثبيت: لا إعلان قبل سبعة إطارات متتالية.
  const st = new Stabilizer({ frames: 7, cooldownMs: 1400 });
  let emits = 0;
  let firstEmitAt = -1;
  for (let i = 0; i < 7; i++) {
    const r = st.push('yes', 1000 + i * 40);
    if (r && r.progress >= 1) { emits++; if (firstEmitAt < 0) firstEmitAt = i; }
  }
  out.push({ name: 'التثبيت: إعلان واحد بعد 7 إطارات', expect: '1@6', got: `${emits}@${firstEmitAt}`, pass: emits === 1 && firstEmitAt === 6 });

  // الإشارة المتقطعة لا تُعلن.
  const st2 = new Stabilizer({ frames: 7, cooldownMs: 1400 });
  let flickerEmits = 0;
  const seq = ['yes', null, 'yes', null, 'yes', null, 'yes', null, 'yes'];
  seq.forEach((id, i) => {
    const r = st2.push(id, 2000 + i * 40);
    if (r && r.progress >= 1) flickerEmits++;
  });
  out.push({ name: 'التثبيت: الإشارة المتقطعة لا تُعلن', expect: 0, got: flickerEmits, pass: flickerEmits === 0 });

  return out;
}


/* ------------------------------------------------------------------ */
/* فحص اتساق البيانات: يمنع أن يعلّم درسٌ رقماً ويرسل التمرين لكلمة أخرى */

const norm = (t) => String(t || '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim();

/**
 * @param {{signs:object, dict:object, lessons:object}} data
 * @returns {Array<{name:string, ok:boolean, detail?:string}>}
 */
export function checkData(data) {
  const out = [];
  const signs = (data.signs && data.signs.signs) || [];
  const entries = (data.dict && data.dict.entries) || [];
  const lessons = (data.lessons && data.lessons.lessons) || [];
  const signIds = new Set(signs.map((s) => s.id));
  const wordIds = new Set(entries.map((e) => e.id));

  // 1) كل كلمة مرتبطة بوضع موجود فعلاً
  const brokenLinks = entries.filter((e) => e.sign && !signIds.has(e.sign));
  out.push({
    name: 'كل كلمة مرتبطة بوضع يد موجود',
    ok: brokenLinks.length === 0,
    detail: brokenLinks.map((e) => `${e.ar} → ${e.sign}`).join('، ')
  });

  // 2) كل خطوة كلمة في الدروس موجودة في القاموس
  const missingWords = [];
  lessons.forEach((l) => l.steps.forEach((st) => {
    if (st.type === 'word' && !wordIds.has(st.id)) missingWords.push(`${l.ar}: ${st.id}`);
  }));
  out.push({
    name: 'كل كلمة في الدروس موجودة في القاموس',
    ok: missingWords.length === 0,
    detail: missingWords.join('، ')
  });

  // 3) كل تمرين يشير إلى وضع موجود
  const missingSigns = [];
  lessons.forEach((l) => l.steps.forEach((st) => {
    if (st.type === 'practice' && !signIds.has(st.sign)) missingSigns.push(`${l.ar}: ${st.sign}`);
  }));
  out.push({
    name: 'كل تمرين يشير إلى وضع يد موجود',
    ok: missingSigns.length === 0,
    detail: missingSigns.join('، ')
  });

  // 4) التمرين والكلمة في الدرس نفسه يعنيان الشيء نفسه (خلل درس الأرقام السابق)
  const mismatches = [];
  lessons.forEach((l) => {
    l.steps.filter((st) => st.type === 'practice').forEach((st) => {
      const sign = signs.find((s) => s.id === st.sign);
      const word = entries.find((e) => e.sign === st.sign && l.steps.some((w) => w.type === 'word' && w.id === e.id));
      if (!sign) return;
      if (!word) {
        mismatches.push(`${l.ar}: تمرين «${sign.ar}» بلا كلمة تقابله في الدرس`);
        return;
      }
      if (norm(sign.meaning) !== norm(word.ar)) {
        mismatches.push(`${l.ar}: التمرين يعطي «${sign.meaning}» والدرس يعلّم «${word.ar}»`);
      }
    });
  });
  out.push({
    name: 'التمرين والكلمة يعنيان الشيء نفسه في كل درس',
    ok: mismatches.length === 0,
    detail: mismatches.join('، ')
  });

  // 5) كل وضع له كلمة واحدة على الأقل في القاموس
  const orphan = signs.filter((s) => !entries.some((e) => e.sign === s.id));
  out.push({
    name: 'كل وضع يد مرتبط بكلمة في القاموس',
    ok: orphan.length === 0,
    detail: orphan.map((s) => s.ar).join('، ')
  });

  // 6) الوصف النصي ليس فيديو: كل مدخل بلا فيديو يجب أن يكون معلَّماً كذلك في الواجهة
  const noVideo = entries.filter((e) => !e.video).length;
  out.push({
    name: `مداخل بلا فيديو: ${noVideo} من ${entries.length} (تُعلَّم في الواجهة بـ«بانتظار مساهمة»)`,
    ok: true
  });

  return out;
}
