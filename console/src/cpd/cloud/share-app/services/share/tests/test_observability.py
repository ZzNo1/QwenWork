# -*- coding: utf-8 -*-
"""Trace-id propagation tests for the share service."""
from __future__ import annotations


def test_trace_header_is_echoed(share_app_client):
    r = share_app_client.client.get(
        "/api/v1/share/public/shares/nonexistent",
        headers={"X-Share-Trace-Id": "abc12345dead"},
    )
    assert r.status_code == 404
    assert r.headers.get("X-Share-Trace-Id") == "abc12345dead"


def test_invalid_trace_header_is_replaced(share_app_client):
    r = share_app_client.client.get(
        "/api/v1/share/public/shares/nonexistent",
        headers={"X-Share-Trace-Id": "not-a-trace"},
    )
    assert r.status_code == 404
    trace = r.headers.get("X-Share-Trace-Id") or ""
    assert trace != "not-a-trace"
    assert len(trace) == 12
