"""
Secure Connection Resolver, URI Parser, Engine Auto-Detector, and JSON/BSON Serializer.
Handles credential decryption strictly scoped by owner_id and prevents secret leakage.
"""
import base64
import re
import socket
import uuid as uuid_lib
from datetime import date, datetime
from decimal import Decimal
from typing import Any, Dict, Optional, Tuple
from urllib.parse import parse_qs, unquote, urlparse

from bson import Binary, Decimal128, ObjectId
from bson.regex import Regex

from backend.app.core.exceptions import DBSentinelException, EntityNotFoundException
from backend.app.core.security import decrypt_credential
from backend.app.db.mongo import get_database

DEFAULT_ENGINE_PORTS: Dict[str, int] = {
    "postgresql": 5432,
    "mysql": 3306,
    "mariadb": 3306,
    "mongodb": 27017,
    "sqlserver": 1433,
}

ENGINE_ALIASES: Dict[str, str] = {
    "postgres": "postgresql",
    "postgresql": "postgresql",
    "postgresql+psycopg": "postgresql",
    "postgresql+asyncpg": "postgresql",
    "mysql": "mysql",
    "mysql+pymysql": "mysql",
    "mariadb": "mariadb",
    "mongo": "mongodb",
    "mongodb": "mongodb",
    "mongodb+srv": "mongodb",
    "mssql": "sqlserver",
    "sqlserver": "sqlserver",
    "auto": "auto",
}


def normalize_engine(engine: Optional[str]) -> str:
    raw = (engine or "auto").strip().lower()
    return ENGINE_ALIASES.get(raw, raw)


def default_port_for_engine(engine: str) -> int:
    return DEFAULT_ENGINE_PORTS.get(normalize_engine(engine), 5432)


def default_db_for_engine(engine: str) -> str:
    norm = normalize_engine(engine)
    if norm == "mongodb":
        return "admin"
    if norm in ("mysql", "mariadb"):
        return "information_schema"
    if norm == "sqlserver":
        return "master"
    return "postgres"


def parse_connection_uri(uri: str) -> Dict[str, Any]:
    """
    Parse database connection URI cleanly without logging or persisting plaintext secrets externally.
    Supports mongodb://, mongodb+srv://, postgresql://, postgres://, mysql://, mariadb://, mssql://.
    """
    cleaned = (uri or "").strip()
    if not cleaned:
        raise DBSentinelException(status_code=400, detail="Connection URI cannot be empty.")

    parsed = urlparse(cleaned)
    scheme = (parsed.scheme or "").lower()
    if not scheme:
        raise DBSentinelException(status_code=400, detail="Invalid connection URI: missing scheme.")

    engine = normalize_engine(scheme)
    if engine == "auto" or engine not in DEFAULT_ENGINE_PORTS:
        raise DBSentinelException(
            status_code=400,
            detail=f"Unsupported connection URI scheme '{scheme}'. Supported: mongodb, postgresql, mysql, mariadb, mssql.",
        )

    host = parsed.hostname or "localhost"
    port = parsed.port or (27017 if scheme == "mongodb+srv" else default_port_for_engine(engine))
    username = unquote(parsed.username) if parsed.username else ""
    password = unquote(parsed.password) if parsed.password else None
    db_path = (parsed.path or "").lstrip("/")
    if "/" in db_path:
        db_path = db_path.split("/", 1)[0]

    qs = parse_qs(parsed.query or "")
    qs_lower = {k.lower(): [v.lower() for v in vals] for k, vals in qs.items()}
    if (
        "true" in qs_lower.get("tlsallowinvalidcertificates", [])
        or "1" in qs_lower.get("tlsallowinvalidcertificates", [])
        or "true" in qs_lower.get("tlsinsecure", [])
        or "1" in qs_lower.get("tlsinsecure", [])
        or "cert_none" in qs_lower.get("ssl_cert_reqs", [])
    ):
        raise DBSentinelException(
            status_code=400,
            detail="Disabling TLS certificate verification in connection URIs is not permitted.",
        )

    ssl_param = (qs.get("ssl", [""])[0] or qs.get("tls", [""])[0]).lower()
    ssl_mode = (qs.get("sslmode", [""])[0] or "").lower()
    ssl_enabled = (
        scheme == "mongodb+srv"
        or ssl_param in ("true", "1", "yes")
        or ssl_mode in ("require", "verify-ca", "verify-full")
    )
    auth_source = qs.get("authSource", [None])[0]

    return {
        "engine": engine,
        "scheme": scheme,
        "host": host,
        "port": int(port),
        "username": username,
        "password": password,
        "database_name": db_path or default_db_for_engine(engine),
        "ssl_enabled": ssl_enabled,
        "ssl_mode": ssl_mode or ("require" if ssl_enabled else "prefer"),
        "auth_source": auth_source,
        "is_srv": scheme == "mongodb+srv",
    }


