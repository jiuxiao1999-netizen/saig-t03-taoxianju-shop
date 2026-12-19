import {
  initTheme,
  apiFetch,
  showToast,
  escapeHtml,
  formatYuan,
  formatYuanFixed,
  formatTime,
  spicyLabel,
  normalizeMenuItem,
  normalizeCoupon,
  normalizeOrder,
  ICONS,
} from './common.js';

const ELDER_KEY = 'txj_elder_mode';
const MEMBER_KEY = 'txj_member_id';

const state = {
  menu: [],
  categories: ['全部'],
  activeCategory: '全部',
  cart: new Map(), // menu_id -> qty
  dineType: 'dine_in',
  tableNo: 'A03',
  elderMode: false,
  activeTab: 'order',
  member: null,
  memberCoupons: [],
  selectedCouponId: null,
  assistantOpen: true,
  lastAssistantReply: null,
};

/* ---------- 语音朗读（适老模式核心） ---------- */

const voiceMenu = {"1": ["招牌鱼籽炸酱面", 18, 0, "鱼籽在齿间轻轻爆开，拌上热炒肉酱和葱花。"],
  "2": ["经典鲜肉炸酱面", 15, 0, "细切鲜肉慢炒收汁，酱香裹满手工面。"],
  "3": ["素椒炸酱面", 13, 2, "红油辣椒配芽菜碎，咸香带辣。"],
  "4": ["鲜肉小馄饨", 12, 0, "薄皮鲜肉馅，配紫菜虾皮清汤。"],
  "5": ["现煮蛋酒", 6, 0, "米酒冲入蛋花，趁热喝有淡淡米香。"],
  "6": ["桂花酸梅汤", 6, 0, "乌梅和山楂慢煮，撒一撮桂花。"],
  "7": ["秘味卤蛋", 3, 0, "茶色蛋白透着八角香，适合拌面。"],
  "8": ["爽口脆萝卜", 4, 0, "萝卜条酸甜爽脆，配酱面解腻。"],
  "9": ["双人分享面点餐", 36, 0, "鱼籽、鲜肉炸酱面各一碗，配一份脆萝卜。"],
  "10": ["加份手工面条", 4, 0, "随主面加量，不含酱料。"]};
const voiceUrl = key => '/assets/voice/' + key + '.mp3';
let activeVoice;
function stopVoice() {
  if (activeVoice) {
    const audio = activeVoice;
    activeVoice = null;
    audio.onended = audio.onerror = null;
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
  }
  try { window.speechSynthesis?.cancel(); } catch {}
}

function playAudioQueue(urls, fallback) {
  stopVoice();
  if (!urls.length || urls.includes(null) || typeof Audio === 'undefined') return speakText(fallback);
  const audio = activeVoice = new Audio();
  let index = 0;
  const failed = () => {
    if (activeVoice === audio) speakText(fallback);
  };
  function next() {
    if (activeVoice !== audio) return;
    if (index === urls.length) return stopVoice();
    audio.src = urls[index++];
    try { audio.play()?.catch(failed); } catch { failed(); }
  }
  audio.onerror = failed;
  audio.onended = next;
  next();
}

function numberClips(value) {
  const cents = Math.round(value * 100);
  if (!Number.isSafeInteger(cents) || cents < 0 || cents >= 1e10) return [null];
  const digits = String(Math.floor(cents / 100));
  const keys = [];
  let zero = false;
  for (let i = 0; i < digits.length; i++) {
    const pos = digits.length - i - 1;
    const digit = Number(digits[i]);
    if (digit || digits.length === 1) {
      if (zero) keys.push(0);
      zero = false;
      if (!(digit === 1 && i === 0 && pos % 4 === 1)) keys.push(digit);
      if (pos % 4) keys.push(10 ** (pos % 4));
    } else zero = true;
    if (pos === 4) {
      keys.push(10000);
      zero = false;
    }
  }
  const urls = keys.map(n => voiceUrl('num_' + n));
  if (cents % 100) {
    urls.push(voiceUrl('point'), voiceUrl('num_' + Math.floor(cents / 10) % 10));
    if (cents % 10) urls.push(voiceUrl('num_' + cents % 10));
  }
  return urls;
}

function nameClip(item) {
  return voiceMenu[item.id]?.[0] === item.name ? voiceUrl('name_' + item.id) : null;
}
function originalDish(item) {
  const preset = voiceMenu[item.id];
  return nameClip(item) && preset[1] === item.price_yuan && preset[2] === Number(item.spicy_level)
    && preset[3] === item.description;
}
function priceClips(item) {
  return [nameClip(item), ...numberClips(item.price_yuan), voiceUrl('yuan')];
}

function speakText(text) {
  stopVoice();
  try {
    if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
      showToast(`语音朗读暂不可用：${text}`, 'info', 3600);
      return;
    }

    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'zh-CN';
    utter.rate = 0.88;
    const local = window.speechSynthesis.getVoices().filter(v => v.localService && /^zh[-_]CN/i.test(v.lang));
    utter.voice = local.find(v => /natural|neural|premium|enhanced|晓晓/i.test(v.name)) || local[0] || null;
    utter.onerror = () => {
      showToast('当前设备语音通道未就绪，已为您展示大字内容', 'info');
    };
    window.speechSynthesis.speak(utter);
  } catch (_) {
    showToast('当前浏览器不支持语音播报', 'info');
  }
}

/* ---------- 适老 / 大字模式 ---------- */

