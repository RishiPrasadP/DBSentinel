"""
DBSentinel Administrative CLI.
1. `bootstrap-admin`: Securely creates the initial Super Admin without hardcoded credentials.
2. `cleanup-demo-data`: Explicitly inspects and removes only confirmed demo/sample records in development,
   preserving real user accounts and legitimate user-created records.

Usage:
    PYTHONPATH=. python3 -m backend.app.cli bootstrap-admin
    PYTHONPATH=. python3 -m backend.app.cli cleanup-demo-data --dry-run
    PYTHONPATH=. python3 -m backend.app.cli cleanup-demo-data --confirm
"""
import argparse
import asyncio
import getpass
import sys
import time
import uuid
from typing import Dict

from backend.app.core.config import settings
from backend.app.core.security import hash_password
from backend.app.db.mongo import mongo_manager

DEMO_HOSTNAMES = {
    "prod-aurora-primary-01",
    "prod-aurora-primary-01.internal",
    "prod-pg-us-east-cluster",
    "edge-redis-stream-09",
    "dr-mongo-shard-01",
    "prod-db-node-03.internal",
}

DEMO_DATABASE_NAMES = {
    "customer_billing_db",
    "order_processing_engine",
    "global_inventory_catalog",
}

DEMO_USER_EMAILS = {
    "s.jenkins@sentinel.internal",
}


async def _bootstrap_admin(email: str, full_name: str, password: str) -> int:
    if len(password) < 8:
        print("Error: Password must be at least 8 characters long.", file=sys.stderr)
        return 1

    await mongo_manager.connect()
    try:
        users_col = mongo_manager.get_collection("users")
        email_norm = email.strip().lower()
        existing = await users_col.find_one({"email": email_norm})
        if existing:
            print(f"Error: User '{email_norm}' already exists.", file=sys.stderr)
            return 1

        admin_id = f"usr_{uuid.uuid4().hex[:12]}"
        await users_col.insert_one({
            "_id": admin_id,
            "id": admin_id,
            "email": email_norm,
            "full_name": full_name.strip(),
            "organization_id": "org_default",
            "organization_name": "Default Organization",
            "hashed_password": hash_password(password),
            "role": "superadmin",
            "is_active": True,
            "is_verified": True,
            "created_at": time.time(),
            "updated_at": time.time(),
        })
        storage_mode = "MongoDB" if mongo_manager.is_connected else "in-memory store (MongoDB unreachable)"
        print(f"Initial Super Admin '{email_norm}' created successfully in {storage_mode}.")
        return 0
    finally:
        await mongo_manager.close()


async def _cleanup_demo_data(dry_run: bool) -> Dict[str, int]:
    if settings.APP_ENV == "production" or settings.ENV == "production":
        raise RuntimeError("Refusing to run demo data cleanup in production environment.")

    await mongo_manager.connect()
    summary: Dict[str, int] = {"servers": 0, "databases": 0, "demo_users": 0}
    try:
        servers_col = mongo_manager.get_collection("servers")
        dbs_col = mongo_manager.get_collection("databases")
        users_col = mongo_manager.get_collection("users")

        srv_filter = {"hostname": {"$in": list(DEMO_HOSTNAMES)}}
        db_filter = {"name": {"$in": list(DEMO_DATABASE_NAMES)}}
        usr_filter = {"email": {"$in": list(DEMO_USER_EMAILS)}}

        summary["servers"] = await servers_col.count_documents(srv_filter)
        summary["databases"] = await dbs_col.count_documents(db_filter)
        summary["demo_users"] = await users_col.count_documents(usr_filter)

        if not dry_run:
            if summary["servers"] > 0:
                await servers_col.delete_many(srv_filter)
            if summary["databases"] > 0:
                await dbs_col.delete_many(db_filter)
            if summary["demo_users"] > 0:
                await users_col.delete_many(usr_filter)

        return summary
    finally:
        await mongo_manager.close()


def main() -> int:
    parser = argparse.ArgumentParser(description="DBSentinel Management CLI")
    subparsers = parser.add_subparsers(dest="command", required=True)

    admin_cmd = subparsers.add_parser("bootstrap-admin", help="Create the initial Super Admin account")
    admin_cmd.add_argument("--email", help="Administrator email address")
    admin_cmd.add_argument("--name", default="Initial Administrator", help="Administrator full name")

    cleanup_cmd = subparsers.add_parser(
        "cleanup-demo-data",
        help="Safely inspect or remove confirmed demo records while preserving user accounts and real data",
    )
    cleanup_cmd.add_argument("--dry-run", action="store_true", help="Only report matching demo records")
    cleanup_cmd.add_argument("--confirm", action="store_true", help="Execute removal of confirmed demo records")

    args = parser.parse_args()
    if args.command == "bootstrap-admin":
        email = args.email or input("Admin email: ").strip()
        if not email or "@" not in email:
            print("Error: A valid email address is required.", file=sys.stderr)
            return 1
        password = getpass.getpass("Admin password (min 8 chars): ")
        confirm = getpass.getpass("Confirm password: ")
        if password != confirm:
            print("Error: Passwords do not match.", file=sys.stderr)
            return 1
        return asyncio.run(_bootstrap_admin(email, args.name, password))

    if args.command == "cleanup-demo-data":
        if not args.dry_run and not args.confirm:
            print("Specify --dry-run to inspect or --confirm to remove confirmed demo records.", file=sys.stderr)
            return 1
        result = asyncio.run(_cleanup_demo_data(dry_run=bool(args.dry_run)))
        mode = "DRY RUN" if args.dry_run else "DELETED"
        print(f"[{mode}] Confirmed demo records -> servers={result['servers']}, databases={result['databases']}, demo_users={result['demo_users']}")
        return 0

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
