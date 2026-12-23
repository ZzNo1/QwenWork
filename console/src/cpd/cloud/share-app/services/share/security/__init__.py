# -*- coding: utf-8 -*-
"""Phase 3.3 security subpackage: auth, audit, settings.

Layered to keep ``router.py`` and ``controller.py`` decoupled from the
specifics of Bearer-token validation and audit logging.  Public API:

- ``security.auth.require_bearer``  — FastAPI dependency, returns
  principal identifier (16-hex hash of token).
- ``security.audit.log_event``      — async helper, persists an audit
  row to ``share_audit_logs``.
- ``security.settings.get_settings`` — env-backed Settings dataclass.
"""
