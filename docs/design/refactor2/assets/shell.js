/* ==========================================================================
   QwenPaw Console — refactor2 外壳运行时
   --------------------------------------------------------------------------
   职责：渲染窗口标题栏 + 侧边栏（主视图 / 设置视图两套），并处理交互。
   规范：TraeWork Design System（交互与组件纪律）
         图标只用 TraeWork 本地 assets/icons（内联，见 icons.js）
   主题：仅浅色（TraeWork @light-only）
   ========================================================================== */

/* ==========================================================================
   图标水合
   静态 HTML 里的图标位置写成 <span data-ico="key" data-size="16"></span>，
   由本函数在 DOMContentLoaded 时替换为真实内联 SVG。
   （HTML 静态结构无法直接插值，shell.js 动态生成的模板则直接调 ico()）
   ========================================================================== */
function hydrateIcons(root) {
  const scope = root || document;
  scope.querySelectorAll('span[data-ico]').forEach(el => {
    const svg = ico(el.dataset.ico, parseInt(el.dataset.size, 10) || 16);
    if (svg) el.outerHTML = svg;
  });
}
window.hydrateIcons = hydrateIcons;

/* ==========================================================================
   侧边栏数据
   · 主视图导航：4 项高频入口（沿用 refactor-page 的平铺结构）
   · 设置视图：对齐 console/src/pages/SettingsCenter/index.tsx 的 SETTINGS_GROUPS
   ========================================================================== */
const SB_NAV = [
  { id: 'skills', label: '技能',       icon: 'tool',  href: null },
  { id: 'cron',   label: '定时任务',   icon: 'clock', href: 'cron-jobs.html' },
  { id: 'files',  label: '文件',       icon: 'folder',href: null },
  { id: 'agents', label: '智能体管理', icon: 'agent', href: null },
];

const SB_SETTINGS = [
  { group: '应用设置', items: [
    { id: 'general',    label: '通用',     icon: 'settings' },
    { id: 'nav',        label: '侧边栏',   icon: 'menu' },
  ]},
  { group: '智能体配置', items: [
    { id: 'channels',     label: '频道',     icon: 'channel' },
    { id: 'heartbeat',    label: '心跳',     icon: 'heartbeat' },
    { id: 'skills',       label: '技能',     icon: 'tool' },
    { id: 'tools',        label: '工具',     icon: 'sliders' },
    { id: 'mcp',          label: 'MCP',      icon: 'plugin' },
    { id: 'acp',          label: 'ACP',      icon: 'ai' },
    { id: 'agent-config', label: '运行配置', icon: 'sliders', href: 'agent-config.html' },
  ]},
  { group: '全局设置', items: [
    { id: 'agents',       label: '智能体管理',   icon: 'agent' },
    { id: 'models',       label: '模型',         icon: 'model', href: 'models.html' },
    { id: 'skill-pool',   label: '技能池',       icon: 'pool' },
    { id: 'environments', label: '环境变量',     icon: 'env' },
    { id: 'security',     label: '安全',         icon: 'shield' },
    { id: 'offload',      label: '工具后台策略', icon: 'sliders' },
    { id: 'token-usage',  label: 'Token 消耗',   icon: 'token' },
    { id: 'backups',      label: '备份',         icon: 'backup' },
    { id: 'debug',        label: '调试',         icon: 'debug' },
    { id: 'voice',        label: '语音转写',     icon: 'voice' },
  ]},
];

/* 时间分组（对齐 utils/sessionGrouping.ts 的 DateGroup） */
const SB_GROUPS = [
  ['pinned', '置顶'], ['today', '今天'],
  ['week', '7 天内'], ['month', '30 天内'], ['older', '更早'],
];

const SB_SESSIONS = [
  { id: 's1',  title: '产品路线图评审要点',           group: 'pinned', status: 'idle',    dirId: 'd1', pinned: true },
  { id: 's2',  title: '优化 Agent ReAct 模式折叠显示', group: 'today',  status: 'running', dirId: 'd2' },
  { id: 's3',  title: '侧边栏重设计方案讨论',          group: 'today',  status: 'idle',    dirId: 'd1', selected: true },
  { id: 's4',  title: '帮我写一份周报模板',            group: 'today',  status: 'idle',    dirId: 'd3' },
  { id: 's5',  title: '分析 PR 检视问题并制定修复清单', group: 'week',   status: 'idle',    dirId: 'd2' },
  { id: 's6',  title: '设计会话分享技术方案',          group: 'week',   status: 'idle',    dirId: 'd2' },
  { id: 's7',  title: '重构 refactor2 设计原型',       group: 'week',   status: 'idle',    dirId: 'd1' },
  { id: 's8',  title: '排查定时任务重复触发',          group: 'month',  status: 'idle',    dirId: 'd4' },
  { id: 's9',  title: '整理环境变量迁移清单',          group: 'month',  status: 'idle',    dirId: 'd4' },
  { id: 's10', title: '评估多模型路由策略',            group: 'month',  status: 'idle',    dirId: 'd3' },
  { id: 's11', title: 'QwenPaw Console 导航结构梳理',  group: 'older',  status: 'idle',    dirId: 'd2' },
  { id: 's12', title: '视觉走查：空态与加载态',        group: 'older',  status: 'idle',    dirId: 'd1' },
];

