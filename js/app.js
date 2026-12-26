/*
 * app.js — القلب: تحميل البيانات، التنقل، الرئيسية، والترجمة بالكاميرا.
 */

import { classifyHand, Stabilizer, WaveDetector } from './recognizer.js';
import { createHandTracker, openCamera, closeCamera } from './tracker.js';
import { esc, toast, speakOrWarn, voiceChip, REPO, githubIssueUrl, handDiagram } from './ui.js';
import { data, loadData, signById, findWord } from './store.js';
import { dictionaryView, emergencyView, learnView, contributeView } from './views.js';

const NAV = [
  { path: '/', label: 'الرئيسية', icon: '⌂' },
  { path: '/translate', label: 'الترجمة', icon: '↔' },
  { path: '/dictionary', label: 'القاموس', icon: '☰' },
  { path: '/emergency', label: 'الطوارئ', icon: '!' },
  { path: '/learn', label: 'تعلّم', icon: '◎' },
  { path: '/contribute', label: 'ساهم', icon: '+' }
];

const app = () => document.getElementById('app');
let practiceTarget = null;

/* -------------------------------- التنقل -------------------------------- */

function renderNav() {
  const nav = document.getElementById('nav');
  if (!nav) return;
  const path = currentPath();
  nav.innerHTML = NAV.map((item) => `
    <a class="tab" href="#${item.path}" ${item.path === path ? 'aria-current="page"' : ''}>
      <span class="tab-icon" aria-hidden="true">${esc(item.icon)}</span>
      <span>${esc(item.label)}</span>
    </a>`).join('');
}

