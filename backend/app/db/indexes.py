import logging
import time
from backend.app.db.mongo import mongo_manager
from backend.app.core.config import settings
from backend.app.core.security import hash_password

logger = logging.getLogger("dbsentinel.db")

async def init_indexes_and_bootstrap():
    """Create indexes for all collections and bootstrap default admin if collection is empty."""
    try:
        # 1. users
        users = mongo_manager.get_collection("users")
        await users.create_index("email", unique=True)
        await users.create_index("organization_id")
        await users.create_index("role")

        # 2. organizations
        orgs = mongo_manager.get_collection("organizations")
        await orgs.create_index("name", unique=True)

        # 3. servers
        servers = mongo_manager.get_collection("servers")
        await servers.create_index("hostname")
        await servers.create_index("ip_address")
        await servers.create_index("user_id")
        await servers.create_index("organization_id")

        # 4. databases
        dbs = mongo_manager.get_collection("databases")
        await dbs.create_index("name")
        await dbs.create_index("server_id")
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

        # First Admin Bootstrap (Never hardcode in routes, use config settings)
        admin_count = await users.count_documents({"role": "Super Admin"})
        if admin_count == 0:
            existing = await users.find_one({"email": settings.FIRST_SUPERADMIN_EMAIL.lower()})
            if not existing:
                import uuid
                admin_id = f"usr_{uuid.uuid4().hex[:12]}"
                await users.insert_one({
                    "id": admin_id,
                    "email": settings.FIRST_SUPERADMIN_EMAIL.lower(),
                    "full_name": settings.FIRST_SUPERADMIN_NAME,
                    "organization_id": "org_default",
                    "organization": "Sentinel Global Observability",
                    "hashed_password": hash_password(settings.FIRST_SUPERADMIN_PASSWORD),
                    "role": "Super Admin",
                    "is_active": True,
                    "is_verified": True,
                    "created_at": time.time(),
                    "updated_at": time.time()
                })
                logger.info("Bootstrapped initial Super Admin: %s", settings.FIRST_SUPERADMIN_EMAIL)

        logger.info("MongoDB collections and indexes initialized successfully.")
    except Exception as e:
        logger.warning("Index initialization notice: %s", e)