/* 目录分组（会话列表双粒度的第二种） */
const SB_DIRS = [
  { id: 'd1', name: '产品设计' },
  { id: 'd2', name: '工程实现' },
  { id: 'd3', name: '运营增长' },
  { id: 'd4', name: '默认工作区' },
];

/* 智能体（「新建对话」上方的选择器） */
const SB_AGENTS = [
  { id: 'qwenpaw', name: 'QwenPaw 助手' },
  { id: 'coder',   name: '代码助手' },
  { id: 'writer',  name: '写作助手' },
];

const SB_STATE = {
  view: 'app',          // 'app' | 'settings'
  activeKey: null,      // 主侧栏选中项
  activeSession: null,  // 会话选中项（点击切换，常驻高亮）
  settingsSel: null,    // 设置侧栏选中项
  activeAgent: 'qwenpaw', // 当前智能体
  collapsed: false,
  sessionMode: 'time',  // 'time' | 'dir'
  collapsedGroups: {},
  searchQuery: '',
  width: 240,          // 与 --layout-sidebar 默认值一致（TraeWork 侧栏规范）
};

/* ==========================================================================
   Toast（原型内占位反馈）
   ========================================================================== */
let toastHost;
function toast(msg) {
  if (!toastHost) {
    toastHost = document.createElement('div');
    toastHost.className = 'toast-host';
    document.body.appendChild(toastHost);
  }
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = `${ico('info', 16, 'toast__icon')}<span>${msg}</span>`;
  toastHost.appendChild(el);
  setTimeout(() => el.remove(), 2200);
}

/* ==========================================================================
   窗口标题栏
   --------------------------------------------------------------------------
   结构：左侧 = 折叠开关 + 搜索（并排） · 右侧 = 窗口控件
   按反馈移除了标题栏中间的页面话术文字（内容区已有面包屑与页面标题，
   顶栏再放一份属于重复信息），故不再有 winbar-page / winbar-divider。
   ========================================================================== */

function renderWinbar() {
  const mount = document.getElementById('winbarMount');
  if (!mount) return;
  const searching = !!SB_STATE.searchQuery;
  mount.innerHTML = `
    <header class="winbar">
      <div class="winbar-left">
        <!-- 折叠开关与搜索并排（搜索紧邻折叠按钮，右侧窗口控件独立） -->
        <div class="winbar-tools">
          <button class="ds-btn ds-btn--icon ds-btn--sm" id="wbToggle"
                  aria-label="${SB_STATE.collapsed ? '展开侧边栏' : '折叠侧边栏'}"
                  title="${SB_STATE.collapsed ? '展开侧边栏' : '折叠侧边栏'}">${ico('collapse', 16)}</button>
          ${searching
            ? `<input class="winbar-search" id="wbSearchInput" type="text"
                      placeholder="搜索会话…" value="${escapeAttr(SB_STATE.searchQuery)}" />`
            : `<button class="ds-btn ds-btn--icon ds-btn--sm" id="wbSearchBtn"
                      aria-label="搜索会话" title="搜索会话">${ico('search', 16)}</button>`}
        </div>
      </div>
      <div class="winbar-controls">
        <button class="winbar-btn" aria-label="最小化"><span style="width:10px;height:1px;background:currentColor;display:block"></span></button>
        <button class="winbar-btn" aria-label="最大化"><span style="width:10px;height:10px;border:1px solid currentColor;border-radius:1px;display:block"></span></button>
        <button class="winbar-btn is-close" aria-label="关闭">${ico('close', 14)}</button>
      </div>
    </header>`;

  const toggle = mount.querySelector('#wbToggle');
  if (toggle) toggle.addEventListener('click', () => {
    SB_STATE.collapsed = !SB_STATE.collapsed;
    renderSidebar();
    renderWinbar();
  });

  const sBtn = mount.querySelector('#wbSearchBtn');
  if (sBtn) sBtn.addEventListener('click', () => {
    SB_STATE.searchQuery = ' ';
    renderWinbar();
    const input = document.getElementById('wbSearchInput');
    if (input) { input.value = ''; input.focus(); }
  });

  const sInput = mount.querySelector('#wbSearchInput');
  if (sInput) {
    sInput.addEventListener('input', e => {
      // 搜索态不能走整块重渲染（会丢焦点），只做局部替换
      SB_STATE.searchQuery = e.target.value;
      if (!e.target.value) { rerender(); return; }
      rerender(false);
    });
    sInput.addEventListener('keydown', e => {
      if (e.key === 'Escape') { SB_STATE.searchQuery = ''; rerender(); }
    });
    // 光标置于末尾
    requestAnimationFrame(() => sInput.setSelectionRange(sInput.value.length, sInput.value.length));
  }
}

