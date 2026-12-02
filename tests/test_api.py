import csv
import io
import json

from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker

from backend import main
from backend.database import Program, Ulasan


def _review_payload() -> dict[str, object]:
    return {
        "program_id": 1,
        "komentar": "Pendamping sangat ramah dan materi bermanfaat.",
        "kata_kunci": [" Materi ", "ramah", "MATERI", "x", "Fasilitas"],
        "fasilitas": 4,
        "pengajar": 5,
        "materi": 4,
        "pelaksanaan": 4,
        "pelayanan": 5,
        "manfaat": 5,
    }


def _save_admin_review(
    test_database: sessionmaker,
    *,
    sentiment: str = "negatif",
    status: str = "baru",
    program_id: int = 1,
    comment: str = "Fasilitas kurang nyaman.",
) -> int:
    with test_database() as db:
        review = Ulasan(
            program_id=program_id,
            nama_peserta="Peserta Uji",
            komentar_raw=comment,
            komentar_bersih="fasilitas nyaman",
            prediksi_sentimen=sentiment,
            pred_nb=sentiment,
            pred_svm=sentiment,
            pred_ensemble=sentiment,
            proba_nb=json.dumps({sentiment: 1.0}),
            proba_svm=json.dumps({sentiment: 1.0}),
            proba_ensemble=json.dumps({sentiment: 1.0}),
            status_tindak_lanjut=status,
        )
        db.add(review)
        db.commit()
        return review.id


def test_public_post_persists_predictions_but_returns_only_receipt(
    api_client: TestClient,
    test_database: sessionmaker,
    monkeypatch,
) -> None:
    monkeypatch.setattr(main, "ADMIN_TOKEN", "test-token")
    called_comments: list[str] = []

    def fake_predict_all(comment: str):
        called_comments.append(comment)
        probabilities = {"positif": 1.0}
        return {
            "MultinomialNB": ("positif", probabilities),
            "SVC": ("positif", probabilities),
            "Ensemble": ("positif", probabilities),
        }

    monkeypatch.setattr(main, "predict_all", fake_predict_all)
    response = api_client.post("/api/ulasan", json=_review_payload())

    assert response.status_code == 201
    result = response.json()
    assert set(result) == {"id", "message"}
    assert result["message"] == "Ulasan berhasil disimpan."

    with test_database() as db:
        saved = db.get(Ulasan, result["id"])
        assert saved is not None
        assert saved.nama_peserta == "Peserta"
        assert saved.pred_nb == "positif"
        assert saved.pred_svm == "positif"
        assert saved.pred_ensemble == "positif"
        assert json.loads(saved.proba_nb)
        assert json.loads(saved.proba_svm)
        assert json.loads(saved.proba_ensemble)
        assert json.loads(saved.kata_kunci) == ["materi", "ramah", "fasilitas"]
        assert saved.status_tindak_lanjut == "baru"
        assert saved.catatan_admin is None
        assert saved.diperbarui_pada is None
    assert called_comments == ["Pendamping sangat ramah dan materi bermanfaat."]

    headers = {"X-Admin-Token": "test-token"}
    detail = api_client.get("/api/program/1/detail", headers=headers).json()
    assert detail["rating_overall"] == 4.5
    assert detail["kategori_rating"] == "Sangat baik"
    assert detail["jumlah_responden"] == 1
    assert detail["data_sedikit"] is True
    assert "persen_positif_per_aspek" not in detail
    assert {
        keyword["kata"]: keyword["jumlah"]
        for keyword in detail["kata_kunci_populer"]
    } == {"materi": 1, "ramah": 1, "fasilitas": 1}
    assert detail["kata_kunci_populer"][0]["sentimen_dominan"] == "positif"

    overview = api_client.get("/api/overview", headers=headers).json()
    assert overview["rating_overall"] == detail["rating_overall"]
    assert overview["kategori_rating"] == detail["kategori_rating"]
    assert overview["program"][0]["rating_overall"] == detail["rating_overall"]
    programs = api_client.get("/api/program").json()
    assert set(programs[0]) == {"id", "nama", "deskripsi"}
    summary = api_client.get("/api/public/ringkasan").json()
    assert summary == [{
        "nama": "Program Uji",
        "rating_overall": 4.5,
        "kategori_rating": "Sangat baik",
        "jumlah_responden": 1,
        "data_sedikit": True,
    }]


