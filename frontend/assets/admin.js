import {
  initTheme,
  apiFetch,
  showToast,
  escapeHtml,
  formatYuan,
  formatYuanFixed,
  formatDateTime,
  formatTime,
  spicyLabel,
  normalizeMenuItem,
  normalizeCoupon,
  normalizeOrder,
  renderQrSvg,
} from './common.js';

const state = {
  activeTab: 'overview',
  overview: null,
  health: null,
  menu: [],
  menuQuery: '',
  orders: [],
  reviews: [],
  reviewStats: null,
  reviewSentimentFilter: '',
  reviewStatusFilter: '',
  members: [],
  memberSummary: null,
  selectedMemberIds: new Set(),
  reminderLogs: [],
};

/* ---------- Tab 导航 ---------- */

function switchTab(tabName) {
  state.activeTab = tabName;
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    const active = btn.dataset.tab === tabName;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', active ? 'true' : 'false');
  });
  document.querySelectorAll('.tab-panel').forEach((panel) => {
    panel.classList.toggle('active', panel.id === `panel-${tabName}`);
  });

  if (tabName === 'overview') loadOverview();
  if (tabName === 'menu') loadMenu();
  if (tabName === 'reviews') loadReviews();
  if (tabName === 'members') {
    loadMembers();
    loadReminderLogs();
  }
}

/* ---------- 顶部未处理差评红点告警同步 ---------- */

function updateNegAlertBadges(count) {
  const n = Number(count ?? 0);
  const topBtn = document.getElementById('topNegAlertBtn');
  const topText = document.getElementById('topNegAlertText');
  const tabBadge = document.getElementById('tabNegBadge');
  const urgentBar = document.getElementById('reviewsUrgentBar');
  const urgentText = document.getElementById('reviewsUrgentText');

  if (topBtn) topBtn.style.display = n > 0 ? 'inline-flex' : 'none';
  if (topText) topText.textContent = `待处理差评 ${n} 条`;
  if (tabBadge) {
    tabBadge.style.display = n > 0 ? 'inline-flex' : 'none';
    tabBadge.textContent = String(n);
  }
  if (urgentBar) urgentBar.style.display = n > 0 ? 'flex' : 'none';
  if (urgentText) {
    urgentText.textContent = `紧急提醒：当前有 ${n} 条未处理差评，请店主尽快核对并诚恳回复（绝不自动发出）！`;
  }
}

/* ---------- 健康探针与合规自证抽屉 ---------- */

async function loadHealth() {
  const res = await apiFetch('/api/health');
  if (!res.ok) return;
  state.health = res.data;

  const outbound = res.data.outbound_requests ?? 0;
  const footerBadge = document.getElementById('footerOutboundBadge');
  if (footerBadge) {
    footerBadge.textContent = `外联请求：${outbound}（100% 离线本地运行）`;
  }
  const statusBadge = document.getElementById('healthStatusBadge');
  if (statusBadge) {
    statusBadge.textContent = res.data.db_ok ? 'SQLite 正常 · 零外联' : '检查中';
  }
  const metricsEl = document.getElementById('healthMetrics');
  if (metricsEl) {
    const c = res.data.counts || {};
    metricsEl.innerHTML = `
      <div class="row-between"><span>服务标识</span><code>${escapeHtml(res.data.service || 't03-taoxianju-shop')} v${escapeHtml(res.data.version || '1.0.0')}</code></div>
      <div class="row-between"><span>外部网络请求计数 (outbound_requests)</span><strong class="text-ok num">${outbound}</strong></div>
      <div class="row-between"><span>本地 SQLite 数据库</span><strong class="text-ok">${res.data.db_ok ? '已连接（ok）' : '异常'}</strong></div>
      <div class="row-between"><span>实时记录数</span><span class="num">菜品 ${c.menu ?? 0} · 订单 ${c.orders ?? 0} · 评价 ${c.reviews ?? 0} · 会员 ${c.members ?? 0}</span></div>
    `;
  }
}

/* ---------- TAB 1: 经营概览 ---------- */

