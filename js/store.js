/* store.js — البيانات المشتركة والبحث فيها. */

export const data = { signs: null, dict: null, emergency: null, lessons: null };

async function loadJSON(path) {
  const res = await fetch(path, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return res.json();
}

export async function loadData() {
  const [signs, dict, emergency, lessons] = await Promise.all([
    loadJSON('./data/signs.json'),
    loadJSON('./data/dictionary.json'),
    loadJSON('./data/emergency.json'),
    loadJSON('./data/lessons.json')
  ]);
  data.signs = signs;
  data.dict = dict;
  data.emergency = emergency;
  data.lessons = lessons;
}

export function signById(id) {
  return (data.signs && data.signs.signs.find((s) => s.id === id)) || null;
}

export function wordById(id) {
  return (data.dict && data.dict.entries.find((e) => e.id === id)) || null;
}

export function normalizeAr(text) {
  return String(text || '')
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[^\u0621-\u064A\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function findWord(token) {
  if (!data.dict) return null;
  const t = normalizeAr(token);
  if (!t) return null;
  const entries = data.dict.entries;
  const direct = entries.find((e) => normalizeAr(e.ar) === t);
  if (direct) return direct;
  const bare = t.replace(/^ال/, '');
  const afterArticle = entries.find((e) => normalizeAr(e.ar) === bare);
  if (afterArticle) return afterArticle;
  // مطابقة تقريبية: «طبيبا» تجد «طبيب»، و«الطبيب» تجد «طبيب».
  if (bare.length >= 3) {
    const prefix = entries.find((e) => {
      const w = normalizeAr(e.ar);
      return w.length >= 3 && (bare.startsWith(w) || w.startsWith(bare));
    });
    if (prefix) return prefix;
  }
  return null;
}