function currentPath() {
  const raw = location.hash.replace(/^#/, '') || '/';
  const base = raw.split('?')[0];
  if (base === '/' || base === '') return '/';
  return base.replace(/\/$/, '') || '/';
}

function resolveView(path) {
  const map = {
    '/': homeView,
    '/translate': translateView,
    '/dictionary': dictionaryView,
    '/emergency': emergencyView,
    '/learn': learnView,
    '/contribute': contributeView
  };
  return map[path];
}

function route() {
  const path = currentPath();
  renderNav();
  const view = resolveView(path);
  stopCamera();
  if (!view) {
    app().innerHTML = `<div class="card"><h1>الصفحة غير موجودة</h1><p>الرابط <span class="kbd">${esc(path)}</span> غير معروف. <a href="#/">عد إلى الرئيسية</a>.</p></div>`;
    return;
  }
  app().innerHTML = view.render();
  view.mount && view.mount(app());
  window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
}

/* -------------------------------- الرئيسية -------------------------------- */

const homeView = {
  render() {
    const signCount = data.signs.signs.length;
    const wordCount = data.dict.entries.length;
    const phraseCount = data.emergency.categories.reduce((n, c) => n + c.phrases.length, 0);
    const withVideo = data.dict.entries.filter((e) => e.video).length;
    return `
      <section class="hero">
        <h1>إشارة</h1>
        <p>منصة مفتوحة للغة الإشارة المغربية: قاموس يبنيه المجتمع بمقاطع حقيقية، وعبارات مستشفى وشرطة وإدارة تعمل دون اتصال، وتعرف بالكاميرا على عشرة أوضاع يد تُكتب وتُنطق.</p>
      </section>

      <div class="notice warn small"><strong>بصراحة:</strong> الكاميرا تتعرف على <strong>أوضاع يد عامة</strong> (كف مفتوح، قبضة، إبهام لأعلى…)، وليست مترجماً للغة الإشارة المغربية. الإشارات المغربية الحقيقية مكانها القاموس، بمقاطع من ناس يعرفونها.</div>

      <div class="action-cards">
        <a class="action-card" href="#/translate">
          <span class="ac-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8.6A2.6 2.6 0 0 1 5.6 6h1.1a2 2 0 0 0 1.7-.97l.4-.66A1.6 1.6 0 0 1 10.2 3.6h3.6a1.6 1.6 0 0 1 1.4.77l.4.66A2 2 0 0 0 17.3 6h1.1A2.6 2.6 0 0 1 21 8.6v8.8A2.6 2.6 0 0 1 18.4 20H5.6A2.6 2.6 0 0 1 3 17.4V8.6Z"/><circle cx="12" cy="12.8" r="3.6"/></svg>
          </span>
          <h2>من الإشارة إلى الكلام</h2>
          <p>افتح الكاميرا، اعرض وضع يد من القائمة، واحصل على الكلمة نصاً وصوتاً.</p>
        </a>
        <a class="action-card" href="#/translate">
          <span class="ac-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11.8a7.4 7.4 0 0 1-7.4 7.4H8.2L4 22.5v-4.2A7.4 7.4 0 0 1 12.6 4.4 7.4 7.4 0 0 1 20 11.8Z"/><path d="M9 10.6h6M9 13.6h3.6"/></svg>
          </span>
          <h2>من الكلام إلى الإشارة</h2>
          <p>اكتب أو انطق جملة، وشاهد مقاطع إشاراتها من القاموس إن وُجدت.</p>
        </a>
      </div>

      <div class="stat-strip">
        <div class="stat"><b>${signCount}</b><span>وضع يد تتعرف عليه الكاميرا</span></div>
        <div class="stat"><b>${wordCount}</b><span>كلمة في القاموس</span></div>
        <div class="stat"><b>${phraseCount}</b><span>عبارة طوارئ</span></div>
        <div class="stat"><b>${withVideo}</b><span>فيديو مساهم به</span></div>
      </div>

      <div class="card">
        <h2>ما يعمل اليوم، وما لا يعمل</h2>
        <p class="small">هذه المنصة ليست مترجماً للغة الإشارة المغربية، ولن تدّعي ذلك. هذا ما هو حقيقي الآن:</p>
        <ul class="small">
          <li><strong>يعمل:</strong> التعرف بالكاميرا على ${signCount} أوضاع يد عامة (كف مفتوح، قبضة، إبهام لأعلى، سبابة واحدة…) من شكل اليد وحركتها، وتحويلها إلى كلمة نصاً وصوتاً.</li>
          <li><strong>يعمل:</strong> عبارات الطوارئ والمستشفى والشرطة والإدارة، نصاً وصوتاً، بلا كاميرا وبلا اتصال.</li>
          <li><strong>يعمل:</strong> قاموس بـ${wordCount} كلمة، بحث وتصنيف، وخانة مقطع لكل كلمة.</li>
          <li><strong>يعمل:</strong> مصادر عمومية حقيقية لتعلّم لغة الإشارة المغربية، في <a href="#/learn">قسم تعلّم</a>.</li>
          <li><strong>لا يعمل:</strong> ترجمة لغة الإشارة المغربية. الأوضاع العشرة أوضاع عامة وليست إشارات مغربية موثقة، والتطبيق لا يفهم الإشارات المغربية الحقيقية.</li>
          <li><strong>لا يعمل:</strong> فيديو لأي كلمة: ${withVideo} من ${wordCount}. والوصف النصي لا يعلّم حركة، لذلك لا نكتب وصفاً بدل الفيديو.</li>
        </ul>
        <p class="small muted">توجد اليوم مصادر عمومية للغة الإشارة المغربية — قاموس جامعي بمكناس، ومجموعة بيانات MoSL بـ2199 مقطعاً — وليست هنا بعد، وليست مترجماً عاماً. روابطها في <a href="#/learn">تعلّم</a>.</p>
        <div class="row" style="margin-top:8px">
          <a class="btn small" href="#/translate">جرّب الكاميرا</a>
          <a class="btn small secondary" href="#/contribute">ساهم بإشارة</a>
        </div>
      </div>

      <div class="card" id="offline-card">
        <h2>العمل دون اتصال</h2>
        <p class="small">الطوارئ والقاموس والدروس تُخزَّن في الجهاز عند أول زيارة. التعرف بالكاميرا يعمل دون اتصال بعد أول استعمال، لأن نموذج تتبع اليد مضمّن داخل الموقع وليس من خدمة خارجية.</p>
        <p class="small muted" id="sw-status">جارٍ فحص حالة التخزين…</p>
        <button class="btn secondary small" id="precache-btn" type="button">جهّز التعرف للعمل دون اتصال</button>
      </div>

      <div class="card">
        <h2>مفتوحة للجميع</h2>
        <p class="small">الكود مفتوح برخصة MIT على <a href="${REPO}" target="_blank" rel="noopener">GitHub</a>. ساهم بمقطع إشارة، أو بكلمة، أو بتصحيح، أو بسطر كود. القاعدة واحدة: لا نخترع إشارة ولا مقطعاً.</p>
      </div>
    `;
  },
  mount(root) {
    const status = root.querySelector('#sw-status');
    if (status) {
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.getRegistration().then((reg) => {
          status.textContent = reg && reg.active
            ? 'التخزين المحلي مُفعّل: جرّب قطع الاتصال وافتح الطوارئ أو القاموس.'
            : 'لم يُفعّل التخزين المحلي بعد. أعد تحميل الصفحة مرة واحدة.';
        }).catch(() => { status.textContent = 'تعذّر التحقق من التخزين المحلي.'; });
      } else {
        status.textContent = 'هذا المتصفح لا يدعم العمل دون اتصال.';
      }
    }
    const btn = root.querySelector('#precache-btn');
    if (btn) {
      btn.addEventListener('click', () => {
        if (!navigator.serviceWorker || !navigator.serviceWorker.controller) {
          toast('التخزين المحلي غير جاهز بعد. أعد تحميل الصفحة.');
          return;
        }
        btn.disabled = true;
        btn.textContent = 'جارٍ التحميل…';
        navigator.serviceWorker.controller.postMessage({ type: 'precache-vendor' });
      });
    }
  }
};

