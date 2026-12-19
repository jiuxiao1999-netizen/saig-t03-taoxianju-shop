import {
  initTheme,
  apiFetch,
  showToast,
  escapeHtml,
  formatYuanFixed,
  formatTime,
  formatDateTime,
  formatElapsed,
  normalizeOrder,
  ICONS,
} from './common.js';

const SOUND_KEY = 'txj_kitchen_sound';

const state = {
  orders: [],
  knownOrderIds: new Set(),
  initialized: false,
  soundEnabled: localStorage.getItem(SOUND_KEY) !== '0',
  audioCtx: null,
};

/* ---------- Web Audio 柔和叮咚提示音（零外部音频文件） ---------- */

function playChime() {
  if (!state.soundEnabled) return;
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    if (!state.audioCtx) state.audioCtx = new AudioContextClass();
    if (state.audioCtx.state === 'suspended') state.audioCtx.resume();

    const now = state.audioCtx.currentTime;
    const notes = [
      { freq: 659.25, start: 0, dur: 0.24 },    // E5
      { freq: 880.0, start: 0.16, dur: 0.36 },  // A5
    ];
    for (const n of notes) {
      const osc = state.audioCtx.createOscillator();
      const gain = state.audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq, now + n.start);
      gain.gain.setValueAtTime(0.001, now + n.start);
      gain.gain.exponentialRampToValueAtTime(0.22, now + n.start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);
      osc.connect(gain);
      gain.connect(state.audioCtx.destination);
      osc.start(now + n.start);
      osc.stop(now + n.start + n.dur + 0.02);
    }
  } catch (_) {
    // 浏览器自动播放策略限制时静默降级
  }
}

function updateSoundBtn() {
  const btn = document.getElementById('soundToggleBtn');
  if (!btn) return;
  btn.textContent = state.soundEnabled ? '🔔 提示音：开' : '🔕 提示音：关';
  btn.setAttribute('aria-pressed', state.soundEnabled ? 'true' : 'false');
}

/* ---------- 订单轮询与状态流转 ---------- */

async function loadOrders(silent = false) {
  const res = await apiFetch('/api/orders');
  const badge = document.getElementById('liveSyncText');
  if (!res.ok) {
    if (badge) badge.textContent = '连接重连中...';
    if (!silent) showToast(res.error, 'danger');
    return;
  }

  const rawList = res.data.orders || res.data.items || [];
  const orders = rawList.map(normalizeOrder);

  // 检测新订单
  if (state.initialized) {
    const newOnes = orders.filter(
      (o) => o.status === 'pending' && !state.knownOrderIds.has(o.id)
    );
    if (newOnes.length > 0) {
      const latest = newOnes[0];
      const dineText = latest.dine_type === 'takeout' ? '打包' : `堂食 ${latest.table_no || ''}`;
      const banner = document.getElementById('newOrderBanner');
      const text = document.getElementById('newOrderBannerText');
      if (text) {
        text.textContent = `🔔 新订单到达！${latest.order_no || `#${latest.id}`} · ${dineText}（共 ${newOnes.length} 单待接）`;
      }
      if (banner) banner.style.display = 'flex';
      playChime();
    }
  }

  state.orders = orders;
  state.knownOrderIds = new Set(orders.map((o) => o.id));
  state.initialized = true;

  if (badge) badge.textContent = `已同步 ${formatTime(new Date().toISOString())}`;
  renderBoard();
}

async function advanceStatus(orderId, nextStatus) {
  const res = await apiFetch(`/api/orders/${orderId}/status`, {
    method: 'PATCH',
    body: { status: nextStatus },
  });
  if (!res.ok) {
    showToast(res.error, 'danger');
    return;
  }
  const labelMap = {
    preparing: '已开始制作',
    ready: '已出餐，请通知取餐',
    completed: '已归档完成',
  };
  showToast(labelMap[nextStatus] || '状态已更新', 'ok', 2000);
  await loadOrders(true);
}

/* ---------- 看板渲染 ---------- */