async function loadOverview() {
  const [ovRes, ordRes, revRes] = await Promise.all([
    apiFetch('/api/overview'),
    apiFetch('/api/orders'),
    apiFetch('/api/reviews?sentiment=negative'),
  ]);

  if (ovRes.ok) {
    const d = ovRes.data.overview || ovRes.data;
    state.overview = d;
    const revYuan = d.today_revenue_yuan ?? d.revenue_yuan ?? (d.today_revenue_cents ? d.today_revenue_cents / 100 : 0);
    const orderCount = d.today_orders ?? d.order_count ?? d.orders_count ?? 0;
    const pendingKitchen = d.pending_kitchen ?? d.pending_orders ?? d.unready_orders ?? 0;
    const unreadNeg = d.unread_negative_reviews ?? d.pending_negative_reviews ?? d.unread_negative_count ?? 0;
    const totalMembers = d.total_members ?? 0;
    const repeatCustomers = d.repeat_customers ?? 0;
    const repeatRate = d.repeat_rate_pct ?? (totalMembers > 0 ? ((repeatCustomers / totalMembers) * 100).toFixed(1) : '0.0');

    document.getElementById('kpiRevenue').textContent = `¥${formatYuanFixed(revYuan)}`;
    document.getElementById('kpiOrdersSub').textContent = `累计 ${orderCount} 单 · 券核销 ${d.redeemed_coupons ?? d.total_coupons_redeemed ?? 0} 张`;
    document.getElementById('kpiPendingKitchen').textContent = `${pendingKitchen} 单`;
    document.getElementById('kpiUnreadNeg').textContent = `${unreadNeg} 条`;
    document.getElementById('kpiRepeatRate').textContent = `${Number(repeatRate).toFixed(1)}%`;
    document.getElementById('kpiRepeatFormula').textContent = `复购人数 ÷ 总会员数 = ${repeatCustomers} ÷ ${totalMembers}`;
    updateNegAlertBadges(unreadNeg);
  }

  if (ordRes.ok) {
    state.orders = (ordRes.data.orders || ordRes.data.items || []).map(normalizeOrder);
    const wrap = document.getElementById('overviewOrders');
    if (wrap) {
      const top = state.orders.slice(0, 6);
      wrap.innerHTML = top.length === 0
        ? `<div class="text-muted">暂无订单，请前往 /m 体验扫码点单</div>`
        : top.map((o) => {
            const stMap = {
              pending: ['待接单', 'badge-brand'],
              preparing: ['制作中', 'badge-warn'],
              ready: ['已出餐', 'badge-ok'],
              completed: ['已完成', 'badge-ok'],
            };
            const [stText, stCls] = stMap[o.status] || [o.status, 'badge'];
            const dine = o.dine_type === 'takeout' ? '打包' : `堂食 ${o.table_no || ''}`;
            const summary = o.items.map((it) => `${it.name}×${it.qty}`).join('、');
            return `
              <div class="card" style="padding:12px 14px;">
                <div class="row-between">
                  <div class="row" style="gap:8px;">
                    <strong class="num">${escapeHtml(o.order_no || `#${o.id}`)}</strong>
                    <span class="badge">${escapeHtml(dine)}</span>
                    <span class="badge ${stCls}">${stText}</span>
                  </div>
                  <strong class="num text-brand">¥${formatYuanFixed(o.total_yuan)}</strong>
                </div>
                <div class="row-between mt-1 help-text">
                  <span>${escapeHtml(summary || '—')}</span>
                  <span class="num">${escapeHtml(formatTime(o.created_at))}</span>
                </div>
              </div>`;
          }).join('');
    }
  }

  if (revRes.ok) {
    const list = revRes.data.reviews || revRes.data.items || [];
    const unread = list.filter((r) => r.status !== 'published');
    const wrap = document.getElementById('overviewNegReviews');
    if (wrap) {
      wrap.innerHTML = unread.length === 0
        ? `<div class="alert alert-ok">太棒了，当前没有未处理的差评！</div>`
        : unread.slice(0, 4).map((r) => `
            <div class="card" style="padding:12px 14px;border-color:var(--danger-border);">
              <div class="row-between">
                <strong>${escapeHtml(r.customer_alias || '匿名顾客')} · ${'★'.repeat(r.rating || 1)}</strong>
                <span class="badge badge-danger">${r.status === 'draft' ? '草稿待确认' : '待回复'}</span>
              </div>
              <p style="margin:6px 0 8px;font-size:0.9rem;">${escapeHtml(r.content)}</p>
              <button type="button" class="btn btn-sm btn-danger-outline" data-jump-review="${r.id}">立即去生成草稿并核对</button>
            </div>`).join('');
    }
  }
}

/* ---------- TAB 2: 菜单与改价/售罄管理 (#17) ---------- */

async function loadMenu() {
  const res = await apiFetch('/api/menu');
  if (!res.ok) {
    showToast(res.error, 'danger');
    return;
  }
  state.menu = (res.data.items || res.data.menu || []).map(normalizeMenuItem);
  renderMenuTable();
}

function renderMenuTable() {
  const tbody = document.getElementById('menuTableBody');
  if (!tbody) return;
  const q = state.menuQuery.trim().toLowerCase();
  const rows = state.menu.filter((m) =>
    !q || m.name.toLowerCase().includes(q) || (m.category || '').toLowerCase().includes(q)
  );

  if (rows.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" class="text-muted">未找到匹配菜品</td></tr>`;
    return;
  }

  tbody.innerHTML = rows.map((m) => `
    <tr data-menu-row="${m.id}">
      <td>
        <div class="fw-800">${escapeHtml(m.name)}</div>
        <div class="help-text">${escapeHtml(m.description || '—')}</div>
      </td>
      <td>
        <span class="badge">${escapeHtml(m.category || '招牌')}</span>
        <span class="badge ${spicyLabel(m.spicy_level) === '不辣' ? 'badge-ok' : 'badge-warn'}">${escapeHtml(spicyLabel(m.spicy_level))}</span>
      </td>
      <td>
        <div class="row" style="gap:6px;">
          <input type="number" class="input num" data-price-input="${m.id}" value="${formatYuan(m.price_yuan)}" min="1" step="0.5" style="width:96px;min-height:36px;padding:4px 8px;">
          <button type="button" class="btn btn-sm btn-primary" data-save-price="${m.id}">保存</button>
        </div>
      </td>
      <td>
        <button type="button" class="btn btn-sm ${m.is_sold_out ? 'btn-danger-outline' : 'btn-ok'}" data-toggle-soldout="${m.id}" data-cur-soldout="${m.is_sold_out ? '1' : '0'}">
          ${m.is_sold_out ? '已售罄（点此恢复）' : '在售中（点此售罄）'}
        </button>
      </td>
      <td class="help-text num">${escapeHtml(formatDateTime(m.updated_at))}</td>
    </tr>
  `).join('');
}

async function saveDishPrice(id) {
  const input = document.querySelector(`[data-price-input="${id}"]`);
  const price_yuan = Number(input?.value);
  if (!Number.isFinite(price_yuan) || price_yuan <= 0) {
    showToast('请输入大于 0 的有效价格', 'warn');
    return;
  }
  const res = await apiFetch(`/api/menu/${id}`, {
    method: 'PATCH',
    body: { price_yuan },
  });
  if (!res.ok) {
    showToast(res.error, 'danger', 4200);
    return;
  }
  showToast('价格已更新，已实时同步至 /m 顾客端', 'ok');
  await loadMenu();
}

async function toggleDishSoldOut(id, curSoldOut) {
  const next = !curSoldOut;
  const res = await apiFetch(`/api/menu/${id}`, {
    method: 'PATCH',
    body: { is_sold_out: next },
  });
  if (!res.ok) {
    showToast(res.error, 'danger');
    return;
  }
  showToast(next ? '已设为今日售罄，顾客端立即置灰禁点' : '已恢复在售', 'ok');
  await loadMenu();
}

async function handleAddDish(e) {
  e.preventDefault();
  const errBox = document.getElementById('addDishError');
  if (errBox) errBox.style.display = 'none';

  const payload = {
    name: document.getElementById('newDishName').value.trim(),
    category: document.getElementById('newDishCat').value.trim() || '招牌面食',
    price_yuan: Number(document.getElementById('newDishPrice').value),
    spicy_level: Number(document.getElementById('newDishSpicy').value),
    tags: document.getElementById('newDishTags').value.split(/[,，]/).map((s) => s.trim()).filter(Boolean),
    description: document.getElementById('newDishDesc').value.trim(),
  };

  const res = await apiFetch('/api/menu', { method: 'POST', body: payload });
  if (!res.ok) {
    if (errBox) {
      errBox.style.display = 'flex';
      errBox.textContent = `合规校验拦截：${res.error}`;
    }
    showToast(res.error, 'danger', 4500);
    return;
  }

  showToast('新菜品已合规上架', 'ok');
  document.getElementById('addDishForm').reset();
  document.getElementById('addDishModal').classList.remove('open');
  await loadMenu();
}

/* ---------- TAB 3: 外卖评价回复工作台 (#19) ---------- */

async function loadReviews() {
  const params = new URLSearchParams();
  if (state.reviewSentimentFilter) params.set('sentiment', state.reviewSentimentFilter);
  if (state.reviewStatusFilter) params.set('status', state.reviewStatusFilter);
  const qs = params.toString() ? `?${params.toString()}` : '';

  const res = await apiFetch(`/api/reviews${qs}`);
  if (!res.ok) {
    showToast(res.error, 'danger');
    return;
  }

  state.reviews = res.data.reviews || res.data.items || [];
  state.reviewStats = res.data.stats || res.data.summary || {
    total: res.data.total ?? state.reviews.length,
    positive: res.data.positive ?? 0,
    neutral: res.data.neutral ?? 0,
    negative: res.data.negative ?? 0,
    unread_negative_count: res.data.unread_negative_count ?? 0,
    published_count: res.data.published_count ?? 0,
  };

  renderReviewStats();
  renderReviewList();
}

function renderReviewStats() {
  const s = state.reviewStats || {};
  const total = Number(s.total ?? 0);
  const pos = Number(s.positive ?? 0);
  const neu = Number(s.neutral ?? 0);
  const neg = Number(s.negative ?? 0);
  const pct = (v) => (total > 0 ? `${((v / total) * 100).toFixed(1)}%` : '0%');

  document.getElementById('revStatTotal').textContent = String(total);
  document.getElementById('revStatPublished').textContent = `已确认回复 ${s.published_count ?? 0} 条`;
  document.getElementById('revStatPos').textContent = String(pos);
  document.getElementById('revStatPosPct').textContent = `占比 ${pct(pos)}`;
  document.getElementById('revStatNeu').textContent = String(neu);
  document.getElementById('revStatNeuPct').textContent = `占比 ${pct(neu)}`;
  document.getElementById('revStatNeg').textContent = String(neg);
  document.getElementById('revStatNegPct').textContent = `占比 ${pct(neg)}`;

  updateNegAlertBadges(s.unread_negative_count ?? 0);
}

function renderReviewList() {
  const wrap = document.getElementById('reviewList');
  if (!wrap) return;
  if (state.reviews.length === 0) {
    wrap.innerHTML = `<div class="card card-padded text-muted">当前筛选条件下暂无评价</div>`;
    return;
  }

  // 未处理差评置顶排序
  const sorted = [...state.reviews].sort((a, b) => {
    const aUrg = a.sentiment === 'negative' && a.status !== 'published' ? 1 : 0;
    const bUrg = b.sentiment === 'negative' && b.status !== 'published' ? 1 : 0;
    if (aUrg !== bUrg) return bUrg - aUrg;
    return Number(b.id) - Number(a.id);
  });

  const sentMap = {
    positive: ['好评', 'badge-ok'],
    neutral: ['中评', 'badge-warn'],
    negative: ['差评', 'badge-danger'],
  };
  const stMap = {
    pending: ['待回复', 'badge-warn'],
    draft: ['草稿待确认', 'badge-info'],
    published: ['已人工确认发出', 'badge-ok'],
  };

  wrap.innerHTML = sorted.map((r) => {
    const [sText, sCls] = sentMap[r.sentiment] || ['未分类', 'badge'];
    const [stText, stCls] = stMap[r.status] || [r.status, 'badge'];
    const isUrgent = r.sentiment === 'negative' && r.status !== 'published';
    const stars = '★'.repeat(Math.max(1, Math.min(5, Number(r.rating || 5))));
    const draftVal = r.published_reply || r.draft_reply || '';

    return `
      <article class="card review-card ${isUrgent ? 'is-negative-unread' : ''}" data-review-card="${r.id}">
        <div class="review-header">
          <div class="row-wrap" style="gap:8px;">
            <strong>${escapeHtml(r.customer_alias || '匿名顾客')}</strong>
            <span class="text-brand" aria-label="${r.rating}星">${stars}</span>
            <span class="badge ${sCls}">${sText}</span>
            <span class="badge ${stCls}">${stText}</span>
            ${r.order_items ? `<span class="badge">菜品：${escapeHtml(r.order_items)}</span>` : ''}
          </div>
          <span class="help-text num">${escapeHtml(formatDateTime(r.created_at))}</span>
        </div>

        <p class="review-content">${escapeHtml(r.content)}</p>

        ${
          r.status === 'published'
            ? `<div class="alert alert-ok">
                <div>
                  <strong>店主已确认回复（${escapeHtml(formatDateTime(r.published_at))}）：</strong><br>
                  <span>${escapeHtml(r.published_reply)}</span>
                </div>
              </div>`
            : `<div class="col" style="gap:10px;">
                <div class="row-wrap" style="gap:8px;">
                  <select class="select" data-tone-for="${r.id}" style="width:auto;min-height:36px;padding:4px 10px;">
                    <option value="sincere" ${r.sentiment === 'negative' ? 'selected' : ''}>诚恳致歉风格</option>
                    <option value="warm" ${r.sentiment === 'positive' ? 'selected' : ''}>温暖亲切风格</option>
                    <option value="concise" ${r.sentiment === 'neutral' ? 'selected' : ''}>简短高效风格</option>
                  </select>
                  <button type="button" class="btn btn-sm btn-soft" data-gen-draft="${r.id}">✨ 生成真诚回复草稿</button>
                </div>

                <textarea class="textarea" data-draft-input="${r.id}" placeholder="可先点击上方「生成真诚回复草稿」，再由店主人工核对或微调...">${escapeHtml(draftVal)}</textarea>

                <div class="guardrail-strip">
                  <span>🛡️ 必须店主人工核对确认才可发出（绝不自动回复、严防泄露顾客手机号/地址等隐私）</span>
                </div>

                <div class="alert alert-danger" data-rev-err="${r.id}" style="display:none;"></div>

                <div class="row-between row-wrap">
                  <span class="help-text">点击发出将自动过隐私防泄露与广告法双重校验</span>
                  <button type="button" class="btn btn-primary" data-publish-review="${r.id}">✓ 店主确认发出</button>
                </div>
              </div>`
        }
      </article>
    `;
  }).join('');
}

async function generateReviewDraft(reviewId) {
  const tone = document.querySelector(`[data-tone-for="${reviewId}"]`)?.value || 'sincere';
  const btn = document.querySelector(`[data-gen-draft="${reviewId}"]`);
  if (btn) btn.disabled = true;

  const res = await apiFetch(`/api/reviews/${reviewId}/generate-draft`, {
    method: 'POST',
    body: { tone },
  });
  if (btn) btn.disabled = false;

  if (!res.ok) {
    showToast(res.error, 'danger');
    return;
  }
  const draft = res.data.draft_reply || res.data.review?.draft_reply || '';
  const textarea = document.querySelector(`[data-draft-input="${reviewId}"]`);
  if (textarea) textarea.value = draft;
  showToast('已生成针对性回复草稿，请店主核对后确认发出', 'ok');
  await loadReviews();
}

async function publishReviewReply(reviewId) {
  const textarea = document.querySelector(`[data-draft-input="${reviewId}"]`);
  const errBox = document.querySelector(`[data-rev-err="${reviewId}"]`);
  const reply_text = textarea?.value?.trim() || '';

  if (/1[3-9]\d{9}/.test(reply_text.normalize('NFKC'))) {
    textarea.value = reply_text.replace(/1[3-9]\d{9}/g, '【手机号已隐藏】');
    errBox.style.display = 'flex';
    errBox.textContent = '发送已拦截：回复含隐私信息，请移除手机号后再确认。';
    return;
  }
  if (!reply_text) {
    showToast('请先生成或填写回复内容', 'warn');
    return;
  }
  if (errBox) errBox.style.display = 'none';

  const res = await apiFetch(`/api/reviews/${reviewId}/publish`, {
    method: 'POST',
    body: { reply_text, operator_confirmed: true },
  });

  if (!res.ok) {
    if (errBox) {
      errBox.style.display = 'flex';
      errBox.textContent = `发送已拦截：${res.error}`;
    }
    showToast(res.error, 'danger', 4800);
    return;
  }

  showToast('店主已确认发出回复', 'ok');
  await loadReviews();
  loadOverview();
}

async function handleSingleReviewImport(e) {
  e.preventDefault();
  const payload = {
    reviews: [
      {
        customer_alias: document.getElementById('srAlias').value.trim(),
        rating: Number(document.getElementById('srRating').value),
        order_items: document.getElementById('srItems').value.trim(),
        content: document.getElementById('srContent').value.trim(),
      },
    ],
  };
  const res = await apiFetch('/api/reviews/import', { method: 'POST', body: payload });
  if (!res.ok) {
    showToast(res.error, 'danger');
    return;
  }
  const isUrgent = (res.data.urgent_count ?? 0) > 0 || Boolean(res.data.alert_urgent);
  showToast(isUrgent ? '已录入差评，已自动置顶并触发告警！' : '评价已录入并完成自动分类', isUrgent ? 'warn' : 'ok');
  document.getElementById('singleReviewForm').reset();
  document.getElementById('singleReviewModal').classList.remove('open');
  await loadReviews();
}

async function handleBatchReviewImport() {
  const raw = document.getElementById('batchImportText').value.trim();
  const errBox = document.getElementById('batchImportError');
  if (errBox) errBox.style.display = 'none';
  if (!raw) {
    showToast('请粘贴 JSON 或多行评价文本', 'warn');
    return;
  }

  let reviews = [];
  if (raw.startsWith('[') || raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw);
      reviews = Array.isArray(parsed) ? parsed : (parsed.reviews || [parsed]);
    } catch (err) {
      if (errBox) {
        errBox.style.display = 'flex';
        errBox.textContent = `JSON 格式解析失败：${err.message}`;
      }
      return;
    }
  } else {
    reviews = raw
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line, idx) => {
        const parts = line.split('|').map((s) => s.trim());
        return {
          customer_alias: parts[0] || `匿名食客${idx + 1}`,
          rating: Math.max(1, Math.min(5, Number(parts[1]) || 3)),
          content: parts[2] || parts[0],
          order_items: parts[3] || '',
        };
      });
  }

  const res = await apiFetch('/api/reviews/import', {
    method: 'POST',
    body: { reviews },
  });
  if (!res.ok) {
    if (errBox) {
      errBox.style.display = 'flex';
      errBox.textContent = res.error;
    }
    return;
  }

  showToast(`成功批量导入 ${reviews.length} 条评价并完成自动分类`, 'ok');
  document.getElementById('batchImportText').value = '';
  document.getElementById('batchImportModal').classList.remove('open');
  await loadReviews();
}

