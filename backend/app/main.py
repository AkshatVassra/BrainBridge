"""BrainBridge API (FastAPI). Mirrors the original contract: JSON bodies, {"error": "..."} on failure,
201 for POST creations, session in the HttpOnly `bb_session` cookie."""
from __future__ import annotations

import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from .common import HttpError
from .db import ensure_ready

log = logging.getLogger("brainbridge")

app = FastAPI(title="BrainBridge API", version="1.0.0", docs_url="/api/docs", openapi_url="/api/openapi.json")


@app.exception_handler(HttpError)
async def http_error(_req: Request, exc: HttpError):
    return JSONResponse({"error": exc.message}, status_code=exc.status)


@app.exception_handler(RequestValidationError)
async def validation_error(_req: Request, exc: RequestValidationError):
    return JSONResponse({"error": "Invalid request body."}, status_code=400)


@app.exception_handler(Exception)
async def unhandled(_req: Request, exc: Exception):
    log.exception("Unhandled error", exc_info=exc)
    return JSONResponse({"error": "Something went wrong on the server. Please try again."}, status_code=500)


@app.on_event("startup")
def _startup() -> None:
    ensure_ready()


from .routers import auth, org, knowledge, interviews, documents, risk, transfers, assistant, dashboard, handover  # noqa: E402

for r in (auth, org, knowledge, interviews, documents, risk, transfers, assistant, dashboard, handover):
    app.include_router(r.router)
