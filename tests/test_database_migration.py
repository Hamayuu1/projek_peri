import json

from sqlalchemy import create_engine, inspect
from sqlalchemy.orm import sessionmaker

from backend.database import Base, Program, RatingAspek, Ulasan, _migrate_review_columns


def test_legacy_review_migration_removes_old_column_and_preserves_data(
    tmp_path,
) -> None:
    engine = create_engine(f"sqlite:///{tmp_path / 'legacy.sqlite'}")
    Base.metadata.create_all(bind=engine)
    factory = sessionmaker(bind=engine)
    with factory() as db:
        program = Program(nama="Program Lama", deskripsi="Data uji")
        review = Ulasan(
            program=program,
            nama_peserta="Peserta",
            komentar_raw="Materi bermanfaat",
            komentar_bersih="materi manfaat",
            prediksi_sentimen="positif",
            pred_nb="positif",
            pred_svm="positif",
            pred_ensemble="positif",
            proba_nb=json.dumps({"positif": 1.0}),
            proba_svm=json.dumps({"positif": 1.0}),
            proba_ensemble=json.dumps({"positif": 1.0}),
        )
        review.rating = RatingAspek(
            fasilitas=4,
            pengajar=4,
            materi=5,
            pelaksanaan=4,
            pelayanan=4,
            manfaat=5,
        )
        db.add(review)
        db.commit()
        review_id = review.id

    with engine.begin() as connection:
        connection.exec_driver_sql(
            "ALTER TABLE ulasan ADD COLUMN aspek_terkait "
            "VARCHAR(100) NOT NULL DEFAULT 'materi'"
        )

    _migrate_review_columns(engine)

    columns = {column["name"] for column in inspect(engine).get_columns("ulasan")}
    assert "aspek_terkait" not in columns
    with factory() as db:
        preserved = db.get(Ulasan, review_id)
        assert preserved is not None
        assert preserved.komentar_raw == "Materi bermanfaat"
        assert preserved.rating is not None
        assert preserved.rating.materi == 5
    engine.dispose()


def test_review_migration_adds_followup_fields_to_existing_table(tmp_path) -> None:
    engine = create_engine(f"sqlite:///{tmp_path / 'old-review.sqlite'}")
    with engine.begin() as connection:
        connection.exec_driver_sql(
            "CREATE TABLE ulasan (id INTEGER PRIMARY KEY, kata_kunci TEXT)"
        )
        connection.exec_driver_sql(
            "INSERT INTO ulasan (id, kata_kunci) VALUES (1, '[\"materi\"]')"
        )

    _migrate_review_columns(engine)

    columns = {column["name"] for column in inspect(engine).get_columns("ulasan")}
    assert {
        "status_tindak_lanjut",
        "catatan_admin",
        "diperbarui_pada",
    }.issubset(columns)
    with engine.connect() as connection:
        row = connection.exec_driver_sql(
            "SELECT status_tindak_lanjut, catatan_admin, diperbarui_pada, "
            "kata_kunci FROM ulasan WHERE id = 1"
        ).one()
    assert row == ("baru", None, None, '["materi"]')
    engine.dispose()