/* ---------- TAB 4: 老顾客复购与授权提醒 (#21) ---------- */

async function loadMembers() {
  const res = await apiFetch('/api/members');
  if (!res.ok) {
    showToast(res.error, 'danger');
    return;
  }
  state.members = res.data.members || res.data.items || [];
  state.memberSummary = res.data.summary || res.data.metrics || res.data;
  renderMemberSummary();
  renderMemberTable();
}

function renderMemberSummary() {
  const s = state.memberSummary || {};
  const total = Number(s.total_members ?? state.members.length);
  const consented = Number(s.consented_members ?? 0);
  const unsub = state.members.filter((m) => m.status === 'unsubscribed').length;
  const repeat = Number(s.repeat_customers ?? 0);
  const repeatPct = s.repeat_rate_pct ?? (total > 0 ? ((repeat / total) * 100).toFixed(1) : '0.0');
  const issued = Number(s.total_coupons_issued ?? 0);
  const redeemed = Number(s.total_coupons_redeemed ?? 0);
  const redeemPct = s.redemption_rate_pct ?? (issued > 0 ? ((redeemed / issued) * 100).toFixed(1) : '0.0');

  document.getElementById('memTotal').textContent = `${total} / ${consented}`;
  document.getElementById('memUnsubFoot').textContent = `已退订硬拦截 ${unsub} 人 · 未授权均不可触达`;
  document.getElementById('memRepeatRate').textContent = `${Number(repeatPct).toFixed(1)}%`;
  document.getElementById('memRepeatDetail').textContent = `复购 ${repeat} 人 ÷ 总会员 ${total} 人`;
  document.getElementById('memRedeemRate').textContent = `${Number(redeemPct).toFixed(1)}%`;
  document.getElementById('memCouponDetail').textContent = `已核销 ${redeemed} / 已发放 ${issued} 张`;
}

