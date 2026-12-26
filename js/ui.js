/* ui.js — أدوات صغيرة مشتركة بين الواجهات. */

import { speak, voiceReport } from './speech.js';

export const REPO = 'https://github.com/marouane-benikkou/ishara';
export const AUTHOR_URL = 'https://github.com/marouane-benikkou';

export function esc(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

let toastTimer = 0;
export function toast(message, ms = 2600) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}

export function go(path) {
  if (location.hash === `#${path}`) {
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else {
    location.hash = `#${path}`;
  }
}

/** ينطق النص أو يشرح بصراحة لماذا لا يستطيع. */
export function speakOrWarn(text) {
  const report = voiceReport();
  if (!report.ok) {
    if (report.reason === 'unsupported') toast('هذا المتصفح لا يدعم النطق.');
    else if (report.reason === 'no-arabic-voice') toast('لا يوجد صوت عربي مثبّت على هذا الجهاز، لذلك لا يمكن النطق. النص معروض أمامك.');
    else toast('تعذّر تشغيل النطق على هذا الجهاز.');
    return false;
  }
  const res = speak(text);
  if (!res.ok) {
    toast('تعذّر تشغيل النطق على هذا الجهاز.');
    return false;
  }
  return true;
}

export function voiceChip() {
  const r = voiceReport();
  if (!r.ok) {
    const msg = r.reason === 'unsupported'
      ? 'النطق غير مدعوم في هذا المتصفح.'
      : 'لا يوجد صوت عربي مثبّت على هذا الجهاز: النص يظهر، والنطق لن يعمل.';
    return `<div class="notice warn small">${esc(msg)}</div>`;
  }
  const label = r.isMoroccan ? 'صوت عربي مغربي' : 'صوت عربي';
  return `<div class="notice info small">النطق يعمل بصوت الجهاز: ${esc(label)} (${esc(r.lang)}).</div>`;
}

export function openSheet(html) {
  const sheet = document.getElementById('sheet');
  if (!sheet) return;
  sheet.innerHTML = `<div class="sheet-inner" role="dialog" aria-modal="true">${html}</div>`;
  sheet.hidden = false;
  const close = () => { sheet.hidden = true; sheet.innerHTML = ''; };
  sheet.addEventListener('click', (e) => { if (e.target === sheet) close(); }, { once: true });
  const btn = sheet.querySelector('[data-close]');
  if (btn) btn.addEventListener('click', close);
  return close;
}

export function githubIssueUrl(title, body, labels = []) {
  const params = new URLSearchParams({ title, body });
  if (labels.length) params.set('labels', labels.join(','));
  return `${REPO}/issues/new?${params.toString()}`;
}

/**
 * رسم تخطيطي لوضع اليد (شكل الأصابع فقط).
 * هذا ليس مقطعاً تعليمياً ولا صورة إشارة: الوضع الثابت يمكن رسمه،
 * أما الحركة فتحتاج فيديو حقيقياً.
 */
export function handDiagram(pose = {}) {
  const { thumb = 'out', fingers = [1, 1, 1, 1], spread = 'wide', motion = null } = pose;
  const xs = spread === 'tight' ? [49, 58, 67, 76]
    : spread === 'v' ? [38, 68, 78, 86]
    : [37, 52, 71, 86];

  const fingerPaths = fingers.map((extended, i) => {
    const x = xs[i];
    if (extended) return `<line x1="${x}" y1="72" x2="${x}" y2="28"/>`;
    const bend = i < 2 ? 7 : -7;
    return `<path d="M ${x} 72 L ${x} 61 Q ${x} 55 ${x + bend} 55"/>`;
  }).join('');

  const thumbs = {
    out: '<path d="M 34 96 Q 22 92 14 82"/>',
    up: '<path d="M 34 92 Q 25 78 25 60"/>',
    in: '<path d="M 36 100 Q 48 98 56 92"/>',
    touch: '<path d="M 36 98 Q 26 78 37 60"/>'
  };
  const thumbPath = thumbs[thumb] || thumbs.out;

  const arrows = motion === 'wave'
    ? '<path d="M 12 46 l -6 7 6 7"/><path d="M 108 46 l 6 7 -6 7"/>'
    : '';

  return `<svg viewBox="0 0 120 132" role="img" aria-label="رسم تخطيطي لشكل اليد">
    <rect x="32" y="68" width="56" height="50" rx="16" fill="#E4EFEC" stroke="#0E5C55" stroke-width="2"/>
    <g fill="none" stroke="#0E5C55" stroke-width="8" stroke-linecap="round">${fingerPaths}${thumbPath}</g>
    <g fill="none" stroke="#B9791A" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${arrows}</g>
  </svg>`;
}
