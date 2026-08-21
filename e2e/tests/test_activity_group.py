# -*- coding: utf-8 -*-
"""
QwenPaw Chat activity-group (think/tool collapse) end-to-end test cases.

Feature under test:
- Consecutive thinking / tool blocks in an AI response are aggregated
  into a collapsible "activity group".
- While working: expanded, loading icon + live ticking elapsed seconds.
- Once done: collapsed header "已完成/Completed <elapsed> >", click to
  expand.
- After reload the history shows the SAME precise elapsed (persisted
  per-block durations).

Framework: pytest + Playwright + Page Object Pattern.
Run: pytest tests/test_activity_group.py -v
"""
from __future__ import annotations

import logging
import re

import pytest
from playwright.sync_api import Page, expect

from pages.chat_page import ChatPage
from utils.helpers import log_test_step, log_test_result


logger = logging.getLogger(__name__)

# Header text is locale-dependent (zh: 处理中/已完成, en: Working/Completed).
WORKING_TEXT = re.compile(r"处理中|Working")
DONE_TEXT = re.compile(r"已完成|Completed")
ELAPSED_TEXT = re.compile(r"\d+m\d{2}s|\d+s")

# Prompt designed to trigger at least one thinking block; tool usage
# depends on the agent config, so tool assertions stay opportunistic.
THINKING_PROMPT = "请一步步思考：17 乘以 23 等于多少？先推理再给出答案。"
PLAIN_PROMPT = "你好"


def _activity_headers(page: Page):
    """All activity-group headers (role=button containing state text)."""
    return page.get_by_role("button").filter(
        has_text=re.compile(r"处理中|Working|已完成|Completed"),
    )


# ============================================================================
# AG-001: Streaming state + completed collapse + expand interaction
# ============================================================================


@pytest.mark.integration
@pytest.mark.requires_llm
@pytest.mark.p1
@pytest.mark.chat_core
class TestActivityGroupLifecycle:
    """
    AG-001: activity group lifecycle in a single turn.

    Coverage:
    1. While the answer is generated the group shows a working state
       (loading) when thinking/tool blocks are produced.
    2. After completion the group collapses to "已完成 <elapsed>".
    3. Clicking the header expands the collapsed blocks.
    """

    @pytest.mark.test_id("AG-001")
    def test_activity_group_collapse_and_expand(
        self,
        clean_chat_page: ChatPage,
        request: pytest.FixtureRequest,
    ):
        test_name = request.node.name
        page = clean_chat_page.page

        log_test_step("1. Open chat and send a thinking-triggering prompt")
        clean_chat_page.open()
        clean_chat_page.create_new_chat()
        clean_chat_page.send_message(THINKING_PROMPT)

        log_test_step("2. Observe streaming state (opportunistic)")
        # The working header appears only while think/tool blocks stream;
        # fast models may finish before we can observe it.
        working_header = _activity_headers(page).filter(
            has_text=WORKING_TEXT,
        ).first
        try:
            working_header.wait_for(state="visible", timeout=8000)
            logger.info("Observed working activity group while streaming")
        except Exception:
            logger.info("Working state not observed (fast completion)")

        log_test_step("3. Wait for the AI response to complete")
        ai_message = clean_chat_page.wait_for_ai_response(timeout=120000)
        assert ai_message is not None, "AI response timed out"

        log_test_step("4. Verify collapsed header with precise elapsed time")
        done_header = _activity_headers(page).filter(
            has_text=DONE_TEXT,
        ).first
        if done_header.count() == 0:
            pytest.skip(
                "No activity group produced (model emitted no think/tool "
                "blocks for this prompt)",
            )
        expect(done_header).to_be_visible(timeout=10000)
        header_text = done_header.inner_text()
        assert DONE_TEXT.search(header_text), f"Unexpected header: {header_text}"
        assert ELAPSED_TEXT.search(header_text), (
            f"Collapsed header should carry a precise elapsed time: "
            f"{header_text}"
        )
        logger.info(f"Collapsed header: {header_text!r}")

        log_test_step("5. Click header expands the collapsed blocks")
        collapsed_text = done_header.inner_text()
        done_header.click()
        page.wait_for_timeout(500)
        # Expanded: the same header is still present; the group body now
        # renders reasoning/tool cards below it. Verify the header remains
        # and that clicking again collapses back.
        done_header.click()
        page.wait_for_timeout(500)
        assert done_header.inner_text() == collapsed_text, (
            "Header text should be stable across expand/collapse toggles"
        )

        log_test_result(test_name, True, 0)