function renderTicketCard(o) {
  const dineBadge = o.dine_type === 'takeout'
    ? `<span class="badge badge-warn">打包带走</span>`
    : `<span class="badge badge-brand">堂食 · ${escapeHtml(o.table_no || '大厅')}</span>`;

  const itemsHtml = o.items
    .map(
      (it) => `
      <li>
        <span>${escapeHtml(it.name)}</span>
        <span class="ticket-qty num">× ${it.qty}</span>
      </li>`
    )
    .join('');

  let actionBtn = '';
  if (o.status === 'pending') {
    actionBtn = `<button type="button" class="btn btn-primary btn-lg" data-advance="${o.id}" data-next="preparing" style="flex:1;">开始制作</button>`;
  } else if (o.status === 'preparing') {
    actionBtn = `<button type="button" class="btn btn-ok btn-lg" data-advance="${o.id}" data-next="ready" style="flex:1;">出餐完成</button>`;
  } else if (o.status === 'ready') {
    actionBtn = `<button type="button" class="btn btn-sm" data-advance="${o.id}" data-next="completed" style="flex:1;">顾客已取餐</button>`;
  } else {
    actionBtn = `<span class="badge badge-ok">已完成取餐</span>`;
  }

  return `
    <article class="ticket-card" data-order-id="${o.id}">
      <div class="ticket-top">
        <div>
          <div class="ticket-no">${escapeHtml(o.order_no || `#${o.id}`)}</div>
          <div class="row-wrap mt-1" style="gap:6px;">
            ${dineBadge}
            <span class="badge num" data-elapsed-for="${o.id}" data-created="${escapeHtml(o.created_at || '')}">
              耗时 ${escapeHtml(formatElapsed(o.created_at))}
            </span>
          </div>
        </div>
        <div style="text-align:right;">
          <div class="help-text num">${escapeHtml(formatTime(o.created_at))}</div>
          <div class="fw-800 num text-brand" style="font-size:1.1rem;">¥${formatYuanFixed(o.total_yuan)}</div>
        </div>
      </div>

      <ul class="ticket-items">${itemsHtml}</ul>

      ${
        o.note
          ? `<div class="alert alert-warn" style="padding:8px 10px;">
              <strong>备注：</strong><span>${escapeHtml(o.note)}</span>
            </div>`
          : ''
      }

      ${
        o.discount_yuan > 0
          ? `<div class="help-text num">原价 ¥${formatYuanFixed(o.subtotal_yuan)} · 已用券抵扣 ¥${formatYuanFixed(o.discount_yuan)}</div>`
          : ''
      }

      <div class="row" style="gap:8px;margin-top:2px;">
        ${actionBtn}
        <button type="button" class="btn btn-sm" data-print-order="${o.id}" title="小票打印预览">
          ${ICONS.receipt}<span>小票</span>
        </button>
      </div>
    </article>
  `;
}

function renderBoard() {
  const pending = state.orders.filter((o) => o.status === 'pending');
  const preparing = state.orders.filter((o) => o.status === 'preparing');
  const ready = state.orders.filter((o) => o.status === 'ready' || o.status === 'completed');

  document.getElementById('countPending').textContent = `${pending.length} 单`;
  document.getElementById('countPreparing').textContent = `${preparing.length} 单`;
  document.getElementById('countReady').textContent = `${ready.length} 单`;

  const empty = (msg) => `<div class="card card-padded text-muted" style="text-align:center;">${msg}</div>`;

  document.getElementById('listPending').innerHTML = pending.length
    ? pending.map(renderTicketCard).join('')
    : empty('当前暂无待接新单');

  document.getElementById('listPreparing').innerHTML = preparing.length
    ? preparing.map(renderTicketCard).join('')
    : empty('当前暂无制作中订单');

  document.getElementById('listReady').innerHTML = ready.length
    ? ready.slice(0, 12).map(renderTicketCard).join('')
    : empty('暂无已出餐订单');
}

function openPrintModal(orderId) {
  const o = state.orders.find((x) => x.id === Number(orderId));
  if (!o) return;
  const dineText = o.dine_type === 'takeout' ? '打包带走' : `堂食 ${o.table_no || ''}`;
  const area = document.getElementById('printReceiptArea');
  if (area) {
    area.innerHTML = `
      <div class="receipt-center">
        <strong style="font-size:1.1rem;">陶仙居鱼籽炸酱面（江岸门店）</strong><br>
        <span>后厨制作 / 结账核对小票</span>
      </div>
      <hr class="receipt-rule">
      <div class="receipt-row"><span>单号：</span><strong>${escapeHtml(o.order_no || `#${o.id}`)}</strong></div>
      <div class="receipt-row"><span>方式：</span><strong>${escapeHtml(dineText)}</strong></div>
      <div class="receipt-row"><span>时间：</span><span>${escapeHtml(formatDateTime(o.created_at))}</span></div>
      <hr class="receipt-rule">
      ${o.items
        .map(
          (it) => `
          <div class="receipt-row">
            <span>${escapeHtml(it.name)} ×${it.qty}</span>
            <span>¥${formatYuanFixed(it.price_yuan * it.qty)}</span>
          </div>`
        )
        .join('')}
      <hr class="receipt-rule">
      <div class="receipt-row"><span>菜品小计：</span><span>¥${formatYuanFixed(o.subtotal_yuan)}</span></div>
      <div class="receipt-row"><span>优惠抵扣：</span><span>-¥${formatYuanFixed(o.discount_yuan)}</span></div>
      <div class="receipt-row" style="font-size:1.05rem;"><strong>实付合计：</strong><strong>¥${formatYuanFixed(o.total_yuan)}</strong></div>
      ${o.note ? `<hr class="receipt-rule"><div><strong>顾客备注：</strong>${escapeHtml(o.note)}</div>` : ''}
      <hr class="receipt-rule">
      <div class="receipt-center" style="font-size:0.8rem;">欢迎光临陶仙居 · 祝您用餐愉快</div>
    `;
  }
  document.getElementById('printModal')?.classList.add('open');
}

function tickElapsedTimers() {
  document.querySelectorAll('[data-elapsed-for]').forEach((el) => {
    const created = el.dataset.created;
    if (created) el.textContent = `耗时 ${formatElapsed(created)}`;
  });
}

function bindEvents() {
  document.getElementById('soundToggleBtn')?.addEventListener('click', () => {
    state.soundEnabled = !state.soundEnabled;
    localStorage.setItem(SOUND_KEY, state.soundEnabled ? '1' : '0');
    updateSoundBtn();
    if (state.soundEnabled) playChime();
  });

  document.getElementById('testChimeBtn')?.addEventListener('click', () => {
    const prev = state.soundEnabled;
    state.soundEnabled = true;
    playChime();
    state.soundEnabled = prev;
    showToast('已播放后厨新单提示音', 'info', 1800);
  });

  document.getElementById('dismissBannerBtn')?.addEventListener('click', () => {
    document.getElementById('newOrderBanner').style.display = 'none';
  });

  document.querySelector('.kanban-grid')?.addEventListener('click', (e) => {
    const advBtn = e.target.closest('[data-advance]');
    if (advBtn) {
      advanceStatus(advBtn.dataset.advance, advBtn.dataset.next);
      return;
    }
    const printBtn = e.target.closest('[data-print-order]');
    if (printBtn) {
      openPrintModal(printBtn.dataset.printOrder);
    }
  });

  const closePrint = () => document.getElementById('printModal')?.classList.remove('open');
  document.getElementById('closePrintBtn')?.addEventListener('click', closePrint);
  document.getElementById('cancelPrintBtn')?.addEventListener('click', closePrint);
  document.getElementById('doPrintBtn')?.addEventListener('click', () => window.print());
}

async function init() {
  initTheme();
  updateSoundBtn();
  bindEvents();
  await loadOrders();
  setInterval(() => loadOrders(true), 1500);
  setInterval(tickElapsedTimers, 1000);
}

init();