/* ==========================================================================
   侧边栏 · 主视图
   ========================================================================== */
function renderAppSidebar() {
  const q = SB_STATE.searchQuery.trim().toLowerCase();
  const pinned = SB_SESSIONS.filter(s => s.pinned);
  const isDirMode = SB_STATE.sessionMode === 'dir';
  const restSessions = SB_SESSIONS.filter(s => !s.pinned);
  let sessionsHtml = '';

  /* 视图切换：按钮 + 下拉菜单（用户 2026-10-14 裁决）
     按钮图标统一 lucide `list-filter`；菜单项为「图标 + 文字」，
     当前视图打勾。按钮位置：分区标题行末（与新建项目钮同侧）。 */
  const viewBtnHtml = `
          <button class="sb-view-btn" id="sbViewToggle" aria-haspopup="menu" aria-expanded="false"
                  aria-label="切换会话视图" title="切换会话视图">
            ${ico('listFilter', 14, 'sb-view-btn__ico')}
          </button>`;

  /* 置顶任务：独立分区，排在两种视图最上方。
     无置顶任务时整区隐藏（含标题）；标题前不再有图标，改为标题 + 内联统计数。
     统计数嵌套在 .sb-group-head__label 内部 —— 它跟随标题文字排布，
     不是右对齐元素（用户 2026-10-14 裁决，见 SIDEBAR-SPEC §3.6）。 */
  const pinnedHtml = pinned.length ? `
    <div class="sb-group-head">
      <span class="sb-group-head__label">置顶任务<span class="sb-group-head__count">(${pinned.length})</span></span>
    </div>
    <div class="sb-group-body">
      <div>${pinned.map(s => sessionRow(s)).join('')}</div>
    </div>` : '';

  if (q) {
    const hits = SB_SESSIONS.filter(s => s.title.toLowerCase().includes(q));
    sessionsHtml = `
      <div class="sb-group-head">
        <span class="sb-group-head__label">搜索结果<span class="sb-group-head__count">(${hits.length})</span></span>
      </div>
      ${hits.length ? hits.map(s => sessionRow(s)).join('') : ''}`;
  } else if (!isDirMode) {
    /* 列表视图：不按时间分组，置顶项已独立成区，其余会话原顺序平铺。
       行间2px 间距由 .sb-scroll--list 提供（项目视图不加）。 */
    sessionsHtml = pinnedHtml + `
      <div class="sb-group-head sb-view-head">
        <span class="sb-group-head__label">会话<span class="sb-group-head__count">(${restSessions.length})</span></span>
        <div class="sb-group-head__actions">${viewBtnHtml}</div>
      </div>
      ${restSessions.map(s => sessionRow(s)).join('')}`;
  } else {
    /* 项目视图：项目标题本身即可展开的菜单项（高 32px、圆角 8px、hover 高亮）。
       开合由文件夹图标形态表达；行内不加间距。
       分类标题统计数为项目总数；不展示「新建项目」钮（用户约束）——
       「新建会话」钮改挂在各项目行内，悬浮该行时出现在统计数原位。 */
    sessionsHtml = pinnedHtml + `
      <div class="sb-group-head sb-view-head">
        <span class="sb-group-head__label">项目<span class="sb-group-head__count">(${SB_DIRS.length})</span></span>
        <div class="sb-group-head__actions">${viewBtnHtml}</div>
      </div>` + SB_DIRS.map(d => {
      const items = SB_SESSIONS.filter(s => s.dirId === d.id && !s.pinned);
      const key = 'dir:' + d.id;
      const isCollapsed = !!SB_STATE.collapsedGroups[key];
      return `
        <div class="sb-dir ${isCollapsed ? '' : 'is-open'}" role="button" tabindex="0"
             data-sgroup="${key}" aria-expanded="${!isCollapsed}">
          ${ico(isCollapsed ? 'folder' : 'folderOpen', 16, 'sb-dir__ico')}
          <span class="sb-dir__name">${escapeHtml(d.name)}</span>
          <span class="sb-dir__count">${items.length}</span>
          <span class="sb-dir__new" data-new-in-dir="${escapeAttr(d.id)}"
                role="button" tabindex="0"
                aria-label="在「${escapeAttr(d.name)}」中新建会话"
                title="新建会话">${ico('messageCirclePlus', 14, 'sb-dir__new-ico')}</span>
        </div>
        <div class="sb-group-body ${isCollapsed ? 'is-collapsed' : ''}" data-sgroup-body="${key}">
          <div>
            ${items.length
              ? items.map(s => sessionRow(s, true)).join('')
              : `<div class="sb-dir-empty">此目录下暂无会话</div>`}
          </div>
        </div>`;
    }).join('');
  }

  const agent = SB_AGENTS.find(a => a.id === SB_STATE.activeAgent) || SB_AGENTS[0];

  return `
    <div class="sidebar-main">
      <!-- 智能体选择器：位于「新建对话」上方，点击展开下拉切换 -->
      <div class="sb-agent-wrap">
        <button class="sb-agent" id="sbAgent" aria-haspopup="menu" aria-expanded="false"
                aria-label="选择智能体" title="选择智能体">
          ${ico('agent', 16, 'sb-agent__ico')}
          <span class="sb-agent__name">${escapeHtml(agent.name)}</span>
          ${ico('chevronDown', 14, 'sb-agent__chev')}
        </button>
        <div class="sb-agent-pop" id="sbAgentPop" hidden></div>
      </div>

      <button class="sb-new sb-new--primary" id="sbNewChat">
        ${ico('messageCirclePlus', 16, 'sb-new__ico')}
        <span>新建对话</span>
      </button>

      <nav class="sb-nav">
        ${SB_NAV.map(item => `
          <button class="sb-nav__item ${SB_STATE.activeKey === item.id ? 'is-active' : ''}" data-nav="${item.id}">
            ${ico(item.icon, 16, 'sb-nav__ico')}
            <span>${escapeHtml(item.label)}</span>
          </button>`).join('')}
      </nav>

      <!-- 视图切换按钮在 .sb-scroll 内的分区标题行（见上方 viewBtnHtml）；
           下拉浮层由 renderSidebar 挂在 .sidebar 之外（同 gear-pop，见 HANDOVER §19.3） -->
      <div class="sb-scroll ${isDirMode ? 'sb-scroll--dir' : 'sb-scroll--list'}">
        ${sessionsHtml}
      </div>
    </div>`;
}

