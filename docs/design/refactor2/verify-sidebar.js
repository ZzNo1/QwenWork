/* ==========================================================================
   侧边栏规范验证脚本（对应 SIDEBAR-SPEC.md §9 自查清单）
   --------------------------------------------------------------------------
   用法：
     1) cd docs/design && python -m http.server 8899 --bind 127.0.0.1 &
     2) NODE_PATH=<node>/workspace/node_modules node verify-sidebar.js
   断言失败会以非 0 退出码结束，便于接入 CI。
   ========================================================================== */
const { chromium } = require('playwright-core');

const BASE = 'http://127.0.0.1:8899/refactor2';
const PAGES = ['chat', 'cron-jobs', 'models', 'agent-config', 'settings'];
/* 设置侧栏页没有 .sb-nav / .sb-new，相关断言按页跳过 */
const APP_SIDEBAR_PAGES = ['chat', 'cron-jobs'];

let total = 0;
let failed = 0;
const ok = (cond, msg) => {
  total++;
  if (!cond) failed++;
  console.log((cond ? 'PASS  ' : 'FAIL  ') + msg);
};

/* 一次性量测页面，返回所有断言所需数据 */
async function probe(pg) {
  return pg.evaluate(() => {
    const el = s => document.querySelector(s);
    const els = s => [...document.querySelectorAll(s)];
    const cs = (e, prop) => (e ? getComputedStyle(e)[prop] : null);
    const rect = e => (e ? e.getBoundingClientRect() : null);
    const rgb = e => {
      const m = cs(e, 'backgroundColor')?.match(/\d+/g);
      return m ? m.map(Number) : null;
    };
    const one = v => [...new Set(v)];
    const rowSel = '.sb-new,.sb-nav__item,.sb-session,.sb-dir,.sb-user,.sb-agent';

    const sidebar = el('.sidebar');
    const main = el('.main');
    const svgs = els('.sidebar svg');

    return {
      /* §9-1/2/3/4 行基元 */
      rowHeights: one(els(rowSel).map(e => cs(e, 'height'))),
      rowRadii: one(els(rowSel).map(e => cs(e, 'borderRadius'))),
      rowPadLeft: one(els(rowSel).map(e => cs(e, 'paddingLeft'))),
      rowGaps: one(els(rowSel).map(e => cs(e, 'columnGap'))),

      /* §9-5 */
      navMarginBottom: cs(el('.sb-nav'), 'marginBottom'),
      /* §9-6 */
      dirCountPadRight: cs(el('.sb-dir__count'), 'paddingRight'),
      /* §9-7 垂直线 */
      iconXs: one(els('.sb-new__ico,.sb-nav__ico,.sb-dir__ico,.sb-agent__ico')
        .map(e => Math.round(rect(e).x)).filter(Number.isFinite)),
      /* §9-8 标题 x */
      listTitleX: one(els('.sb-session:not(.sb-session--nested) .sb-session__title')
        .map(e => Math.round(rect(e).x))),
      nestedTitleX: one(els('.sb-session--nested .sb-session__title')
        .map(e => Math.round(rect(e).x))),
      navIcoX: rect(el('.sb-nav__ico')) ? Math.round(rect(el('.sb-nav__ico')).x) : null,
      /* §9-9 底色 */
      sidebarBg: cs(sidebar, 'backgroundColor'),
      winbarBg: cs(el('.winbar'), 'backgroundColor'),
      mainBg: cs(main, 'backgroundColor'),
      /* §9-15 页面卡左边框（侧栏与内容区的唯一分界） */
      mainBorderLeft: cs(main, 'borderLeftWidth') + ' ' + cs(main, 'borderLeftStyle'),
      /* §9-16 底栏顶部分隔线应已移除 */
      footBoxShadow: cs(el('.sidebar-foot'), 'boxShadow'),
      footBorderTop: cs(el('.sidebar-foot'), 'borderTopWidth'),
      /* §9-3 分区标题行内边距 */
      groupHeadPadding: cs(el('.sb-group-head'), 'padding'),
      /* §9-4 新建对话图标应为 message-circle-plus（3 条 path） */
      newChatIconPaths: el('.sb-new svg') ? el('.sb-new svg').querySelectorAll('path').length : null,
      /* §9-24 滚动条 hover 显隐 */
      scrollbarColorOff: cs(el('.sb-scroll'), 'scrollbarColor'),
      /* §9-5 会话行间距 */
      sessionGapList: (() => {
        const rows = els('.sb-session:not(.sb-session--nested)');
        const tops = rows.map(e => Math.round(rect(e).top));
        const gaps = [];
        for (let i = 1; i < tops.length; i++) {
          const d = tops[i] - tops[i - 1];
          if (d < 50) gaps.push(d);          // 排除跨分区间隔
        }
        return [...new Set(gaps)];
      })(),
      scrollModifier: el('.sb-scroll') ? el('.sb-scroll').className : null,
      /* §9-6/7/8 分区标题结构与统计数 */
      groupHeads: els('.sb-group-head').map(h => {
        const label = h.querySelector('.sb-group-head__label');
        const cnt = h.querySelector('.sb-group-head__count');
        return {
          // label 的 textContent 现在包含内联统计数，故标题名取首个文本节点
          label: (label?.firstChild?.textContent || '').trim(),
          fullLabelText: label?.textContent.trim() || '',
          count: cnt?.textContent.trim() || null,
          // 统计数必须是 label 的后代（内联），而非同级兄弟（右对齐）
          countInline: !!(cnt && label && label.contains(cnt)),
          countColor: cnt ? getComputedStyle(cnt).color : null,
          color: getComputedStyle(h).color,
          leadingIcon: !!(h.firstElementChild && h.firstElementChild.tagName === 'svg'),
        };
      }),
      /* §9-10 底栏 */
      footH: cs(el('.sidebar-foot'), 'height'),
      footPad: cs(el('.sidebar-foot'), 'padding'),
      footUserH: cs(el('.sb-user'), 'height'),
      footBottom: rect(el('.sidebar-foot')) ? Math.round(rect(el('.sidebar-foot')).bottom) : null,
      viewportH: window.innerHeight,
      mainMarginLeft: cs(main, 'marginLeft'),
      mainLeft: main ? Math.round(rect(main).left) : null,
      sidebarRight: sidebar ? Math.round(rect(sidebar).right) : null,
      /* §9-11/12 */
      chev: document.querySelectorAll('.sb-dir__chev').length,
      /* §9-6 项目标题文字色 */
      dirNameColor: el('.sb-dir__name') ? getComputedStyle(el('.sb-dir__name')).color : null,
      dirOpenBg: cs(el('.sb-dir'), 'backgroundColor'),
      /* §9-13/14 */
      activeCount: document.querySelectorAll('.sb-session.is-active').length,
      scrollOverflowY: cs(el('.sb-scroll'), 'overflowY'),
      /* §9-16 */
      stopBtnCount: document.querySelectorAll('[data-stop]').length,
      /* §9-19 */
      legacyFillIcons: svgs.filter(s => s.getAttribute('viewBox') === '0 0 16 16').length,
      lucideIcons: svgs.filter(s => s.getAttribute('viewBox') === '0 0 24 24').length,
      unhydratedIcons: document.querySelectorAll('span[data-ico]').length,
      /* §9-21 */
      brandPurpleUsage: (() => {
        const purple = 'rgb(75, 63, 227)';
        const rows = els('.sb-nav__item.is-active,.sb-session.is-active,.sb-dir');
        return rows.filter(r => {
          const bg = cs(r, 'backgroundColor'), col = cs(r, 'color');
          return bg === purple || col === purple;
        }).length;
      })(),
      /* §9-20 */
      horizontalOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    };
  });
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });

  for (const name of PAGES) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const pageErrors = [];
    const consoleErrors = [];
    const httpErrors = [];
    page.on('pageerror', e => pageErrors.push(e.message));
    page.on('console', m => {
      // favicon 404 是浏览器自动请求，与页面无关
      if (m.type() === 'error' && !/favicon\.ico/.test(m.location().url || '')) consoleErrors.push(m.text());
    });
    page.on('response', r => {
      if (r.status() >= 400 && !/favicon\.ico/.test(r.url())) httpErrors.push(r.status() + ' ' + r.url());
    });

    await page.goto(`${BASE}/pages/${name}.html`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(700);

    const r = await probe(page);
    const isApp = APP_SIDEBAR_PAGES.includes(name);
    console.log(`\n===== ${name} =====`);

    ok(pageErrors.length === 0, `§9-20 无 pageerror ${JSON.stringify(pageErrors).slice(0, 80)}`);
    ok(consoleErrors.length === 0, `§9-20 无 console error ${JSON.stringify(consoleErrors).slice(0, 80)}`);
    ok(httpErrors.length === 0, `§9-20 无 4xx/5xx ${JSON.stringify(httpErrors).slice(0, 80)}`);

    const allowedH = ['32px', '40px']; // 40px = 底栏用户行（§3.5）
    ok(r.rowHeights.every(h => allowedH.includes(h)) && r.rowHeights.includes('32px'),
      `§9-1 行高仅 32px（+底栏用户行 40px）-> ${JSON.stringify(r.rowHeights)}`);
    ok(r.rowRadii.length === 1 && r.rowRadii[0] === '8px', `§9-2 所有行圆角 8px -> ${JSON.stringify(r.rowRadii)}`);
    ok(r.rowPadLeft.length === 1 && r.rowPadLeft[0] === '10px', `§9-3 水平内边距 10px -> ${JSON.stringify(r.rowPadLeft)}`);
    ok(r.rowGaps.length === 1 && r.rowGaps[0] === '8px', `§9-4 图文 gap 8px -> ${JSON.stringify(r.rowGaps)}`);

    if (isApp) ok(r.navMarginBottom === '0px', `§9-10 .sb-nav margin-bottom 0 -> ${r.navMarginBottom}`);

    ok(r.footH === '48px', `§9-16 底栏总高 48px -> ${r.footH}`);
    ok(r.footPad === '0px 8px 8px', `§9-16 底栏 padding 0 8px 8px -> ${r.footPad}`);
    ok(r.footUserH === '40px', `§9-16 底栏用户行 40px -> ${r.footUserH}`);
    ok(Math.abs(r.footBottom - r.viewportH) < 1, `§9-16 底栏贴视口底 -> ${r.footBottom}/${r.viewportH}`);

    ok(r.iconXs.length === 1, `§9-12 图标垂直线单一取值 -> ${JSON.stringify(r.iconXs)}`);
    /* §9-19「列表视图会话标题 x」是会话列表的垂直线纪律，
       仅适用于主视图（chat / cron-jobs）。设置视图侧栏是分类菜单，
       本就没有 .sb-session 行（智能体选择器用 .sb-agent 行基元），故按页跳过。 */
    if (isApp) ok(r.listTitleX.length === 1, `§9-13 列表会话标题 x 单一取值 -> ${JSON.stringify(r.listTitleX)}`);

    ok(r.sidebarBg === 'rgb(255, 255, 255)', `§9-14 侧栏 #FFFFFF -> ${r.sidebarBg}`);
    ok(r.winbarBg === 'rgb(255, 255, 255)', `§9-14 顶栏 #FFFFFF -> ${r.winbarBg}`);
    ok(r.mainBorderLeft.startsWith('1px solid'), `§9-15 页面卡左边框存在 -> ${r.mainBorderLeft}`);

    if (isApp) ok(r.sessionGapList.length === 1 && r.sessionGapList[0] === 34,
      `§9-5 列表视图会话行间距 2px（行距 34）-> ${JSON.stringify(r.sessionGapList)}`);

    if (isApp) {
      ok(r.groupHeads.length >= 1, `§9-7 存在分区标题 -> ${r.groupHeads.length}`);
      ok(r.groupHeads.every(h => h.leadingIcon === false), `§9-7 分区标题前无图标 -> ${JSON.stringify(r.groupHeads.filter(h => h.leadingIcon).map(h => h.label))}`);
      ok(r.groupHeads.every(h => h.color === 'rgb(98, 101, 104)'), `§9-6 分区标题色 --text-secondary -> ${JSON.stringify([...new Set(r.groupHeads.map(h => h.color))])}`);
      ok(r.groupHeads.some(h => h.label === '置顶任务' && h.count === '(1)'), `§9-1 置顶任务统计数 (1) -> ${JSON.stringify(r.groupHeads)}`);
      ok(r.groupHeads.some(h => h.label === '会话' && h.count === '(11)'), `§9-1 会话统计数 (11) -> ${JSON.stringify(r.groupHeads)}`);
      ok(r.groupHeads.every(h => h.count === null || h.countColor === h.color), `§9-2 统计数色与标题一致 -> ${JSON.stringify(r.groupHeads.map(h => [h.count, h.countColor]))}`);
      ok(r.groupHeads.every(h => h.count === null || h.countInline),
        `§9-2 统计数内联在标题内（非右对齐兄弟节点）-> ${JSON.stringify(r.groupHeads.map(h => [h.label, h.countInline]))}`);
      ok(r.groupHeads.filter(h => h.count).every(h => h.fullLabelText === h.label + h.count),
        `§9-2 统计数紧跟标题文字 -> ${JSON.stringify(r.groupHeads.filter(h => h.count).map(h => h.fullLabelText))}`);
      ok(r.groupHeadPadding === '12px 4px 4px 10px', `§9-3 分区标题 padding 12/4/4/10 -> ${r.groupHeadPadding}`);
    }

    if (isApp) ok(r.newChatIconPaths === 3, `§9-4 新建对话图标为 message-circle-plus（3 path）-> ${r.newChatIconPaths}`);
    ok(r.footBoxShadow === 'none', `§9-16 底栏无 top 分隔线 -> ${r.footBoxShadow}`);
    ok(r.footBorderTop === '0px', `§9-16 底栏 border-top 0 -> ${r.footBorderTop}`);

    const chevCount = await page.evaluate(() => document.querySelectorAll('.sb-dir__chev').length);
    ok(chevCount === 0, `§9-17 项目行无 chevron -> ${chevCount}`);

    ok(r.mainMarginLeft === '0px' && r.mainLeft === r.sidebarRight,
      `§9-15 页面卡左缘贴侧栏 -> main ${r.mainLeft} / sidebar ${r.sidebarRight}`);

    ok(r.activeCount <= 1, `§9-20 选中项至多 1 个 -> ${r.activeCount}`);
    ok(r.scrollOverflowY === 'auto', `§9-24 .sb-scroll 滚动 -> ${r.scrollOverflowY}`);
    ok(r.stopBtnCount === 0, `§9-22 列表无终止按钮 -> ${r.stopBtnCount}`);

    ok(r.legacyFillIcons === 0, `§9-26 无实心旧图标 -> ${r.legacyFillIcons}`);
    ok(r.unhydratedIcons === 0, `§9-26 无未水合图标占位 -> ${r.unhydratedIcons}`);
    ok(r.brandPurpleUsage === 0, `§9-29 选中态零品牌紫 -> ${r.brandPurpleUsage}`);
    ok(r.horizontalOverflow === false, `§9-27 无横向溢出`);

    await page.close();
  }

  /* 交互断言（仅主侧栏页）：悬浮/选中/pin 互斥/折叠 */
  console.log('\n===== 交互断言（chat）=====');
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(`${BASE}/pages/chat.html`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(700);

  // §9-13 悬浮
  const target = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('.sb-session:not(.sb-session--nested)')];
    const el = rows.find(x => !x.classList.contains('is-active'));
    const b = el.getBoundingClientRect();
    return { id: el.dataset.session, x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2) };
  });
  await page.mouse.move(target.x, target.y);
  await page.waitForTimeout(400);
  const hover = await page.evaluate(id => {
    const cs = getComputedStyle(document.querySelector(`.sb-session[data-session="${id}"]`));
    return cs.backgroundColor;
  }, target.id);
  ok(hover === 'rgba(115, 115, 115, 0.08)', `§9-13 悬浮 = neutral .08 -> ${hover}`);

  // §9-14 选中持久
  await page.mouse.click(target.x, target.y);
  await page.waitForTimeout(400);
  const selected = await page.evaluate(id => {
    const el = document.querySelector(`.sb-session[data-session="${id}"]`);
    const cs = getComputedStyle(el);
    return { active: el.classList.contains('is-active'), bg: cs.backgroundColor, fw: cs.fontWeight };
  }, target.id);
  ok(selected.active, `§9-14 点击后选中`);
  ok(selected.bg === 'rgba(115, 115, 115, 0.12)', `§9-14 选中 = neutral .12 -> ${selected.bg}`);
  ok(selected.fw === '500', `§9-14 选中字重 500 -> ${selected.fw}`);
  await page.mouse.move(700, 600);
  await page.waitForTimeout(400);
  const kept = await page.evaluate(id =>
    document.querySelector(`.sb-session[data-session="${id}"]`).classList.contains('is-active'), target.id);
  ok(kept, `§9-14 鼠标移开后选中保持`);

  // §9-15 pin / more 互斥
  const pinRow = await page.evaluate(() => {
    const el = document.querySelector('.sb-session.is-pinned');
    const b = el.getBoundingClientRect();
    return { id: el.dataset.session, x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2) };
  });
  const pinIdle = await page.evaluate(id => {
    const el = document.querySelector(`.sb-session[data-session="${id}"]`);
    const p = el.querySelector('.sb-session__pin'), m = el.querySelector('[data-more]');
    return {
      pin: getComputedStyle(p).display !== 'none',
      more: getComputedStyle(m).display !== 'none',
      pinRight: Math.round(p.getBoundingClientRect().right),
      rowRight: Math.round(el.getBoundingClientRect().right),
    };
  }, pinRow.id);
  ok(pinIdle.pin && !pinIdle.more, `§9-15 置顶常态 pin 显示 / more 隐藏`);
  ok(Math.abs(pinIdle.rowRight - 10 - pinIdle.pinRight) <= 2,
    `§9-15 pin 贴行末(10px) -> ${pinIdle.pinRight} vs ${pinIdle.rowRight}`);

  await page.mouse.move(pinRow.x, pinRow.y);
  await page.waitForTimeout(400);
  const pinHover = await page.evaluate(id => {
    const el = document.querySelector(`.sb-session[data-session="${id}"]`);
    const p = el.querySelector('.sb-session__pin'), m = el.querySelector('[data-more]');
    return {
      pin: getComputedStyle(p).display !== 'none',
      more: getComputedStyle(m).display !== 'none',
      moreRight: Math.round(m.getBoundingClientRect().right),
      rowRight: Math.round(el.getBoundingClientRect().right),
    };
  }, pinRow.id);
  ok(!pinHover.pin && pinHover.more, `§9-15 悬浮时 pin 让位 more`);
  ok(pinHover.moreRight === pinIdle.pinRight, `§9-15 more 与 pin 同位置 -> ${pinHover.moreRight}/${pinIdle.pinRight}`);

  // §9-16 运行中
  const running = await page.evaluate(() => {
    const el = document.querySelector('.sb-session[data-running]');
    const s = el.querySelector('.sb-spinner'), m = el.querySelector('[data-more]');
    return {
      spin: !!s && getComputedStyle(s).display !== 'none',
      spinHasIcon: !!(s && s.querySelector('svg')),
      more: getComputedStyle(m).display !== 'none',
      opacity: getComputedStyle(el.querySelector('.sb-session__actions')).opacity,
    };
  });
  ok(running.spin && running.spinHasIcon, `§9-16 运行中 loading 可见且含图标`);
  ok(!running.more, `§9-16 运行中 more 不出现`);
  ok(running.opacity === '1', `§9-16 运行中操作区常驻 -> ${running.opacity}`);

  // §9-23 视图下拉菜单
  const viewBtnPt = await page.evaluate(() => {
    const b = document.querySelector('#sbViewToggle').getBoundingClientRect();
    return { x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2) };
  });
  const btnIcon = await page.evaluate(() => {
    const svg = document.querySelector('#sbViewToggle svg');
    return svg ? svg.getAttribute('viewBox') : null;
  });
  ok(btnIcon === '0 0 24 24', `§9-23 视图切换钮为 lucide 图标 -> ${btnIcon}`);

  await page.mouse.click(viewBtnPt.x, viewBtnPt.y);
  await page.waitForTimeout(400);
  const menu = await page.evaluate(() => {
    const pop = document.querySelector('#sbViewPop');
    if (!pop || pop.hidden) return null;
    const r = pop.getBoundingClientRect();
    return {
      items: [...pop.querySelectorAll('[data-view]')].map(i => i.textContent.trim()),
      icons: [...pop.querySelectorAll('[data-view] svg')].length,
      checks: pop.querySelectorAll('.sb-view-opt__check').length,
      inViewport: r.left >= 0 && r.right <= window.innerWidth && r.top >= 0 && r.bottom <= window.innerHeight,
      expanded: document.querySelector('#sbViewToggle').getAttribute('aria-expanded'),
    };
  });
  ok(!!menu, '§9-23 点击按钮展开下拉菜单');
  if (menu) {
    ok(menu.items.length === 2, `§9-23 两个选项 -> ${JSON.stringify(menu.items)}`);
    ok(menu.items.some(t => t.includes('列表视图')), '§9-23 含「列表视图」');
    ok(menu.items.some(t => t.includes('项目视图')), '§9-23 含「项目视图」');
    ok(menu.icons === 3, `§9-23 2 个选项图标 + 当前项 1 个勾 -> ${menu.icons}`);
    ok(menu.checks === 1, `§9-23 仅当前项打勾 -> ${menu.checks}`);
    ok(menu.inViewport, '§9-23 浮层完整在视口内');
    ok(menu.expanded === 'true', '§9-23 aria-expanded=true');
  }

  await page.mouse.click(700, 600);
  await page.waitForTimeout(400);
  const closed = await page.evaluate(() => ({
    hidden: document.getElementById('sbViewPop').hidden,
    expanded: document.querySelector('#sbViewToggle').getAttribute('aria-expanded'),
  }));
  ok(closed.hidden && closed.expanded === 'false', `§9-23 点击外部关闭 + aria 复位 -> ${JSON.stringify(closed)}`);

  await page.mouse.click(viewBtnPt.x, viewBtnPt.y);
  await page.waitForTimeout(300);
  const modeBefore = await page.evaluate(() => SB_STATE.sessionMode);
  await page.evaluate(() => document.querySelector('[data-view="time"]').click());
  await page.waitForTimeout(400);
  const modeAfter = await page.evaluate(() => SB_STATE.sessionMode);
  ok(modeBefore === modeAfter, `§9-23 选中当前视图不切换 -> ${modeBefore}/${modeAfter}`);
  ok(await page.evaluate(() => document.getElementById('sbViewPop').hidden), '§9-23 选中后菜单关闭');

  // §9-6/8/18 项目视图：统计数、展开态无高亮、间距、文字色、嵌套缩进
  await page.evaluate(() => { document.querySelector('[data-view="dir"]').click(); });
  await page.waitForTimeout(600);
  const dirView = await page.evaluate(() => {
    const cs = (e, p) => (e ? getComputedStyle(e)[p] : null);
    const r = e => (e ? e.getBoundingClientRect() : null);
    const d = document.querySelector('.sb-dir');
    const n = document.querySelector('.sb-session--nested');
    return {
      heads: [...document.querySelectorAll('.sb-group-head')].map(h => ({
        label: (h.querySelector('.sb-group-head__label')?.firstChild?.textContent || '').trim(),
        count: h.querySelector('.sb-group-head__count')?.textContent.trim() || null,
      })),
      headsActions: (() => {
        const h = [...document.querySelectorAll('.sb-group-head')]
          .find(x => x.querySelector('.sb-group-head__label')?.textContent.trim() === '项目');
        return h ? [...h.querySelectorAll('.sb-group-head__actions button')].map(b => b.getAttribute('aria-label')) : [];
      })(),
      openBg: cs(d, 'backgroundColor'),
      chev: document.querySelectorAll('.sb-dir__chev').length,
      countPadRight: cs(d && d.querySelector('.sb-dir__count'), 'paddingRight'),
      dirGap: cs(d, 'columnGap'),
      dirH: cs(d, 'height'),
      dirNameColor: cs(d && d.querySelector('.sb-dir__name'), 'color'),
      dirIcoColor: cs(d && d.querySelector('.sb-dir__ico'), 'color'),
      newBtnDisplay: cs(d && d.querySelector('.sb-dir__new'), 'display'),
      dirIcoX: d ? Math.round(r(d.querySelector('.sb-dir__ico')).x) : null,
      sessionMarginBottom: cs(document.querySelector('.sb-session'), 'marginBottom'),
      scrollClass: document.querySelector('.sb-scroll').className,
      nestedTitleX: n ? Math.round(r(n.querySelector('.sb-session__title')).x) : null,
    };
  });
  ok(dirView.openBg === 'rgba(0, 0, 0, 0)', `§9-18 项目展开态无高亮 -> ${dirView.openBg}`);
  ok(dirView.chev === 0, `§9-17 项目行无 chevron（项目视图）-> ${dirView.chev}`);
  ok(dirView.countPadRight === '4px', `§9-11 项目统计数 padding-right 4px -> ${dirView.countPadRight}`);
  ok(dirView.dirGap === '8px' && dirView.dirH === '32px', `§9-1/4 项目行 32px + gap 8px -> ${dirView.dirH}/${dirView.dirGap}`);
  ok(dirView.dirNameColor === 'rgb(98, 101, 104)', `§9-6 项目标题 secondary -> ${dirView.dirNameColor}`);
  ok(dirView.dirIcoColor === dirView.dirNameColor,
    `§9-5 项目图标色 == 标题色 -> ${dirView.dirIcoColor}`);
  ok(dirView.heads.some(h => h.label === '项目' && h.count === '(4)'),
    `§9-6 项目分类标题行展示项目总数 -> ${JSON.stringify(dirView.heads)}`);
  ok(dirView.newBtnDisplay === 'none', `§9-5 未悬浮时新建会话钮隐藏 -> ${dirView.newBtnDisplay}`);
  ok(!(dirView.headsActions || []).some(l => (l || '').includes('新建项目')),
    `§9-6 项目分类标题行无「新建项目」钮 -> ${JSON.stringify(dirView.headsActions)}`);

  // §9-5 悬浮项目行：新建会话钮出现、与统计数同位、统计数让位
  const dirHoverPt2 = await page.evaluate(() => {
    const b = document.querySelector('.sb-dir').getBoundingClientRect();
    return { x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2) };
  });
  await page.mouse.move(dirHoverPt2.x, dirHoverPt2.y);
  await page.waitForTimeout(400);
  const newBtnHover = await page.evaluate(() => {
    const dir = document.querySelector('.sb-dir');
    const nb = dir.querySelector('.sb-dir__new');
    const cnt = dir.querySelector('.sb-dir__count');
    const nbR = nb.getBoundingClientRect(), rowR = dir.getBoundingClientRect();
    return {
      display: getComputedStyle(nb).display,
      countHidden: getComputedStyle(cnt).visibility === 'hidden',
      nbRight: Math.round(nbR.right), rowRight: Math.round(rowR.right),
      iconPaths: nb.querySelector('svg') ? nb.querySelector('svg').querySelectorAll('path').length : 0,
    };
  });
  ok(newBtnHover.display !== 'none', `§9-5 悬浮项目行时新建会话钮出现 -> ${newBtnHover.display}`);
  ok(newBtnHover.countHidden, `§9-5 悬浮时统计数让位（避免叠字）`);
  ok(newBtnHover.nbRight === newBtnHover.rowRight - 10,
    `§9-5 新建会话钮右缘距行末 10px -> ${newBtnHover.nbRight} vs ${newBtnHover.rowRight}`);
  ok(newBtnHover.iconPaths === 3, `§9-5 图标为 message-circle-plus（3 path）-> ${newBtnHover.iconPaths}`);

  // 点击新建会话钮不应触发项目行折叠
  const nbClick = await page.evaluate(() => {
    const dir = document.querySelector('.sb-dir');
    const before = dir.classList.contains('is-open');
    dir.querySelector('.sb-dir__new').click();
    return { before, after: dir.classList.contains('is-open') };
  });
  ok(nbClick.before === nbClick.after,
    `§9-5 点击新建会话钮不触发展开/收起 -> ${nbClick.before}/${nbClick.after}`);
  await page.mouse.move(700, 600);
  await page.waitForTimeout(300);
  ok(dirView.sessionMarginBottom === '0px', `§9-5 项目视图会话行无间距 -> ${dirView.sessionMarginBottom}`);
  ok(dirView.scrollClass.includes('sb-scroll--dir'), '§9-5 项目视图用 sb-scroll--dir');
  ok(dirView.dirIcoX === 18, `§9-12 项目行图标 x=18 -> ${dirView.dirIcoX}`);
  ok(dirView.nestedTitleX === 42, `§9-13 项目内会话缩进一档 x=42 -> ${dirView.nestedTitleX}`);

  const dirHoverPt = await page.evaluate(() => {
    const b = document.querySelector('.sb-dir').getBoundingClientRect();
    return { x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2) };
  });
  await page.mouse.move(dirHoverPt.x, dirHoverPt.y);
  await page.waitForTimeout(400);
  const dirHoverBg = await page.evaluate(() => getComputedStyle(document.querySelector('.sb-dir')).backgroundColor);
  ok(dirHoverBg === 'rgba(115, 115, 115, 0.08)', `§9-19 项目行 hover 仍有高亮 -> ${dirHoverBg}`);

  // §9-9 无置顶任务时整区（标题+内容）隐藏 —— 先切回列表视图，此时 group-body 只属置顶区
  await page.evaluate(() => { SB_STATE.sessionMode = 'time'; rerender(false); });
  await page.waitForTimeout(400);
  await page.evaluate(() => { SB_SESSIONS.forEach(x => { x.pinned = false; }); rerender(false); });
  await page.waitForTimeout(400);
  const noPinned = await page.evaluate(() => ({
    heads: [...document.querySelectorAll('.sb-group-head')].map(h => ({
      label: (h.querySelector('.sb-group-head__label')?.firstChild?.textContent || '').trim(),
      count: h.querySelector('.sb-group-head__count')?.textContent.trim(),
    })),
    bodies: document.querySelectorAll('.sb-group-body').length,
  }));
  ok(!noPinned.heads.some(h => h.label === '置顶任务'), `§9-9 无置顶时标题消失 -> ${JSON.stringify(noPinned.heads)}`);
  ok(noPinned.bodies === 0, `§9-9 无置顶时该区内容也不渲染 -> ${noPinned.bodies}`);
  ok(noPinned.heads.some(h => h.label === '会话' && h.count === '(12)'),
    `§9-8 会话统计数变 12 -> ${JSON.stringify(noPinned.heads)}`);
  await page.evaluate(() => { SB_SESSIONS[0].pinned = true; rerender(false); });
  await page.waitForTimeout(400);
  await page.evaluate(() => { SB_STATE.sessionMode = 'time'; rerender(false); });
  await page.waitForTimeout(400);

  // §9-25
  // §9-24 滚动条：仅悬浮时显示
  // 默认列表可能不够长，先加长以制造真实溢出
  await page.evaluate(() => { SB_STATE.sessionMode = 'time'; rerender(false); });
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    for (let i = 0; i < 20; i++) {
      SB_SESSIONS.push({ id: 'sbx' + i, title: '滚动测试会话 ' + i, status: 'idle', dirId: 'd1' });
    }
    rerender(false);
  });
  await page.waitForTimeout(500);
  await page.mouse.move(900, 700);
  await page.waitForTimeout(400);
  const sbIdle = await page.evaluate(() => {
    const s = document.querySelector('.sb-scroll');
    return {
      canScroll: s.scrollHeight > s.clientHeight,
      color: getComputedStyle(s).scrollbarColor,
    };
  });
  ok(sbIdle.canScroll, `§9-24 列表溢出可滚动`);
  ok(!/rgb\(196/.test(sbIdle.color), `§9-24 未悬浮时滑块透明 -> ${sbIdle.color}`);

  const scrollPt = await page.evaluate(() => {
    const r = document.querySelector('.sb-scroll').getBoundingClientRect();
    return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + 40) };
  });
  await page.mouse.move(scrollPt.x, scrollPt.y);
  await page.waitForTimeout(400);
  const sbHoverColor = await page.evaluate(() =>
    getComputedStyle(document.querySelector('.sb-scroll')).scrollbarColor);
  ok(/rgb\(196/.test(sbHoverColor), `§9-24 悬浮时滑块可见 -> ${sbHoverColor}`);
  await page.mouse.move(700, 600);
  await page.waitForTimeout(300);

  // §9-25 折叠态
  await page.click('#wbToggle');
  await page.waitForTimeout(500);
  const collapsed = await page.evaluate(() => {
    const sb = document.querySelector('.sidebar');
    const foot = document.querySelector('.sidebar-foot');
    return {
      w: Math.round(sb.getBoundingClientRect().width),
      mountDisplay: getComputedStyle(document.getElementById('sidebarMount')).display,
      footBottom: Math.round(foot.getBoundingClientRect().bottom),
      vh: window.innerHeight,
    };
  });
  ok(collapsed.w === 72, `§9-25 折叠态 72px -> ${collapsed.w}`);
  ok(collapsed.mountDisplay === 'flex', `§9-18 挂载点 display:flex -> ${collapsed.mountDisplay}`);
  ok(Math.abs(collapsed.footBottom - collapsed.vh) < 1, `§9-25 折叠态底栏仍贴底 -> ${collapsed.footBottom}/${collapsed.vh}`);
  await page.close();

  await browser.close();

  console.log(`\n===== 断言 ${total} 项，失败 ${failed} 项 =====`);
  process.exit(failed ? 1 : 0);
})();