def _probe_port_protocol(host: str, port: int, timeout_seconds: int = 3) -> Optional[str]:
    """Identify database wire protocol from TCP banner / handshake probe."""
    try:
        resolved_ip = socket.gethostbyname(host)
    except Exception:
        return None

    # 1. Check MySQL/MariaDB server greeting packet (sent immediately on connect)
    try:
        with socket.create_connection((resolved_ip, port), timeout=timeout_seconds) as sock:
            sock.settimeout(min(1.5, float(timeout_seconds)))
            try:
                banner = sock.recv(256)
                # MySQL packet: 3-byte len + 1-byte seq(0) + 1-byte protocol(10/0x0a)
                if len(banner) > 5 and banner[3] == 0 and banner[4] == 10:
                    lower_banner = banner.lower()
                    if b"mariadb" in lower_banner:
                        return "mariadb"
                    return "mysql"
            except socket.timeout:
                pass
    except Exception:
        return None

    # 2. Check PostgreSQL SSLRequest ('S' or 'N' single-byte response)
    try:
        with socket.create_connection((resolved_ip, port), timeout=timeout_seconds) as sock:
            sock.settimeout(min(1.5, float(timeout_seconds)))
            ssl_req = bytes([0x00, 0x00, 0x00, 0x08, 0x04, 0xD2, 0x16, 0x2F])
            sock.sendall(ssl_req)
            resp = sock.recv(1)
            if resp in (b"S", b"N"):
                return "postgresql"
    except Exception:
        pass

    # 3. Check MongoDB hello wire check using pymongo short timeout
    try:
        from pymongo import MongoClient

        client = MongoClient(
            host=host,
            port=port,
            serverSelectionTimeoutMS=int(timeout_seconds * 1000),
            connectTimeoutMS=int(timeout_seconds * 1000),
            socketTimeoutMS=int(timeout_seconds * 1000),
            directConnection=True,
        )
        try:
            res = client.admin.command("hello")
            if res.get("ok") == 1 or "ismaster" in res or "maxWireVersion" in res:
                return "mongodb"
        finally:
            client.close()
    except Exception:
        pass

    return None


def detect_engine_sync(
    host: Optional[str] = "localhost",
    port: Optional[int] = None,
    connection_uri: Optional[str] = None,
    engine_hint: Optional[str] = None,
    timeout_seconds: int = 3,
) -> Dict[str, Any]:
    """
    Auto-detect database engine from connection URI, wire protocol probe, or standard port heuristics.
    """
    if connection_uri and connection_uri.strip():
        parsed = parse_connection_uri(connection_uri)
        return {
            "detected": True,
            "engine": parsed["engine"],
            "detection_method": "uri_scheme",
            "host": parsed["host"],
            "port": parsed["port"],
            "database_name": parsed["database_name"],
            "username": parsed["username"],
            "ssl_enabled": parsed["ssl_enabled"],
            "auth_source": parsed.get("auth_source"),
            "details": f"Detected engine '{parsed['engine']}' from URI scheme '{parsed['scheme']}://'",
        }

    target_host = (host or "localhost").strip()
    hint_norm = normalize_engine(engine_hint) if engine_hint else "auto"

    if port:
        probed = _probe_port_protocol(target_host, int(port), timeout_seconds=timeout_seconds)
        if probed:
            return {
                "detected": True,
                "engine": probed,
                "detection_method": "wire_protocol",
                "host": target_host,
                "port": int(port),
                "database_name": default_db_for_engine(probed),
                "ssl_enabled": False,
                "details": f"Detected '{probed}' via wire protocol handshake on {target_host}:{port}",
            }

        port_map = {27017: "mongodb", 5432: "postgresql", 3306: "mysql", 1433: "sqlserver"}
        inferred = port_map.get(int(port)) or (hint_norm if hint_norm != "auto" else None)
        if inferred:
            return {
                "detected": True,
                "engine": inferred,
                "detection_method": "port_heuristic",
                "host": target_host,
                "port": int(port),
                "database_name": default_db_for_engine(inferred),
                "ssl_enabled": False,
                "details": f"Inferred '{inferred}' from port {port} (target did not answer wire probe within {timeout_seconds}s)",
            }

    # No port specified: scan standard ports on host
    for candidate_port, candidate_engine in ((27017, "mongodb"), (5432, "postgresql"), (3306, "mysql")):
        probed = _probe_port_protocol(target_host, candidate_port, timeout_seconds=min(2, timeout_seconds))
        if probed:
            return {
                "detected": True,
                "engine": probed,
                "detection_method": "port_scan_wire_protocol",
                "host": target_host,
                "port": candidate_port,
                "database_name": default_db_for_engine(probed),
                "ssl_enabled": False,
                "details": f"Discovered live '{probed}' service listening on {target_host}:{candidate_port}",
            }

    if hint_norm != "auto" and hint_norm in DEFAULT_ENGINE_PORTS:
        fallback_port = default_port_for_engine(hint_norm)
        return {
            "detected": False,
            "engine": hint_norm,
            "detection_method": "hint_fallback",
            "host": target_host,
            "port": fallback_port,
            "database_name": default_db_for_engine(hint_norm),
            "ssl_enabled": False,
            "details": f"Could not reach live wire service on {target_host}; using hint '{hint_norm}'",
        }

    return {
        "detected": False,
        "engine": None,
        "detection_method": "unmatched",
        "host": target_host,
        "port": port,
        "database_name": None,
        "ssl_enabled": False,
        "details": f"Unable to auto-detect database engine on {target_host}" + (f":{port}" if port else ""),
    }