function sessionRow(s, nested) {
  const running = s.status === 'running';
  return `
    <div class="sb-session ${nested ? 'sb-session--nested' : ''} ${isSessionActive(s) ? 'is-active' : ''} ${s.pinned && !running ? 'is-pinned' : ''}"
         data-session="${s.id}" ${running ? 'data-running="true"' : ''}>
      ${nested ? '<span class="sb-session__lead" aria-hidden="true"></span>' : ''}
      <span class="sb-session__title">${escapeHtml(s.title)}</span>
      <!-- 行尾槽位：pin / loading / more 三者互斥占同一位置，显隐由 CSS 按状态切换 -->
      <span class="sb-session__actions">
        ${running
          ? `<span class="sb-spinner" role="status" aria-label="运行中">${ico('loaderCircle', 14, 'sb-spinner__ico')}</span>`
          : ''}
        ${s.pinned && !running ? ico('pin', 14, 'sb-session__pin') : ''}
        <button class="sb-session__btn" data-more="${s.id}" aria-label="更多">${ico('more', 14)}</button>
      </span>
    </div>`;
}

/* 会话选中态：点击即选中并保持（不再依赖数据里的 selected 静态字段） */
function isSessionActive(s) {
  return SB_STATE.activeSession ? SB_STATE.activeSession === s.id : !!s.selected;
}

/* ==========================================================================
   齿轮浮层定位
   --------------------------------------------------------------------------
   .gear-pop 用 position:fixed（挂在 .sidebar 之外，避免被 overflow:hidden 裁切），
   因此必须按按钮位置显式定位：左缘对齐按钮、向上展开、并做视口钳制。
   ========================================================================== */
function positionGearPop(anchor, pop) {
  const a = anchor.getBoundingClientRect();
  const GAP = 6;                                   // 按钮与菜单的间距
  // 先量菜单尺寸再定位（须在 hidden=false 之后测量）
  const mh = pop.offsetHeight, mw = pop.offsetWidth;
  let left = a.left;
  let top = a.top - mh - GAP;
  // 视口钳制：左右不出屏、顶部不为负
  if (left + mw > window.innerWidth - 8) left = window.innerWidth - mw - 8;
  if (left < 8) left = 8;
  if (top < 8) top = a.bottom + GAP;               // 上方不够则翻到下方
  pop.style.left = Math.round(left) + 'px';
  pop.style.top = Math.round(top) + 'px';
}

