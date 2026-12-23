# -*- coding: utf-8 -*-
"""Conversation-sharing cloud-side service (Phase 3 prototype).

This sub-package implements the relay/sink side of the share feature:
receiving share payloads from the local QwenPaw app, storing metadata
in SQLite (dev) / MySQL (prod), and serving the share page + file
downloads to browsers.

It runs as an independent FastAPI app (``uvicorn services.share.main:app``)
on port 8001 during local development.  In Phase 4 the entire directory
is migrated into the message-relay service repository and merged into
that service's FastAPI app.
"""