def resolve_request_connection(payload: Any) -> Dict[str, Any]:
    """Normalize DatabaseCreateRequest or ConnectionTestRequest into canonical connection config."""
    uri = getattr(payload, "connection_uri", None)
    parsed_uri = parse_connection_uri(uri) if uri and uri.strip() else None

    raw_engine = normalize_engine(getattr(payload, "engine", "auto"))
    if raw_engine == "auto":
        if parsed_uri:
            engine = parsed_uri["engine"]
        else:
            det = detect_engine_sync(
                host=getattr(payload, "host", "localhost"),
                port=getattr(payload, "port", None),
                timeout_seconds=getattr(payload, "timeout_seconds", 3) or 3,
            )
            if not det.get("engine"):
                raise DBSentinelException(
                    status_code=400,
                    detail=det.get("details") or "Could not auto-detect database engine. Please specify an engine or URI.",
                )
            engine = det["engine"]
    else:
        engine = raw_engine

    host = (parsed_uri["host"] if parsed_uri else None) or getattr(payload, "host", "localhost") or "localhost"
    port = (
        getattr(payload, "port", None)
        or (parsed_uri["port"] if parsed_uri else None)
        or default_port_for_engine(engine)
    )
    database_name = (
        getattr(payload, "database_name", None)
        or (parsed_uri["database_name"] if parsed_uri else None)
        or default_db_for_engine(engine)
    )
    username = (
        getattr(payload, "username", None)
        if getattr(payload, "username", None)
        else (parsed_uri["username"] if parsed_uri else "")
    )
    password = (
        getattr(payload, "password", None)
        if getattr(payload, "password", None) not in (None, "")
        else (parsed_uri["password"] if parsed_uri else "")
    )
    ssl_enabled = bool(
        getattr(payload, "ssl_enabled", False)
        or (parsed_uri["ssl_enabled"] if parsed_uri else False)
    )
    ssl_mode = getattr(payload, "ssl_mode", None) or (parsed_uri["ssl_mode"] if parsed_uri else "prefer")
    auth_source = parsed_uri.get("auth_source") if parsed_uri else None

    return {
        "engine": engine,
        "host": host.strip(),
        "port": int(port),
        "database_name": database_name.strip(),
        "username": (username or "").strip(),
        "password": password,
        "ssl_enabled": ssl_enabled,
        "ssl_mode": ssl_mode,
        "auth_source": auth_source,
        "connection_uri": uri.strip() if uri and uri.strip() else None,
        "timeout_seconds": int(getattr(payload, "timeout_seconds", 5) or 5),
    }


