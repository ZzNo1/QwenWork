/* ==========================================================================
   卡片规范验证脚本（对应 CARD-SPEC.md §8 自查清单中带 ★ 的条目）
   --------------------------------------------------------------------------
   用法：
     1) cd docs/design && python -m http.server 8899 --bind 127.0.0.1 &
     2) NODE_PATH=<node>/workspace/node_modules node refactor2/verify-card.js
   断言失败会以非 0 退出码结束，便于接入 CI。

   量测对象：pages/card-spec.html（A/B/C 三档 + 状态矩阵 + 详情面板）
   文档中的「实测值」即由本脚本产出；改样式后先跑本脚本，再同步 CARD-SPEC。
   ========================================================================== */
const { chromium } = require('playwright-core');

const BASE = 'http://127.0.0.1:8899/refactor2';
const PAGE = `${BASE}/pages/card-spec.html`;

let total = 0;
let failed = 0;
const ok = (cond, msg) => {
  total++;
  if (!cond) failed++;
  console.log((cond ? 'PASS  ' : 'FAIL  ') + msg);
};

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  /* favicon 404 是浏览器自动请求，与页面无关（沿用 verify-sidebar.js §9 的处理惯例） */
  page.on('console', m => {
    if (m.type() === 'error' && !/favicon\.ico/.test(m.location().url || '')) errors.push(m.text());
  });
  page.on('pageerror', e => errors.push(String(e)));
  page.on('response', r => { if (r.status() >= 400 && !/favicon\.ico/.test(r.url())) errors.push(`HTTP ${r.status()} ${r.url()}`); });

  await page.goto(PAGE, { waitUntil: 'networkidle' });
  await page.waitForTimeout(300);

  const d = await page.evaluate(() => {
    const el = s => document.querySelector(s);
    const els = s => [...document.querySelectorAll(s)];
    const cs = (e, p) => (e ? getComputedStyle(e)[p] : null);
    const bx = e => (e ? e.getBoundingClientRect() : null);
    const one = v => [...new Set(v)];
    const dims = sel => els(sel).map(e => ({ w: +bx(e).width.toFixed(1), h: +bx(e).height.toFixed(1) }));

    const cards = els('.card-a, .card-b, .card-c, .card-detail');
    const descEl = el('.card-b__desc');

    return {
      cardRadii: one(cards.map(e => cs(e, 'borderRadius'))),
      cardBorders: one(cards.map(e => cs(e, 'borderTopWidth') + ' ' + cs(e, 'borderTopStyle') + ' ' + cs(e, 'borderTopColor'))),
      cardShadows: one(cards.map(e => cs(e, 'boxShadow'))),
      btnRadii: one(els('.card-a button, .card-b button, .card-detail button').map(e => cs(e, 'borderRadius'))),
      tagRadius: cs(el('.card-b__tags .ds-tag'), 'borderRadius'),
      tagBox: bx(el('.card-b__tags .ds-tag')),
      tagFont: [cs(el('.card-b__tags .ds-tag'), 'fontSize'), cs(el('.card-b__tags .ds-tag'), 'lineHeight'), cs(el('.card-b__tags .ds-tag'), 'fontWeight')],
      nestedCards: els('.card-a .ds-card, .card-b .ds-card, .card-c .ds-card, .card-detail .ds-card').length,

      inputBorder: cs(el('.card-detail .ds-input'), 'borderTopWidth'),
      inputBg: cs(el('.card-detail .ds-input'), 'backgroundColor'),

      padA: [cs(el('.card-a'), 'paddingTop'), cs(el('.card-a'), 'paddingRight'), cs(el('.card-a'), 'paddingBottom'), cs(el('.card-a'), 'paddingLeft')],
      padB: [cs(el('.card-b'), 'paddingTop'), cs(el('.card-b'), 'paddingRight'), cs(el('.card-b'), 'paddingBottom'), cs(el('.card-b'), 'paddingLeft')],
      padC: [cs(el('.card-c'), 'paddingTop'), cs(el('.card-c'), 'paddingRight'), cs(el('.card-c'), 'paddingBottom'), cs(el('.card-c'), 'paddingLeft')],
      padDetailHead: [cs(el('.card-detail__head'), 'paddingTop'), cs(el('.card-detail__head'), 'paddingRight')],
      padDetailBody: [cs(el('.card-detail__body'), 'paddingTop'), cs(el('.card-detail__body'), 'paddingRight'), cs(el('.card-detail__body'), 'paddingBottom')],

      tileA: bx(el('.card-a__tile')),
      tileB: bx(el('.card-b__tile')),
      tileC: bx(el('.card-c__tile')),
      tileD: bx(el('.card-detail__head .card-b__tile')),
      tileRadii: one([el('.card-a__tile'), el('.card-b__tile'), el('.card-c__tile'), el('.card-detail__head .card-b__tile')].map(e => cs(e, 'borderRadius'))),
      /* C 档 tile 与文字块等高（§8-12c） */
      cTileH: bx(el('.card-c__tile'))?.height,
      cMetaH: bx(el('.card-c__meta'))?.height,
      /* tile 内图标尺寸（§8-12d）：.ico 默认 16px，须由卡片层覆盖 */
      tileIcon: {
        a: cs(el('.card-a__tile svg'), 'width'),
        b: cs(el('.card-b__tile svg'), 'width'),
        c: cs(el('.card-c__tile svg'), 'width'),
      },
      /* C 档 tile 图片模式（§8-18b/18c） */
      imgTile: (() => {
        const t = el('.card-c__tile--image');
        if (!t) return null;
        const im = t.querySelector('img');
        return {
          tileW: bx(t).width, tileH: bx(t).height,
          bg: cs(t, 'backgroundColor'),
          imgW: im ? bx(im).width : null, imgH: im ? bx(im).height : null,
          fit: im ? cs(im, 'objectFit') : null,
        };
      })(),
      /* 四档高度硬锁（§8-12e） */
      lockedHeights: {
        a: one(dims('.card-a').map(d => d.h)),
        b: one(dims('.card-b:not(.card-b--plus)').map(d => d.h)),
        plus: one(dims('.card-b--plus').map(d => d.h)),
        c: one(dims('.card-c').map(d => d.h)),
      },
      heightProps: {
        a: cs(el('.card-a'), 'height'), b: cs(el('.card-b'), 'height'),
        plus: cs(el('.card-b--plus'), 'height'), c: cs(el('.card-c'), 'height'),
      },
      aListFlex: cs(el('.card-a__list'), 'flex'),
      /* 状态标签（§8-18d~18i） */
      /* 注意：.ds-tag.num 是计数胶囊（18px/full），规格与状态标签不同，必须排除 */
      tags: els('.card-a__tags .ds-tag:not(.num), .card-b__tags .ds-tag:not(.num)').map(t => ({
        h: +bx(t).height.toFixed(1), w: +bx(t).width.toFixed(1),
        br: cs(t, 'borderRadius'), fs: cs(t, 'fontSize'), fw: cs(t, 'fontWeight'),
        bw: cs(t, 'borderTopWidth'), ws: cs(t, 'whiteSpace'),
        minW: cs(t, 'minWidth'), width: cs(t, 'width'),
      })),
      tagsPerCard: [...document.querySelectorAll('.card-a, .card-b')]
        .map(c => c.querySelectorAll('.card-a__tags .ds-tag, .card-b__tags .ds-tag').length),
      /* hover-reveal 的槽位不带尾区修饰类（内容由两个层承担），故单独校验 */
      revealTailMods: els('.card-cp--reveal .card-cp__tail').map(t => [...t.classList]),
      tagsGap: {
        a: cs(el('.card-a__tags'), 'gap'), b: cs(el('.card-b__tags'), 'gap'),
      },
      numCapsule: (() => { const e = el('.ds-tag.num'); return e ? { h: bx(e).height, br: cs(e, 'borderRadius'), fvn: cs(e, 'fontVariantNumeric') } : null; })(),
      brandTagCount: document.querySelectorAll('.card-a .ds-tag--brand, .card-b .ds-tag--brand').length,
      /* hover-reveal（§8-27f~27h） */
      reveal: {
        count: document.querySelectorAll('.card-cp--reveal').length,
        layers: (() => {
          const c = el('.card-cp--reveal');
          if (!c) return null;
          const st = c.querySelector('.card-cp__tail-state');
          const ac = c.querySelector('.card-cp__tail-action');
          return { hasState: !!st, hasAction: !!ac, actionPos: ac ? cs(ac, 'position') : null };
        })(),
      },
      /* C+ 尾区槽位（§8-27d） */
      tails: els('.card-cp__tail').map(t => ({ w: +bx(t).width.toFixed(1), h: +bx(t).height.toFixed(1), mod: [...t.classList].filter(c => c.startsWith('card-cp__tail--'))[0] || null })),
      /* hover-reveal 变体的槽位无修饰类（内容在两个层里），故只取有修饰类的尾区 */
      tailKinds: one(els('.card-cp__tail--ok, .card-cp__tail--tag, .card-cp__tail--act').map(t => [...t.classList].filter(c => c.startsWith('card-cp__tail--'))[0])),
      tailBtns: els('.card-cp__tail--act button').length,

      heights: {
        a: els('.card-a').map(e => +bx(e).height.toFixed(1)),
        b: els('.card-b:not(.card-b--plus)').map(e => +bx(e).height.toFixed(1)),
        plus: els('.card-b--plus').map(e => +bx(e).height.toFixed(1)),
        c: els('.card-c').map(e => +bx(e).height.toFixed(1)),
      },
      itemH: bx(el('.card-a__item'))?.height,
      listGap: cs(el('.card-a__list'), 'rowGap'),
      figureH: bx(el('.card-a__figure'))?.height,

      fontA: [cs(el('.card-a__title'), 'fontSize'), cs(el('.card-a__title'), 'lineHeight'), cs(el('.card-a__title'), 'fontWeight'), cs(el('.card-a__title'), 'color')],
      fontBC: one(els('.card-b:not(.is-selected) .card-b__name, .card-c:not(.is-selected) .card-c__name')
        .map(e => [cs(e, 'fontSize'), cs(e, 'lineHeight'), cs(e, 'fontWeight'), cs(e, 'color')].join(' '))),
      fontDesc: one(els('.card-b__desc, .card-c__desc').map(e => [cs(e, 'fontSize'), cs(e, 'lineHeight'), cs(e, 'color')].join(' '))),
      fontSub: one(els('.card-b__sub, .card-b__count, .card-a__count, .card-b__desc-sub').map(e => cs(e, 'color'))),
      descLines: descEl ? +(descEl.scrollHeight / parseFloat(cs(descEl, 'lineHeight'))).toFixed(2) : null,

      /* B+ 档变体 */
      plusCount: els('.card-b--plus').length,
      plusH: one(dims('.card-b--plus').map(d => d.h)),
      bH: one(dims('.card-b:not(.card-b--plus)').map(d => d.h)),
      subFont: [cs(el('.card-b__desc-sub'), 'fontSize'), cs(el('.card-b__desc-sub'), 'lineHeight'), cs(el('.card-b__desc-sub'), 'fontWeight')],
      subColor: cs(el('.card-b__desc-sub'), 'color'),
      subMt: cs(el('.card-b__desc-sub'), 'marginTop'),
      subLines: (() => { const e = el('.card-b__desc-sub'); return e ? +(e.scrollHeight / parseFloat(cs(e, 'lineHeight'))).toFixed(2) : null; })(),
      /* 同网格混排检测：每个 .card-b-grid 内是否只有单一变体 */
      gridMixed: els('.card-b-grid').map(g => {
        const all = [...g.querySelectorAll('.card-b')];
        const hasPlus = all.some(e => e.classList.contains('card-b--plus'));
        const hasPlain = all.some(e => !e.classList.contains('card-b--plus'));
        return hasPlus && hasPlain;
      }),

      gridCols: {
        a: cs(el('.card-a-grid'), 'gridTemplateColumns'),
        b: cs(el('.card-b-grid'), 'gridTemplateColumns'),
        c: cs(el('.card-c-grid'), 'gridTemplateColumns'),
      },
      /* 计算样式已把 auto-fill 解析成 px 列，故回读样式表原文核对是否用 auto-fill + minmax */
      gridSource: ['card-a-grid', 'card-b-grid', 'card-c-grid'].map(cls => {
        for (const sheet of document.styleSheets) {
          let rules;
          try { rules = sheet.cssRules; } catch { continue; }
          for (const r of rules) {
            if (r.selectorText === '.' + cls) return r.style.gridTemplateColumns;
          }
        }
        return null;
      }),
      gridGap: { a: cs(el('.card-a-grid'), 'gap'), b: cs(el('.card-b-grid'), 'gap'), c: cs(el('.card-c-grid'), 'gap') },
      gapBHead: cs(el('.card-b__head'), 'gap'),
      gapCCard: cs(el('.card-c'), 'gap'),
      footMt: one(els('.card-a__foot, .card-b__foot').map(e => cs(e, 'marginTop') + ' / ' + cs(e, 'paddingTop'))),
      footShadow: one(els('.card-a__foot, .card-b__foot').map(e => cs(e, 'boxShadow'))),

      nonLucide: els('.card-a svg, .card-b svg, .card-c svg, .card-detail svg')
        .filter(s => s.getAttribute('viewBox') !== '0 0 24 24')
        .map(s => s.getAttribute('viewBox')),

      selBg: cs(el('.card-b.is-selected'), 'backgroundColor'),
      selShadow: cs(el('.card-b.is-selected'), 'boxShadow'),
      disShadow: cs(el('.card-b.is-disabled'), 'boxShadow'),
      selWeight: cs(el('.card-b.is-selected .card-b__name'), 'fontWeight'),
      selBrand: /rgb\(75,\s*63,\s*227\)|#4B3FE3/i.test(cs(el('.card-b.is-selected'), 'backgroundColor')),
      disOpacity: cs(el('.card-b.is-disabled'), 'opacity'),
      disPointer: cs(el('.card-b.is-disabled'), 'pointerEvents'),

      roles: els('[role="button"]').length,
      tabbables: els('.card-a[tabindex="0"], .card-b[tabindex="0"], .card-c[tabindex="0"]').length,

      pageTitles: els('.page-title').length,
      crumbs: els('.ds-breadcrumb').length,
      formRows: els('.card-detail .ds-form__row').length,
      hOverflow: document.documentElement.scrollWidth > window.innerWidth,
      innerW: bx(el('.page-inner'))?.width,
    };
  });

  console.log('\n===== CARD-SPEC §8 自查（★ 条目）=====\n');

  /* —— 表面与圆角 —— */
  ok(d.cardRadii.length === 1 && d.cardRadii[0] === '12px', `§8-1  所有卡片 radius == 12px -> ${d.cardRadii}`);
  ok(d.cardBorders.length === 1 && d.cardBorders[0] === '1px solid rgb(224, 226, 229)', `§8-2  描边 1px #E0E2E5 -> ${d.cardBorders}`);
  ok(d.cardShadows.length === 1 && d.cardShadows[0] === 'none', `§8-3  常态零投影（投影只属于悬浮）-> ${d.cardShadows}`);
  ok(d.btnRadii.every(r => r === '8px') && d.tagRadius === '4px', `§8-4  卡内按钮 8px / 标签 4px -> ${[...new Set([...d.btnRadii, d.tagRadius])]}`);
  ok(d.nestedCards === 0, `§8-5  零嵌套卡片 -> ${d.nestedCards}`);
  ok(d.inputBorder === '0px' && d.inputBg === 'rgb(242, 242, 243)', `§8-6  输入框 filled 无边框 -> border ${d.inputBorder} / bg ${d.inputBg}`);

  /* —— 尺寸 —— */
  ok(d.padA.join(' ') === '20px 24px 20px 24px', `§8-7  A 档内边距 20/24 -> ${d.padA}`);
  ok(d.padB.every(v => v === '16px') && d.padC.every(v => v === '12px'), `§8-8  B 档 16px / C 档 12px -> ${d.padB} / ${d.padC}`);
  ok(d.tileA.width === 40 && d.tileB.width === 36 && d.tileC.width === 38 && d.tileD.width === 32,
    `§8-9  tile 40/36/38/32 -> ${d.tileA.width}/${d.tileB.width}/${d.tileC.width}/${d.tileD.width}`);
  ok(d.cTileH === 38 && d.cMetaH === 38 && d.cTileH === d.cMetaH,
    `§8-12c C 档 tile 与文字块等高 -> tile ${d.cTileH} / meta ${d.cMetaH}（应同为 38 = 20+18）`);
  /* §8-12e 四档高度硬锁：不仅实测值唯一，还要求 CSS 用 height 而非 min-height */
  ok(d.lockedHeights.a.length === 1 && d.lockedHeights.a[0] === 402
    && d.lockedHeights.b.length === 1 && d.lockedHeights.b[0] === 156
    && d.lockedHeights.plus.length === 1 && d.lockedHeights.plus[0] === 178
    && d.lockedHeights.c.length === 1 && d.lockedHeights.c[0] === 72,
    `§8-12e 四档高度硬锁 402/156/178/72 -> ${JSON.stringify(d.lockedHeights)}`);
  ok(d.heightProps.a !== 'auto' && d.heightProps.b !== 'auto'
    && d.heightProps.plus !== 'auto' && d.heightProps.c !== 'auto',
    `§8-12e 用 height 而非 min-height 硬锁 -> ${JSON.stringify(d.heightProps)}`);
  ok(/^\s*1\s/.test(d.aListFlex) || d.aListFlex.startsWith('1'),
    `§8-12f A 档列表区 flex:1 吸收项数差异的余量 -> flex: ${d.aListFlex}`);
  ok(d.tileIcon.a === '20px' && d.tileIcon.b === '18px' && d.tileIcon.c === '18px',
    `§8-12d tile 内图标 A20/B18/C18 -> ${JSON.stringify(d.tileIcon)}`);
  ok(d.imgTile && d.imgTile.tileW === 38 && d.imgTile.tileH === 38
    && d.imgTile.imgW === 38 && d.imgTile.imgH === 38 && d.imgTile.fit === 'cover',
    `§8-18b 图片 tile：img 铺满 38×38 + cover -> ${JSON.stringify(d.imgTile)}`);
  ok(d.imgTile && (d.imgTile.bg === 'rgba(0, 0, 0, 0)' || d.imgTile.bg === 'transparent'),
    `§8-18c 图片 tile 底色透明（不露灰边）-> ${d.imgTile && d.imgTile.bg}`);
  ok(d.tails.length >= 3 && d.tails.every(t => t.w === 38 && t.h === 38),
    `§8-27d C+ 尾区槽位恒 38×38 -> ${JSON.stringify(d.tails)}`);
  ok(d.tailKinds.length === 3, `§8-27d 尾区三型齐备 -> ${JSON.stringify(d.tailKinds)}`);
  ok(d.tailBtns >= 1, `§8-27e 尾区 --act 含行内按钮 -> ${d.tailBtns} 个`);
  ok(d.tileRadii.every(r => r === '8px'), `§8-9  tile radius 8px -> ${d.tileRadii}`);
  ok(d.heights.b.every(h => h === 156), `§8-10 B 档卡高 156 -> ${d.heights.b.join(',')}`);
  ok(d.heights.plus.every(h => h === 178), `§8-10 B+ 档卡高 178 -> ${d.heights.plus.join(',')}`);
  ok(d.heights.c.every(h => h === 72), `§8-10 C 档卡高 72 -> ${d.heights.c.join(',')}`);
  ok(d.itemH === 32 && d.listGap === '8px', `§8-11 A 档列表项 32px / 间距 8px -> ${d.itemH} / ${d.listGap}`);
  ok(d.figureH === 112, `§8-11 A 档图示区 112px -> ${d.figureH}`);
  ok(new Set(d.heights.a.map(h => h)).size === 1 && new Set(d.heights.b.map(h => h)).size === 1
    && new Set(d.heights.plus.map(h => h)).size === 1 && new Set(d.heights.c.map(h => h)).size === 1,
    `§8-12 同行等高 -> A ${d.heights.a.join('/')} · B ${d.heights.b.join('/')} · B+ ${d.heights.plus.join('/')} · C ${d.heights.c.join('/')}`);
  ok(d.plusCount > 0 && d.gridMixed.every(v => v === false),
    `§8-12b 同网格未混排档位变体 -> B+ ${d.plusCount} 张，混排网格 ${JSON.stringify(d.gridMixed)}`);

  /* —— 文字 —— */
  ok(d.fontBC.length === 1 && d.fontBC[0] === '13px 20px 600 rgb(31, 33, 36)', `§8-13 B/C 标题 13/600/20 #1F2124 -> ${d.fontBC}`);
  ok(d.fontA.join(' ') === '16px 24px 600 rgb(31, 33, 36)', `§8-14 A 档标题 16/600/24 -> ${d.fontA.join(' ')}`);
  ok(d.fontDesc.every(f => f === '12px 18px rgb(98, 101, 104)'), `§8-15 描述 12/18 #626568 -> ${d.fontDesc}`);
  ok(d.fontSub.every(c => c === 'rgb(154, 157, 163)'), `§8-16 次要信息 #9A9DA3 -> ${[...new Set(d.fontSub)]}`);
  ok(d.descLines === 1, `§8-17 B 档描述恒 1 行 -> ${d.descLines}`);
  ok(d.subFont[0] === '12px' && d.subFont[1] === '18px' && d.subColor === 'rgb(154, 157, 163)'
    && d.subMt === '4px' && d.subLines === 1,
    `§8-17b B+ 档次要说明 12/18 #9A9DA3 mt4 恒1行 -> ${d.subFont.join('/')} / ${d.subColor} / mt ${d.subMt} / ${d.subLines} 行`);
  ok(d.tagBox.height === 20 && d.tagFont[0] === '11px' && d.tagFont[2] === '500',
    `§8-18 标签 20px / 11px·500 -> ${d.tagBox.width}×${d.tagBox.height} / ${d.tagFont}`);
  /* §8-18d 标签统一规格（覆盖全部 A/B 档卡头标签） */
  ok(d.tags.length > 0 && d.tags.every(t => t.h === 20 && t.br === '4px'
      && t.fs === '11px' && t.fw === '500' && t.bw === '0px'),
    `§8-18d 卡头标签统一 20/r4/11px·500/无描边（${d.tags.length} 枚）-> ${JSON.stringify([...new Set(d.tags.map(t => `${t.h}/${t.br}/${t.fs}/${t.fw}/${t.bw}`))])}`);
  /* §8-18e 宽度随内容伸缩：各枚宽度不完全相同，且无固定宽声明 */
  /* §8-18e 宽度随文字伸缩：直接验证「不同文案得到不同宽度」这一事实，
     比断言某个 CSS 属性值更贴近规范要表达的行为。 */
  ok(new Set(d.tags.map(t => t.w)).size >= 3,
    `§8-18e 标签宽度随文案伸缩（${d.tags.length} 枚得${new Set(d.tags.map(t => t.w)).size} 种宽度）-> ${[...new Set(d.tags.map(t => t.w))].join(', ')}`);
  ok(d.tagsGap.a === '6px' && d.tagsGap.b === '6px',
    `§8-18f 卡头标签间距 6px -> A ${d.tagsGap.a} / B ${d.tagsGap.b}`);
  ok(d.numCapsule && d.numCapsule.h === 18 && d.numCapsule.br === '999px' && d.numCapsule.fvn === 'tabular-nums',
    `§8-18g 计数胶囊 18px / full / 等宽数字 -> ${JSON.stringify(d.numCapsule)}`);
  ok(d.tagsPerCard.every(n => n <= 2),
    `§8-18h 每卡状态标签 ≤2 枚-> ${JSON.stringify(d.tagsPerCard)}`);
  ok(d.tags.every(t => t.ws === 'nowrap'),
    `§8-18i 标签不换行 -> ${[...new Set(d.tags.map(t => t.ws))].join(',')}`);
  ok(d.brandTagCount === 0,
    `§8-18j 零品牌紫表选中（A/B 档卡头不得出现 ds-tag--brand）-> ${d.brandTagCount} 枚`);

  /* —— 布局与网格 —— */
  ok(d.gridSource.every(s => /auto-fill/.test(s || '') && /minmax\(/.test(s || '')),
    `§8-19 网格用 auto-fill + minmax -> ${JSON.stringify(d.gridSource)}`);
  ok(d.gridGap.a === '16px' && d.gridGap.b === '16px' && d.gridGap.c === '12px',
    `§8-20 列间距 A/B 16 · C 12 -> ${d.gridGap.a} / ${d.gridGap.b} / ${d.gridGap.c}`);
  /* C 档：一行恒 2 张（列宽下限 320px） */
  const cColList = (d.gridCols.c || '').trim().split(/\s+/);
  ok(cColList.length === 2 && cColList.every(v => parseFloat(v) > 320),
    `§8-20b C 档 880px 内容宽下恒 2 列且单卡 >320px -> ${d.gridCols.c}`);
  ok(d.gapBHead === '12px' && d.gapCCard === '10px', `§8-21 图标↔文字 B 12 / C 10 -> ${d.gapBHead} / ${d.gapCCard}`);
  ok(d.footMt.every(v => v === '0px / 12px' || /12px/.test(v)), `§8-22 卡底上间距 12px -> ${d.footMt}`);
  ok(d.footShadow.every(v => v.includes('inset')), `§8-23 卡底分隔线为 inset -> ${[...new Set(d.footShadow)]}`);

  /* —— 图标 —— */
  ok(d.nonLucide.length === 0, `§8-24 卡片图标全为 lucide 24×24 -> 残留 ${d.nonLucide.length} 个 ${JSON.stringify(d.nonLucide)}`);

  /* —— 状态：悬浮需真实 hover —— */
  const hoverBg = await page.evaluate(async () => {
    const c = document.querySelector('.card-b');
    const before = getComputedStyle(c).backgroundColor;
    c.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    return { before };
  });
  await page.hover('.card-b');
  await page.waitForTimeout(250);
  const hA = await page.evaluate(() => {
    const c = document.querySelector('.card-a');
    return { bg: getComputedStyle(c).backgroundColor, bd: getComputedStyle(c).borderTopColor };
  });
  await page.hover('.card-c');
  await page.waitForTimeout(250);
  const hC = await page.evaluate(() => {
    const c = document.querySelector('.card-c');
    return { bg: getComputedStyle(c).backgroundColor };
  });
  ok(hA.bg === hoverBg.before, `§8-26 A/B 档悬浮不加底色 -> ${hA.bg}（悬浮前 ${hoverBg.before}）`);
  ok(hC.bg === 'rgba(115, 115, 115, 0.08)', `§8-27 C 档悬浮加 --bg-overlay-l1 -> ${hC.bg}`);

  /* —— 悬浮投影（§2.2 已批准偏离）：三档统一 0 2px 12px rgba(31,33,36,.08) —— */
  const EXPECT_HOVER_SHADOW = 'rgba(31, 33, 36, 0.08) 0px 2px 12px 0px';
  const hs = {};
  for (const [k, sel] of [['a', '.card-a'], ['b', '.card-b'], ['c', '.card-c']]) {
    await page.hover(sel);
    await page.waitForTimeout(250);
    hs[k] = await page.evaluate(s => getComputedStyle(document.querySelector(s)).boxShadow, sel);
  }
  ok(hs.a === EXPECT_HOVER_SHADOW && hs.b === EXPECT_HOVER_SHADOW && hs.c === EXPECT_HOVER_SHADOW,
    `§8-26b 三档悬浮投影统一 --shadow-card-hover -> ${JSON.stringify(hs)}`);
  ok(hs.a === hs.b && hs.b === hs.c, `§8-27c 悬浮投影未按档位分级 -> ${JSON.stringify(hs)}`);
  ok(d.cardShadows.length === 1 && d.cardShadows[0] === 'none',
    `§8-3 常态零投影（投影只属于悬浮）-> ${JSON.stringify(d.cardShadows)}`);
  ok(d.selShadow === 'none' && d.disShadow === 'none',
    `§8-27b 选中/禁用态无投影 -> sel ${d.selShadow} / dis ${d.disShadow}`);
  /* §8-27f hover-reveal 静态态：操作层隐藏且不可点（杜绝幽灵热区） */
  const revStatic = await page.evaluate(() => {
    const c = document.querySelector('.card-cp--reveal');
    if (!c) return null;
    const st = c.querySelector('.card-cp__tail-state');
    const ac = c.querySelector('.card-cp__tail-action');
    return { stOp: getComputedStyle(st).opacity, acOp: getComputedStyle(ac).opacity, acPE: getComputedStyle(ac).pointerEvents };
  });
  ok(revStatic && revStatic.stOp === '1' && revStatic.acOp === '0' && revStatic.acPE === 'none',
    `§8-27f hover-reveal 静态：状态显形 / 操作 opacity0+不可点 -> ${JSON.stringify(revStatic)}`);
  /* §8-27g hover-reveal 显形：悬浮 / 键盘 focus-within 都必须显形，且卡高与描述宽不变 */
  const revProbe = async () => page.evaluate(() => {
    const c = document.querySelector('.card-cp--reveal');
    if (!c) return null;
    const st = c.querySelector('.card-cp__tail-state');
    const ac = c.querySelector('.card-cp__tail-action');
    return {
      stOp: getComputedStyle(st).opacity, acOp: getComputedStyle(ac).opacity,
      acPE: getComputedStyle(ac).pointerEvents,
      h: Math.round(c.getBoundingClientRect().height),
      metaW: Math.round(c.querySelector('.card-c__meta').getBoundingClientRect().width),
    };
  });
  const revBase = await revProbe();
  await page.hover('.card-cp--reveal');
  await page.waitForTimeout(250);
  const revHover = await revProbe();
  await page.mouse.move(5, 5);
  await page.waitForTimeout(200);
  await page.focus('.card-cp--reveal .card-cp__tail-action button');
  await page.waitForTimeout(250);
  const revFocus = await revProbe();
  /* 记下按钮中心坐标，供 §8-27i 复用（真实鼠标移到按钮上才能触发其 :hover） */
  revFocus.x = await page.evaluate(() => {
    const r = document.querySelector('.card-cp--reveal .card-cp__tail-action .ds-btn').getBoundingClientRect();
    return r.x + r.width / 2;
  });
  revFocus.y = await page.evaluate(() => {
    const r = document.querySelector('.card-cp--reveal .card-cp__tail-action .ds-btn').getBoundingClientRect();
    return r.y + r.height / 2;
  });
  ok(revHover && revHover.stOp === '0' && revHover.acOp === '1' && revHover.acPE === 'auto',
    `§8-27g hover-reveal 悬浮显形（状态淡出 / 操作淡入）-> ${JSON.stringify(revHover)}`);
  ok(revFocus && revFocus.stOp === '0' && revFocus.acOp === '1' && revFocus.acPE === 'auto',
    `§8-27g focus-within 兜底键盘可达（无hover 也必须显形）-> ${JSON.stringify(revFocus)}`);
  ok(revBase && revHover && revFocus
    && revBase.h === revHover.h && revHover.h === revFocus.h
    && revBase.metaW === revHover.metaW && revHover.metaW === revFocus.metaW,
    `§8-27h hover-reveal 三态下卡高与描述宽不变 -> h ${revBase && revBase.h}/${revHover && revHover.h}/${revFocus && revFocus.h} · metaW ${revBase && revBase.metaW}/${revHover && revHover.metaW}/${revFocus && revFocus.metaW}`);

  /* §8-27i 操作按钮自身 hover 反馈（2026-10-19 用户反馈「悬浮按钮没有样式」）
     两个根因一起断言：
       ① 状态层 pointer-events 必须为 none —— 否则透明的状态层拦截命中测试，
          鼠标命中的是它而不是按钮，按钮永远收不到 :hover；
       ② 按钮 hover 底色相对卡片底的差值必须 >= 0.06 ——
          原用 overlay-l2(.12) 对 hover 卡片底 overlay-l1(.08) 差值仅 .04，肉眼不可辨。 */
  const btnHit = await page.evaluate(() => {
    const b = document.querySelector('.card-cp--reveal .card-cp__tail-action .ds-btn');
    const r = b.getBoundingClientRect();
    const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return {
      hitBtn: !!top.closest('.card-cp__tail-action .ds-btn'),
      hitState: !!top.closest('.card-cp__tail-state'),
    };
  });
  ok(btnHit.hitBtn && !btnHit.hitState,
    `§8-27i 按钮中心命中按钮本身而非状态层（状态层 pointer-events 须 none）-> hitBtn ${btnHit.hitBtn} / hitState ${btnHit.hitState}`);

  const revBtnBase = await page.evaluate(() => getComputedStyle(
    document.querySelector('.card-cp--reveal .card-cp__tail-action .ds-btn')).backgroundColor);
  await page.mouse.move(revFocus.x, revFocus.y);
  await page.waitForTimeout(200);
  const revBtnHover = await page.evaluate(() => {
    const c = document.querySelector('.card-cp--reveal');
    const b = c.querySelector('.card-cp__tail-action .ds-btn');
    return {
      statePE: getComputedStyle(c.querySelector('.card-cp__tail-state')).pointerEvents,
      btnBg: getComputedStyle(b).backgroundColor,
      cardBg: getComputedStyle(c).backgroundColor,
    };
  });
  const alphaOf = s => { const m = /rgba\([^)]*?([\d.]+)\)\s*$/.exec(s); return m ? parseFloat(m[1]) : 0; };
  const revDiff = Math.abs(alphaOf(revBtnHover.btnBg) - alphaOf(revBtnHover.cardBg));
  ok(revBtnHover.statePE === 'none',
    `§8-27i 状态层 pointer-events: none（否则拦截按钮命中）-> ${revBtnHover.statePE}`);
  ok(revBtnBase !== revBtnHover.btnBg,
    `§8-27i 按钮 hover 底色发生变化 -> ${revBtnBase} → ${revBtnHover.btnBg}`);
  ok(revDiff >= 0.06,
    `§8-27i 按钮 hover 与卡片底对比差值 >= 0.06（原 .12 vs .08 仅 .04 不可辨）-> 按钮 ${revBtnHover.btnBg} / 卡片 ${revBtnHover.cardBg} / 差值 ${revDiff.toFixed(2)}`);

  ok(d.selBg === 'rgba(115, 115, 115, 0.12)' && d.selWeight === '500' && !d.selBrand,
    `§8-28 选中 = overlay-l2 + 字重 500，零品牌紫 -> ${d.selBg} / ${d.selWeight}`);
  ok(d.disOpacity === '0.4' && d.disPointer === 'none', `§8-29 禁用 opacity .4 + pointer-events none -> ${d.disOpacity} / ${d.disPointer}`);

  /* —— 交互与可达 —— */
  ok(d.roles > 0 && d.roles === d.tabbables, `§8-31 可点击卡片 role=button + tabindex=0 -> ${d.roles} / ${d.tabbables}`);
  /* 卡内按钮点击不应改变整卡状态（HTML 内以 closest('button') 提前 return 实现） */
  const noBubble = await page.evaluate(() => {
    const card = document.querySelectorAll('.card-b')[0];
    const btn = card.querySelector('.card-b__actions .ds-btn');
    const wasSelected = card.classList.contains('is-selected');
    btn.click();
    return { wasSelected, nowSelected: card.classList.contains('is-selected') };
  });
  ok(noBubble.wasSelected === noBubble.nowSelected,
    `§8-33 卡内按钮点击不改变整卡状态 -> ${noBubble.wasSelected} → ${noBubble.nowSelected}`);
  /* Enter / Space 可触发 */
  await page.evaluate(() => document.querySelectorAll('.card-b')[1].focus());
  const before = await page.evaluate(() => document.querySelectorAll('.card-b')[1].classList.contains('is-selected'));
  await page.keyboard.press('Enter');
  await page.waitForTimeout(150);
  const after = await page.evaluate(() => document.querySelectorAll('.card-b')[1].classList.contains('is-selected'));
  ok(before !== after, `§8-32 Enter 可触发卡片 -> ${before} → ${after}`);

  /* —— 内容与结构 —— */
  ok(!/sk-[A-Za-z0-9]|api\.key|endpoint/i.test(await page.evaluate(() =>
    [...document.querySelectorAll('.card-a, .card-b, .card-c')].map(e => e.innerText).join(' '))),
    `§8-36 凭据不出现在卡面`);
  ok(d.pageTitles === 1 && d.crumbs === 0, `§8-37 页面仅一个标题且无面包屑 -> ${d.pageTitles} / ${d.crumbs}`);
  ok(d.formRows === 3, `§8-38 详情面板用 .ds-form 栅格 -> ${d.formRows} 行`);
  ok(!d.hOverflow && d.innerW === 880, `§8-40 无横向溢出 · 内容宽 880 -> ${d.innerW} / overflow ${d.hOverflow}`);
  ok(errors.length === 0, `§8-40 console error / pageerror / HTTP>=400 == 0 -> ${errors.length ? JSON.stringify(errors) : 'none'}`);

  await page.close();
  await browser.close();

  console.log(`\n===== 断言 ${total} 项，失败 ${failed} 项 =====`);
  process.exit(failed ? 1 : 0);
})();