/* -------------------------------- الترجمة -------------------------------- */

let cam = { video: null, tracker: null, running: false, stabilizer: null, wave: null, lastUI: '', stream: null };

function stopCamera() {
  if (cam.tracker) { try { cam.tracker.stop(); } catch (_) {} cam.tracker = null; }
  if (cam.video) { closeCamera(cam.video); }
  cam.running = false;
  cam.lastUI = '';
}

const translateView = {
  render() {
    const signs = data.signs.signs;
    return `
      <div class="view-head">
        <h1>الترجمة</h1>
        <p class="lede">اتجاهان: من إشارتك بالكاميرا إلى نص وصوت، ومن الكلام إلى إشارة.</p>
      </div>
      ${voiceChip()}

      <section class="card" id="panel-cam">
        <h2>1 · ما تتعرف عليه الكاميرا</h2>
        <p class="small">عشرة أوضاع يد عامة يقرؤها التطبيق من شكل اليد وحركتها، ويكتب الكلمة المرتبطة بها في التطبيق وينطقها. هي أوضاع عامة <strong>وليست إشارات مغربية موثقة</strong>: لا يوجد مصدر يثبت أن هذه الأوضاع بعينها إشارات في لغة الإشارة المغربية، ولهذا لا نسميها إشارات.</p>
        <div class="cam-wrap">
          <video id="cam-video" playsinline muted></video>
          <canvas id="cam-canvas" width="640" height="480"></canvas>
          <div class="cam-placeholder" id="cam-placeholder">
            <p style="margin:0">الكاميرا مغلقة</p>
            <p class="tiny" style="margin:6px 0 0">لا يُرسَل أي شيء إلى أي خادم: كل شيء يعمل داخل الجهاز.</p>
          </div>
        </div>

        <div class="cam-status"><span class="dot" id="cam-dot"></span><span id="cam-state">الكاميرا مغلقة</span></div>

        <div class="row" style="margin-top:10px">
          <button class="btn big" id="cam-start" type="button">شغّل الكاميرا</button>
          <button class="btn secondary" id="cam-stop" type="button" hidden>أوقف</button>
        </div>

        <div class="recognized" id="result" hidden>
          <span class="tiny muted">الكلمة الأخيرة</span>
          <span class="word" id="result-word">—</span>
          <span class="hint" id="result-hint"></span>
          <div class="hold-bar"><i id="hold-fill"></i></div>
        </div>

        <div class="row" style="margin-top:10px" id="result-actions" hidden>
          <button class="btn small" id="say-word" type="button">انطق الكلمة</button>
          <button class="btn small secondary" id="add-word" type="button">أضف إلى الجملة</button>
        </div>

        <div class="card" style="margin-top:14px;background:var(--sand-2);box-shadow:none">
          <h3 style="margin-bottom:6px">الجملة</h3>
          <p id="sentence" class="muted small" style="min-height:1.6em;margin:0">لم تُضف كلمات بعد.</p>
          <div class="row" style="margin-top:10px">
            <button class="btn small" id="say-sentence" type="button">انطق الجملة</button>
            <button class="btn small secondary" id="clear-sentence" type="button">امسح</button>
          </div>
        </div>

        <hr class="hr">
        <h3>ما تتعرف عليه الكاميرا الآن (${signs.length})</h3>
        <p class="small muted">ما ليس في هذه القائمة لا يُتعرَّف عليه، ولو كان إشارة مغربية صحيحة. الرسم يبيّن شكل الأصابع فقط وليس مقطعاً تعليمياً؛ الحركة تحتاج فيديو.</p>
        <ul class="support-list">
          ${signs.map((s, i) => `
            <li>
              <span class="num" aria-hidden="true">${i + 1}</span>
              <span class="pose-diagram" aria-hidden="true">${handDiagram(s.pose)}</span>
              <span>
                <b>${esc(s.ar)} → «${esc(s.meaning)}»</b>
                <small>${esc(s.hand)}</small>
                ${s.hint ? `<small class="hintline">${esc(s.hint)}</small>` : ''}
              </span>
            </li>`).join('')}
        </ul>
        <p class="tiny muted" style="margin-top:10px">التعرف يقرأ شكل اليد وحركتها، ويطلب تثبيت الوضع نصف ثانية قبل أن يعلنه. إن كان الوضع غير واضح لا يعلن شيئاً.</p>
      </section>

      <section class="card" id="panel-text">
        <h2>2 · من الكلام إلى إشارة من القاموس</h2>
        <p class="small">اكتب كلمة أو جملة. لكل كلمة في القاموس نعرض مقطعها إن وُجد. لا يوجد اليوم أي مقطع، فكل كلمة تُعرض بـ«بانتظار مساهمة» مع رابط للمساهمة — ولا نضع رسماً متحركاً مكان الفيديو.</p>
        <div class="field">
          <label for="tts-input">النص</label>
          <textarea id="tts-input" placeholder="مثال: مرحبا، أنا مريض وأحتاج طبيبا">مرحبا، أنا مريض وأحتاج طبيبا</textarea>
        </div>
        <div class="row">
          <button class="btn" id="tts-run" type="button">اعرض الإشارات</button>
          <button class="btn secondary" id="tts-mic" type="button" hidden>تكلّم</button>
          <button class="btn secondary" id="tts-clear" type="button">امسح</button>
        </div>
        <div id="tts-out" style="margin-top:14px"></div>
      </section>
    `;
  },

  mount(root) {
    /* ---------- الكاميرا ---------- */
    const video = root.querySelector('#cam-video');
    const canvas = root.querySelector('#cam-canvas');
    const placeholder = root.querySelector('#cam-placeholder');
    const dot = root.querySelector('#cam-dot');
    const stateEl = root.querySelector('#cam-state');
    const startBtn = root.querySelector('#cam-start');
    const stopBtn = root.querySelector('#cam-stop');
    const result = root.querySelector('#result');
    const resultWord = root.querySelector('#result-word');
    const resultHint = root.querySelector('#result-hint');
    const holdFill = root.querySelector('#hold-fill');
    const actions = root.querySelector('#result-actions');

    cam.video = video;
    const stored = sessionStorage.getItem('ishara-practice');
    if (stored) { practiceTarget = stored; sessionStorage.removeItem('ishara-practice'); }
    cam.stabilizer = new Stabilizer({ frames: 7, cooldownMs: 1400 });
    cam.wave = new WaveDetector({ windowMs: 1400, amplitude: 0.045, minReversals: 2 });

    let currentWord = null;
    let sentence = [];

    const setState = (text, kind) => {
      stateEl.textContent = text;
      dot.className = 'dot' + (kind ? ' ' + kind : '');
    };

    const showResult = (word, hint) => {
      result.hidden = false;
      resultWord.textContent = word;
      resultHint.textContent = hint || '';
      actions.hidden = false;
    };

    function onFrame({ landmarks }) {
      if (!cam.running) return;
      const now = performance.now();
      if (!landmarks) {
        cam.stabilizer.reset();
        cam.wave.reset();
        if (cam.lastUI !== 'nohand') {
          cam.lastUI = 'nohand';
          setState('لا توجد يد في الصورة: اعرض يدك داخل الإطار', 'warn');
          holdFill.style.width = '0%';
        }
        return;
      }
      const res = classifyHand(landmarks);
      const isOpenPalm = res && (res.id === 'hello' || res.id === 'stop');

      // تلويح: كف مفتوح يغيّر اتجاهه أفقياً → «إلى اللقاء»
      const waved = cam.wave.update(true, !!isOpenPalm, landmarks[0].x, now);
      if (waved) {
        const sign = signById('bye');
        emit(sign, 'تلويح واضح');
        return;
      }

      const out = cam.stabilizer.push(res ? res.id : null, now);
      if (!out) {
        if (cam.lastUI !== 'unclear') {
          cam.lastUI = 'unclear';
          setState('يد موجودة، لكن الوضع ليس من الأوضاع العشرة', 'warn');
          holdFill.style.width = '0%';
        }
        return;
      }
      const sign = signById(out.id);
      holdFill.style.width = `${Math.round(out.progress * 100)}%`;
      if (out.progress >= 1 && sign) {
        emit(sign, '');
      } else if (sign) {
        if (cam.lastUI !== out.id) {
          cam.lastUI = out.id;
          setState(`جارٍ التحقق: ${sign.ar} — احتفظ بالوضع`, 'live');
        }
      }
    }

    function emit(sign, hint) {
      currentWord = sign;
      cam.lastUI = 'emitted:' + sign.id;
      setState(`تم التعرف: ${sign.ar}`, 'live');
      let extra = hint;
      if (practiceTarget && practiceTarget === sign.id) {
        extra = `أحسنت: ${sign.ar} → «${sign.meaning}»، وهو المطلوب في التمرين.`;
      } else if (practiceTarget) {
        const target = signById(practiceTarget);
        extra = `المطلوب في التمرين: وضع «${target ? target.ar : ''}» أي «${target ? target.meaning : ''}»`;
      }
      showResult(sign.meaning, extra);
      speakOrWarn(sign.meaning);
    }

    startBtn.addEventListener('click', async () => {
      startBtn.disabled = true;
      setState('جارٍ طلب إذن الكاميرا…', 'warn');
      const opened = await openCamera(video);
      if (!opened.ok) {
        startBtn.disabled = false;
        const reasons = {
          unsupported: 'هذا المتصفح لا يوفّر الكاميرا لصفحات الويب.',
          denied: 'رُفض إذن الكاميرا. اسمح بالكاميرا من إعدادات المتصفح ثم أعد المحاولة.',
          'no-camera': 'لم أجد كاميرا على هذا الجهاز.',
          busy: 'الكاميرا مستعملة من تطبيق آخر.',
          error: 'تعذّر فتح الكاميرا.'
        };
        setState(reasons[opened.reason] || reasons.error, 'err');
        startBtn.disabled = false;
        return;
      }
      placeholder.hidden = true;
      cam.running = true;
      setState('الكاميرا تعمل، جارٍ تحميل نموذج تتبع اليد…', 'warn');
      try {
        canvas.width = video.videoWidth || 640;
        canvas.height = video.videoHeight || 480;
        cam.tracker = await createHandTracker({
          video,
          canvas,
          onResult: onFrame,
          onStatus: (s, detail) => {
            if (s === 'model-ready') setState('جاهز: اعرض وضعاً من القائمة', 'live');
            if (s === 'fallback-cpu') console.info('[ishara] GPU غير متاح، تم الرجوع إلى CPU');
            if (s === 'error') setState('توقف تتبع اليد: ' + (detail || ''), 'err');
          }
        });
        cam.tracker.start();
        startBtn.hidden = true;
        stopBtn.hidden = false;
      } catch (err) {
        cam.running = false;
        setState('تعذّر تحميل نموذج تتبع اليد. تحقّق من الاتصال في أول استعمال.', 'err');
        console.error('[ishara] tracker', err);
      }
      startBtn.disabled = false;
    });

    stopBtn.addEventListener('click', () => {
      stopCamera();
      placeholder.hidden = false;
      startBtn.hidden = false;
      stopBtn.hidden = true;
      setState('الكاميرا مغلقة', '');
      holdFill.style.width = '0%';
    });

    root.querySelector('#say-word').addEventListener('click', () => {
      if (currentWord) speakOrWarn(currentWord.meaning);
    });
    root.querySelector('#add-word').addEventListener('click', () => {
      if (!currentWord) return;
      sentence.push(currentWord.meaning);
      renderSentence();
    });
    root.querySelector('#say-sentence').addEventListener('click', () => {
      if (!sentence.length) { toast('الجملة فارغة.'); return; }
      speakOrWarn(sentence.join('، '));
    });
    root.querySelector('#clear-sentence').addEventListener('click', () => {
      sentence = [];
      renderSentence();
    });
    function renderSentence() {
      const el = root.querySelector('#sentence');
      el.textContent = sentence.length ? sentence.join(' ') : 'لم تُضف كلمات بعد.';
      el.className = sentence.length ? 'small' : 'muted small';
    }

    /* ---------- من النص إلى الإشارة ---------- */
    const input = root.querySelector('#tts-input');
    const out = root.querySelector('#tts-out');
    const micBtn = root.querySelector('#tts-mic');

    const run = () => {
      const text = input.value.trim();
      if (!text) { out.innerHTML = '<p class="muted small">اكتب شيئاً أولاً.</p>'; return; }
      out.innerHTML = renderSignsFor(text);
      bindSignCards(out);
    };

    root.querySelector('#tts-run').addEventListener('click', run);
    root.querySelector('#tts-clear').addEventListener('click', () => { input.value = ''; out.innerHTML = ''; });

    if (window.SpeechRecognition || window.webkitSpeechRecognition) {
      micBtn.hidden = false;
      micBtn.addEventListener('click', async () => {
        const { createListener } = await import('./speech.js');
        const rec = createListener({
          onResult: (text) => { input.value = text; run(); },
          onError: (err) => toast('تعذّر الاستماع: ' + err),
          onEnd: () => { micBtn.textContent = 'تكلّم'; }
        });
        if (!rec) { toast('هذا المتصفح لا يدعم الاستماع.'); return; }
        micBtn.textContent = 'أستمع…';
        try { rec.start(); } catch (_) { micBtn.textContent = 'تكلّم'; }
      });
    }

    if (practiceTarget) {
      const target = signById(practiceTarget);
      if (target) {
        const note = document.createElement('div');
        note.className = 'notice info small';
        note.innerHTML = `تمرين: المطلوب وضع <strong>${esc(target.ar)}</strong> أي «${esc(target.meaning)}». ${esc(target.hand)}`;
        root.querySelector('#panel-cam').prepend(note);
      }
    }
  }
};