/* ==========================================================================
   视图切换下拉浮层定位
   --------------------------------------------------------------------------
   .sb-view-pop 用 position:fixed（挂在 .sidebar 之外，与 gear-pop 同理，
   见 HANDOVER §19.3），因此必须按按钮位置显式定位：
   右缘对齐按钮、向左对齐（不越出侧栏）、向下展开、并做视口钳制。
   ========================================================================== */
function positionViewPop(anchor, pop) {
  const a = anchor.getBoundingClientRect();
  const GAP = 4;
  const mh = pop.offsetHeight, mw = pop.offsetWidth;
  let left = a.right - mw;                 // 右缘对齐按钮
  let top = a.bottom + GAP;                // 按钮在标题行末，下方必有空间
  if (left < 8) left = 8;
  if (left + mw > window.innerWidth - 8) left = window.innerWidth - mw - 8;
  if (top + mh > window.innerHeight - 8) top = a.top - mh - GAP;  // 下方不足则翻到上方
  if (top < 8) top = Math.min(a.bottom + GAP, window.innerHeight - mh - 8);
  pop.style.left = Math.round(left) + 'px';
  pop.style.top = Math.round(top) + 'px';
}

/* ==========================================================================
   侧边栏 · 设置视图
   ========================================================================== */
function renderSettingsSidebar() {
  const q = SB_STATE.searchQuery.trim().toLowerCase();

  /* 搜索时跨组过滤，打平为「搜索结果 · N」 */
  let groups = SB_SETTINGS;
  if (q) {
    const flat = [];
    SB_SETTINGS.forEach(g => g.items.forEach(it => {
      if (it.label.toLowerCase().includes(q) || g.group.toLowerCase().includes(q)) {
        flat.push({ ...it, _group: g.group });
      }
    }));
    groups = [{ group: `搜索结果 · ${flat.length}`, items: flat }];
  }

  return `
    <div class="sidebar-main">
      <button class="sb-nav__item" id="sbBack" style="margin-top:var(--spacer-8)">
        ${ico('back', 16, 'sb-nav__ico')}
        <span>返回应用</span>
      </button>

      <div class="sb-scroll">
        ${groups.map(g => `
          <div class="sb-group-head">
            <span class="sb-group-head__label">${escapeHtml(g.group)}</span>
          </div>
          <div class="sb-nav">
            ${g.items.map(it => `
              <button class="sb-nav__item ${SB_STATE.settingsSel === it.id ? 'is-active' : ''}"
                      data-set="${it.id}" aria-current="${SB_STATE.settingsSel === it.id ? 'page' : 'false'}">
                ${ico(it.icon, 16, 'sb-nav__ico')}
                <span>${escapeHtml(it.label)}</span>
              </button>`).join('')}
          </div>
        `).join('')}
      </div>
    </div>`;
}

/* ==========================================================================
   侧边栏 · 统一渲染 + 事件绑定
   ========================================================================== */
function renderSidebar() {
  const mount = document.getElementById('sidebarMount');
  if (!mount) return;
  const sb = SB_STATE.view === 'settings' ? renderSettingsSidebar() : renderAppSidebar();

  mount.innerHTML = `
    <aside class="sidebar ${SB_STATE.collapsed ? 'is-collapsed' : ''}"
           style="width:${SB_STATE.collapsed ? '' : SB_STATE.width + 'px'}"
           aria-label="${SB_STATE.view === 'settings' ? '设置侧边栏' : '主侧边栏'}">
      ${sb}
      <div class="sidebar-foot">
        <button class="sb-user" id="sbGear" aria-label="账户与设置">
          <span class="ds-avatar ds-avatar--sm">QP</span>
          <span class="sb-user__meta">
            <span class="sb-user__name">QwenPaw</span>
            <span class="sb-user__role">本地工作区</span>
          </span>
          ${ico('settings', 16)}
        </button>
      </div>
      <div class="sidebar-resizer" id="sbResizer"></div>
    </aside>
    <!-- 浮层挂在 .sidebar 之外：.sidebar 有 overflow:hidden，
         放在内部会被裁切（底栏固定 40px 后菜单高度溢出侧栏） -->
    <div class="gear-pop" id="gearPop" hidden></div>
    <div class="sb-view-pop" id="sbViewPop" hidden></div>`;

  bindSidebarEvents();
  bindResizer();
}

