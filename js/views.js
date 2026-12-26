/* views.js — القاموس، الطوارئ، تعلّم، والمساهمة. */

import { data, signById, wordById, normalizeAr } from './store.js';
import { esc, speakOrWarn, toast, githubIssueUrl, REPO, handDiagram } from './ui.js';

/* مصادر عمومية حقيقية للغة الإشارة المغربية. كل رابط هنا فُتح وتحقّق منه. */
const SOURCES = [
  {
    url: 'https://lsm.umi.ac.ma/',
    title: 'قاموس لغة الإشارة المغربية — جامعة مولاي إسماعيل بمكناس',
    desc: 'قاموس رقمي بفيديوهات، أنجز بتعاون بين كلية العلوم بمكناس ومركز الفتح لتعليم وتأهيل الأطفال والشباب الصم بمكناس. يغطي منطقة مكناس.'
  },
  {
    url: 'https://data.mendeley.com/datasets/23phgyt3mt/1',
    title: 'مجموعة بيانات MoSL — 2199 مقطعاً',
    desc: 'مقاطع لكلمات معزولة في لغة الإشارة المغربية (حروف، أرقام، ضمائر، أيام، تعابير شائعة)، سجّلها صمّ من جمعية الشروق للصم وضعاف السمع بورزازات. منشورة برخصة CC BY 4.0 على Mendeley Data.'
  },
  {
    url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12828366/',
    title: 'الورقة العلمية التي تصف مجموعة MoSL',
    desc: 'Ben Zaid et al., Data in Brief 64:112395 (2025): كيف سُجّلت المقاطع وصُنّفت، وما حدودها.'
  },
  {
    url: 'https://yadiloghti.neocities.org/',
    title: '«لغتي يدي» — موقع تعلّم',
    desc: 'أساسيات لغة الإشارة المغربية بفئات (العائلة، الأبجدية، الأرقام، العواطف).'
  },
  {
    url: 'https://social.gov.ma/insertion-sociale/%d9%85%d8%b4%d8%b1%d9%88%d8%b9-%d9%85%d8%b9%d9%8a%d8%b1%d8%a9-%d9%84%d8%ba%d8%a9-%d8%a7%d9%84%d8%a5%d8%b4%d8%a7%d8%b1%d8%a9-%d8%a7%d9%84%d9%85%d8%ba%d8%b1%d8%a8%d9%8a%d8%a9/',
    title: 'مشروع معيرة لغة الإشارة المغربية — وزارة التضامن والإدماج الاجتماعي',
    desc: 'السياق الرسمي: لغة الإشارة المغربية غير ممعيرة وطنياً، وتوجد ورشة لمعيرتها وإعداد قاموس إشاري.'
  }
];

