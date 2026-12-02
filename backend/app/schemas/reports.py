from pydantic import BaseModel, Field
from typing import Optional, Any


class ReportGenerateRequest(BaseModel):
    title: str = Field(..., min_length=2)
    category: Optional[str] = "Audit"
    report_type: Optional[str] = "audit"
    format: str = "PDF"
    scope: str = "workspace"
    date_range: Optional[str] = "Last 30 Days"


class ReportResponse(BaseModel):
    id: str
    owner_id: Optional[str] = None
    title: str
    category: str = "Audit"
    report_type: str = "audit"
    description: str = ""
    format: str = "PDF"
    status: str = "READY"
    download_url: str = ""
    generated_at: Optional[Any] = None
    created_at: Optional[Any] = None
