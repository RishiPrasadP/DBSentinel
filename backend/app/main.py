"""
DBSentinel Central API Application.
FastAPI entrypoint with async MongoDB lifecycle, CORS middleware,
WebSocket endpoint, and API v1 routing.
"""
from contextlib import asynccontextmanager
import logging
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from backend.app.core.config import settings
from backend.app.core.security import decode_token
from backend.app.core.exceptions import (
    DBSentinelException,
    EntityNotFoundException,
    EntityAlreadyExistsException,
    AuthenticationException,
    AuthorizationException,
    TargetConnectionException,
)
from backend.app.db.mongo import mongo_manager
from backend.app.db.indexes import init_indexes_and_bootstrap
from backend.app.api.v1.router import api_v1_router
from backend.app.realtime.websocket import ws_manager

logging.basicConfig(
    level=logging.INFO if not settings.is_production else logging.WARNING,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("dbsentinel")


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: Connect to MongoDB and initialize collections/indexes/bootstrap superadmin
    logger.info("Initializing DBSentinel backend...")
    await mongo_manager.connect()
    await init_indexes_and_bootstrap()
    logger.info("DBSentinel MongoDB indexes and bootstrap successfully initialized.")
    yield
    # Shutdown: Close database connections
    logger.info("Shutting down DBSentinel backend...")
    await mongo_manager.close()
    logger.info("Database connections closed.")


app = FastAPI(
    title=settings.PROJECT_NAME,
    description="Enterprise Database Monitoring, Administration and Security Platform",
    version="2.0.0",
    lifespan=lifespan,
    docs_url="/docs" if settings.api_docs_enabled else None,
    redoc_url="/redoc" if settings.api_docs_enabled else None,
    openapi_url="/openapi.json" if settings.api_docs_enabled else None,
)

# CORS Configuration
origins = settings.FRONTEND_ORIGINS_LIST
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins if origins else [],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Global Exception Handlers
@app.exception_handler(EntityNotFoundException)
async def not_found_handler(request, exc: EntityNotFoundException):
    return JSONResponse(status_code=status.HTTP_404_NOT_FOUND, content={"detail": exc.message})


@app.exception_handler(EntityAlreadyExistsException)
async def conflict_handler(request, exc: EntityAlreadyExistsException):
    return JSONResponse(status_code=status.HTTP_409_CONFLICT, content={"detail": exc.message})


@app.exception_handler(AuthenticationException)
async def auth_handler(request, exc: AuthenticationException):
    return JSONResponse(status_code=status.HTTP_401_UNAUTHORIZED, content={"detail": exc.message})


@app.exception_handler(AuthorizationException)
async def forbidden_handler(request, exc: AuthorizationException):
    return JSONResponse(status_code=status.HTTP_403_FORBIDDEN, content={"detail": exc.message})


@app.exception_handler(TargetConnectionException)
async def target_conn_handler(request, exc: TargetConnectionException):
    return JSONResponse(
        status_code=status.HTTP_502_BAD_GATEWAY,
        content={"detail": exc.message, "target": exc.target, "diagnostics": exc.diagnostics},
    )


@app.exception_handler(DBSentinelException)
async def base_exception_handler(request, exc: DBSentinelException):
    return JSONResponse(status_code=exc.status_code, content={"detail": exc.message})


# Health check endpoint
@app.get("/health", tags=["System"])
@app.get("/api/v1/health", tags=["System"])
async def health_check():
    db_connected = mongo_manager.is_connected
    return {
        "status": "healthy" if db_connected else "degraded",
        "database": "connected" if db_connected else "disconnected",
        "service": settings.PROJECT_NAME,
        "version": "2.0.0",
    }


# Real-time WebSocket endpoint for live monitoring updates
@app.websocket("/ws")
@app.websocket("/api/v1/ws")
async def websocket_endpoint(websocket: WebSocket):
    auth_header = websocket.headers.get("authorization") or ""
    token = websocket.query_params.get("token") or (
        auth_header[7:] if auth_header.startswith("Bearer ") else None
    )
    if not token:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return
    try:
        decode_token(token, expected_scope="access")
    except Exception:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    await ws_manager.connect(websocket)
    try:
        while True:
            # Keepalive listener
            data = await websocket.receive_text()
            if data == "ping":
                await websocket.send_text("pong")
    except WebSocketDisconnect:
        ws_manager.disconnect(websocket)
    except Exception as e:
        logger.debug(f"WebSocket closed: {e}")
        ws_manager.disconnect(websocket)


# Mount API v1 router
app.include_router(api_v1_router, prefix="/api/v1")