function updateSelectedTargetLabel() {
  const el = document.getElementById('selectedTargetLabel');
  if (el) el.textContent = `左侧勾选的指定会员（当前已选 ${state.selectedMemberIds.size} 人）`;
}

function renderMemberTable() {
  const tbody = document.getElementById('memberTableBody');
  if (!tbody) return;
  if (state.members.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" class="text-muted">暂无会员，可前往 /m 体验一步免费入会</td></tr>`;
    return;
  }

  tbody.innerHTML = state.members.map((m) => {
    const isUnsub = m.status === 'unsubscribed';
    const consented = Boolean(m.marketing_consent) && !isUnsub;
    const statusBadge = isUnsub
      ? '<span class="badge badge-danger">已退订</span>'
      : consented
        ? '<span class="badge badge-ok">活跃 · 已授权</span>'
        : '<span class="badge badge-warn">活跃 · 未授权</span>';
    const coupons = (m.coupons || []).map(normalizeCoupon);
    const unused = coupons.filter((c) => c.status === 'unused');
    const checked = state.selectedMemberIds.has(Number(m.id));
    const ordersCount = Number(m.order_count ?? m.orders_count ?? 0);

    return `
      <tr>
        <td>
          <input type="checkbox" data-member-pick="${m.id}" ${checked ? 'checked' : ''} aria-label="选择会员 ${escapeHtml(m.nickname)}">
        </td>
        <td>
          <div class="fw-800">${escapeHtml(m.nickname)} <span class="help-text num">#${m.id}</span></div>
          <div class="help-text num">尾号 ****${escapeHtml(m.phone_tail || '0000')}${m.birthday_mmdd ? ` · 生日 ${escapeHtml(m.birthday_mmdd)}` : ''}</div>
        </td>
        <td>${statusBadge}</td>
        <td class="num">
          <div class="fw-700">${m.points ?? 0} 积分</div>
          <div class="help-text">消费 ${ordersCount} 次 ${ordersCount >= 2 || m.is_repeat ? '<span class="badge badge-ok">复购</span>' : ''}</div>
        </td>
        <td>
          <div class="col" style="gap:4px;">
            <span class="help-text num">可用 ${unused.length} / 总计 ${coupons.length} 张</span>
            ${
              unused.length > 0
                ? `<button type="button" class="btn btn-sm" data-admin-redeem="${m.id}" data-coupon-id="${unused[0].id}">核销 1 张（¥${formatYuan(unused[0].discount_yuan)}券）</button>`
                : ''
            }
          </div>
        </td>
      </tr>
    `;
  }).join('');
  updateSelectedTargetLabel();
}