function applyElderMode(enabled) {
  state.elderMode = Boolean(enabled);
  document.body.classList.toggle('elder-mode', state.elderMode);
  localStorage.setItem(ELDER_KEY, state.elderMode ? '1' : '0');
  const btn = document.getElementById('elderToggleBtn');
  const label = document.getElementById('elderToggleLabel');
  const badge = document.getElementById('elderToggleState');
  if (btn) btn.setAttribute('aria-pressed', state.elderMode ? 'true' : 'false');
  if (label) {
    label.textContent = state.elderMode
      ? 'Aa 正在使用大字适老模式（点击恢复标准）'
      : 'Aa 开启大字模式 / 适老模式';
  }
  if (badge) {
    badge.textContent = state.elderMode ? '已开启' : '标准字号';
  }
  renderDishList();
  renderCartBar();
}

/* ---------- 菜单实时同步 ---------- */

async function loadMenu(silent = false) {
  const res = await apiFetch('/api/menu');
  if (!res.ok) {
    if (!silent) showToast(res.error, 'danger');
    return;
  }
  const raw = res.data.items || res.data.menu || [];
  state.menu = raw.map(normalizeMenuItem);

  const catSet = new Set(['全部']);
  for (const item of state.menu) {
    if (item.category) catSet.add(item.category);
  }
  state.categories = Array.from(catSet);
  if (!catSet.has(state.activeCategory)) state.activeCategory = '全部';

  const syncEl = document.getElementById('menuSyncHint');
  if (syncEl) syncEl.textContent = `实时同步 ${formatTime(new Date().toISOString())}`;

  renderCategories();
  renderDishList();
  renderCartBar();
  if (state.lastAssistantReply) renderAssistantResult();
}

function getMenuById(id) {
  return state.menu.find((m) => m.id === Number(id));
}

function renderCategories() {
  const wrap = document.getElementById('categoryTabs');
  if (!wrap) return;
  wrap.innerHTML = state.categories
    .map(
      (cat) => `
      <button type="button" class="chip ${cat === state.activeCategory ? 'active' : ''}" data-cat="${escapeHtml(cat)}">
        ${escapeHtml(cat)}
      </button>`
    )
    .join('');
}

function renderDishList() {
  const wrap = document.getElementById('dishList');
  if (!wrap) return;
  const list = state.activeCategory === '全部'
    ? state.menu
    : state.menu.filter((item) => item.category === state.activeCategory);

  if (list.length === 0) {
    wrap.innerHTML = `<div class="card card-padded text-muted">该分类暂无菜品</div>`;
    return;
  }

  wrap.innerHTML = list
    .map((item) => {
      const qty = state.cart.get(item.id) || 0;
      const soldOut = item.is_sold_out;
      const spicy = spicyLabel(item.spicy_level);
      const tagsHtml = item.tags.slice(0, 3).map((t) => `<span class="badge">${escapeHtml(t)}</span>`).join('');
      return `
        <article class="dish-card ${soldOut ? 'sold-out' : ''}" data-dish-id="${item.id}">
          <div class="dish-top">
            <div>
              <h3 class="dish-name">${escapeHtml(item.name)}</h3>
              <div class="row-wrap mt-1" style="gap:6px;">
                <span class="badge ${spicy === '不辣' ? 'badge-ok' : 'badge-warn'}">${escapeHtml(spicy)}</span>
                <span class="badge elder-hide">${escapeHtml(item.category || '招牌')}</span>
                ${soldOut ? '<span class="badge badge-danger">今日已售罄</span>' : ''}
                <span class="elder-hide row-wrap" style="gap:5px;">${tagsHtml}</span>
              </div>
            </div>
            <button type="button" class="btn btn-sm" data-read-dish="${item.id}" title="语音读菜名价格" aria-label="朗读${escapeHtml(item.name)}">
              ${ICONS.speaker}<span class="elder-only">读菜名</span>
            </button>
          </div>
          ${item.description ? `<p class="dish-desc">${escapeHtml(item.description)}</p>` : ''}
          <div class="dish-bottom">
            <span class="dish-price num">¥${formatYuan(item.price_yuan)}</span>
            ${
              soldOut
                ? `<button type="button" class="btn btn-sm" disabled>今日已售罄</button>`
                : `<div class="qty-stepper">
                    ${
                      qty > 0
                        ? `<button type="button" class="qty-btn" data-qty-delta="-1" data-id="${item.id}" aria-label="减少一份">−</button>
                           <span class="qty-val num">${qty}</span>`
                        : ''
                    }
                    <button type="button" class="qty-btn qty-add" data-qty-delta="1" data-id="${item.id}" aria-label="加入一份">+</button>
                  </div>`
            }
          </div>
        </article>
      `;
    })
    .join('');
}

function updateCart(menuId, delta) {
  const id = Number(menuId);
  const item = getMenuById(id);
  if (!item) return;
  if (delta > 0 && item.is_sold_out) {
    showToast(`「${item.name}」今日已售罄，请选择其他菜品`, 'warn');
    return;
  }
  const cur = state.cart.get(id) || 0;
  const next = Math.max(0, cur + delta);
  if (next === 0) state.cart.delete(id);
  else state.cart.set(id, next);
  renderDishList();
  renderCartBar();
}

function getCartStats() {
  let count = 0;
  let subtotal = 0;
  const lines = [];
  const soldOutConflicts = [];

  for (const [id, qty] of state.cart.entries()) {
    const item = getMenuById(id);
    if (!item || qty <= 0) continue;
    count += qty;
    const lineTotal = item.price_yuan * qty;
    subtotal += lineTotal;
    lines.push({ item, qty, lineTotal });
    if (item.is_sold_out) soldOutConflicts.push(item.name);
  }
  return { count, subtotal, lines, soldOutConflicts };
}