function sourcesBlock() {
  return `
    <section class="card">
      <h2>أين تتعلم الحركة فعلاً</h2>
      <p class="small">الوصف المكتوب لا يعلّم حركة. هذه مصادر عمومية حقيقية فيها فيديوهات لغة الإشارة المغربية، لا علاقة لنا بها ولا نتحكم في محتواها:</p>
      <ul class="sources">
        ${SOURCES.map((s) => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a><span>${esc(s.desc)}</span></li>`).join('')}
      </ul>
      <p class="tiny muted">هذه روابط خارجية: تفتح في تبويب جديد، ولا نرسل معها أي شيء عنك.</p>
    </section>`;
}

/* ================================ القاموس ================================ */

const dictState = { q: '', cat: 'الكل' };

function entryCard(entry) {
  const sign = entry.sign ? signById(entry.sign) : null;
  return `
    <article class="entry">
      <div class="entry-top">
        ${entry.video
          ? `<div class="video-slot"><video src="${esc(entry.video)}" controls playsinline preload="metadata"></video></div>`
          : `<div class="video-slot" aria-hidden="true">▷</div>`}
        <div>
          <h3>${esc(entry.ar)}</h3>
          <span class="tagline">${esc(entry.cat)}${entry.speak && entry.speak !== entry.ar ? ' · بالدارجة: ' + esc(entry.speak) : ''}</span>
        </div>
      </div>
      ${entry.video
        ? '<span class="badge ok">فيديو مساهم به</span>'
        : '<span class="badge wait">بانتظار مساهمة</span>'}
      ${entry.video
        ? ''
        : '<div class="small muted">بلا مقطع، هذه الكلمة لا تعلّم الحركة. الوصف النصي لا يكفي، ولهذا لا نكتب وصفاً بدل الفيديو.</div>'}
      ${sign ? `<div class="small muted">الكاميرا تتعرف على وضع «${esc(sign.ar)}» وتكتب هذه الكلمة.</div>` : ''}
      <div class="entry-actions">
        <button class="btn small secondary" type="button" data-say="${esc(entry.speak || entry.ar)}">انطق</button>
        ${sign ? `<button class="btn small secondary" type="button" data-practice="${esc(sign.id)}">جرّب الوضع بالكاميرا</button>` : ''}
        ${!entry.video ? `<a class="btn small secondary" href="${githubIssueUrl(`مقطع إشارة: ${entry.ar}`, `الكلمة: ${entry.ar}\n\nسأرفق مقطعاً قصيراً: خلفية بسيطة، إشارة واحدة، 3 إلى 6 ثوان.`)}" target="_blank" rel="noopener">ساهم بمقطع</a>` : ''}
      </div>
    </article>`;
}

function filteredEntries() {
  const q = normalizeAr(dictState.q);
  return data.dict.entries.filter((e) => {
    if (dictState.cat !== 'الكل' && e.cat !== dictState.cat) return false;
    if (!q) return true;
    return normalizeAr(e.ar).includes(q) || normalizeAr(e.speak || '').includes(q);
  });
}

function renderEntries() {
  const list = filteredEntries();
  const box = document.getElementById('dict-list');
  const count = document.getElementById('dict-count');
  if (!box) return;
  if (!list.length) {
    box.innerHTML = `<div class="empty"><span class="big" aria-hidden="true">⌕</span>لا كلمة بهذا البحث.<br><span class="small">يمكنك اقتراحها على GitHub.</span></div>`;
  } else {
    box.innerHTML = `<div class="entry-grid">${list.map(entryCard).join('')}</div>`;
  }
  if (count) {
    const total = data.dict.entries.length;
    count.textContent = `${list.length} من ${total} كلمة · ${data.dict.entries.filter((e) => e.video).length} بمقطع فيديو`;
  }
  box.querySelectorAll('[data-say]').forEach((b) => b.addEventListener('click', () => speakOrWarn(b.dataset.say)));
  box.querySelectorAll('[data-practice]').forEach((b) => b.addEventListener('click', () => {
    setPractice(b.dataset.practice);
  }));
}

function setPractice(signId) {
  sessionStorage.setItem('ishara-practice', signId);
  location.hash = '#/translate';
}

export const dictionaryView = {
  render() {
    const cats = ['الكل', ...data.dict.categories];
    return `
      <div class="view-head">
        <h1>القاموس</h1>
        <p class="lede">أرشيف الكلمات الذي يبنيه المجتمع: كل كلمة مدخل حقيقي، وكل مقطع يُضاف بعد المراجعة. لا يوجد قاموس مكتمل للغة الإشارة المغربية، ولهذا يبدأ هذا القاموس من الناس.</p>
      </div>
      <div class="notice info small">لا يوجد في هذا القاموس أي مقطع فيديو بعد (0 من ${data.dict.entries.length})، وكل مدخل مكتوب عليه «بانتظار مساهمة». لن نضع وصفاً نصياً مكان الفيديو: الوصف لا يعلّم حركة. أما تعلّم الحركة فعلاً فله باب في <a href="#/learn">قسم تعلّم</a> بمصادر عمومية حقيقية.</div>
      <div class="search">
        <input id="dict-q" type="search" placeholder="ابحث بكلمة عربية…" aria-label="ابحث في القاموس">
      </div>
      <div class="cat-tabs" id="dict-cats">
        ${cats.map((c) => `<button type="button" data-cat="${esc(c)}" aria-pressed="${c === dictState.cat}">${esc(c)}</button>`).join('')}
      </div>
      <p class="small muted" id="dict-count"></p>
      <div id="dict-list"></div>
      <div class="card">
        <h3>كلمة ناقصة؟</h3>
        <p class="small">أضف كلمة أو مقطع إشارة عبر <a href="#/contribute">صفحة المساهمة</a>. المداخل تُراجع قبل النشر، وكل مساهمة تُنشر برخصة تسمح للجميع باستعمالها.</p>
      </div>
    `;
  },
  mount(root) {
    const q = root.querySelector('#dict-q');
    q.value = dictState.q;
    q.addEventListener('input', () => { dictState.q = q.value; renderEntries(); });
    root.querySelectorAll('#dict-cats button').forEach((btn) => {
      btn.addEventListener('click', () => {
        dictState.cat = btn.dataset.cat;
        root.querySelectorAll('#dict-cats button').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
        renderEntries();
      });
    });
    renderEntries();
  }
};

/* ================================ الطوارئ ================================ */

const CAT_ICONS = {
  hospital: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5.5v13M5.5 12h13"/></svg>',
  police: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 3.4 19 6v5.9c0 4.2-3 7.4-7 8.6-4-1.2-7-4.4-7-8.6V6l7-2.6Z"/></svg>',
  admin: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h16M6.5 20V9.2L12 5.4l5.5 3.8V20M10 20v-4.6h4V20"/></svg>'
};

export const emergencyView = {
  render() {
    const cats = data.emergency.categories;
    return `
      <div class="view-head">
        <h1>الطوارئ</h1>
        <p class="lede">عبارات جاهزة تعرضها على الشاشة أو تنطقها. تعمل بلا كاميرا وبلا اتصال بالإنترنت.</p>
      </div>
      <div class="notice info small">في المستشفى أو مركز الشرطة أو الإدارة: افتح هذه الصفحة، اضغط «اعرض على الشاشة»، وأرِ الهاتف للشخص الذي أمامك. النص كبير ويُقرأ من مسافة.</div>
      ${cats.map((cat) => `
        <section class="card">
          <h2><span class="cat-icon" aria-hidden="true">${CAT_ICONS[cat.id] || ''}</span>${esc(cat.ar)}</h2>
          ${cat.phrases.map((p) => `
            <div class="phrase">
              <p class="ar">${esc(p.show)}</p>
              <div class="actions">
                <button class="btn small" type="button" data-show="${esc(p.show)}">اعرض على الشاشة</button>
                <button class="btn small secondary" type="button" data-speak="${esc(p.speak || p.show)}">انطق</button>
                <button class="btn small secondary" type="button" data-copy="${esc(p.show)}">انسخ</button>
              </div>
            </div>`).join('')}
        </section>`).join('')}
      <div class="card">
        <h3>هل تحتاج عبارة أخرى؟</h3>
        <p class="small">اقترح عبارة عبر <a href="${REPO}/issues/new?title=${encodeURIComponent('عبارة طوارئ جديدة')}" target="_blank" rel="noopener">GitHub</a>. العبارات القصيرة والواضحة تُضاف بسرعة.</p>
      </div>
    `;
  },
  mount(root) {
    root.querySelectorAll('[data-show]').forEach((btn) => {
      btn.addEventListener('click', () => showFullScreen(btn.dataset.show));
    });
    root.querySelectorAll('[data-speak]').forEach((btn) => {
      btn.addEventListener('click', () => speakOrWarn(btn.dataset.speak));
    });
    root.querySelectorAll('[data-copy]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(btn.dataset.copy);
          toast('تم النسخ.');
        } catch (_) {
          toast('تعذّر النسخ على هذا المتصفح.');
        }
      });
    });
  }
};

function showFullScreen(text) {
  const overlay = document.createElement('div');
  overlay.className = 'showmode';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.innerHTML = `
    <button class="btn secondary small close" type="button">إغلاق</button>
    <p>${esc(text)}</p>
    <button class="btn amber" type="button" data-say>انطق العبارة</button>
  `;
  const close = () => overlay.remove();
  overlay.querySelector('.close').addEventListener('click', close);
  overlay.querySelector('[data-say]').addEventListener('click', () => speakOrWarn(text));
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  document.body.appendChild(overlay);
}

/* ================================= تعلّم ================================= */

export const learnView = {
  render() {
    const lessons = data.lessons.lessons;
    return `
      <div class="view-head">
        <h1>تعلّم</h1>
        <p class="lede">دروس قصيرة على مداخل القاموس، وتمرين بالكاميرا حيث يوجد وضع يد يمكن التحقق منه.</p>
      </div>
      <div class="notice warn small">لا يوجد في القاموس أي فيديو بعد، والوصف المكتوب لا يعلّم حركة. لذلك: التمرين بالكاميرا هنا يخص <strong>أوضاع اليد العشرة</strong> فقط (وليست إشارات مغربية موثقة)، أما تعلّم الإشارات المغربية الحقيقية فله مصادر عمومية في آخر الصفحة.</div>
      ${lessons.map((lesson) => `
        <section class="card">
          <h2>${esc(lesson.ar)}</h2>
          <p class="small muted">${esc(lesson.desc)}</p>
          <ol class="steps">
            ${lesson.steps.map((step) => {
              if (step.type === 'word') {
                const w = wordById(step.id);
                if (!w) return '';
                const sign = w.sign ? signById(w.sign) : null;
                return `<li><strong>${esc(w.ar)}</strong> — ${esc(w.cat)}
                  ${w.video ? '' : '<span class="badge wait">الفيديو بانتظار مساهمة</span>'}
                  <div class="row" style="margin-top:6px">
                    <button class="btn small secondary" type="button" data-say="${esc(w.speak || w.ar)}">انطق</button>
                    ${sign ? `<button class="btn small secondary" type="button" data-practice="${esc(sign.id)}">تدرّب على الوضع</button>` : ''}
                  </div>
                </li>`;
              }
              const sign = signById(step.sign);
              if (!sign) return '';
              return `<li>
                <div class="row" style="gap:10px;align-items:center">
                  <span class="pose-diagram" aria-hidden="true">${handDiagram(sign.pose)}</span>
                  <span>
                    <strong>تمرين: ${esc(sign.ar)} → «${esc(sign.meaning)}»</strong>
                    <span class="pose-note">${esc(sign.hand)}</span>
                  </span>
                </div>
                <div class="row" style="margin-top:6px">
                  <button class="btn small" type="button" data-practice="${esc(sign.id)}">افتح الكاميرا وأدِّ «${esc(sign.meaning)}»</button>
                </div>
              </li>`;
            }).join('')}
          </ol>
        </section>`).join('')}
      ${sourcesBlock()}
      <div class="card">
        <h3>لماذا الدروس قليلة؟</h3>
        <p class="small">لأن الدروس تُبنى على ما هو موجود فعلاً: كلمات في القاموس، وأوضاع يد يستطيع التطبيق التحقق منها. كلما ساهم الناس بمقاطع، اتسعت الدروس واقتربت من لغة الإشارة المغربية الحقيقية. <a href="#/contribute">ساهم بإشارة</a>.</p>
      </div>
    `;
  },
  mount(root) {
    root.querySelectorAll('[data-say]').forEach((b) => b.addEventListener('click', () => speakOrWarn(b.dataset.say)));
    root.querySelectorAll('[data-practice]').forEach((b) => b.addEventListener('click', () => setPractice(b.dataset.practice)));
  }
};

/* ================================ المساهمة ================================ */

export const contributeView = {
  render() {
    return `
      <div class="view-head">
        <h1>ساهم بإشارة</h1>
        <p class="lede">هذه المنصة تكبر بمقاطع حقيقية من ناس يعرفون اللغة، لا بفيديوهات مولّدة.</p>
      </div>

      <section class="card">
        <h2>ما نسجّله</h2>
        <ol class="steps">
          <li><strong>مقطع قصير:</strong> من 3 إلى 6 ثوان، إشارة واحدة فقط في المقطع.</li>
          <li><strong>خلفية بسيطة:</strong> حائط سادة، وإضاءة أمامك لا خلفك.</li>
          <li><strong>الجسم واضح:</strong> اليدان والوجه داخل الإطار، والهاتف ثابت أفقياً.</li>
          <li><strong>الكلمة مكتوبة:</strong> اذكر الكلمة العربية التي تعبّر عنها الإشارة، وهل هي من اللغة المغربية، وأي منطقة تستعملها.</li>
          <li><strong>بلا موسيقى أو كتابة على الشاشة:</strong> المقطع للإشارة فقط.</li>
        </ol>
      </section>

      <section class="card">
        <h2>لماذا عبر GitHub، ولا رفع مباشر</h2>
        <p class="small">هذه المنصة بلا خادم وبلا حسابات: لا نخزّن ملفاتك، ولا نطلب بريدك، ولا نستقبل مقاطع داخل الموقع. الرفع المباشر يحتاج خادماً وتخزيناً ومراجعة، ولا يوجد أي منها الآن. لذلك الطريق الصادق هو GitHub، وهو نفس مكان الكود:</p>
        <ol class="steps">
          <li>افتح مسألة (issue) بالكلمة التي تريد إضافتها.</li>
          <li>أرفق المقطع في المسألة مباشرة.</li>
          <li>يُراجع المقطع، ثم يُضاف إلى <span class="kbd">data/dictionary.json</span> ويُرفع داخل المستودع، فيظهر في القاموس وفي قسم «الكلام إلى الإشارة».</li>
        </ol>
        <p class="small muted">كل مساهمة تُنشر برخصة المشاع الإبداعي CC BY 4.0: يمكن لأي شخص استعمالها مع ذكر المصدر.</p>
      </section>

      <section class="card">
        <h2>افتح مسألة مساهمة</h2>
        <div class="field">
          <label for="c-word">الكلمة العربية</label>
          <input id="c-word" type="text" placeholder="مثال: شكرا" autocomplete="off">
        </div>
        <div class="field">
          <label for="c-name">اسمك (اختياري، لنشر الفضل)</label>
          <input id="c-name" type="text" placeholder="اسمك أو حسابك على GitHub" autocomplete="off">
        </div>
        <div class="field">
          <label for="c-note">ملاحظة (اختياري)</label>
          <textarea id="c-note" placeholder="هل الإشارة من لغة الإشارة المغربية؟ في أي منطقة؟ هل لها معنى مختلف في مكان آخر؟"></textarea>
        </div>
        <button class="btn" id="c-send" type="button">افتح مسألة على GitHub</button>
        <p class="tiny muted" style="margin-top:8px">يُفتح GitHub في تبويب جديد ويُملأ النموذج. لا يُرسَل شيء قبل أن تضغط أنت «Submit».</p>
      </section>

      <section class="card">
        <h2>مساهمة في الكود</h2>
        <p class="small">الموقع كله ملفات ثابتة: HTML وCSS وJavaScript بلا إطار عمل وبلا خطوة بناء. اقرأ <a href="${REPO}/blob/main/CONTRIBUTING.md" target="_blank" rel="noopener">CONTRIBUTING</a>، ثم افتح Pull Request.</p>
        <p class="small muted">أمثلة على ما نحتاجه: مقاطع إشارات مغربية حقيقية، قواعد لأوضاع يد إضافية، تحسين نطق الدارجة، عبارات طوارئ إضافية، وتصحيح أخطاء في المداخل.</p>
      </section>
    `;
  },
  mount(root) {
    const word = root.querySelector('#c-word');
    const name = root.querySelector('#c-name');
    const note = root.querySelector('#c-note');
    root.querySelector('#c-send').addEventListener('click', () => {
      const w = word.value.trim();
      if (!w) { toast('اكتب الكلمة أولاً.'); word.focus(); return; }
      const body = [
        `الكلمة: ${w}`,
        name.value.trim() ? `المساهم: ${name.value.trim()}` : '',
        note.value.trim() ? `ملاحظة: ${note.value.trim()}` : '',
        '',
        'سأرفق مقطعاً قصيراً (3 إلى 6 ثوان، خلفية بسيطة، إشارة واحدة).',
        'أوافق على نشر المقطع برخصة CC BY 4.0.'
      ].filter(Boolean).join('\n');
      window.open(githubIssueUrl(`مقطع إشارة: ${w}`, body), '_blank', 'noopener');
    });
  }
};