async function redeemCouponFromAdmin(memberId, couponId) {
  const res = await apiFetch(`/api/members/${memberId}/coupons/${couponId}/redeem`, {
    method: 'POST',
  });
  if (!res.ok) {
    showToast(res.error, 'danger');
    return;
  }
  showToast('优惠券核销成功，核销率已实时更新', 'ok');
  await loadMembers();
}

async function handleSendReminder(e) {
  e.preventDefault();
  const mode = document.querySelector('input[name="remindTarget"]:checked')?.value || 'all';
  const campaign_title = document.getElementById('remindTitle').value.trim();
  const message = document.getElementById('remindMessage').value.trim();
  const resultBox = document.getElementById('reminderResultBox');

  const payload = { campaign_title, message };
  if (mode === 'selected') {
    if (state.selectedMemberIds.size === 0) {
      showToast('请先在左侧勾选至少 1 位会员', 'warn');
      return;
    }
    payload.member_ids = Array.from(state.selectedMemberIds);
  }

  const btn = document.getElementById('sendReminderBtn');
  if (btn) btn.disabled = true;
  const res = await apiFetch('/api/members/reminders/send', {
    method: 'POST',
    body: payload,
  });
  if (btn) btn.disabled = false;

  if (resultBox) {
    resultBox.style.display = 'block';
    if (!res.ok) {
      const blockedList = res.data?.blocked || res.data?.results?.filter((x) => x.status === 'blocked') || [];
      resultBox.innerHTML = `
        <div class="alert alert-danger col" style="gap:6px;">
          <strong>🛡️ 合规红线硬拦截（HTTP ${res.status}）</strong>
          <span>${escapeHtml(res.error)}</span>
          ${
            blockedList.length > 0
              ? `<div class="help-text">${blockedList.map((b) => `会员 #${b.member_id}（${escapeHtml(b.nickname || '')}）：${escapeHtml(b.blocked_reason || 'NO_CONSENT_OR_UNSUBSCRIBED')}`).join('<br>')}</div>`
              : ''
          }
        </div>`;
    } else {
      const sentCount = res.data.sent_count ?? (res.data.sent?.length ?? 0);
      const blockedCount = res.data.blocked_count ?? (res.data.blocked?.length ?? 0);
      const blocked = res.data.blocked || [];
      resultBox.innerHTML = `
        <div class="alert ${blockedCount > 0 ? 'alert-warn' : 'alert-ok'} col" style="gap:6px;">
          <strong>发送完成：成功送达 ${sentCount} 人，合规硬拦截 ${blockedCount} 人</strong>
          ${
            blocked.length > 0
              ? `<div style="font-size:0.84rem;">已拦截名单（未授权/已退订绝不发送）：<br>${blocked.map((b) => `• 会员 #${b.member_id} ${escapeHtml(b.nickname || '')} — ${escapeHtml(b.blocked_reason || 'NO_CONSENT_OR_UNSUBSCRIBED')}`).join('<br>')}</div>`
              : '<span class="help-text">所有送达对象均已通过数据库级授权校验。</span>'
          }
        </div>`;
    }
  }

  await loadReminderLogs();
}