def test_admin_followup_status_transitions_update_summary_count(
    api_client: TestClient,
    test_database: sessionmaker,
    monkeypatch,
) -> None:
    monkeypatch.setattr(main, "ADMIN_TOKEN", "test-token")
    review_id = _save_admin_review(test_database)
    headers = {"X-Admin-Token": "test-token"}

    overview = api_client.get("/api/overview", headers=headers).json()
    assert overview["jumlah_perlu_ditinjau"] == 1

    for status in ("ditinjau", "ditindaklanjuti", "selesai"):
        response = api_client.patch(
            f"/api/admin/masukan/{review_id}",
            headers=headers,
            json={
                "status_tindak_lanjut": status,
                "catatan_admin": "Sudah dikaji oleh tim.",
            },
        )
        assert response.status_code == 200
        assert response.json()["status_tindak_lanjut"] == status
        assert response.json()["catatan_admin"] == "Sudah dikaji oleh tim."
        assert response.json()["diperbarui_pada"] is not None

    listing = api_client.get(
        "/api/admin/masukan?status=selesai",
        headers=headers,
    ).json()
    assert listing["jumlah_per_status"] == {
        "baru": 0,
        "ditinjau": 0,
        "ditindaklanjuti": 0,
        "selesai": 1,
    }
    assert listing["ulasan"][0]["id"] == review_id
    overview = api_client.get("/api/overview", headers=headers).json()
    assert overview["jumlah_perlu_ditinjau"] == 0


def test_admin_followup_rejects_unknown_status(
    api_client: TestClient,
    test_database: sessionmaker,
    monkeypatch,
) -> None:
    monkeypatch.setattr(main, "ADMIN_TOKEN", "test-token")
    review_id = _save_admin_review(test_database)

    response = api_client.patch(
        f"/api/admin/masukan/{review_id}",
        headers={"X-Admin-Token": "test-token"},
        json={"status_tindak_lanjut": "menunggu"},
    )

    assert response.status_code == 422


def test_admin_followup_filters_counts_and_paginates(
    api_client: TestClient,
    test_database: sessionmaker,
    monkeypatch,
) -> None:
    monkeypatch.setattr(main, "ADMIN_TOKEN", "test-token")
    _save_admin_review(test_database, status="baru", sentiment="negatif")
    _save_admin_review(test_database, status="ditinjau", sentiment="negatif")
    _save_admin_review(test_database, status="selesai", sentiment="positif")
    with test_database() as db:
        second_program = Program(
            nama="Program Kedua",
            deskripsi="Program tambahan untuk filter.",
        )
        db.add(second_program)
        db.commit()
        second_program_id = second_program.id
    _save_admin_review(
        test_database,
        status="baru",
        sentiment="negatif",
        program_id=second_program_id,
    )

    response = api_client.get(
        "/api/admin/masukan?program_id=1&sentimen=negatif&limit=1&offset=1",
        headers={"X-Admin-Token": "test-token"},
    )

    assert response.status_code == 200
    result = response.json()
    assert result["total"] == 2
    assert result["offset"] == 1
    assert len(result["ulasan"]) == 1
    assert result["ulasan"][0]["status_tindak_lanjut"] == "ditinjau"
    assert result["jumlah_per_status"] == {
        "baru": 1,
        "ditinjau": 1,
        "ditindaklanjuti": 0,
        "selesai": 0,
    }
    assert result["jumlah_perlu_ditinjau"] == 1


