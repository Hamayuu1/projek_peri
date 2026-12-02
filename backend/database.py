import json
from datetime import datetime

from sqlalchemy import (
    DateTime,
    ForeignKey,
    Integer,
    MetaData,
    String,
    Text,
    create_engine,
    func,
    inspect,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship, sessionmaker
from sqlalchemy.engine import Engine, URL
from sqlalchemy.schema import CreateColumn, CreateTable

from backend.config import DATABASE_PATH, PROGRAMS_PATH

DATABASE_URL = URL.create("sqlite", database=str(DATABASE_PATH))

engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False},
)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


class Base(DeclarativeBase):
    pass


class Program(Base):
    __tablename__ = "program"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    nama: Mapped[str] = mapped_column(String(150), nullable=False)
    deskripsi: Mapped[str] = mapped_column(Text, nullable=False)
    ulasan: Mapped[list["Ulasan"]] = relationship(
        back_populates="program",
        cascade="all, delete-orphan",
    )


class Ulasan(Base):
    __tablename__ = "ulasan"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    program_id: Mapped[int] = mapped_column(
        ForeignKey("program.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    nama_peserta: Mapped[str] = mapped_column(String(150), nullable=False)
    komentar_raw: Mapped[str] = mapped_column(Text, nullable=False)
    komentar_bersih: Mapped[str] = mapped_column(Text, nullable=False)
    prediksi_sentimen: Mapped[str] = mapped_column(String(50), nullable=False)
    kata_kunci: Mapped[str | None] = mapped_column(Text, nullable=True)
    tanggal: Mapped[datetime] = mapped_column(
        DateTime,
        default=datetime.now,
        nullable=False,
        index=True,
    )
    pred_nb: Mapped[str] = mapped_column(String(50), nullable=False)
    pred_svm: Mapped[str] = mapped_column(String(50), nullable=False)
    pred_ensemble: Mapped[str] = mapped_column(String(50), nullable=False)
    proba_nb: Mapped[str] = mapped_column(Text, nullable=False)
    proba_svm: Mapped[str] = mapped_column(Text, nullable=False)
    proba_ensemble: Mapped[str] = mapped_column(Text, nullable=False)
    status_tindak_lanjut: Mapped[str] = mapped_column(
        String(24),
        default="baru",
        server_default="baru",
        nullable=False,
    )
    catatan_admin: Mapped[str | None] = mapped_column(Text, nullable=True)
    diperbarui_pada: Mapped[datetime | None] = mapped_column(
        DateTime,
        nullable=True,
    )
    label_manual: Mapped[str | None] = mapped_column(String(50), nullable=True)
    sumber: Mapped[str] = mapped_column(String(20), default="form", nullable=False)
    program: Mapped[Program] = relationship(back_populates="ulasan")
    rating: Mapped["RatingAspek"] = relationship(
        back_populates="ulasan",
        cascade="all, delete-orphan",
        uselist=False,
    )


class RatingAspek(Base):
    __tablename__ = "rating_aspek"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    ulasan_id: Mapped[int] = mapped_column(
        ForeignKey("ulasan.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )
    fasilitas: Mapped[int] = mapped_column(Integer, nullable=False)
    pengajar: Mapped[int] = mapped_column(Integer, nullable=False)
    materi: Mapped[int] = mapped_column(Integer, nullable=False)
    pelaksanaan: Mapped[int] = mapped_column(Integer, nullable=False)
    pelayanan: Mapped[int] = mapped_column(Integer, nullable=False)
    manfaat: Mapped[int] = mapped_column(Integer, nullable=False)
    ulasan: Mapped[Ulasan] = relationship(back_populates="rating")


def init_db() -> None:
    DATABASE_PATH.parent.mkdir(parents=True, exist_ok=True)
    Base.metadata.create_all(bind=engine)
    _migrate_review_columns(engine)
    with SessionLocal() as db:
        if db.query(func.count(Program.id)).scalar() == 0:
            program_data = json.loads(PROGRAMS_PATH.read_text(encoding="utf-8"))
            if not isinstance(program_data, list):
                raise ValueError(f"Format data program tidak valid: {PROGRAMS_PATH}")
            if any(
                not isinstance(program, dict)
                or not isinstance(program.get("nama"), str)
                or not isinstance(program.get("deskripsi"), str)
                for program in program_data
            ):
                raise ValueError(
                    f"Setiap program harus memiliki nama dan deskripsi: {PROGRAMS_PATH}"
                )
            db.add_all(
                Program(nama=program["nama"], deskripsi=program["deskripsi"])
                for program in program_data
            )
            db.commit()


def _migrate_review_columns(database_engine: Engine) -> None:
    if "ulasan" not in inspect(database_engine).get_table_names():
        return

    columns = {
        column["name"]
        for column in inspect(database_engine).get_columns("ulasan")
    }
    if "aspek_terkait" in columns:
        raw_connection = database_engine.raw_connection()
        try:
            cursor = raw_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=OFF")
            migration_metadata = MetaData()
            Program.__table__.to_metadata(migration_metadata)
            rebuilt_table = Ulasan.__table__.to_metadata(
                migration_metadata,
                name="ulasan_rebuilt",
            )
            create_statement = str(
                CreateTable(rebuilt_table).compile(
                    dialect=database_engine.dialect
                )
            )
            cursor.execute(create_statement)
            current_columns = {
                column["name"]
                for column in inspect(database_engine).get_columns("ulasan")
            }
            shared_columns = [
                column.name
                for column in Ulasan.__table__.columns
                if column.name in current_columns
            ]
            column_names = ", ".join(
                database_engine.dialect.identifier_preparer.quote(name)
                for name in shared_columns
            )
            cursor.execute(
                f"INSERT INTO ulasan_rebuilt ({column_names}) "
                f"SELECT {column_names} FROM ulasan"
            )
            cursor.execute("DROP TABLE ulasan")
            cursor.execute("ALTER TABLE ulasan_rebuilt RENAME TO ulasan")
            raw_connection.commit()
        except Exception:
            raw_connection.rollback()
            raise
        finally:
            try:
                raw_connection.cursor().execute("PRAGMA foreign_keys=ON")
            finally:
                raw_connection.close()
        for index in Ulasan.__table__.indexes:
            index.create(bind=database_engine, checkfirst=True)
    current_columns = {
        column["name"]
        for column in inspect(database_engine).get_columns("ulasan")
    }
    for column_name in (
        "kata_kunci",
        "status_tindak_lanjut",
        "catatan_admin",
        "diperbarui_pada",
    ):
        if column_name in current_columns:
            continue
        column = Ulasan.__table__.c[column_name]
        definition = str(
            CreateColumn(column).compile(dialect=database_engine.dialect)
        )
        with database_engine.begin() as connection:
            connection.exec_driver_sql(
                f"ALTER TABLE ulasan ADD COLUMN {definition}"
            )
