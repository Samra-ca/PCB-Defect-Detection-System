from datetime import datetime

from sqlalchemy import DateTime, Float, Integer, String
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    pass


class Inspection(Base):
    __tablename__ = "inspections"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    timestamp: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    image_name: Mapped[str] = mapped_column(String(255))
    defect_type: Mapped[str] = mapped_column(String(100))
    confidence: Mapped[float] = mapped_column(Float)
    repair_cost: Mapped[float] = mapped_column(Float, default=0.0)
    board_value: Mapped[float] = mapped_column(Float, default=0.0)
    status: Mapped[str] = mapped_column(String(20))
    heatmap_path: Mapped[str] = mapped_column(String(500), default="")
    original_url: Mapped[str] = mapped_column(String(500), default="")

    def __repr__(self) -> str:
        return (
            f"<Inspection id={self.id} image={self.image_name!r} "
            f"defect={self.defect_type!r} status={self.status!r}>"
        )