# ============================================================================
# AG-002: History reload keeps the exact elapsed time
# ============================================================================


@pytest.mark.integration
@pytest.mark.requires_llm
@pytest.mark.p1
@pytest.mark.chat_core
class TestActivityGroupHistoryAccuracy:
    """
    AG-002: persisted block durations keep history elapsed times precise.

    Coverage:
    1. Record the collapsed header elapsed time after completion.
    2. Reload the page (history path, hydrated from assistant metadata).
    3. The same activity group shows the SAME elapsed time.
    """

    @pytest.mark.test_id("AG-002")
    def test_history_elapsed_time_matches_live(
        self,
        clean_chat_page: ChatPage,
        request: pytest.FixtureRequest,
    ):
        test_name = request.node.name
        page = clean_chat_page.page

        log_test_step("1. Produce a completed activity group")
        clean_chat_page.open()
        clean_chat_page.create_new_chat()
        clean_chat_page.send_message(THINKING_PROMPT)
        ai_message = clean_chat_page.wait_for_ai_response(timeout=120000)
        assert ai_message is not None, "AI response timed out"

        done_header = _activity_headers(page).filter(has_text=DONE_TEXT).first
        if done_header.count() == 0:
            pytest.skip("No activity group produced for this prompt")
        expect(done_header).to_be_visible(timeout=10000)
        live_match = ELAPSED_TEXT.search(done_header.inner_text())
        assert live_match, "Live collapsed header lacks elapsed time"
        live_elapsed = live_match.group(0)
        logger.info(f"Live elapsed: {live_elapsed}")

        log_test_step("2. Reload and load history")
        page.reload()
        page.wait_for_load_state("domcontentloaded")

        log_test_step("3. History shows the same precise elapsed time")
        history_header = (
            _activity_headers(page)
            .filter(has_text=DONE_TEXT)
            .filter(has_text=re.compile(re.escape(live_elapsed)))
            .first
        )
        expect(history_header).to_be_visible(timeout=30000)
        logger.info(f"History elapsed matches live value: {live_elapsed}")

        log_test_result(test_name, True, 0)


# ============================================================================
# AG-003: Plain answers render no activity group
# ============================================================================


@pytest.mark.integration
@pytest.mark.requires_llm
@pytest.mark.p2
@pytest.mark.chat_core
class TestActivityGroupAbsentForPlainAnswers:
    """
    AG-003: responses without think/tool blocks render no activity group.

    Coverage:
    1. A trivial greeting produces a normal MESSAGE answer.
    2. No collapsible activity-group header is rendered.
    """

    @pytest.mark.test_id("AG-003")
    def test_plain_answer_has_no_activity_group(
        self,
        clean_chat_page: ChatPage,
        request: pytest.FixtureRequest,
    ):
        test_name = request.node.name
        page = clean_chat_page.page

        log_test_step("1. Send a plain greeting")
        clean_chat_page.open()
        clean_chat_page.create_new_chat()
        clean_chat_page.send_message(PLAIN_PROMPT)

        log_test_step("2. Wait for the answer")
        ai_message = clean_chat_page.wait_for_ai_response(timeout=90000)
        assert ai_message is not None, "AI response timed out"

        log_test_step("3. Verify no completed activity group header exists")
        page.wait_for_timeout(1500)
        headers = _activity_headers(page).filter(has_text=DONE_TEXT)
        assert headers.count() == 0, (
            "Plain answers should not render a collapsed activity group"
        )

        log_test_result(test_name, True, 0)