function renderCartBar() {
  const { count, subtotal, soldOutConflicts } = getCartStats();
  const bar = document.getElementById('cartBar');
  const summary = document.getElementById('cartSummaryText');
  const hint = document.getElementById('cartSubHint');
  const btn = document.getElementById('openCheckoutBtn');

  if (bar) bar.style.display = state.activeTab === 'order' ? 'flex' : 'none';
  if (summary) summary.textContent = `已选 ${count} 样 · 合计 ¥${formatYuan(subtotal)}`;
  if (hint) {
    if (soldOutConflicts.length > 0) {
      hint.textContent = `注意：${soldOutConflicts.join('、')} 已售罄，请先移除`;
    } else if (state.member && state.member.status === 'active') {
      const usable = getUsableCoupons(subtotal);
      hint.textContent = usable.length > 0
        ? `会员可用 ${usable.length} 张优惠券，下单自动抵扣`
        : `${state.dineType === 'dine_in' ? `堂食 ${state.tableNo}` : '打包带走'} · 下单立积 ${Math.floor(subtotal)} 分`;
    } else {
      hint.textContent = `${state.dineType === 'dine_in' ? `堂食 ${state.tableNo}` : '打包带走'} · 下单直送后厨`;
    }
  }
  if (btn) btn.disabled = count === 0;
}

/* ---------- 智能点单助手 ---------- */

async function askAssistant(message) {
  const q = message.trim();
  if (!q) return;
  const resultEl = document.getElementById('assistantResult');
  const sendBtn = document.getElementById('assistantSendBtn');
  if (sendBtn) sendBtn.disabled = true;
  if (resultEl) {
    resultEl.style.display = 'flex';
    resultEl.innerHTML = `<span class="text-muted">正在为您搭配当季现做菜品...</span>`;
  }

  const res = await apiFetch('/api/assistant/recommend', {
    method: 'POST',
    body: {
      message: q,
      dine_type: state.dineType,
    },
  });
  if (sendBtn) sendBtn.disabled = false;
  if (!res.ok) {
    if (resultEl) resultEl.innerHTML = `<div class="alert alert-danger">${escapeHtml(res.error)}</div>`;
    return;
  }

  state.lastAssistantReply = res.data;
  renderAssistantResult();
}

function renderAssistantResult() {
  const resultEl = document.getElementById('assistantResult');
  if (!resultEl || !state.lastAssistantReply) return;
  const { reply, recommended_items = [], total_yuan } = state.lastAssistantReply;
  resultEl.style.display = 'flex';

  const itemsHtml = recommended_items.map((raw) => {
    const live = getMenuById(raw.id) || normalizeMenuItem(raw);
    const soldOut = Boolean(live.is_sold_out);
    return `
      <div class="row-between" style="padding:8px 10px;background:var(--surface);border:1px solid var(--border);border-radius:8px;">
        <div style="min-width:0;">
          <div class="fw-700">${escapeHtml(live.name)}</div>
          <div class="help-text num">¥${formatYuan(live.price_yuan)} · ${escapeHtml(spicyLabel(live.spicy_level))}</div>
        </div>
        ${
          soldOut
            ? `<button type="button" class="btn btn-sm" disabled>今日已售罄</button>`
            : `<button type="button" class="btn btn-sm btn-primary" data-rec-add="${live.id}">+ 加入购物车</button>`
        }
      </div>
    `;
  }).join('');

  const availableIds = recommended_items
    .map((r) => getMenuById(r.id) || normalizeMenuItem(r))
    .filter((m) => !m.is_sold_out)
    .map((m) => m.id);

  resultEl.innerHTML = `
    <div style="white-space:pre-wrap;font-weight:600;">${escapeHtml(reply || '为您推荐以下热销搭配：')}</div>
    ${itemsHtml ? `<div class="col" style="gap:6px;">${itemsHtml}</div>` : ''}
    ${
      availableIds.length > 1
        ? `<div class="row-between mt-1">
            <span class="help-text num">搭配参考合计：¥${formatYuan(total_yuan)}</span>
            <button type="button" class="btn btn-sm btn-soft" data-rec-add-all="${availableIds.join(',')}">一键全部加入</button>
          </div>`
        : ''
    }
  `;
}

/* ---------- 结算弹窗与下单 ---------- */

function getUsableCoupons(subtotal) {
  if (!state.member || state.member.status !== 'active') return [];
  return state.memberCoupons.filter(
    (c) => c.status === 'unused' && subtotal >= c.min_spend_yuan
  );
}

async function openCheckout() {
  await loadMenu(true);
  const { count } = getCartStats();
  if (count === 0) {
    showToast('请先选择菜品', 'warn');
    return;
  }
  // 默认勾选一张最划算的可用券
  const { subtotal } = getCartStats();
  const usable = getUsableCoupons(subtotal);
  if (state.selectedCouponId && !usable.some((c) => c.id === state.selectedCouponId)) {
    state.selectedCouponId = null;
  }
  if (!state.selectedCouponId && usable.length > 0) {
    usable.sort((a, b) => b.discount_yuan - a.discount_yuan);
    state.selectedCouponId = usable[0].id;
  }
  renderCheckoutModal();
  document.getElementById('checkoutModal')?.classList.add('open');
}

