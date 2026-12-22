from playwright.sync_api import sync_playwright
from pathlib import Path

BASE = Path("E:/AI/github/QwenPaw/pal_sdd/feat_skills_page_redesign/mockup-v1-linked-meta.html").as_uri()
results = []
errors = []

def check(name, cond, detail=""):
    results.append((name, bool(cond), detail))

with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome", headless=True)
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    page.on("console", lambda m: errors.append(("console", m.type, m.text)) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(("pageerror", str(e))))

    page.goto(BASE)
    page.wait_for_timeout(700)

    fade_display = lambda: page.locator("#ppFade").evaluate(
        "el => getComputedStyle(el).display")
    check("展开且可滚动时显示渐隐", fade_display() == "block", fade_display())
    page.click("#ppHead")
    page.wait_for_timeout(250)
    check("收起时不显示渐隐", fade_display() == "none", fade_display())
    check("收起 aria-expanded=false",
          page.locator("#ppHead").get_attribute("aria-expanded") == "false")
    page.click("#ppHead")
    page.wait_for_timeout(250)
    check("重新展开渐隐恢复", fade_display() == "block", fade_display())

    # 右下角箭头：展开/收起指示 + 可点击切换
    check("自进化区域有展开箭头", page.locator("#ppChevron").is_visible())
    tf_open = page.locator("#ppChevron").evaluate("el => getComputedStyle(el).transform")
    page.click("#ppChevron")
    page.wait_for_timeout(250)
    cls_closed = page.locator("#proposalPanel").get_attribute("class") or ""
    tf_closed = page.locator("#ppChevron").evaluate("el => getComputedStyle(el).transform")
    check("点击箭头可收起自进化区域", "is-collapsed" in cls_closed)
    check("箭头方向随展开状态切换", tf_open != tf_closed, f"{tf_open} vs {tf_closed}")
    page.click("#ppChevron")
    page.wait_for_timeout(250)
    check("点击箭头可重新展开", fade_display() == "block")

    # 技能卡滚动区：隐藏滚动条 + 可滚动时底部渐隐，触底/筛选不足一屏时消失
    grid_display = lambda: page.locator("#gridFade").evaluate(
        "el => getComputedStyle(el).display")
    grid_metrics = page.locator("#gridScroll").evaluate(
        "el => [el.clientHeight, el.scrollHeight, el.offsetWidth - el.clientWidth]")
    check("技能卡区域可滚动", grid_metrics[1] > grid_metrics[0], str(grid_metrics))
    check("技能卡滚动条隐藏", grid_metrics[2] == 0, str(grid_metrics))
    check("技能卡可滚动时显示渐隐", grid_display() == "block", grid_display())
    page.locator("#gridScroll").evaluate("el => { el.scrollTop = el.scrollHeight; }")
    page.wait_for_timeout(300)
    check("滚到底部渐隐消失", grid_display() == "none", grid_display())
    page.locator("#gridScroll").evaluate("el => { el.scrollTop = 0; }")
    page.wait_for_timeout(300)
    check("滚回顶部渐隐恢复", grid_display() == "block", grid_display())
    page.click('.cat-chip[data-cat="provider"]')
    page.wait_for_timeout(350)
    check("筛选后内容不足一屏不显示渐隐", grid_display() == "none", grid_display())
    page.click('.cat-chip[data-cat="all"]')
    page.wait_for_timeout(350)
    check("恢复全部分类渐隐回来", grid_display() == "block", grid_display())

    # 卡片状态：正常态提案卡与技能卡一致；悬浮态两者统一为品牌边框 + 主题浅底
    def card_style(sel):
        return page.locator(sel).first.evaluate(
            "el => { const c = getComputedStyle(el); return [c.backgroundColor, c.borderTopColor]; }")

    page.mouse.move(0, 0)
    page.wait_for_timeout(250)
    pp_normal = card_style(".pp-card")
    sk_normal = card_style(".skill-card")
    check("提案卡正常态与技能卡一致", pp_normal == sk_normal, f"{pp_normal} vs {sk_normal}")

    page.locator(".pp-card").first.hover()
    page.wait_for_timeout(350)
    pp_hover = card_style(".pp-card")
    check("提案卡悬浮高亮（边框/底色变化）", pp_hover != pp_normal, str(pp_hover))

    page.mouse.move(0, 0)
    page.wait_for_timeout(250)
    page.locator(".skill-card").first.hover()
    page.wait_for_timeout(350)
    sk_hover = card_style(".skill-card")
    check("技能卡悬浮高亮（边框/底色变化）", sk_hover != sk_normal, str(sk_hover))
    check("两种卡片悬浮样式一致", pp_hover == sk_hover, f"{pp_hover} vs {sk_hover}")
    tile_bg = page.locator(".skill-card .tile").first.evaluate(
        "el => getComputedStyle(el).backgroundColor")
    check("图标悬浮无背景高亮", tile_bg in ("rgba(0, 0, 0, 0)", "transparent"), tile_bg)

    # 图标悬浮不再出 tooltip；描述悬浮仍保留
    page.mouse.move(0, 0)
    page.wait_for_timeout(250)
    page.locator(".skill-card .tile").first.hover()
    page.wait_for_timeout(300)
    check("图标悬浮无 tooltip", page.locator("#tip").is_hidden())
    page.mouse.move(0, 0)
    page.wait_for_timeout(200)
    page.locator(".skill-card .sub-text").first.hover()
    page.wait_for_timeout(300)
    check("描述悬浮仍显示 tooltip", page.locator("#tip").is_visible())
    page.mouse.move(0, 0)
    page.wait_for_timeout(200)

    first = page.locator(".skill-card").first
    skill_name = first.locator(".skill-name").inner_text()
    first.click()
    page.wait_for_timeout(900)

    check("iframe 已创建", page.locator("#skillEditorFrame").count() == 1)
    frame = page.frame_locator("#skillEditorFrame")
    check("编辑器弹窗可见", frame.locator("#dialog").is_visible())
    check("页签为技能配置", "技能配置" in frame.locator('[data-tab="edit"]').inner_text())
    check("技能名透传", frame.locator("#skillName").input_value() == skill_name, skill_name)
    check("内容含技能名", skill_name in frame.locator("#skillContent").input_value())
    page.screenshot(path="E:/AI/github/QwenPaw/pal_sdd/feat_skills_page_redesign/shot-v1-linked-editor.png")

    frame.locator("#headClose").click()
    page.wait_for_timeout(500)
    check("关闭后 iframe 移除", page.locator("#skillEditorFrame").count() == 0)

    first.click()
    page.wait_for_timeout(700)
    frame = page.frame_locator("#skillEditorFrame")
    frame.locator("#skillContent").fill(frame.locator("#skillContent").input_value() + "\n\n## 备注\n联动测试")
    frame.locator("#headClose").click()
    page.wait_for_timeout(300)
    check("联动未保存确认", frame.locator("#confirm").is_visible())
    frame.locator("#confirmOk").click()
    page.wait_for_timeout(500)
    check("放弃后 iframe 移除", page.locator("#skillEditorFrame").count() == 0)

    # 技能自进化卡片 → 提案详情 iframe
    cards_before = page.locator(".pp-card").count()
    first_prop = page.locator(".pp-card").first
    prop_name = first_prop.locator(".pp-name").inner_text()
    first_prop.click()
    page.wait_for_timeout(900)
    check("提案 iframe 已创建", page.locator("#skillProposalFrame").count() == 1)
    pframe = page.frame_locator("#skillProposalFrame")
    check("提案详情可见", pframe.locator("#pmModal").is_visible())
    check("提案标题为技能自进化", pframe.locator("#pmTitle").inner_text().strip() == "技能自进化")
    check("提案技能名透传", pframe.locator("#pmName").inner_text().strip() == prop_name, prop_name)
    page.screenshot(path="E:/AI/github/QwenPaw/pal_sdd/feat_skills_page_redesign/shot-v1-linked-proposal.png")

    pframe.locator("#pmClose").click()
    page.wait_for_timeout(500)
    check("关闭后提案 iframe 移除", page.locator("#skillProposalFrame").count() == 0)

    page.locator(".pp-card").first.click()
    page.wait_for_timeout(900)
    pframe = page.frame_locator("#skillProposalFrame")
    pframe.locator("#pmApply").click()
    page.wait_for_timeout(300)
    check("提案应用二次确认", pframe.locator("#pmConfirm").is_visible())
    pframe.locator("#pmcOk").click()
    page.wait_for_timeout(1500)
    check("应用后提案 iframe 移除", page.locator("#skillProposalFrame").count() == 0)
    check("父页提案卡片减少", page.locator(".pp-card").count() == cards_before - 1,
          f"{cards_before} -> {page.locator('.pp-card').count()}")

    # ── 批量操作 ──────────────────────────────────────────────
    page.goto(BASE)
    page.wait_for_timeout(700)
    check("默认显示普通操作", page.locator("#normalActions").is_visible()
          and page.locator("#batchActions").is_hidden())
    page.click("#batchEnter")
    page.wait_for_timeout(350)
    check("批量模式顶部按钮切换", page.locator("#batchActions").is_visible()
          and page.locator("#normalActions").is_hidden())
    cls_batch = page.locator("#proposalPanel").get_attribute("class") or ""
    check("进入批量后自进化区域自动收起并锁定",
          "is-collapsed" in cls_batch and "is-batch-locked" in cls_batch)
    check("批量模式自进化控件禁用",
          page.locator("#ppRun").is_disabled() and page.locator(".js-auto").is_disabled())
    check("批量模式自进化列表不可见", page.locator("#ppList").is_hidden())
    page.locator("#ppHead").click(force=True)
    page.wait_for_timeout(250)
    cls_after = page.locator("#proposalPanel").get_attribute("class") or ""
    check("批量模式点击自进化头部不能展开",
          "is-collapsed" in cls_after and page.locator("#ppList").is_hidden())
    check("批量初始已选 0", page.locator("#batchCount").inner_text().strip() == "已选 0 个")
    check("卡片展示复选框", page.locator(".skill-card .batch-check").count() == 12)
    check("批量态无开关与删除", page.locator(".skill-card .js-state").count() == 0
          and page.locator(".skill-card .del-btn").count() == 0)
    page.locator('.skill-card[data-name="weather_query"]').click()
    page.wait_for_timeout(200)
    check("点击卡片即勾选",
          "is-selected" in (page.locator('.skill-card[data-name="weather_query"]').get_attribute("class") or ""))
    check("已选计数 1", page.locator("#batchCount").inner_text().strip() == "已选 1 个")
    check("删除按钮计数 1", page.locator("#batchDeleteLabel").inner_text().strip() == "删除 (1)")
    page.locator('.skill-card[data-name="git_flow"]').click()
    page.wait_for_timeout(200)
    check("第三方不可批量选择", page.locator("#batchCount").inner_text().strip() == "已选 1 个"
          and "只读" in page.locator("#toastText").inner_text())
    page.click("#batchClear")
    page.wait_for_timeout(150)
    check("清除选择", page.locator("#batchCount").inner_text().strip() == "已选 0 个")
    page.click("#batchSelectAll")
    page.wait_for_timeout(200)
    check("全选只选可选卡片", page.locator("#batchCount").inner_text().strip() == "已选 12 个")
    page.click("#batchDisable")
    page.wait_for_timeout(300)
    check("批量禁用 toast", "已禁用 12 个技能" in page.locator("#toastText").inner_text())
    check("批量禁用后清空选择", page.locator("#batchCount").inner_text().strip() == "已选 0 个")
    check("批量禁用生效", page.locator(".skill-card.is-batch:not(.is-locked).is-off").count() == 12)
    page.click("#batchSelectAll")
    page.wait_for_timeout(200)
    page.click("#batchEnable")
    page.wait_for_timeout(300)
    check("批量启用 toast", "已启用 12 个技能" in page.locator("#toastText").inner_text())
    check("批量启用生效", page.locator(".skill-card.is-batch:not(.is-locked).is-off").count() == 0)
    page.click("#batchClear")
    page.wait_for_timeout(150)
    page.locator('.skill-card[data-name="weather_query"]').click()
    page.locator('.skill-card[data-name="sheet_sync"]').click()
    page.wait_for_timeout(200)
    page.click("#batchDelete")
    page.wait_for_timeout(300)
    check("批量删除确认标题", page.locator("#confirmTitle").inner_text().strip() == "删除 2 个技能？")
    check("批量删除列出名称", page.locator("#confirmBody .confirm-list li").count() == 2)
    page.click("#confirmCancel")
    page.wait_for_timeout(200)
    check("取消批量删除保留卡片", page.locator(".skill-card").count() == 18)
    page.click("#batchDelete")
    page.wait_for_timeout(250)
    page.click("#confirmOk")
    page.wait_for_timeout(400)
    check("确认批量删除生效", page.locator(".skill-card").count() == 16
          and "已删除 2 个技能" in page.locator("#toastText").inner_text())
    check("批量删除后清空选择", page.locator("#batchCount").inner_text().strip() == "已选 0 个")
    page.click("#batchExit")
    page.wait_for_timeout(300)
    check("退出批量恢复普通操作", page.locator("#normalActions").is_visible()
          and page.locator("#batchActions").is_hidden())
    check("退出后恢复开关与删除", page.locator(".skill-card .js-state").count() == 10
          and page.locator(".skill-card .del-btn").count() == 10)
    cls_exit = page.locator("#proposalPanel").get_attribute("class") or ""
    check("退出批量后自进化解除锁定并恢复展开",
          "is-batch-locked" not in cls_exit and "is-collapsed" not in cls_exit
          and page.locator("#ppRun").is_enabled() and page.locator("#ppList").is_visible())

    # ── 自进化标签 / 经验页签联动 ──────────────────────────────
    page.goto(BASE)
    page.wait_for_timeout(700)

    def meta_of(name):
        return page.locator(f'.skill-card[data-name="{name}"] .skill-meta').inner_text().replace("\n", " ")

    check("开启沉淀的技能卡展示自进化与经验数",
          "自进化" in meta_of("sheet_sync") and "2 个经验" in meta_of("sheet_sync"), meta_of("sheet_sync"))
    check("未开启沉淀不展示自进化", "自进化" not in meta_of("pdf_extract"), meta_of("pdf_extract"))

    page.locator('.pp-card[data-id="p2"]').click()
    page.wait_for_timeout(1000)
    check("应用经验卡片打开编辑器", page.locator("#skillEditorFrame").count() == 1
          and page.locator("#skillProposalFrame").count() == 0)
    eframe = page.frame_locator("#skillEditorFrame")
    check("自动定位经验页签", eframe.locator("#panel-exp").is_visible()
          and eframe.locator('[data-tab="exp"]').get_attribute("aria-selected") == "true")
    check("编辑器加载对应技能", eframe.locator("#skillName").input_value() == "sheet_sync")
    check("经验待应用数与卡片一致",
          eframe.locator('#expFilters [data-filter="active"] .num').inner_text().strip() == "2")
    check("开关状态与卡片一致（开）", eframe.locator("#evoSwitch").is_checked())
    eframe.locator("#headClose").click()
    page.wait_for_timeout(500)
    check("关闭编辑器 iframe 移除", page.locator("#skillEditorFrame").count() == 0)

    page.locator('.pp-card[data-id="p4"]').click()
    page.wait_for_timeout(1000)
    eframe = page.frame_locator("#skillEditorFrame")
    check("关闭沉淀的技能开关默认关", not eframe.locator("#evoSwitch").is_checked())
    check("关闭沉淀时经验数仍可查看",
          eframe.locator('#expFilters [data-filter="active"] .num').inner_text().strip() == "2")
    eframe.locator("#evoSwitch").click(force=True)
    page.wait_for_timeout(400)
    check("打开沉淀开关外层出现自进化标签",
          "自进化" in meta_of("pdf_extract") and "2 个经验" in meta_of("pdf_extract"), meta_of("pdf_extract"))
    eframe.locator('[data-check="e1"]').click()
    page.wait_for_timeout(200)
    eframe.locator("#applySel").click()
    page.wait_for_timeout(500)
    check("应用经验后待应用数减少",
          eframe.locator('#expFilters [data-filter="active"] .num').inner_text().strip() == "1")
    check("外层卡片经验数同步", "1 个经验" in meta_of("pdf_extract"), meta_of("pdf_extract"))
    eframe.locator("#headClose").click()
    page.wait_for_timeout(500)
    check("关闭后外层标签仍保留",
          "自进化" in meta_of("pdf_extract") and "1 个经验" in meta_of("pdf_extract"))

    # ── 立即评审二次确认 ──────────────────────────────────────
    page.click("#ppRun")
    page.wait_for_timeout(300)
    check("评审确认标题", page.locator("#confirmTitle").inner_text().strip() == "当前不在低峰时段")
    check("评审确认文案",
          page.locator("#confirmBody").inner_text().strip() ==
          "技能评审默认只在每天的低峰窗口内运行，避免占用高峰期的模型资源。现在立即评审会与正常会话争用模型资源，确定继续？",
          page.locator("#confirmBody").inner_text().strip())
    check("评审确认按钮", page.locator("#confirmCancel").inner_text().strip() == "取消"
          and page.locator("#confirmOk").inner_text().strip() == "仍然立即评审")
    page.click("#confirmCancel")
    page.wait_for_timeout(200)
    check("取消评审关闭确认且不触发",
          page.locator("#confirm").is_hidden() and not page.locator("#ppRun").is_disabled())
    page.click("#ppRun")
    page.wait_for_timeout(200)
    page.click("#confirmOk")
    page.wait_for_timeout(250)
    check("确认后进入评审中",
          page.locator("#ppRun").is_disabled() and "评审中" in page.locator("#ppRun").inner_text())
    page.wait_for_timeout(2500)
    check("评审结束恢复按钮与提示",
          not page.locator("#ppRun").is_disabled()
          and page.locator("#ppRun").inner_text().strip() == "立即评审"
          and "评审完成" in page.locator("#toastText").inner_text())

    browser.close()

for name, ok, detail in results:
    print(("PASS" if ok else "FAIL"), "-", name, detail)
print("console errors:", errors)
print("SUMMARY", sum(1 for _, ok, _ in results if ok), "/", len(results))
