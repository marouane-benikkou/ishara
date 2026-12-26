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
