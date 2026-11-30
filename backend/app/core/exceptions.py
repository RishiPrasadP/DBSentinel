"""
Centralized exception hierarchy for DBSentinel.
Supports both HTTPException status_code/detail and custom .message attribute.
"""
from fastapi import HTTPException, status
from typing import Optional, Dict, Any


class DBSentinelException(HTTPException):
    def __init__(self, status_code: int = 400, detail: str = "An error occurred"):
        self.message = detail
        super().__init__(status_code=status_code, detail=detail)


class EntityNotFoundException(DBSentinelException):
    def __init__(self, message_or_name: str, entity_id: Optional[str] = None):
        if entity_id:
            msg = f"{message_or_name} with identifier '{entity_id}' was not found."
        else:
            msg = message_or_name
        super().__init__(status_code=status.HTTP_404_NOT_FOUND, detail=msg)


class EntityAlreadyExistsException(DBSentinelException):
    def __init__(self, message: str):
        super().__init__(status_code=status.HTTP_409_CONFLICT, detail=message)


class AuthenticationException(DBSentinelException):
    def __init__(self, detail: str = "Authentication failed or token is invalid."):
        super().__init__(status_code=status.HTTP_401_UNAUTHORIZED, detail=detail)


class AuthorizationException(DBSentinelException):
    def __init__(self, detail: str = "Insufficient privileges for this administrative action."):
        super().__init__(status_code=status.HTTP_403_FORBIDDEN, detail=detail)


class TargetConnectionException(DBSentinelException):
    def __init__(self, detail: str, target: Optional[str] = None, diagnostics: Optional[Dict[str, Any]] = None):
        self.target = target
        self.diagnostics = diagnostics
        super().__init__(status_code=status.HTTP_502_BAD_GATEWAY, detail=detail)
