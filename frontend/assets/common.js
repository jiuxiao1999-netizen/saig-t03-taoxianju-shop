// 陶仙居三合一前端公共模块（纯原生 ES Module，零外联）

export const THEME_KEY = 'txj_theme';

export const ICONS = {
  bowl: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 11h16a8 8 0 0 1-16 0Z"/><path d="M8 19h8"/><path d="M9 7c0-1.5 1-2.5 1-4"/><path d="M13 7c0-1.5 1-2.5 1-4"/><path d="M17 7c0-1.5 1-2.5 1-4"/><line x1="3" y1="7" x2="12" y2="11"/></svg>`,
  sun: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>`,
  moon: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`,
  speaker: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`,
  qr: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3zM17 17h4v4h-4zM14 20h1"/></svg>`,
  shield: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>`,
  bell: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>`,
  chef: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 13.87A4 4 0 0 1 7.41 6a5.11 5.11 0 0 1 1.05-1.54 5 5 0 0 1 7.08 0A5.11 5.11 0 0 1 16.59 6 4 4 0 0 1 18 13.87V21H6Z"/><line x1="6" y1="17" x2="18" y2="17"/></svg>`,
  receipt: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M8 7h8M8 11h8M8 15h5"/></svg>`,
  sparkle: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/></svg>`,
  user: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
  phone: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="2" width="14" height="20" rx="2" ry="2"/><line x1="12" y1="18" x2="12.01" y2="18"/></svg>`,
  close: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`,
};

export function getTheme() {
  const saved = localStorage.getItem(THEME_KEY);
  if (saved === 'dark' || saved === 'light') return saved;
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

export function applyTheme(theme) {
  const t = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.dataset.theme = t;
  localStorage.setItem(THEME_KEY, t);
  document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
    btn.innerHTML = t === 'dark'
      ? `${ICONS.sun}<span>浅色</span>`
      : `${ICONS.moon}<span>深色</span>`;
    btn.setAttribute('aria-label', t === 'dark' ? '切换至浅色主题' : '切换至深色主题');
  });
}

export function initTheme() {
  applyTheme(getTheme());
  document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      applyTheme(getTheme() === 'dark' ? 'light' : 'dark');
    });
  });
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatYuan(val) {
  const n = Number(val ?? 0);
  if (!Number.isFinite(n)) return '0.00';
  return Number.isInteger(n) ? `${n}` : n.toFixed(2);
}

export function formatYuanFixed(val) {
  const n = Number(val ?? 0);
  return Number.isFinite(n) ? n.toFixed(2) : '0.00';
}

export function centsToYuan(cents, yuanFallback) {
  if (yuanFallback !== undefined && yuanFallback !== null && yuanFallback !== '') {
    return Number(yuanFallback);
  }
  return Math.round(Number(cents ?? 0)) / 100;
}

export function formatTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatElapsed(iso) {
  if (!iso) return '0分00秒';
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return '—';
  const diff = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  const m = Math.floor(diff / 60);
  const s = diff % 60;
  if (m >= 60) {
    const h = Math.floor(m / 60);
    return `${h}小时${m % 60}分`;
  }
  return `${m}分${String(s).padStart(2, '0')}秒`;
}

export function parseTags(tags) {
  if (Array.isArray(tags)) return tags.filter(Boolean);
  if (typeof tags === 'string' && tags.trim()) {
    try {
      const parsed = JSON.parse(tags);
      if (Array.isArray(parsed)) return parsed.filter(Boolean);
    } catch (_) {
      // fall back to comma split
    }
    return tags.split(/[,，、]/).map((s) => s.trim()).filter(Boolean);
  }
  return [];
}

export function spicyLabel(level) {
  const n = Number(level);
  if (level === 'none' || n === 0) return '不辣';
  if (level === 'mild' || n === 1) return '微辣';
  if (level === 'medium' || n === 2) return '中辣';
  if (level === 'hot' || n >= 3) return '重辣';
  return typeof level === 'string' && level ? level : '不辣';
}

export function normalizeMenuItem(item) {
  const priceYuan = centsToYuan(item.price_cents, item.price_yuan);
  return {
    ...item,
    id: Number(item.id),
    price_yuan: priceYuan,
    price_cents: item.price_cents !== undefined ? Number(item.price_cents) : Math.round(priceYuan * 100),
    is_sold_out: Boolean(item.is_sold_out),
    tags: parseTags(item.tags),
  };
}

export function normalizeCoupon(c) {
  const minSpend = centsToYuan(c.min_spend_cents, c.min_spend_yuan);
  const discount = centsToYuan(c.discount_cents, c.discount_yuan);
  return {
    ...c,
    id: Number(c.id),
    min_spend_yuan: minSpend,
    discount_yuan: discount,
    status: c.status || 'unused',
  };
}

export function normalizeOrder(o) {
  const subtotal = centsToYuan(o.subtotal_cents, o.subtotal_yuan);
  const discount = centsToYuan(o.discount_cents, o.discount_yuan);
  const total = centsToYuan(o.total_cents, o.total_yuan);
  const items = Array.isArray(o.items) ? o.items.map((it) => ({
    ...it,
    price_yuan: centsToYuan(it.price_cents, it.price_yuan),
    qty: Number(it.qty ?? 1),
  })) : [];
  return {
    ...o,
    id: Number(o.id),
    subtotal_yuan: subtotal,
    discount_yuan: discount,
    total_yuan: total,
    items,
  };
}

export async function apiFetch(path, options = {}) {
  const opts = {
    method: options.method || 'GET',
    headers: {
      'Accept': 'application/json',
      ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
    },
    ...(options.body !== undefined ? { body: typeof options.body === 'string' ? options.body : JSON.stringify(options.body) } : {}),
  };
  try {
    const res = await fetch(path, opts);
    let data = null;
    try {
      data = await res.json();
    } catch (_) {
      data = null;
    }
    if (!res.ok || (data && data.ok === false)) {
      return {
        ok: false,
        status: res.status,
        data,
        error: (data && (data.error || data.message)) || `请求失败（HTTP ${res.status}）`,
      };
    }
    return { ok: true, status: res.status, data: data || { ok: true }, error: null };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      data: null,
      error: `无法连接本地服务：${err?.message || '网络异常'}`,
    };
  }
}

let toastContainer = null;
export function showToast(message, type = 'info', duration = 3200) {
  if (!toastContainer) {
    toastContainer = document.createElement('div');
    toastContainer.className = 'toast-stack';
    toastContainer.setAttribute('aria-live', 'polite');
    document.body.appendChild(toastContainer);
  }
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.textContent = message;
  toastContainer.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.2s ease';
    setTimeout(() => el.remove(), 220);
  }, duration);
}

/* ==========================================================================
   轻量级纯 JS 二维码矩阵生成器（QR Code Byte Mode, ECC-L, Version 1–6）
   零外部依赖，手机微信/相机可直接扫码打开当前站点 /m
   ========================================================================== */

const QR_CAPACITY_L = [0, 17, 32, 53, 78, 106, 134];
const QR_TOTAL_CW   = [0, 26, 44, 70, 100, 134, 172];
const QR_ECC_CW     = [0, 7, 10, 15, 20, 26, 18]; // v6 has 2 blocks of 18; keep v1-v5 single block for simplicity (up to 106 bytes)
const QR_ALIGN      = [[], [], [6, 18], [6, 22], [6, 26], [6, 30]];

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMul(a, b) {
  return a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsPoly(deg) {
  let p = [1];
  for (let i = 0; i < deg; i++) {
    const next = new Array(p.length + 1).fill(0);
    const factor = GF_EXP[i];
    for (let j = 0; j < p.length; j++) {
      next[j] ^= p[j];
      next[j + 1] ^= gfMul(p[j], factor);
    }
    p = next;
  }
  return p;
}

function rsRemainder(data, eccLen) {
  const gen = rsPoly(eccLen);
  const buf = data.concat(new Array(eccLen).fill(0));
  for (let i = 0; i < data.length; i++) {
    const coef = buf[i];
    if (coef !== 0) {
      for (let j = 1; j < gen.length; j++) {
        buf[i + j] ^= gfMul(gen[j], coef);
      }
    }
  }
  return buf.slice(data.length);
}

function encodeQrMatrix(text) {
  const bytes = Array.from(new TextEncoder().encode(text));
  let ver = 1;
  while (ver <= 5 && bytes.length > QR_CAPACITY_L[ver]) ver++;
  if (ver > 5) {
    bytes.length = QR_CAPACITY_L[5];
    ver = 5;
  }
  const size = ver * 4 + 17;
  const totalCw = QR_TOTAL_CW[ver];
  const eccLen = QR_ECC_CW[ver];
  const dataCwLen = totalCw - eccLen;

  // Build bit stream: 0100 (byte mode) + 8-bit length + bytes + terminator + pad
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };
  pushBits(0b0100, 4);
  pushBits(bytes.length, 8);
  for (const b of bytes) pushBits(b, 8);
  for (let i = 0; i < 4 && bits.length < dataCwLen * 8; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataCw = [];
  for (let i = 0; i < bits.length; i += 8) {
    let v = 0;
    for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j];
    dataCw.push(v);
  }
  const pads = [0xec, 0x11];
  let pi = 0;
  while (dataCw.length < dataCwLen) {
    dataCw.push(pads[pi++ % 2]);
  }
  const fullCw = dataCw.concat(rsRemainder(dataCw, eccLen));

  const grid = Array.from({ length: size }, () => new Int8Array(size).fill(-1));
  const reserved = Array.from({ length: size }, () => new Uint8Array(size));

  const setModule = (r, c, val, isFunc = true) => {
    if (r < 0 || c < 0 || r >= size || c >= size) return;
    grid[r][c] = val ? 1 : 0;
    if (isFunc) reserved[r][c] = 1;
  };

  // Finder patterns + separators
  const drawFinder = (r0, c0) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = r0 + dr, c = c0 + dc;
        if (r < 0 || c < 0 || r >= size || c >= size) continue;
        const on = (dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6) &&
          (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        setModule(r, c, on, true);
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Alignment pattern for v >= 2
  const align = QR_ALIGN[ver];
  if (align.length >= 2) {
    const ar = align[align.length - 1], ac = align[align.length - 1];
    for (let dr = -2; dr <= 2; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        const on = Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0);
        setModule(ar + dr, ac + dc, on, true);
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    setModule(6, i, i % 2 === 0, true);
    setModule(i, 6, i % 2 === 0, true);
  }

  // Dark module & reserve format info areas
  setModule(size - 8, 8, 1, true);
  for (let i = 0; i < 9; i++) {
    if (!reserved[8][i]) reserved[8][i] = 1;
    if (!reserved[i][8]) reserved[i][8] = 1;
  }
  for (let i = 0; i < 8; i++) {
    reserved[8][size - 1 - i] = 1;
    reserved[size - 1 - i][8] = 1;
  }

  // Place data bits with mask 0: (r + c) % 2 === 0
  let bitIdx = 0;
  const totalBits = fullCw.length * 8;
  let up = true;
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (let i = 0; i < size; i++) {
      const r = up ? size - 1 - i : i;
      for (let dc = 0; dc < 2; dc++) {
        const c = col - dc;
        if (reserved[r][c]) continue;
        let bit = 0;
        if (bitIdx < totalBits) {
          bit = (fullCw[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1;
          bitIdx++;
        }
        if ((r + c) % 2 === 0) bit ^= 1;
        grid[r][c] = bit;
      }
    }
    up = !up;
  }

  // Format info for ECC-L (01) + Mask 0 (000) => precomputed 15-bit BCH + XOR 101010000010010 = 0x77c4
  const fmt = 0x77c4;
  const fmtCoords1 = [
    [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
    [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
  ];
  const fmtCoords2 = [
    [size - 1, 8], [size - 2, 8], [size - 3, 8], [size - 4, 8], [size - 5, 8], [size - 6, 8], [size - 7, 8],
    [8, size - 8], [8, size - 7], [8, size - 6], [8, size - 5], [8, size - 4], [8, size - 3], [8, size - 2], [8, size - 1],
  ];
  for (let i = 0; i < 15; i++) {
    const bit = (fmt >> (14 - i)) & 1;
    grid[fmtCoords1[i][0]][fmtCoords1[i][1]] = bit;
    grid[fmtCoords2[i][0]][fmtCoords2[i][1]] = bit;
  }
  return grid;
}

export function renderQrSvg(text, sizePx = 200) {
  const matrix = encodeQrMatrix(text);
  const n = matrix.length;
  const quiet = 3;
  const dim = n + quiet * 2;
  let paths = '';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (matrix[r][c] === 1) {
        paths += `M${c + quiet},${r + quiet}h1v1h-1z`;
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${sizePx}" height="${sizePx}" viewBox="0 0 ${dim} ${dim}" role="img" aria-label="扫码点单二维码"><rect width="${dim}" height="${dim}" fill="#FFFFFF" rx="1.5"/><path d="${paths}" fill="#1E1B18"/></svg>`;
}