def test_csv_import_rejects_out_of_range_rating(
    api_client: TestClient,
    test_database: sessionmaker,
    monkeypatch,
) -> None:
    monkeypatch.setattr(main, "ADMIN_TOKEN", "test-token")
    output = io.StringIO(newline="")
    writer = csv.writer(output)
    writer.writerow(
        [
            "komentar",
            "label",
            "program",
            "fasilitas",
            "pengajar",
            "materi",
            "pelaksanaan",
            "pelayanan",
            "manfaat",
            "Aspek Utama",
            "aspek_terkait",
            "Kata Kunci",
        ]
    )
    writer.writerow(
        [
            "Program sangat bagus dan bermanfaat",
            "positif",
            "Program CSV",
            6,
            4,
            4,
            4,
            4,
            5,
            "kolom lama yang diabaikan",
            "kolom lama lainnya yang diabaikan",
            "FASILITAS, ramah; FASILITAS",
        ]
    )
    writer.writerow(
        [
            "Pendamping ramah dan materi jelas",
            "positif",
            "Program CSV",
            4,
            5,
            4,
            4,
            4,
            5,
            "tema lama yang diabaikan",
            "tema lama lainnya yang diabaikan",
            "Materi, bermanfaat",
        ]
    )

    response = api_client.post(
        "/api/admin/import",
        headers={"X-Admin-Token": "test-token"},
        files={"file": ("evaluasi.csv", output.getvalue().encode("utf-8"), "text/csv")},
    )

    assert response.status_code == 200
    report = response.json()
    assert report["jumlah_baris"] == 2
    assert report["masuk"] == 1
    assert report["ditolak"] == 1
    assert report["penolakan"][0]["baris"] == 2
    assert "rating fasilitas" in report["penolakan"][0]["alasan"]
    with test_database() as db:
        imported = db.query(Ulasan).filter(Ulasan.sumber == "import").one()
        assert json.loads(imported.kata_kunci) == ["materi", "bermanfaat"]


def test_metrics_returns_404_when_artifact_is_missing(
    api_client: TestClient,
    tmp_path,
    monkeypatch,
) -> None:
    monkeypatch.setattr(main, "ADMIN_TOKEN", "test-token")
    monkeypatch.setattr(main, "METRICS_PATH", tmp_path / "missing-metrics.json")

    response = api_client.get(
        "/api/metrics",
        headers={"X-Admin-Token": "test-token"},
    )

    assert response.status_code == 404
    assert "belum tersedia" in response.json()["detail"]


def test_admin_endpoint_rejects_missing_token_when_token_is_configured(
    api_client: TestClient,
    monkeypatch,
) -> None:
    monkeypatch.setattr(main, "ADMIN_TOKEN", "configured-token")

    response = api_client.post("/api/admin/retrain")

    assert response.status_code == 401
    assert response.json()["detail"] == "Token admin tidak valid."
    assert api_client.get("/api/admin/masukan").status_code == 401
    assert api_client.patch(
        "/api/admin/masukan/1",
        json={"status_tindak_lanjut": "selesai"},
    ).status_code == 401
    assert api_client.get("/api/admin/status").json() == {"token_required": True}


def test_admin_demo_access_is_localhost_only_without_configured_token(
    monkeypatch,
) -> None:
    from fastapi import HTTPException
    from starlette.requests import Request

    monkeypatch.setattr(main, "ADMIN_TOKEN", "")
    monkeypatch.setattr(main, "DEMO_MODE", True)
    local_requests = [
        Request({
            "type": "http",
            "method": "GET",
            "headers": [],
            "client": (host, 8000),
            "server": (host, 8000),
            "scheme": "http",
            "path": "/api/overview",
            "query_string": b"",
        })
        for host in ("127.0.0.1", "::1")
    ]
    remote_request = Request({
        "type": "http",
        "method": "GET",
        "headers": [],
        "client": ("192.0.2.10", 8000),
        "server": ("127.0.0.1", 8000),
        "scheme": "http",
        "path": "/api/overview",
        "query_string": b"",
    })

    for local_request in local_requests:
        assert main.verify_admin_access(local_request) is None
        assert main._token_required(local_request) is False
    assert main._token_required(remote_request) is True
    try:
        main.verify_admin_access(remote_request)
    except HTTPException as error:
        assert error.status_code == 403
    else:
        raise AssertionError("Akses admin remote seharusnya ditolak.")