/* 事件绑定（每次渲染后重绑，DOM 是整体替换的） */
function bindSidebarEvents() {
  const mount = document.getElementById('sidebarMount');

  const navBtn = mount.querySelector('#sbNewChat');
  if (navBtn) navBtn.addEventListener('click', () => toast('新建对话（原型占位）'));

  /* 智能体选择器：点击展开下拉，选中即切换当前智能体 */
  const agentBtn = mount.querySelector('#sbAgent');
  const agentPop = mount.querySelector('#sbAgentPop');
  if (agentBtn && agentPop) {
    agentBtn.addEventListener('click', () => {
      if (!agentPop.hidden) { agentPop.hidden = true; agentBtn.setAttribute('aria-expanded', 'false'); return; }
      const cur = SB_STATE.activeAgent;
      agentPop.innerHTML = `
        <div class="ds-menu" role="menu">
          ${SB_AGENTS.map(a => `
            <div class="ds-menu__item" data-agent="${a.id}" role="menuitemradio" aria-checked="${a.id === cur}">
              ${ico('agent', 16, 'ds-menu__icon')}
              <span class="sb-agent-opt__name">${escapeHtml(a.name)}</span>
              ${a.id === cur ? `<span class="sb-agent-opt__check">${ico('check', 14)}</span>` : ''}
            </div>`).join('')}
        </div>`;
      agentPop.hidden = false;
      agentBtn.setAttribute('aria-expanded', 'true');
      agentPop.querySelectorAll('[data-agent]').forEach(it => {
        it.addEventListener('click', () => {
          SB_STATE.activeAgent = it.dataset.agent;
          rerender(false);
        });
      });
    });
  }

  mount.querySelectorAll('[data-nav]').forEach(btn => {
    btn.addEventListener('click', () => {
      const item = SB_NAV.find(n => n.id === btn.dataset.nav);
      SB_STATE.activeKey = btn.dataset.nav;
      rerender(false);
      if (item && item.href) location.href = item.href;
      else if (item) toast(`「${item.label}」页面原型未包含在本次交付范围`);
    });
  });

  /* 设置项点击 → 进入对应页面
     1) 有 href 的项（如 models / agent-config）直接跳对应页面
     2) 无 href 的项跳 settings.html?sel=<id>，由该页读参数渲染内容面板
        —— 这样 agent-config、settings 等页面都能从设置侧栏进入，
           且从任意页面点设置项都有去处，不会出现「点了没反应」 */
  mount.querySelectorAll('[data-set]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.set;
      let item = null;
      SB_SETTINGS.forEach(g => g.items.forEach(it => { if (it.id === id) item = it; }));
      SB_STATE.settingsSel = id;

      if (item && item.href) {
        // 先更新选中态再跳转，避免跳转前闪烁
        rerender(false);
        location.href = item.href;
        return;
      }
      // 已在设置中心时：就地切换内容面板，不重载页面
      const onSettingsCenter = /settings\.html$/.test(location.pathname);
      if (onSettingsCenter && window.onSettingsSelect) {
        rerender(false);
        window.onSettingsSelect(id);
        return;
      }
      location.href = `settings.html?sel=${encodeURIComponent(id)}`;
    });
  });

  const back = mount.querySelector('#sbBack');
  if (back) back.addEventListener('click', () => {
    // 已显示主视图内容（会话/定时任务等）时，就地切回主侧栏；
    // 否则回会话页
    const onAppPage = /chat\.html|cron-jobs\.html$/.test(location.pathname);
    if (onAppPage) {
      SB_STATE.view = 'app';
      rerender(false);
    } else {
      location.href = 'chat.html';
    }
  });

  mount.querySelectorAll('[data-sgroup]').forEach(btn => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.sgroup;
      SB_STATE.collapsedGroups[key] = !SB_STATE.collapsedGroups[key];
      const open = !SB_STATE.collapsedGroups[key];
      // 纯 CSS 折叠：只改 class，不重建 DOM
      const body = mount.querySelector(`[data-sgroup-body="${CSS.escape(key)}"]`);
      if (body) body.classList.toggle('is-collapsed', !open);
      btn.classList.toggle('is-collapsed', !open);
      btn.setAttribute('aria-expanded', String(open));
      // 项目行：开合状态由 is-open 底色高亮承载；因已移除展开 chevron，
      // 需就地替换文件夹图标（闭合 folder / 打开 folderOpen）来表达开合 ——
      // 模板里的图标互换不会执行（DOM 未重建），故必须在此手动换。
      btn.classList.toggle('is-open', open);
      const icoEl = btn.querySelector('.sb-dir__ico');
      if (icoEl) icoEl.outerHTML = ico(open ? 'folderOpen' : 'folder', 16, 'sb-dir__ico');
    });
  });

  /* 视图切换（列表 ⇄ 项目）：按钮展开下拉菜单，选中项即切换 */
  const viewBtn = mount.querySelector('#sbViewToggle');
  const viewPop = mount.querySelector('#sbViewPop');
  if (viewBtn && viewPop) {
    viewBtn.addEventListener('click', () => {
      if (!viewPop.hidden) {
        viewPop.hidden = true;
        viewBtn.setAttribute('aria-expanded', 'false');
        return;
      }
      const cur = SB_STATE.sessionMode;
      viewPop.innerHTML = `
        <div class="ds-menu" role="menu">
          <div class="ds-menu__item" data-view="time" role="menuitemradio"
               aria-checked="${cur === 'time'}">
            ${ico('barList', 16, 'ds-menu__icon')}
            <span>列表视图</span>
            ${cur === 'time' ? `<span class="sb-view-opt__check">${ico('check', 14)}</span>` : ''}
          </div>
          <div class="ds-menu__item" data-view="dir" role="menuitemradio"
               aria-checked="${cur === 'dir'}">
            ${ico('folder', 16, 'ds-menu__icon')}
            <span>项目视图</span>
            ${cur === 'dir' ? `<span class="sb-view-opt__check">${ico('check', 14)}</span>` : ''}
          </div>
        </div>`;
      viewPop.hidden = false;
      viewBtn.setAttribute('aria-expanded', 'true');
      positionViewPop(viewBtn, viewPop);
      viewPop.querySelectorAll('[data-view]').forEach(it => {
        it.addEventListener('click', () => {
          viewPop.hidden = true;
          viewBtn.setAttribute('aria-expanded', 'false');
          if (SB_STATE.sessionMode === it.dataset.view) return;
          SB_STATE.sessionMode = it.dataset.view;
          rerender(false);
        });
      });
    });
  }

  /* 项目行内「新建会话」钮：必须阻止冒泡，否则会连带触发项目行的展开/收起。
     注：分类标题行的「新建项目」钮已按用户约束移除，故不再保留 [data-add-dir] 监听。 */
  mount.querySelectorAll('[data-new-in-dir]').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      const dir = SB_DIRS.find(d => d.id === btn.dataset.newInDir);
      toast(dir ? `在「${dir.name}」中新建会话（原型占位）` : '新建会话（原型占位）');
    });
    btn.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); btn.click(); }
    });
  });

  /* 注：会话行的「终止」按钮已按用户约束移除（运行中只展示 loading），
     故不再保留 [data-stop] 委托 —— 元素不存在时这段监听是死代码。 */
  mount.querySelectorAll('[data-more]').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      toast('会话操作菜单（原型占位）');
    });
  });
  mount.querySelectorAll('[data-session]').forEach(row => {
    row.addEventListener('click', () => {
      // 点击即选中并保持高亮；再次点击同一项不取消（会话始终有一个当前项）
      SB_STATE.activeSession = row.dataset.session;
      rerender(false);
      toast('切换会话（原型占位）');
    });
  });

  /* 齿轮菜单：向上展开（底栏在最下方） */
  const gear = mount.querySelector('#sbGear');
  const pop = mount.querySelector('#gearPop');
  if (gear && pop) {
    gear.addEventListener('click', () => {
      if (!pop.hidden) { pop.hidden = true; return; }
      pop.innerHTML = `
        <div class="ds-menu" role="menu">
          <div class="ds-menu__item" data-menu="settings">${ico('settings', 16, 'ds-menu__icon')}<span>设置中心</span><span class="ds-menu__shortcut">⌘,</span></div>
          <div class="ds-menu__item" data-menu="prefs">${ico('star', 16, 'ds-menu__icon')}<span>偏好设置</span></div>
          <div class="ds-menu__item" data-menu="keys">${ico('slash', 16, 'ds-menu__icon')}<span>快捷键</span></div>
          <div class="ds-menu__divider"></div>
          <div class="ds-menu__item" data-menu="about">${ico('info', 16, 'ds-menu__icon')}<span>关于</span><span class="ds-menu__shortcut">v1.0</span></div>
        </div>`;
      pop.hidden = false;
      /* position:fixed 下需显式定位：贴按钮左缘、向上展开，
         并做视口边界钳制，避免菜单超出屏幕 */
      positionGearPop(gear, pop);
      pop.querySelectorAll('[data-menu]').forEach(it => {
        it.addEventListener('click', () => {
          pop.hidden = true;
          if (it.dataset.menu === 'settings') {
            // 进入设置：切到设置侧栏视图，跳设置中心首页
            SB_STATE.view = 'settings';
            SB_STATE.settingsSel = 'general';
            if (/settings\.html$/.test(location.pathname)) {
              if (window.onSettingsSelect) window.onSettingsSelect('general');
              rerender(false);
            } else {
              location.href = 'settings.html';
            }
          } else {
            toast(`「${it.textContent.trim()}」为原型占位`);
          }
        });
      });
    });
  }
}

