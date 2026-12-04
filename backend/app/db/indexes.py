import logging
import uuid
from datetime import datetime, timezone
from backend.app.db.mongo import mongo_manager
from backend.app.core.config import settings
from backend.app.core.security import hash_password

logger = logging.getLogger("dbsentinel.db")


async def _bootstrap_initial_superadmin(users_col) -> None:
    """
    Create initial Super Admin only if explicitly provided via environment variables
    and no superadmin account exists yet. Never hardcodes credentials.
    """
    admin_email = (settings.FIRST_SUPERADMIN_EMAIL or "").strip().lower()
    admin_password = settings.FIRST_SUPERADMIN_PASSWORD or ""
    admin_name = (settings.FIRST_SUPERADMIN_NAME or "Initial Administrator").strip()

    if not admin_email or not admin_password:
        existing_count = await users_col.count_documents({})
        if existing_count == 0:
            logger.info(
                "No users exist yet. Run 'python3 -m backend.app.cli bootstrap-admin' to create the initial Super Admin."
            )
        return

    if admin_password.startswith("CHANGE_ME") or len(admin_password) < 8:
        logger.warning("FIRST_SUPERADMIN_PASSWORD rejected (placeholder or shorter than 8 characters).")
        return

    existing_admin = await users_col.find_one({"email": admin_email})
    if existing_admin:
        return

    now = datetime.now(timezone.utc)
    admin_id = f"usr_{uuid.uuid4().hex[:12]}"
    await users_col.insert_one(
        {
            "_id": admin_id,
            "id": admin_id,
            "email": admin_email,
            "full_name": admin_name,
            "organization_id": "org_default",
            "organization_name": "Default Organization",
            "hashed_password": hash_password(admin_password),
            "role": "superadmin",
            "is_active": True,
            "is_verified": True,
            "created_at": now,
            "updated_at": now,
        }
    )
    logger.info("Bootstrapped initial Super Admin account for configured administrator email.")


async def init_indexes_and_bootstrap():
    """Create indexes for all collections and bootstrap initial admin only when explicitly configured."""
    try:
        # 1. users
        users = mongo_manager.get_collection("users")
        await users.create_index("email", unique=True)
        await users.create_index("organization_id")
        await users.create_index("role")
        await _bootstrap_initial_superadmin(users)

        # 2. organizations
        orgs = mongo_manager.get_collection("organizations")
        await orgs.create_index("name", unique=True)

        # 3. servers
        servers = mongo_manager.get_collection("servers")
        await servers.create_index("hostname")
        await servers.create_index("ip_address")
        await servers.create_index("owner_id")
        await servers.create_index("user_id")
        await servers.create_index("organization_id")

        # 4. databases
        dbs = mongo_manager.get_collection("databases")
        await dbs.create_index("name")
        await dbs.create_index("server_id")
        await dbs.create_index("owner_id")
        await dbs.create_index("user_id")
        await dbs.create_index("engine")
        await dbs.create_index("health")

        # 5. encrypted_credentials
        creds = mongo_manager.get_collection("encrypted_credentials")
        await creds.create_index("target_id", unique=True)

        # 6. agents
        agents = mongo_manager.get_collection("agents")
        await agents.create_index("token", unique=True)
        await agents.create_index("server_id")
        await agents.create_index("last_heartbeat")

        # 7. metrics
        metrics = mongo_manager.get_collection("metrics")
        await metrics.create_index([("target_id", 1), ("timestamp", -1)])
        await metrics.create_index([("server_id", 1), ("timestamp", -1)])
        await metrics.create_index("timestamp")

        # 8. alerts
        alerts = mongo_manager.get_collection("alerts")
        await alerts.create_index([("status", 1), ("severity", 1)])
        await alerts.create_index("target_id")
        await alerts.create_index("created_at")

        # 9. alert_rules
        alert_rules = mongo_manager.get_collection("alert_rules")
        await alert_rules.create_index("enabled")

        # 10. security_events
        sec_events = mongo_manager.get_collection("security_events")
        await sec_events.create_index([("severity", 1), ("timestamp", -1)])
        await sec_events.create_index("target_id")

        # 11. audit_logs
        audit_logs = mongo_manager.get_collection("audit_logs")
        await audit_logs.create_index([("user_id", 1), ("timestamp", -1)])
        await audit_logs.create_index("action")

        # 12. backups
        backups = mongo_manager.get_collection("backups")
        await backups.create_index([("database_id", 1), ("created_at", -1)])

        # 13. reports
        reports = mongo_manager.get_collection("reports")
        await reports.create_index("created_at")

        # 14. notifications
        notifs = mongo_manager.get_collection("notifications")
        await notifs.create_index([("user_id", 1), ("read", 1)])

        # 15. discovered_databases, explorer_snapshots & explorer_change_events
        disc = mongo_manager.get_collection("discovered_databases")
        await disc.create_index([("owner_id", 1), ("connection_id", 1)], unique=True)

        snaps = mongo_manager.get_collection("explorer_snapshots")
        await snaps.create_index([("owner_id", 1), ("connection_id", 1), ("captured_at", -1)])

        chg = mongo_manager.get_collection("explorer_change_events")
        await chg.create_index([("owner_id", 1), ("connection_id", 1), ("timestamp", -1)])

        logger.info("MongoDB collections and indexes initialized successfully.")
    except Exception as e:
        logger.warning("Index initialization notice: %s", e)