function renderCheckoutModal() {
  const { lines, subtotal, soldOutConflicts } = getCartStats();
  const alertEl = document.getElementById('checkoutAlert');
  const itemsEl = document.getElementById('checkoutItems');
  const couponBox = document.getElementById('checkoutCouponBox');
  const confirmBtn = document.getElementById('confirmOrderBtn');

  if (alertEl) {
    if (soldOutConflicts.length > 0) {
      alertEl.style.display = 'flex';
      alertEl.textContent = `以下菜品刚刚售罄：${soldOutConflicts.join('、')}，请先移除后再下单。`;
    } else {
      alertEl.style.display = 'none';
    }
  }

  if (itemsEl) {
    itemsEl.innerHTML = lines
      .map(
        ({ item, qty, lineTotal }) => `
        <div class="row-between" style="padding:6px 0;border-bottom:1px dashed var(--border);">
          <div>
            <span class="fw-700">${escapeHtml(item.name)}</span>
            ${item.is_sold_out ? '<span class="badge badge-danger">已售罄</span>' : ''}
            <span class="text-muted num"> × ${qty}</span>
          </div>
          <div class="row" style="gap:8px;">
            <span class="fw-700 num">¥${formatYuanFixed(lineTotal)}</span>
            ${item.is_sold_out ? `<button type="button" class="btn btn-sm btn-danger-outline" data-remove-soldout="${item.id}">移除</button>` : ''}
          </div>
        </div>`
      )
      .join('');
  }

  let discount = 0;
  if (couponBox) {
    if (!state.member || state.member.status !== 'active') {
      couponBox.innerHTML = `
        <div class="alert alert-info">
          <span>加入会员立得 20 积分 + 5 元立减券，下单即可抵扣。</span>
        </div>`;
    } else {
      const unused = state.memberCoupons.filter((c) => c.status === 'unused');
      if (unused.length === 0) {
        couponBox.innerHTML = `<span class="help-text">当前暂无可用优惠券</span>`;
      } else {
        const opts = unused.map((c) => {
          const eligible = subtotal >= c.min_spend_yuan;
          const checked = eligible && state.selectedCouponId === c.id;
          if (checked) discount = Math.min(subtotal, c.discount_yuan);
          return `
            <label class="card" style="padding:10px 12px;display:flex;align-items:center;justify-content:space-between;gap:8px;cursor:${eligible ? 'pointer' : 'not-allowed'};opacity:${eligible ? 1 : 0.55};">
              <div class="row" style="gap:8px;">
                <input type="radio" name="couponPick" value="${c.id}" ${checked ? 'checked' : ''} ${eligible ? '' : 'disabled'}>
                <div>
                  <div class="fw-700">${escapeHtml(c.name || '门店满减券')}</div>
                  <div class="help-text num">满 ¥${formatYuan(c.min_spend_yuan)} 减 ¥${formatYuan(c.discount_yuan)}${eligible ? '' : '（未达门槛）'}</div>
                </div>
              </div>
              <strong class="text-brand num">-¥${formatYuan(c.discount_yuan)}</strong>
            </label>`;
        }).join('');
        couponBox.innerHTML = `
          <div class="fw-700" style="font-size:0.9rem;">会员优惠券（${escapeHtml(state.member.nickname)}）</div>
          ${opts}
          <label style="font-size:0.85rem;display:flex;align-items:center;gap:6px;cursor:pointer;">
            <input type="radio" name="couponPick" value="" ${!state.selectedCouponId ? 'checked' : ''}>
            <span>本次暂不使用优惠券</span>
          </label>`;
      }
    }
  }

  const total = Math.max(0, subtotal - discount);
  const subEl = document.getElementById('coSubtotal');
  const discRow = document.getElementById('coDiscountRow');
  const discEl = document.getElementById('coDiscount');
  const totEl = document.getElementById('coTotal');
  if (subEl) subEl.textContent = `¥${formatYuanFixed(subtotal)}`;
  if (discRow) discRow.style.display = discount > 0 ? 'flex' : 'none';
  if (discEl) discEl.textContent = `-¥${formatYuanFixed(discount)}`;
  if (totEl) totEl.textContent = `¥${formatYuanFixed(total)}`;
  if (confirmBtn) confirmBtn.disabled = soldOutConflicts.length > 0 || lines.length === 0;
}

async function submitOrder() {
  const { lines, soldOutConflicts } = getCartStats();
  if (lines.length === 0 || soldOutConflicts.length > 0) return;

  const confirmBtn = document.getElementById('confirmOrderBtn');
  if (confirmBtn) {
    confirmBtn.disabled = true;
    confirmBtn.textContent = '正在提交至后厨...';
  }

  const payload = {
    table_no: state.dineType === 'dine_in' ? state.tableNo : '打包',
    dine_type: state.dineType,
    items: lines.map(({ item, qty }) => ({ menu_id: item.id, qty })),
    note: document.getElementById('orderNoteInput')?.value?.trim() || '',
  };
  if (state.member && state.member.status === 'active') {
    payload.member_id = state.member.id;
    if (state.selectedCouponId) {
      payload.coupon_id = Number(state.selectedCouponId);
    }
  }

  const res = await apiFetch('/api/orders', { method: 'POST', body: payload });
  if (confirmBtn) {
    confirmBtn.disabled = false;
    confirmBtn.textContent = '确认下单 · 直送后厨';
  }

  if (!res.ok) {
    if (res.status === 409) {
      await loadMenu(true);
      renderCheckoutModal();
    }
    const alertEl = document.getElementById('checkoutAlert');
    if (alertEl) {
      alertEl.style.display = 'flex';
      alertEl.textContent = res.error;
    }
    showToast(res.error, 'danger');
    return;
  }

  const order = normalizeOrder(res.data.order || res.data);
  const pointsEarned = state.member && state.member.status === 'active'
    ? Math.floor(order.total_yuan)
    : 0;

  state.cart.clear();
  state.selectedCouponId = null;
  const noteInput = document.getElementById('orderNoteInput');
  if (noteInput) noteInput.value = '';
  document.getElementById('checkoutModal')?.classList.remove('open');

  renderDishList();
  renderCartBar();
  if (state.member) await loadMember(state.member.id);

  showOrderReceipt(order, pointsEarned);
  if (state.elderMode) {
    const ticket = order.order_no.split('-').pop();
    playAudioQueue([voiceUrl('success'), ...Array.from(ticket, n => voiceUrl('num_' + n)),
      voiceUrl('paid'), ...numberClips(order.total_yuan), voiceUrl('sent')], `下单成功，取餐号${order.order_no}，实付${formatYuan(order.total_yuan)}元，订单已直送后厨。`);
  }
}