/* 点击浮层外部关闭（mousedown 而非 blur —— blur 早于 click，会吞掉第一次点击）。
   挂在 document 上一次性绑定，避免每次重渲染重复注册监听 */
document.addEventListener('mousedown', e => {
  const gearPop = document.getElementById('gearPop');
  const gearBtn = document.getElementById('sbGear');
  if (gearPop && !gearPop.hidden && !gearPop.contains(e.target) && (!gearBtn || !gearBtn.contains(e.target))) {
    gearPop.hidden = true;
  }
  const agentPop = document.getElementById('sbAgentPop');
  const agentBtn = document.getElementById('sbAgent');
  if (agentPop && !agentPop.hidden && !agentPop.contains(e.target) && (!agentBtn || !agentBtn.contains(e.target))) {
    agentPop.hidden = true;
    if (agentBtn) agentBtn.setAttribute('aria-expanded', 'false');
  }
  const viewPop = document.getElementById('sbViewPop');
  const viewBtn = document.getElementById('sbViewToggle');
  if (viewPop && !viewPop.hidden && !viewPop.contains(e.target) && (!viewBtn || !viewBtn.contains(e.target))) {
    viewPop.hidden = true;
    if (viewBtn) viewBtn.setAttribute('aria-expanded', 'false');
  }
});

