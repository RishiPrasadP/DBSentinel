import sqlite3
import os
import time
import json
from typing import Dict, Any, List, Optional
from app.core.config import settings

def get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(settings.DB_FILE_PATH, timeout=10)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    conn = get_connection()
    cursor = conn.cursor()
    
    # 1. Users table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        full_name TEXT NOT NULL,
        email TEXT UNIQUE NOT NULL,
        organization TEXT,
        hashed_password TEXT NOT NULL,
        is_verified INTEGER DEFAULT 0,
        verification_token TEXT,
        reset_token TEXT,
        reset_token_expires REAL,
        role TEXT DEFAULT 'admin',
        created_at REAL NOT NULL
    );
    """)

    # 2. Servers table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS servers (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        display_name TEXT NOT NULL,
        hostname TEXT NOT NULL,
        ip_address TEXT NOT NULL,
        os_type TEXT NOT NULL,
        os_version TEXT,
        environment TEXT NOT NULL,
        description TEXT,
        tags TEXT DEFAULT '[]',
        access_method TEXT DEFAULT 'agent',
        ssh_port INTEGER DEFAULT 22,
        ssh_user TEXT,
        agent_token TEXT UNIQUE NOT NULL,
        agent_status TEXT DEFAULT 'pending',
        agent_version TEXT DEFAULT 'v2.4.1',
        last_heartbeat REAL,
        cpu_cores INTEGER DEFAULT 16,
        total_memory_gb REAL DEFAULT 64.0,
        health TEXT DEFAULT 'healthy',
        cpu_usage_percent REAL DEFAULT 24.5,
        ram_usage_percent REAL DEFAULT 48.0,
        disk_usage_percent REAL DEFAULT 39.2,
        created_at REAL NOT NULL
    );
    """)

    # 3. Databases table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS databases (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        server_id TEXT,
        display_name TEXT NOT NULL,
        engine TEXT NOT NULL,
        version TEXT,
        environment TEXT NOT NULL,
        description TEXT,
        tags TEXT DEFAULT '[]',
        host TEXT NOT NULL,
        port INTEGER NOT NULL,
        database_name TEXT NOT NULL,
        username TEXT NOT NULL,
        encrypted_password TEXT,
        ssl_mode TEXT DEFAULT 'prefer',
        connection_uri TEXT,
        monitoring_config TEXT DEFAULT '{}',
        collection_interval_seconds INTEGER DEFAULT 5,
        status TEXT DEFAULT 'active',
        health TEXT DEFAULT 'healthy',
        size_gb REAL DEFAULT 120.0,
        active_connections INTEGER DEFAULT 15,
        max_connections INTEGER DEFAULT 500,
        buffer_hit_ratio REAL DEFAULT 99.4,
        replication_lag_ms REAL DEFAULT 4.2,
        qps REAL DEFAULT 420.0,
        p95_latency_ms REAL DEFAULT 1.45,
        created_at REAL NOT NULL,
        updated_at REAL NOT NULL
    );
    """)

    # Seed initial test administrator if not exists
    cursor.execute("SELECT id FROM users WHERE email = 's.jenkins@sentinel.internal'")
    if not cursor.fetchone():
        from app.core.security import hash_password
        admin_pass_hash = hash_password("SentinelAdmin2026!")
        cursor.execute("""
            INSERT INTO users (id, full_name, email, organization, hashed_password, is_verified, role, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            "usr_default_admin_01",
            "Dr. Sarah Jenkins",
            "s.jenkins@sentinel.internal",
            "Sentinel Global Observability",
            admin_pass_hash,
            1,
            "admin",
            time.time()
        ))

    conn.commit()
    conn.close()