function showOrderReceipt(order, pointsEarned) {
  const body = document.getElementById('receiptBody');
  if (!body) return;
  const dineText = order.dine_type === 'takeout' ? '打包带走' : `堂食 · ${order.table_no || state.tableNo}`;
  body.innerHTML = `
    <div class="alert alert-ok">
      <strong>订单已直送后厨大屏，师傅正在为您现煮备餐！</strong>
    </div>
    <div class="card card-padded" style="text-align:center;background:var(--bg-subtle);">
      <div class="help-text">取餐号 / 订单号</div>
      <div class="num fw-800 text-brand" style="font-size:1.8rem;margin:4px 0;">${escapeHtml(order.order_no || `#${order.id}`)}</div>
      <span class="badge badge-brand">${escapeHtml(dineText)}</span>
    </div>
    <div class="col" style="gap:6px;">
      ${order.items
        .map(
          (it) => `<div class="row-between"><span>${escapeHtml(it.name)} × ${it.qty}</span><span class="num">¥${formatYuanFixed(it.price_yuan * it.qty)}</span></div>`
        )
        .join('')}
      ${order.discount_yuan > 0 ? `<div class="row-between text-ok"><span>优惠券抵扣</span><span class="num">-¥${formatYuanFixed(order.discount_yuan)}</span></div>` : ''}
      <div class="divider" style="margin:6px 0;"></div>
      <div class="row-between fw-800" style="font-size:1.1rem;"><span>实付金额</span><span class="num text-brand">¥${formatYuanFixed(order.total_yuan)}</span></div>
      ${pointsEarned > 0 ? `<div class="alert alert-info mt-1">会员积分变动：本次已累计 <strong>+${pointsEarned} 积分</strong></div>` : ''}
    </div>
  `;
  document.getElementById('receiptModal')?.classList.add('open');
}

/* ---------- 会员中心 (#21 一步入会/退订/积分券) ---------- */

async function loadMember(id) {
  if (!id) {
    state.member = null;
    state.memberCoupons = [];
    renderMemberPanel();
    renderCartBar();
    return;
  }
  const res = await apiFetch(`/api/members/${id}`);
  if (!res.ok) {
    localStorage.removeItem(MEMBER_KEY);
    state.member = null;
    state.memberCoupons = [];
    renderMemberPanel();
    renderCartBar();
    return;
  }
  state.member = res.data.member || res.data;
  state.memberCoupons = (res.data.coupons || state.member.coupons || []).map(normalizeCoupon);
  localStorage.setItem(MEMBER_KEY, String(state.member.id));
  renderMemberPanel();
  renderCartBar();
}

function renderMemberPanel() {
  const wrap = document.getElementById('memberContent');
  const navLabel = document.getElementById('navMemberLabel');
  if (!wrap) return;

  if (navLabel) {
    navLabel.textContent = state.member ? `会员(${state.member.points ?? 0}分)` : '我的会员';
  }

  if (!state.member) {
    wrap.innerHTML = `
      <div class="card card-padded col" style="gap:14px;">
        <div>
          <span class="badge badge-brand">江岸老街坊会员计划</span>
          <h2 style="margin:8px 0 4px;font-size:1.25rem;">一步免费入会</h2>
          <p class="text-secondary" style="margin:0;font-size:0.9rem;">
            无需填写真实手机号，仅留后4位识别；入会立得 <strong>20 积分</strong> 与 <strong>5 元满减券</strong>，随时一步退订。
          </p>
        </div>

        <form id="joinMemberForm" class="col" style="gap:12px;">
          <div class="field">
            <label for="mNickname">您的称呼（昵称）</label>
            <input type="text" id="mNickname" class="input" required placeholder="例如：张阿姨、李先生" maxlength="20">
          </div>
          <div class="field">
            <label for="mPhoneTail">手机尾号（仅后4位，脱敏保护隐私）</label>
            <input type="text" id="mPhoneTail" class="input num" required pattern="\\d{4}" maxlength="4" inputmode="numeric" placeholder="例如：8826">
          </div>
          <div class="field">
            <label for="mBirthday">生日月日（选填，用于生日礼遇）</label>
            <input type="text" id="mBirthday" class="input" placeholder="例如：08-15" maxlength="10">
          </div>

          <label class="card" style="padding:12px;display:flex;align-items:flex-start;gap:10px;background:var(--bg-subtle);cursor:pointer;border:1.5px solid var(--border-strong);">
            <input type="checkbox" id="mConsent" style="width:20px;height:20px;margin-top:2px;flex-shrink:0;">
            <span style="font-size:0.9rem;line-height:1.45;">
              <strong>我自愿同意接收门店优惠与到店提醒</strong><br>
              <span class="help-text">默认不强迫勾选；若不勾选仍可免费入会、积分与领券，系统绝不向您发送任何提醒。</span>
            </span>
          </label>

          <button type="submit" class="btn btn-primary btn-lg w-full" id="joinSubmitBtn">
            一步免费入会（立得20积分+5元券）
          </button>
        </form>
      </div>
    `;
    return;
  }

  const m = state.member;
  const isUnsub = m.status === 'unsubscribed';
  const consented = Boolean(m.marketing_consent) && !isUnsub;

  const couponsHtml = state.memberCoupons.length === 0
    ? `<div class="text-muted" style="font-size:0.9rem;">暂无优惠券</div>`
    : state.memberCoupons.map((c) => {
        const used = c.status !== 'unused';
        return `
          <div class="card" style="padding:12px 14px;display:flex;align-items:center;justify-content:space-between;gap:10px;opacity:${used ? 0.6 : 1};">
            <div>
              <div class="fw-800">${escapeHtml(c.name || '门店满减券')}</div>
              <div class="help-text num">满 ¥${formatYuan(c.min_spend_yuan)} 减 ¥${formatYuan(c.discount_yuan)}</div>
            </div>
            ${
              used
                ? `<span class="badge">已核销</span>`
                : `<div class="row" style="gap:6px;">
                    <button type="button" class="btn btn-sm btn-primary" data-use-coupon="${c.id}">点单抵扣</button>
                    <button type="button" class="btn btn-sm" data-redeem-coupon="${c.id}">柜台核销</button>
                  </div>`
            }
          </div>`;
      }).join('');

  wrap.innerHTML = `
    ${
      isUnsub
        ? `<div class="alert alert-danger">
            <strong>已退订 · 系统已禁止向您发送任何提醒</strong>
          </div>`
        : ''
    }

    <div class="card card-padded col" style="gap:12px;">
      <div class="row-between">
        <div>
          <div class="row" style="gap:8px;">
            <h2 style="margin:0;font-size:1.25rem;">${escapeHtml(m.nickname)}</h2>
            ${
              isUnsub
                ? '<span class="badge badge-danger">已退订</span>'
                : consented
                  ? '<span class="badge badge-ok">活跃 · 已授权提醒</span>'
                  : '<span class="badge badge-warn">活跃 · 未授权提醒</span>'
            }
          </div>
          <div class="help-text num mt-1">会员号 #${m.id} · 手机尾号 ****${escapeHtml(m.phone_tail || '0000')}${m.birthday_mmdd ? ` · 生日 ${escapeHtml(m.birthday_mmdd)}` : ''}</div>
        </div>
        <div style="text-align:right;">
          <div class="help-text">当前积分</div>
          <div class="num fw-800 text-brand" style="font-size:1.65rem;">${m.points ?? 0}</div>
        </div>
      </div>

      <div class="divider" style="margin:4px 0;"></div>

      <!-- 到店提醒授权开关 -->
      <div class="row-between">
        <div>
          <div class="fw-700">到店提醒与优惠通知授权</div>
          <div class="help-text">${isUnsub ? '您已退订会员，系统已永久禁止发送提醒' : consented ? '当前开启：允许门店发送优惠与到店提醒' : '当前关闭：门店无法向您发送任何提醒'}</div>
        </div>
        <button type="button" class="btn btn-sm ${consented ? 'btn-ok' : ''}" id="toggleConsentBtn" ${isUnsub ? 'disabled' : ''}>
          ${consented ? '已开启（点此关闭）' : '已关闭（点此开启）'}
        </button>
      </div>
    </div>

    <div class="card card-padded col" style="gap:10px;">
      <div class="row-between">
        <h3 style="margin:0;font-size:1.05rem;">我的优惠券</h3>
        <span class="badge badge-brand num">${state.memberCoupons.filter((c) => c.status === 'unused').length} 张可用</span>
      </div>
      ${couponsHtml}
    </div>

    <div class="card card-padded col" style="gap:10px;">
      <div class="fw-700">会员隐私与退订控制</div>
      <div class="row-wrap" style="gap:8px;">
        ${
          !isUnsub
            ? `<button type="button" class="btn btn-danger-outline" id="unsubscribeBtn" style="flex:1;">一步退订会员</button>`
            : ''
        }
        <button type="button" class="btn" id="switchMemberBtn" style="flex:1;">注册/切换新会员</button>
      </div>
    </div>
  `;
}

async function handleJoinMember(e) {
  e.preventDefault();
  const nickname = document.getElementById('mNickname')?.value?.trim();
  const phone_tail = document.getElementById('mPhoneTail')?.value?.trim();
  const birthday_mmdd = document.getElementById('mBirthday')?.value?.trim() || '';
  const marketing_consent = Boolean(document.getElementById('mConsent')?.checked);

  if (!nickname || !/^\d{4}$/.test(phone_tail || '')) {
    showToast('请输入称呼与4位数字手机尾号', 'warn');
    return;
  }

  const btn = document.getElementById('joinSubmitBtn');
  if (btn) btn.disabled = true;

  const res = await apiFetch('/api/members/join', {
    method: 'POST',
    body: {
      nickname,
      phone_tail,
      birthday_mmdd,
      marketing_consent,
      channel: marketing_consent ? 'wechat' : 'none',
    },
  });
  if (btn) btn.disabled = false;

  if (!res.ok) {
    showToast(res.error, 'danger');
    return;
  }

  state.member = res.data.member;
  state.memberCoupons = (res.data.coupons || []).map(normalizeCoupon);
  localStorage.setItem(MEMBER_KEY, String(state.member.id));
  showToast('入会成功！已发放 20 积分与 5 元满减券', 'ok');
  renderMemberPanel();
  renderCartBar();
}

async function handleToggleConsent() {
  if (!state.member || state.member.status === 'unsubscribed') return;
  const next = !Boolean(state.member.marketing_consent);
  const res = await apiFetch(`/api/members/${state.member.id}/consent`, {
    method: 'POST',
    body: {
      marketing_consent: next,
      channel: next ? 'wechat' : 'none',
    },
  });
  if (!res.ok) {
    showToast(res.error, 'danger');
    return;
  }
  showToast(next ? '已开启到店提醒授权' : '已关闭到店提醒，系统将拦截对您的推送', 'ok');
  await loadMember(state.member.id);
}

async function handleUnsubscribe() {
  if (!state.member) return;
  if (!window.confirm('确认一步退订会员吗？退订后系统将立即禁止向您发送任何提醒。')) return;
  const res = await apiFetch(`/api/members/${state.member.id}/unsubscribe`, {
    method: 'POST',
  });
  if (!res.ok) {
    showToast(res.error, 'danger');
    return;
  }
  showToast('已退订 · 系统已禁止向您发送任何提醒', 'ok', 4200);
  await loadMember(state.member.id);
}

async function handleRedeemCoupon(couponId) {
  if (!state.member) return;
  const res = await apiFetch(`/api/members/${state.member.id}/coupons/${couponId}/redeem`, {
    method: 'POST',
  });
  if (!res.ok) {
    showToast(res.error, 'danger');
    return;
  }
  showToast('优惠券已现场核销成功', 'ok');
  await loadMember(state.member.id);
}

/* ---------- Tab 切换与事件绑定 ---------- */

function switchTab(tab) {
  state.activeTab = tab;
  document.getElementById('panelOrder').style.display = tab === 'order' ? 'block' : 'none';
  document.getElementById('panelMember').style.display = tab === 'member' ? 'block' : 'none';
  document.getElementById('navOrder').classList.toggle('active', tab === 'order');
  document.getElementById('navMember').classList.toggle('active', tab === 'member');
  renderCartBar();
  if (tab === 'member' && state.member) {
    loadMember(state.member.id);
  }
}

function bindEvents() {
  // 适老模式切换
  document.getElementById('elderToggleBtn')?.addEventListener('click', () => {
    applyElderMode(!state.elderMode);
    if (state.elderMode) {
      playAudioQueue([voiceUrl('elder_on')], '已为您开启大字适老模式，点击菜品旁的喇叭可朗读菜名和价格。');
    } else {
      stopVoice();
    }
  });

  // 语音快捷条
  document.getElementById('btnReadPopular')?.addEventListener('click', () => {
    const avail = state.menu.filter((m) => !m.is_sold_out).slice(0, 4);
    if (avail.length === 0) {
      playAudioQueue([voiceUrl('none')], '当前暂无在售菜品');
      return;
    }
    const text = '陶仙居推荐菜品：' + avail.map((m) => `${m.name}，${formatYuan(m.price_yuan)}元`).join('；');
    const recommended = [1, 2, 4, 5].map(getMenuById);
    const unchanged = recommended.every(item => item && !item.is_sold_out && originalDish(item));
    playAudioQueue(unchanged ? [voiceUrl('popular')] : avail.flatMap(priceClips), text);
  });

  document.getElementById('btnReadCart')?.addEventListener('click', () => {
    const { count, subtotal, lines } = getCartStats();
    if (count === 0) {
      playAudioQueue([voiceUrl('cart_empty')], '您还没有选择菜品，请点击菜品右下角加号点餐。');
      return;
    }
    const detail = lines.map((l) => `${l.item.name}${l.qty}份`).join('，');
    const clips = [voiceUrl('cart_prefix')];
    lines.forEach(({item, qty}, i) => {
      if (i) clips.push(voiceUrl('and'));
      clips.push(nameClip(item), ...numberClips(qty), voiceUrl('fen'));
      if (item.is_sold_out) clips.push(voiceUrl('sold'));
    });
    clips.push(voiceUrl('cart_total_prefix'), ...numberClips(subtotal), voiceUrl('cart_suffix'));
    playAudioQueue(clips, `您已选${count}样菜品：${detail}，合计${formatYuan(subtotal)}元，点击右下角一键下单即可送到后厨。`);
  });

  document.getElementById('btnStopVoice')?.addEventListener('click', stopVoice);

  // 堂食 / 打包切换
  document.getElementById('dineControls')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-dine]');
    if (!btn) return;
    state.dineType = btn.dataset.dine;
    document.getElementById('btnDineIn').classList.toggle('btn-primary', state.dineType === 'dine_in');
    document.getElementById('btnTakeout').classList.toggle('btn-primary', state.dineType === 'takeout');
    document.getElementById('tableSelectWrap').style.display = state.dineType === 'dine_in' ? 'flex' : 'none';
    renderCartBar();
  });

  document.getElementById('tableNoSelect')?.addEventListener('change', (e) => {
    state.tableNo = e.target.value;
    renderCartBar();
  });

  // 智能点单助手
  document.getElementById('toggleAssistantBtn')?.addEventListener('click', (e) => {
    state.assistantOpen = !state.assistantOpen;
    document.getElementById('assistantBody').style.display = state.assistantOpen ? 'flex' : 'none';
    e.currentTarget.textContent = state.assistantOpen ? '收起' : '展开';
  });

  document.querySelectorAll('.quick-ask').forEach((btn) => {
    btn.addEventListener('click', () => {
      const q = btn.dataset.q;
      const input = document.getElementById('assistantInput');
      if (input) input.value = q;
      askAssistant(q);
    });
  });

  document.getElementById('assistantForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const input = document.getElementById('assistantInput');
    if (input) askAssistant(input.value);
  });

  document.getElementById('assistantResult')?.addEventListener('click', (e) => {
    const addOne = e.target.closest('[data-rec-add]');
    if (addOne) {
      updateCart(addOne.dataset.recAdd, 1);
      showToast('已加入购物车', 'ok', 1800);
      return;
    }
    const addAll = e.target.closest('[data-rec-add-all]');
    if (addAll) {
      addAll.dataset.recAddAll.split(',').forEach((id) => updateCart(id, 1));
      showToast('推荐搭配已全部加入购物车', 'ok', 2000);
    }
  });

  // 分类点击
  document.getElementById('categoryTabs')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-cat]');
    if (!btn) return;
    state.activeCategory = btn.dataset.cat;
    renderCategories();
    renderDishList();
  });

  // 菜品列表加减与朗读
  document.getElementById('dishList')?.addEventListener('click', (e) => {
    const readBtn = e.target.closest('[data-read-dish]');
    if (readBtn) {
      const item = getMenuById(readBtn.dataset.readDish);
      if (item) {
        const clips = originalDish(item) ? [voiceUrl('item_' + item.id)] : priceClips(item);
        if (item.is_sold_out) clips.push(voiceUrl('sold'));
        playAudioQueue(clips, `${item.name}，${formatYuan(item.price_yuan)}元，${spicyLabel(item.spicy_level)}，${item.is_sold_out ? '今日已售罄' : '可以点单'}`);
      }
      return;
    }
    const qtyBtn = e.target.closest('[data-qty-delta]');
    if (qtyBtn) {
      updateCart(qtyBtn.dataset.id, Number(qtyBtn.dataset.qtyDelta));
    }
  });

  // 结算弹窗
  document.getElementById('openCheckoutBtn')?.addEventListener('click', openCheckout);
  document.getElementById('closeCheckoutBtn')?.addEventListener('click', () => {
    document.getElementById('checkoutModal')?.classList.remove('open');
  });
  document.getElementById('cancelCheckoutBtn')?.addEventListener('click', () => {
    document.getElementById('checkoutModal')?.classList.remove('open');
  });
  document.getElementById('checkoutItems')?.addEventListener('click', (e) => {
    const rm = e.target.closest('[data-remove-soldout]');
    if (rm) {
      state.cart.delete(Number(rm.dataset.removeSoldout));
      renderDishList();
      renderCartBar();
      renderCheckoutModal();
    }
  });
  document.getElementById('checkoutCouponBox')?.addEventListener('change', (e) => {
    if (e.target.name === 'couponPick') {
      state.selectedCouponId = e.target.value ? Number(e.target.value) : null;
      renderCheckoutModal();
    }
  });
  document.getElementById('confirmOrderBtn')?.addEventListener('click', submitOrder);

  // 回执弹窗
  document.getElementById('closeReceiptBtn')?.addEventListener('click', () => {
    document.getElementById('receiptModal')?.classList.remove('open');
  });
  document.getElementById('receiptDoneBtn')?.addEventListener('click', () => {
    document.getElementById('receiptModal')?.classList.remove('open');
  });

  // 底部双 Tab
  document.getElementById('navOrder')?.addEventListener('click', () => switchTab('order'));
  document.getElementById('navMember')?.addEventListener('click', () => switchTab('member'));

  // 会员面板事件委托
  document.getElementById('memberContent')?.addEventListener('submit', (e) => {
    if (e.target.id === 'joinMemberForm') handleJoinMember(e);
  });
  document.getElementById('memberContent')?.addEventListener('click', (e) => {
    if (e.target.closest('#toggleConsentBtn')) {
      handleToggleConsent();
      return;
    }
    if (e.target.closest('#unsubscribeBtn')) {
      handleUnsubscribe();
      return;
    }
    if (e.target.closest('#switchMemberBtn')) {
      localStorage.removeItem(MEMBER_KEY);
      state.member = null;
      state.memberCoupons = [];
      state.selectedCouponId = null;
      renderMemberPanel();
      renderCartBar();
      return;
    }
    const useBtn = e.target.closest('[data-use-coupon]');
    if (useBtn) {
      state.selectedCouponId = Number(useBtn.dataset.useCoupon);
      showToast('已为您选中该优惠券，点单满额即可自动抵扣', 'ok');
      switchTab('order');
      return;
    }
    const redeemBtn = e.target.closest('[data-redeem-coupon]');
    if (redeemBtn) {
      handleRedeemCoupon(Number(redeemBtn.dataset.redeemCoupon));
    }
  });
}

async function init() {
  initTheme();
  const params = new URLSearchParams(window.location.search);
  const savedElder = localStorage.getItem(ELDER_KEY) === '1';
  if (params.get('elder') === '1' || savedElder) {
    applyElderMode(true);
  }
  if (params.get('table')) {
    const sel = document.getElementById('tableNoSelect');
    const t = params.get('table');
    if (sel) {
      if (!Array.from(sel.options).some((o) => o.value === t)) {
        const opt = document.createElement('option');
        opt.value = t;
        opt.textContent = `${t}桌`;
        sel.appendChild(opt);
      }
      sel.value = t;
      state.tableNo = t;
    }
  }

  bindEvents();
  await loadMenu();

  const savedMemberId = localStorage.getItem(MEMBER_KEY);
  if (savedMemberId) {
    await loadMember(savedMemberId);
  } else {
    renderMemberPanel();
  }

  if (params.get('tab') === 'member') {
    switchTab('member');
  }

  // 每 3 秒轻刷新菜单价格与售罄状态
  setInterval(() => loadMenu(true), 3000);
}

init();