export function setPracticeTarget(id) {
  practiceTarget = id;
}

function renderSignsFor(text) {
  const tokens = text.split(/[\s،,.!?؛:()"«»]+/).filter(Boolean);
  const seen = new Set();
  const cards = tokens.map((token) => {
    const entry = findWord(token);
    if (!entry) {
      return `
        <div class="entry">
          <div class="entry-top">
            <div class="video-slot" aria-hidden="true">؟</div>
            <div><h3>${esc(token)}</h3><span class="tagline">ليست في القاموس بعد</span></div>
          </div>
          <div class="entry-actions">
            <a class="btn small secondary" href="${githubIssueUrl(`كلمة جديدة: ${token}`, `الكلمة: ${token}\n\nأضف مقطع الإشارة أو صفها.`)}" target="_blank" rel="noopener">اقترح الكلمة</a>
          </div>
        </div>`;
    }
    seen.add(entry.id);
    const sign = entry.sign ? signById(entry.sign) : null;
    const video = entry.video
      ? `<div class="video-slot"><video src="${esc(entry.video)}" controls playsinline preload="metadata"></video></div>`
      : `<div class="video-slot" aria-hidden="true">▷</div>`;
    return `
      <div class="entry" data-entry="${esc(entry.id)}">
        <div class="entry-top">
          ${video}
          <div>
            <h3>${esc(entry.ar)}</h3>
            <span class="tagline">${esc(entry.cat)}</span>
          </div>
        </div>
        ${entry.video
          ? '<span class="badge ok">فيديو مساهم به</span>'
          : '<span class="badge wait">بانتظار مساهمة</span>'}
        ${sign ? `<div class="small muted">إشارة مدعومة بالكاميرا: ${esc(sign.ar)}. ${esc(sign.hand)}</div>` : ''}
        <div class="entry-actions">
          <button class="btn small secondary" data-say="${esc(entry.speak || entry.ar)}" type="button">انطق</button>
          ${sign ? `<a class="btn small secondary" href="#/translate" data-practice="${esc(sign.id)}">تدرّب بالكاميرا</a>` : ''}
          ${!entry.video ? `<a class="btn small secondary" href="${githubIssueUrl(`مقطع إشارة: ${entry.ar}`, `الكلمة: ${entry.ar}\n\nسأرفق مقطعاً قصيراً (خلفية بسيطة، إشارة واحدة).`)}" target="_blank" rel="noopener">ساهم بمقطع</a>` : ''}
        </div>
      </div>`;
  });

  if (!cards.length) return '<p class="muted small">لا كلمات.</p>';
  return `<p class="small muted">${tokens.length} كلمة · ${seen.size} موجودة في القاموس · ${tokens.length - seen.size} غير موجودة</p>
    <div class="entry-grid">${cards.join('')}</div>`;
}

function bindSignCards(root) {
  root.querySelectorAll('[data-say]').forEach((btn) => {
    btn.addEventListener('click', () => speakOrWarn(btn.dataset.say));
  });
  root.querySelectorAll('[data-practice]').forEach((link) => {
    link.addEventListener('click', () => setPracticeTarget(link.dataset.practice));
  });
}

/* -------------------------------- التشغيل -------------------------------- */

function wireServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('./sw.js', { scope: './' }).catch((err) => {
    console.warn('[ishara] sw', err && err.message);
  });
  // تحديث بلا بقاء على نسخة قديمة: إن جاء عامل خدمة جديد، أعِد التحميل مرة واحدة.
  let hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) { hadController = true; return; } // أول تثبيت، لا حاجة لإعادة التحميل
    if (sessionStorage.getItem('ishara-reloaded') === '1') return;
    sessionStorage.setItem('ishara-reloaded', '1');
    location.reload();
  });
  setTimeout(() => sessionStorage.removeItem('ishara-reloaded'), 4000);

  navigator.serviceWorker.addEventListener('message', (event) => {
    const d = event.data || {};
    if (d.type === 'precache-result') {
      const btn = document.getElementById('precache-btn');
      if (btn) {
        btn.disabled = false;
        btn.textContent = d.failed.length
          ? `تم تخزين ${d.ok} ملفاً، وفشل ${d.failed.length}`
          : 'التعرف جاهز للعمل دون اتصال';
      }
      toast(d.failed.length ? 'بعض ملفات النموذج لم تُخزَّن. جرّب مرة أخرى.' : 'تم تجهيز النموذج للعمل دون اتصال.');
    }
  });
}

async function boot() {
  wireServiceWorker();
  try {
    await loadData();
  } catch (err) {
    app().innerHTML = `<div class="notice err">تعذّر تحميل بيانات المنصة. تحقّق من الاتصال وأعد التحميل.<br><span class="tiny">${esc(err.message)}</span></div>`;
    return;
  }
  window.addEventListener('hashchange', route);
  route();

  const { runSelfTest, checkData } = await import('./selftest.js');
  window.__isharaSelfTest = () => runSelfTest();
  window.__isharaDataCheck = () => checkData(data);
}

boot();
