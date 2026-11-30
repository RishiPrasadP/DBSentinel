from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any

class ReportGenerateRequest(BaseModel):
    title: str = Field(..., min_length=2)
    category: str = Field(..., description="'SLA', 'Security', 'Performance', 'Audit'")
    format: str = "PDF"  # 'PDF', 'CSV', 'Both'
    scope: str = "all_clusters"
    date_range: str = "Last 30 Days"

class ReportResponse(BaseModel):
    id: str
    title: str
    category: str
    description: str
    format: str
    status: str = "completed"
    file_size_kb: float
    download_url: str
    created_at: float