async function loadReminderLogs() {
  const res = await apiFetch('/api/members/reminders/logs');
  const tbody = document.getElementById('reminderLogsBody');
  if (!tbody) return;
  if (!res.ok) {
    tbody.innerHTML = `<tr><td colspan="6" class="text-muted">${escapeHtml(res.error)}</td></tr>`;
    return;
  }
  const logs = res.data.logs || res.data.items || [];
  state.reminderLogs = logs;
  if (logs.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" class="text-muted">暂无发送与拦截审计记录</td></tr>`;
    return;
  }
  tbody.innerHTML = logs.slice(0, 20).map((l) => {
    const isSent = l.status === 'sent';
    return `
      <tr>
        <td class="help-text num">${escapeHtml(formatDateTime(l.created_at))}</td>
        <td>${escapeHtml(l.nickname || `会员 #${l.member_id}`)}</td>
        <td>${escapeHtml(l.campaign_title || '到店提醒')}</td>
        <td><span class="badge">${escapeHtml(l.channel || '—')}</span></td>
        <td><span class="badge ${isSent ? 'badge-ok' : 'badge-danger'}">${isSent ? '已合规发送' : '已硬拦截'}</span></td>
        <td class="help-text">${escapeHtml(l.blocked_reason || (isSent ? '已校验授权通过' : 'NO_CONSENT_OR_UNSUBSCRIBED'))}</td>
      </tr>`;
  }).join('');
}

/* ---------- 事件绑定 ---------- */

function bindEvents() {
  // 主 Tab 切换
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  // 顶部与概览快捷跳转差评
  const jumpNegReviews = () => {
    state.reviewSentimentFilter = 'negative';
    state.reviewStatusFilter = '';
    document.querySelectorAll('[data-rev-sentiment]').forEach((c) => {
      c.classList.toggle('active', c.dataset.revSentiment === 'negative');
    });
    const stSel = document.getElementById('reviewStatusFilter');
    if (stSel) stSel.value = '';
    switchTab('reviews');
  };
  document.getElementById('topNegAlertBtn')?.addEventListener('click', jumpNegReviews);
  document.getElementById('kpiNegCard')?.addEventListener('click', jumpNegReviews);
  document.getElementById('goReviewsBtn')?.addEventListener('click', jumpNegReviews);
  document.getElementById('overviewNegReviews')?.addEventListener('click', (e) => {
    if (e.target.closest('[data-jump-review]')) jumpNegReviews();
  });

  // 扫码海报弹窗
  document.getElementById('openQrBtn')?.addEventListener('click', () => {
    const mobileUrl = `${window.location.origin}/m`;
    document.getElementById('qrSvgWrap').innerHTML = renderQrSvg(mobileUrl, 210);
    document.getElementById('qrUrlText').textContent = mobileUrl;
    document.getElementById('qrModal').classList.add('open');
  });

  // 合规自证抽屉
  const openDrawer = () => {
    loadHealth();
    document.getElementById('complianceDrawer').classList.add('open');
  };
  document.getElementById('openComplianceBtn')?.addEventListener('click', openDrawer);
  document.getElementById('footerOpenComplianceBtn')?.addEventListener('click', openDrawer);
  document.getElementById('closeComplianceBtn')?.addEventListener('click', () => {
    document.getElementById('complianceDrawer').classList.remove('open');
  });
  document.getElementById('complianceDrawer')?.addEventListener('click', (e) => {
    if (e.target.id === 'complianceDrawer') e.currentTarget.classList.remove('open');
  });

  // 通用弹窗关闭
  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.getElementById(btn.dataset.closeModal)?.classList.remove('open');
    });
  });

  // Tab 2 菜单管理
  document.getElementById('menuSearchInput')?.addEventListener('input', (e) => {
    state.menuQuery = e.target.value;
    renderMenuTable();
  });
  document.getElementById('openAddDishBtn')?.addEventListener('click', () => {
    document.getElementById('addDishError').style.display = 'none';
    document.getElementById('addDishModal').classList.add('open');
  });
  document.getElementById('addDishForm')?.addEventListener('submit', handleAddDish);
  document.getElementById('menuTableBody')?.addEventListener('click', (e) => {
    const saveBtn = e.target.closest('[data-save-price]');
    if (saveBtn) {
      saveDishPrice(Number(saveBtn.dataset.savePrice));
      return;
    }
    const soldBtn = e.target.closest('[data-toggle-soldout]');
    if (soldBtn) {
      toggleDishSoldOut(Number(soldBtn.dataset.toggleSoldout), soldBtn.dataset.curSoldout === '1');
    }
  });

  // Tab 3 评价工作台
  document.getElementById('reviewFilterBar')?.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-rev-sentiment]');
    if (!chip) return;
    state.reviewSentimentFilter = chip.dataset.revSentiment;
    document.querySelectorAll('[data-rev-sentiment]').forEach((c) => {
      c.classList.toggle('active', c === chip);
    });
    loadReviews();
  });
  document.getElementById('reviewStatusFilter')?.addEventListener('change', (e) => {
    state.reviewStatusFilter = e.target.value;
    loadReviews();
  });
  document.getElementById('filterUrgentNegBtn')?.addEventListener('click', () => {
    state.reviewSentimentFilter = 'negative';
    state.reviewStatusFilter = 'pending';
    document.querySelectorAll('[data-rev-sentiment]').forEach((c) => {
      c.classList.toggle('active', c.dataset.revSentiment === 'negative');
    });
    document.getElementById('reviewStatusFilter').value = 'pending';
    loadReviews();
  });
  document.getElementById('openSingleReviewBtn')?.addEventListener('click', () => {
    document.getElementById('singleReviewModal').classList.add('open');
  });
  document.getElementById('singleReviewForm')?.addEventListener('submit', handleSingleReviewImport);
  document.getElementById('openBatchImportBtn')?.addEventListener('click', () => {
    document.getElementById('batchImportError').style.display = 'none';
    document.getElementById('batchImportModal').classList.add('open');
  });
  document.getElementById('fillSampleImportBtn')?.addEventListener('click', () => {
    document.getElementById('batchImportText').value = [
      '周先生|2|外卖送来比预计晚了十几分钟，面条稍微坨了，希望汤面分装再严实点|鱼籽炸酱面',
      '刘女士|5|鱼籽很香份量也足，蛋酒温热好喝，家里老人很喜欢|鱼籽炸酱面、蛋酒',
      '匿名食客30|3|味道不错，就是打包袋里少放了一双筷子|经典鲜肉炸酱面',
    ].join('\n');
  });
  document.getElementById('submitBatchImportBtn')?.addEventListener('click', handleBatchReviewImport);

  document.getElementById('reviewList')?.addEventListener('click', (e) => {
    const genBtn = e.target.closest('[data-gen-draft]');
    if (genBtn) {
      generateReviewDraft(Number(genBtn.dataset.genDraft));
      return;
    }
    const pubBtn = e.target.closest('[data-publish-review]');
    if (pubBtn) {
      publishReviewReply(Number(pubBtn.dataset.publishReview));
    }
  });

  // Tab 4 会员复购与提醒
  document.getElementById('selectAllMembers')?.addEventListener('change', (e) => {
    if (e.target.checked) {
      state.members.forEach((m) => state.selectedMemberIds.add(Number(m.id)));
    } else {
      state.selectedMemberIds.clear();
    }
    renderMemberTable();
  });
  document.getElementById('memberTableBody')?.addEventListener('change', (e) => {
    const cb = e.target.closest('[data-member-pick]');
    if (!cb) return;
    const id = Number(cb.dataset.memberPick);
    if (cb.checked) state.selectedMemberIds.add(id);
    else state.selectedMemberIds.delete(id);
    updateSelectedTargetLabel();
  });
  document.getElementById('memberTableBody')?.addEventListener('click', (e) => {
    const redeemBtn = e.target.closest('[data-admin-redeem]');
    if (redeemBtn) {
      redeemCouponFromAdmin(Number(redeemBtn.dataset.adminRedeem), Number(redeemBtn.dataset.couponId));
    }
  });
  document.getElementById('reminderForm')?.addEventListener('submit', handleSendReminder);
  document.getElementById('refreshLogsBtn')?.addEventListener('click', loadReminderLogs);
}

async function init() {
  initTheme();
  bindEvents();
  await Promise.all([loadHealth(), loadOverview()]);
  // 每 5 秒刷新一次概览与红点状态
  setInterval(() => {
    if (state.activeTab === 'overview') loadOverview();
  }, 5000);
}

init();