async def resolve_connection_config(connection_id: str, owner_id: str) -> Dict[str, Any]:
    """
    Fetch registered connection from DBSentinel MongoDB scoped by owner_id and decrypt credentials.
    Never exposes secrets back through API responses.
    """
    db = get_database()
    databases_col = db.get_collection("databases")
    doc = await databases_col.find_one(
        {"$and": [{"$or": [{"_id": connection_id}, {"id": connection_id}]}, {"owner_id": owner_id}]}
    )
    if not doc:
        raise EntityNotFoundException(f"Database connection '{connection_id}' not found in your workspace.")

    enc_pw = doc.get("encrypted_password")
    password = decrypt_credential(enc_pw) if enc_pw else None
    enc_uri = doc.get("encrypted_connection_uri")
    connection_uri = decrypt_credential(enc_uri) if enc_uri else None

    parsed_uri = parse_connection_uri(connection_uri) if connection_uri else None
    engine = normalize_engine(doc.get("engine") or (parsed_uri["engine"] if parsed_uri else "postgresql"))

    return {
        "connection_id": str(doc.get("id") or doc.get("_id")),
        "connection_name": doc.get("display_name") or doc.get("name") or doc.get("database_name") or "",
        "owner_id": owner_id,
        "engine": engine,
        "host": doc.get("host") or (parsed_uri["host"] if parsed_uri else "localhost"),
        "port": int(doc.get("port") or (parsed_uri["port"] if parsed_uri else default_port_for_engine(engine))),
        "database_name": doc.get("database_name")
        or (parsed_uri["database_name"] if parsed_uri else default_db_for_engine(engine)),
        "username": doc.get("username") or (parsed_uri["username"] if parsed_uri else ""),
        "password": password if password is not None else (parsed_uri["password"] if parsed_uri else None),
        "ssl_enabled": bool(doc.get("ssl_enabled") or (parsed_uri["ssl_enabled"] if parsed_uri else False)),
        "ssl_mode": doc.get("ssl_mode") or (parsed_uri["ssl_mode"] if parsed_uri else "prefer"),
        "auth_source": doc.get("auth_source") or (parsed_uri.get("auth_source") if parsed_uri else None),
        "connection_uri": connection_uri,
        "version": doc.get("version"),
        "status": doc.get("status", "PENDING"),
        "health": doc.get("health", "pending"),
        "environment": doc.get("environment", "Production"),
        "timeout_seconds": 8,
    }


def to_json_safe(value: Any) -> Any:
    """Recursively convert BSON/SQL driver values to JSON-serializable structures."""
    if value is None or isinstance(value, (bool, int, float, str)):
        return value
    if isinstance(value, ObjectId):
        return str(value)
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    if isinstance(value, (Decimal, Decimal128)):
        try:
            return float(str(value))
        except Exception:
            return str(value)
    if isinstance(value, uuid_lib.UUID):
        return str(value)
    if isinstance(value, (bytes, bytearray, Binary)):
        raw = bytes(value)
        if len(raw) <= 64:
            return f"0x{raw.hex()}"
        return f"<binary {len(raw)} bytes: base64:{base64.b64encode(raw[:48]).decode('ascii')}...>"
    if isinstance(value, Regex):
        return f"/{value.pattern}/{value.flags}"
    if isinstance(value, dict):
        return {str(k): to_json_safe(v) for k, v in value.items()}
    if isinstance(value, (list, tuple, set)):
        return [to_json_safe(item) for item in value]
    return str(value)


def infer_type_name(value: Any) -> str:
    """Return human-readable data type label for MongoDB / dynamic values."""
    if value is None:
        return "null"
    if isinstance(value, bool):
        return "boolean"
    if isinstance(value, ObjectId):
        return "ObjectId"
    if isinstance(value, int):
        return "int"
    if isinstance(value, float):
        return "double"
    if isinstance(value, (Decimal, Decimal128)):
        return "decimal"
    if isinstance(value, datetime):
        return "date"
    if isinstance(value, date):
        return "date"
    if isinstance(value, str):
        return "string"
    if isinstance(value, (bytes, bytearray, Binary)):
        return "binary"
    if isinstance(value, Regex):
        return "regex"
    if isinstance(value, uuid_lib.UUID):
        return "uuid"
    if isinstance(value, dict):
        return "object"
    if isinstance(value, (list, tuple, set)):
        return "array"
    return type(value).__name__


def _sanitize_error_text(msg: str) -> str:
    """Strip any embedded credentials from connection URIs in driver exceptions."""
    return re.sub(r"([a-zA-Z][a-zA-Z0-9+.-]*://[^:/@\s]+:)[^@\s]+(@)", r"\1***\2", msg or "")


def classify_connection_error(exc: Exception) -> Tuple[str, str]:
    """Map raw driver exceptions into safe status code + user-friendly message (never leaking secrets)."""
    msg = _sanitize_error_text(str(exc))
    lower = msg.lower()
    if any(k in lower for k in ("authentication failed", "auth", "28p01", "28000", "1045", "access denied for user", "bad auth")):
        return "auth_failed", "Database authentication failed: verify username, password, or authSource."
    if any(k in lower for k in ("unauthorized", "permission denied", "42501", "1044", "1142", "not authorized")):
        return "permission_restricted", f"Database permission restricted: {msg}"
    if any(k in lower for k in ("timed out", "timeout", "serverselectiontimeouterror")):
        return "timeout", "Connection timed out waiting for target database server."
    return "unreachable", f"Unable to connect to database server: {msg}"