/* 侧栏拖拽调宽 240–360px（pointer events + setPointerCapture） */
function bindResizer() {
  const resizer = document.querySelector('#sbResizer');
  const sidebar = document.querySelector('.sidebar');
  if (!resizer || !sidebar) return;

  resizer.addEventListener('pointerdown', e => {
    e.preventDefault();
    resizer.setPointerCapture(e.pointerId);
    sidebar.classList.add('is-dragging');
    const startX = e.clientX;
    const startW = SB_STATE.width;

    const onMove = ev => {
      /* 拖拽范围读自 CSS 令牌，保证与 TraeWork 侧栏规范单一真源 */
      const MIN = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--layout-sidebar-min'), 10) || 200;
      const MAX = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--layout-sidebar-max'), 10) || 300;
      const next = Math.min(MAX, Math.max(MIN, startW + (ev.clientX - startX)));
      SB_STATE.width = next;
      sidebar.style.width = next + 'px';
    };
    const onUp = ev => {
      resizer.releasePointerCapture(ev.pointerId);
      sidebar.classList.remove('is-dragging');
      resizer.removeEventListener('pointermove', onMove);
      resizer.removeEventListener('pointerup', onUp);
    };
    resizer.addEventListener('pointermove', onMove);
    resizer.addEventListener('pointerup', onUp);
  });
}

/* 定位 resizer 到侧栏右缘 */
function positionResizer() {
  const sidebar = document.querySelector('.sidebar');
  const resizer = document.querySelector('.sidebar-resizer');
  if (!sidebar || !resizer || !sidebar.offsetParent) return;
  const rect = sidebar.getBoundingClientRect();
  resizer.style.left = (rect.right - 3) + 'px';
  resizer.style.top = '0';
  resizer.style.height = '100%';
  resizer.style.position = 'fixed';
}

/* ==========================================================================
   重渲染入口
   rerender(withWinbar=true)：默认连窗口栏一起重建
   ========================================================================== */
function rerender(withWinbar = true) {
  if (withWinbar) renderWinbar();
  renderSidebar();
  positionResizer();
  window.dispatchEvent(new Event('shell:rendered'));
}

/* ==========================================================================
   工具
   ========================================================================== */
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function escapeAttr(s) { return escapeHtml(s); }

/* ==========================================================================
   对外接口
   ========================================================================== */
function initShell(activeKey, opts) {
  opts = opts || {};
  SB_STATE.activeKey = activeKey || null;
  if (opts.view) SB_STATE.view = opts.view;
  if (opts.settingsSel !== undefined) SB_STATE.settingsSel = opts.settingsSel;
  /* 注：opts.windowTitle 已随顶栏话术移除而废弃，保留参数位仅为兼容既有调用 */
  /* 静态 HTML 中的图标占位符在此统一水合（动态模板走 ico() 本身） */
  hydrateIcons();
  rerender(true);
  window.addEventListener('resize', positionResizer);
}

/* ==========================================================================
   全局交互：Esc 关闭搜索态
   ========================================================================== */
document.addEventListener('keydown', e => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    SB_STATE.searchQuery = ' ';
    renderWinbar();
    const input = document.getElementById('wbSearchInput');
    if (input) { input.value = ''; input.focus(); }
  }
  if (e.key === 'Escape' && SB_STATE.searchQuery) {
    SB_STATE.searchQuery = '';
    rerender(true);
  }
});
