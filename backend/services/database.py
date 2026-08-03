import os
import sys
from datetime import datetime
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session
BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from db.models import Inspection

load_dotenv(BACKEND_ROOT.parent / ".env")

DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "postgresql://postgres:postgres@localhost:5432/pcb_defects",
)

engine = create_engine(DATABASE_URL, pool_pre_ping=True)


def save_inspection(
    image_name: str,
    defect_type: str,
    confidence: float,
    repair_cost: float,
    board_value: float,
    status: str,
    heatmap_path: str = "",
    original_url: str = "",
) -> Inspection:
    """Persist an inspection result and return the created row."""
    inspection = Inspection(
        image_name=image_name,
        defect_type=defect_type,
        confidence=confidence,
        repair_cost=repair_cost,
        board_value=board_value,
        status=status,
        heatmap_path=heatmap_path,
        original_url=original_url,
    )
    with Session(engine) as session:
        session.add(inspection)
        session.commit()
        session.refresh(inspection)
        return inspection


def get_all_inspections() -> list[Inspection]:
    """Return all inspection rows ordered by timestamp descending."""
    with Session(engine) as session:
        stmt = select(Inspection).order_by(Inspection.timestamp.desc())
        return list(session.scalars(stmt))


def get_inspections_between(start: datetime, end: datetime) -> list[Inspection]:
    """Return inspections with ``start <= timestamp < end`` (newest first)."""
    with Session(engine) as session:
        stmt = (
            select(Inspection)
            .where(Inspection.timestamp >= start, Inspection.timestamp < end)
            .order_by(Inspection.timestamp.desc())
        )
        return list(session.scalars(stmt))


def get_inspection_by_id(inspection_id: int) -> Inspection | None:
    """Return a single inspection row by id, or None if not found."""
    with Session(engine) as session:
        return session.get(Inspection, inspection_id)


def delete_inspection(inspection_id: int) -> bool:
    """Delete an inspection row by id. Returns True if a row was deleted."""
    with Session(engine) as session:
        row = session.get(Inspection, inspection_id)
        if row is None:
            return False
        session.delete(row)
        session.commit()
        return True
