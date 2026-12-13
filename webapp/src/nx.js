// Shared helpers — ported from the vanilla site, behavior preserved.

export const MAX_MEMBERS = 10;
export const MAX_TEAMS_FALLBACK = 10;

export const STATUS_PRESETS = {
  online:      { label: 'آنلاین',   color: '#22c55e', ring: 'rgba(34,197,94,0.65)',  icon: 'wifi' },
  offline:     { label: 'آفلاین',   color: '#ef4444', ring: 'rgba(239,68,68,0.65)',  icon: 'x-circle' },
  maintenance: { label: 'تعمیرات',  color: '#f59e0b', ring: 'rgba(245,158,11,0.65)', icon: 'wrench' },
  whitelist:   { label: 'وایت‌لیست', color: '#38bdf8', ring: 'rgba(56,189,248,0.65)', icon: 'clipboard' },
  starting:    { label: 'در حال راه‌اندازی', color: '#a855f7', ring: 'rgba(168,85,247,0.65)', icon: 'clock' }
};

export const DEFAULT_TEXTS = Object.freeze({
  teamsLabel: 'تیم‌ها',
  teamsTitle: 'تیم‌های تشکیل شده',
  teamsSubtitle: '',
  rulesLabel: 'قوانین',
  rulesTitle: 'قوانین رسمی سرور',
  rulesSubtitle: ''
});

export const DEFAULT_STATUS = {
  status: 'online',
  headline: 'سیزن ۱ - در حال برگزاری',
  message: '',
  javaAddress: 'sv3.tgmc.ir:28416',
  bedrockAddress: 'sv3.tgmc.ir',
  bedrockPort: '19132',
  version: '1.21',
  showConnectBtn: true,
  connectBtnText: 'بزن بریم!',
  showVersion: true,
  showPanel: true,
  mcDownloadShow: true,
  mcDownloadBtnText: 'دانلود ماینکرافت',
  mcDownloadLink: 'https://www.minecraft.net/download',
  mcDownloadTitle: 'دانلود ماینکرافت',
  mcDownloadText: 'برای اتصال به سرور Netheraxia باید Minecraft: Java Edition روی سیستمت نصب باشه.\nاز دکمه زیر می‌تونی نسخه رسمی بازی رو دانلود کنی. اگه قبلاً بازی رو داری، نیازی به دانلود دوباره نیست.',
  bgSingle: 1,
  bgPreset: '',
  bgMediaUrl: '',
  bgMediaVideo: 0,
  bgDarkPreset: '',
  bgDarkMediaUrl: '',
  bgDarkVideo: 0,
  bgLightPreset: '',
  bgLightMediaUrl: '',
  bgLightVideo: 0,
  updatedAt: ''
};

export function toFa(n) {
  return String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]);
}

export function faDate(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString('fa-IR', { year: 'numeric', month: 'long', day: 'numeric' });
  } catch (e) {
    return '—';
  }
}

// Texts coming from the admin panel may contain emoji; the site shows clean
// text with SVG icons instead.
export function stripEmoji(s) {
  return String(s == null ? '' : s)
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\uFE0F\u200D]/gu, '')
    .trim();
}

export function nxAuth() {
  return typeof window !== 'undefined' ? window.NXAuth : undefined;
}

export function authEnabled() {
  const NX = nxAuth();
  return !!(NX && NX.isConfigured && NX.isConfigured());
}

// Every data file is fetched with cache busting (GitHub Pages caches assets).
export async function fetchJson(file) {
  const url = 'data/' + file + '?v=' + Date.now();
  // a stalled request must never hang the boot chain forever
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), 10000) : null;
  try {
    const r = await fetch(url, { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined });
    if (!r.ok) throw new Error(String(r.status));
    return await r.json();
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// signature of loaded data — must never throw whatever the shape is
export function dataSigOf(d) {
  try {
    return JSON.stringify([
      d && d.logo ? String(d.logo).length + ':' + String(d.logo).slice(-24) : '',
      d && d.status, d && d.teams, d && d.rules, d && d.texts
    ]);
  } catch (e) { return ''; }
}

export function getTeamTotalMembers(team) {
  if (!team) return 0;
  if (team.hasStates && team.states) {
    let total = 0;
    team.states.forEach((s) => { if (s.members) total += s.members.length; });
    return total;
  }
  return Array.isArray(team.members) ? team.members.length : 0;
}

// Team flag upload: shrink hard before encoding (a phone photo is megabytes).
export function downscaleFlag(file, maxSize) {
  return new Promise((resolve, reject) => {
    if (!file.type || file.type.indexOf('image/') !== 0) {
      reject(new Error('فقط فایل تصویری مجاز است.')); return;
    }
    if (file.size > 12 * 1024 * 1024) {
      reject(new Error('حجم فایل بیش از ۱۲ مگابایت است.')); return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('خواندن فایل ناموفق بود.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('این فایل یک تصویر معتبر نیست.'));
      img.onload = () => {
        let { width: w, height: h } = img;
        const scale = Math.min(1, maxSize / Math.max(w, h));
        w = Math.max(1, Math.round(w * scale));
        h = Math.max(1, Math.round(h * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        let out = canvas.toDataURL('image/png');
        if (out.length > 300000) out = canvas.toDataURL('image/jpeg', 0.82);
        resolve(out);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}
