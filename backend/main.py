import json
import secrets
from collections import Counter, defaultdict
from contextlib import asynccontextmanager
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Annotated, Any, AsyncGenerator, Generator, Literal

import pandas as pd
from fastapi import (
    Depends,
    FastAPI,
    File,
    Header,
    HTTPException,
    Query,
    Request,
    UploadFile,
)
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, field_validator, model_validator
from sqlalchemy import case, func
from sqlalchemy.orm import Session, selectinload

from backend.config import (
    ASPECTS,
    ASPECT_WEIGHTS,
    ADMIN_TOKEN,
    DEMO_MODE,
    FRONTEND_DIR,
    LABELS,
    METRICS_PATH,
    MODEL_PATHS,
    RATING_CATEGORIES,
    TOP_WORDS_PATH,
)
from backend.database import Program, RatingAspek, SessionLocal, Ulasan, init_db
from backend.normalization import normalize_keywords
from ml.explain import explain_text, load_models, reload_models
from ml.preprocessing import preprocess_steps, preprocess_text
from ml.train import predict_all, train_pipeline
from scripts.import_csv import import_dataframe, parse_csv_bytes


ModelPilihan = Literal["ensemble", "nb", "svm"]
StatusTindakLanjut = Literal["baru", "ditinjau", "ditindaklanjuti", "selesai"]
STATUS_TINDAK_LANJUT = ("baru", "ditinjau", "ditindaklanjuti", "selesai")
MODEL_NAMES: dict[ModelPilihan, str] = {
    "ensemble": "Ensemble",
    "nb": "MultinomialNB",
    "svm": "SVC",
}
PREDICTION_COLUMNS: dict[ModelPilihan, str] = {
    "ensemble": "pred_ensemble",
    "nb": "pred_nb",
    "svm": "pred_svm",
}


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncGenerator[None, None]:
    init_db()
    missing_models = [path for path in MODEL_PATHS.values() if not path.exists()]
    if missing_models:
        missing_paths = ", ".join(str(path) for path in missing_models)
        raise RuntimeError(
            f"Model belum lengkap: {missing_paths}. "
            "Jalankan `python -m ml.train` sebelum menjalankan API."
        )
    load_models()
    yield


app = FastAPI(
    title="PERI - Analisis Sentimen Ulasan",
    description="API untuk menyimpan ulasan dan menyajikan analisis sentimen peserta.",
    lifespan=lifespan,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


class InputUlasan(BaseModel):
    program_id: int = Field(gt=0)
    nama_peserta: str | None = Field(default=None, max_length=150)
    komentar: str = Field(min_length=1, max_length=10000)
    kata_kunci: list[str] = Field(default_factory=list)
    fasilitas: int = Field(ge=1, le=5)
    pengajar: int = Field(ge=1, le=5)
    materi: int = Field(ge=1, le=5)
    pelaksanaan: int = Field(ge=1, le=5)
    pelayanan: int = Field(ge=1, le=5)
    manfaat: int = Field(ge=1, le=5)

    @field_validator("kata_kunci", mode="before")
    @classmethod
    def validate_kata_kunci(cls, value: object) -> list[str]:
        return normalize_keywords(value)

    @field_validator("nama_peserta")
    @classmethod
    def normalize_optional_name(cls, value: str | None) -> str | None:
        normalized = value.strip() if value is not None else None
        return normalized or None


class InputAnalisis(BaseModel):
    komentar: str = Field(min_length=1, max_length=10000)


class InputPembaruanMasukan(BaseModel):
    status_tindak_lanjut: StatusTindakLanjut | None = None
    catatan_admin: str | None = Field(default=None, max_length=10000)

    @model_validator(mode="after")
    def validate_changes(self) -> "InputPembaruanMasukan":
        if not self.model_fields_set:
            raise ValueError("Setidaknya satu perubahan harus dikirim.")
        if (
            "status_tindak_lanjut" in self.model_fields_set
            and self.status_tindak_lanjut is None
        ):
            raise ValueError("Status tindak lanjut tidak boleh kosong.")
        return self


class ConfigResponse(BaseModel):
    demo_mode: bool
    aspects: list[str]
    labels: list[str]


class ProgramResponse(BaseModel):
    id: int
    nama: str
    deskripsi: str


class PublicProgramSummaryResponse(BaseModel):
    nama: str
    rating_overall: float | None
    kategori_rating: str | None
    jumlah_responden: int
    data_sedikit: bool


class PrediksiModelResponse(BaseModel):
    prediksi: str
    probabilitas: dict[str, float]


class UlasanDibuatResponse(BaseModel):
    id: int
    message: str


class AdminStatusResponse(BaseModel):
    token_required: bool


class AkurasiResponse(BaseModel):
    mean: float
    std: float


class MetrikKelasResponse(BaseModel):
    precision: float
    recall: float
    f1: float


class MetrikModelResponse(BaseModel):
    accuracy: AkurasiResponse
    per_class: dict[str, MetrikKelasResponse]
    macro_f1: float
    confusion_matrix: list[list[int]]
    classification_report: dict[str, Any]


class MetricsResponse(BaseModel):
    waktu_latih: dict[str, Any]
    jumlah_data: int
    distribusi_kelas: dict[str, int]
    daftar_label: list[str]
    n_splits: int
    parameter_model: dict[str, Any]
    metrik_model: dict[str, MetrikModelResponse]
    model_terbaik_macro_f1: str


class KataTeratasResponse(BaseModel):
    kata: str
    skor: float


TopWordsResponse = dict[str, dict[str, list[KataTeratasResponse]]]


class DistribusiSentimenResponse(BaseModel):
    jumlah: int
    persen: float


class ProgramRingkasanResponse(BaseModel):
    id: int
    nama: str
    total_ulasan: int
    distribusi_sentimen: dict[str, DistribusiSentimenResponse]
    rating_overall: float | None
    kategori_rating: str | None
    jumlah_responden: int
    data_sedikit: bool
    rata_rata_aspek: dict[str, float | None]


class OverviewResponse(BaseModel):
    model: ModelPilihan
    total_ulasan: int
    distribusi_sentimen: dict[str, DistribusiSentimenResponse]
    rating_overall: float | None
    kategori_rating: str | None
    jumlah_responden: int
    data_sedikit: bool
    rata_rata_aspek: dict[str, float | None]
    jumlah_perlu_ditinjau: int
    program: list[ProgramRingkasanResponse]


class TrenBulananResponse(BaseModel):
    bulan: str
    distribusi_sentimen: dict[str, int]


class UlasanDetailResponse(BaseModel):
    id: int
    program_id: int
    nama_peserta: str
    komentar: str
    komentar_bersih: str
    tanggal: datetime
    kata_kunci: list[str]
    prediksi_sentimen: str
    pred_nb: str
    pred_svm: str
    pred_ensemble: str
    proba_nb: dict[str, float]
    proba_svm: dict[str, float]
    proba_ensemble: dict[str, float]
    label_manual: str | None
    sumber: str
    model_berbeda: bool
    rating: dict[str, int] | None


class ProgramDetailInfoResponse(BaseModel):
    id: int
    nama: str
    deskripsi: str


class ProgramDetailResponse(BaseModel):
    program: ProgramDetailInfoResponse
    model: ModelPilihan
    total_ulasan: int
    distribusi_sentimen: dict[str, DistribusiSentimenResponse]
    rating_overall: float | None
    kategori_rating: str | None
    jumlah_responden: int
    data_sedikit: bool
    rata_rata_aspek: dict[str, float | None]
    kata_kunci_populer: list["KataKunciPopulerResponse"]
    tren_bulanan: list[TrenBulananResponse]
    limit: int
    offset: int
    ulasan: list[UlasanDetailResponse]


class AdminMasukanResponse(BaseModel):
    id: int
    program_id: int
    program_nama: str
    tanggal: datetime
    komentar: str
    kata_kunci: list[str]
    sentimen: str
    status_tindak_lanjut: StatusTindakLanjut
    catatan_admin: str | None
    diperbarui_pada: datetime | None


class AdminMasukanListResponse(BaseModel):
    ulasan: list[AdminMasukanResponse]
    jumlah_per_status: dict[str, int]
    jumlah_perlu_ditinjau: int
    total: int
    limit: int
    offset: int


class KataKontribusiResponse(BaseModel):
    kata: str
    kontribusi: float


class KataKunciPopulerResponse(BaseModel):
    kata: str
    jumlah: int
    sentimen_dominan: str


class PenjelasanResponse(BaseModel):
    id: int
    model: ModelPilihan
    prediksi: str
    kata: list[KataKontribusiResponse]


class LangkahPreprocessingResponse(BaseModel):
    case_folding: str
    cleaning: str
    normalisasi_slang: str
    stopword_removal: str
    stemming: str


class AnalisisResponse(BaseModel):
    komentar: str
    preprocessing: LangkahPreprocessingResponse
    komentar_bersih: str
    prediksi: dict[str, PrediksiModelResponse]
    penjelasan: dict[str, PenjelasanResponse]


class ImportPenolakanResponse(BaseModel):
    baris: int
    alasan: str


class ImportCSVResponse(BaseModel):
    jumlah_baris: int
    masuk: int
    ditolak: int
    penolakan: list[ImportPenolakanResponse]


class DemoDataDeletedResponse(BaseModel):
    terhapus: int
    message: str


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


DbSession = Annotated[Session, Depends(get_db)]


def _is_local_request(request: Request) -> bool:
    return bool(
        request.client
        and request.client.host in {"127.0.0.1", "::1"}
    )


def verify_admin_access(
    request: Request,
    token: Annotated[str | None, Header(alias="X-Admin-Token")] = None,
) -> None:
    if ADMIN_TOKEN:
        if token is None or not secrets.compare_digest(token, ADMIN_TOKEN):
            raise HTTPException(
                status_code=401,
                detail="Token admin tidak valid.",
            )
        return
    if DEMO_MODE and _is_local_request(request):
        return
    if not DEMO_MODE:
        raise HTTPException(
            status_code=503,
            detail="Endpoint admin belum diaktifkan. Atur PERI_ADMIN_TOKEN.",
        )
    raise HTTPException(
        status_code=403,
        detail="Akses admin mode demo hanya tersedia dari localhost.",
    )


def _token_required(request: Request) -> bool:
    return bool(ADMIN_TOKEN) or not (
        DEMO_MODE and _is_local_request(request)
    )


AdminAccess = Annotated[None, Depends(verify_admin_access)]


@app.get("/api/admin/status", response_model=AdminStatusResponse)
def get_admin_status(request: Request) -> AdminStatusResponse:
    return AdminStatusResponse(token_required=_token_required(request))


@app.exception_handler(RequestValidationError)
async def handle_request_validation_error(
    _: Request,
    exc: RequestValidationError,
) -> JSONResponse:
    localized_errors = [
        {
            "field": ".".join(str(part) for part in error["loc"] if part != "body"),
            "message": _validation_message(error["type"]),
        }
        for error in exc.errors()
    ]
    return JSONResponse(
        status_code=422,
        content={
            "detail": "Data permintaan tidak valid.",
            "errors": localized_errors,
        },
    )


def _validation_message(error_type: str) -> str:
    messages = {
        "missing": "Kolom ini wajib diisi.",
        "string_too_short": "Teks lebih pendek dari batas minimum.",
        "string_too_long": "Teks melebihi batas maksimum.",
        "greater_than": "Nilai harus lebih besar dari batas minimum.",
        "greater_than_equal": "Nilai di bawah batas minimum.",
        "less_than_equal": "Nilai melebihi batas maksimum.",
        "int_parsing": "Nilai harus berupa bilangan bulat.",
        "string_type": "Nilai harus berupa teks.",
        "literal_error": "Nilai pilihan tidak dikenal.",
    }
    return messages.get(error_type, "Nilai tidak sesuai dengan format yang diminta.")


def _model_labels(model: ModelPilihan) -> list[str]:
    model_object = load_models()[MODEL_NAMES[model]]
    classifier = model_object.named_steps["classifier"]
    return [str(label) for label in classifier.classes_]


def _prediction_for_review(review: Ulasan, model: ModelPilihan) -> str:
    return str(getattr(review, PREDICTION_COLUMNS[model]))


def _distribution(
    reviews: list[Ulasan],
    model: ModelPilihan,
) -> dict[str, DistribusiSentimenResponse]:
    counts = Counter(_prediction_for_review(review, model) for review in reviews)
    labels = _model_labels(model)
    labels.extend(label for label in counts if label not in labels)
    total = len(reviews)
    return {
        label: DistribusiSentimenResponse(
            jumlah=counts[label],
            persen=round(counts[label] * 100 / total, 2) if total else 0.0,
        )
        for label in labels
    }


@dataclass(frozen=True)
class RatingSummary:
    rating_overall: float | None
    kategori_rating: str | None
    jumlah_responden: int
    data_sedikit: bool
    rata_rata_aspek: dict[str, float | None]


def calculate_rating_summary(reviews: list[Ulasan]) -> RatingSummary:
    aspect_values: dict[str, list[int]] = {aspect: [] for aspect in ASPECTS}
    overall_values: list[float] = []
    weight_total = sum(ASPECT_WEIGHTS[aspect] for aspect in ASPECTS)
    for review in reviews:
        if review.rating is None:
            continue
        overall_values.append(
            sum(
                getattr(review.rating, aspect) * ASPECT_WEIGHTS[aspect]
                for aspect in ASPECTS
            )
            / weight_total
        )
        for aspect in ASPECTS:
            aspect_values[aspect].append(getattr(review.rating, aspect))

    rating_overall = (
        round(sum(overall_values) / len(overall_values), 2)
        if overall_values
        else None
    )
    kategori_rating = (
        next(
            (
                category
                for threshold, category in sorted(
                    RATING_CATEGORIES.items(),
                    reverse=True,
                )
                if rating_overall >= threshold
            ),
            "Sangat kurang",
        )
        if rating_overall is not None
        else None
    )
    averages = {
        aspect: (
            round(sum(values) / len(values), 2) if values else None
        )
        for aspect, values in aspect_values.items()
    }
    return RatingSummary(
        rating_overall=rating_overall,
        kategori_rating=kategori_rating,
        jumlah_responden=len(overall_values),
        data_sedikit=len(overall_values) < 10,
        rata_rata_aspek=averages,
    )


def _program_summary(
    program: Program,
    reviews: list[Ulasan],
    model: ModelPilihan,
) -> ProgramRingkasanResponse:
    rating_summary = calculate_rating_summary(reviews)
    return ProgramRingkasanResponse(
        id=program.id,
        nama=program.nama,
        total_ulasan=len(reviews),
        distribusi_sentimen=_distribution(reviews, model),
        rating_overall=rating_summary.rating_overall,
        kategori_rating=rating_summary.kategori_rating,
        jumlah_responden=rating_summary.jumlah_responden,
        data_sedikit=rating_summary.data_sedikit,
        rata_rata_aspek=rating_summary.rata_rata_aspek,
    )


def _review_response(review: Ulasan) -> UlasanDetailResponse:
    return UlasanDetailResponse(
        id=review.id,
        program_id=review.program_id,
        nama_peserta=review.nama_peserta,
        komentar=review.komentar_raw,
        komentar_bersih=review.komentar_bersih,
        tanggal=review.tanggal,
        kata_kunci=(
            json.loads(review.kata_kunci) if review.kata_kunci else []
        ),
        prediksi_sentimen=review.prediksi_sentimen,
        pred_nb=review.pred_nb,
        pred_svm=review.pred_svm,
        pred_ensemble=review.pred_ensemble,
        proba_nb=json.loads(review.proba_nb),
        proba_svm=json.loads(review.proba_svm),
        proba_ensemble=json.loads(review.proba_ensemble),
        label_manual=review.label_manual,
        sumber=review.sumber,
        model_berbeda=not (
            review.pred_nb == review.pred_svm == review.pred_ensemble
        ),
        rating=(
            {aspect: getattr(review.rating, aspect) for aspect in ASPECTS}
            if review.rating is not None
            else None
        ),
    )


def _admin_masukan_response(review: Ulasan) -> AdminMasukanResponse:
    return AdminMasukanResponse(
        id=review.id,
        program_id=review.program_id,
        program_nama=review.program.nama,
        tanggal=review.tanggal,
        komentar=review.komentar_raw,
        kata_kunci=(
            json.loads(review.kata_kunci) if review.kata_kunci else []
        ),
        sentimen=review.pred_ensemble,
        status_tindak_lanjut=review.status_tindak_lanjut,
        catatan_admin=review.catatan_admin,
        diperbarui_pada=review.diperbarui_pada,
    )


def _popular_keywords(reviews: list[Ulasan]) -> list[KataKunciPopulerResponse]:
    totals: Counter[str] = Counter()
    sentiments: dict[str, Counter[str]] = defaultdict(Counter)
    for review in reviews:
        keywords = json.loads(review.kata_kunci) if review.kata_kunci else []
        for keyword in keywords:
            totals[keyword] += 1
            sentiments[keyword][review.pred_ensemble] += 1
    sentiment_order = {label: index for index, label in enumerate(LABELS)}
    return [
        KataKunciPopulerResponse(
            kata=keyword,
            jumlah=count,
            sentimen_dominan=min(
                sentiments[keyword],
                key=lambda label: (
                    -sentiments[keyword][label],
                    sentiment_order.get(label, len(sentiment_order)),
                ),
            ),
        )
        for keyword, count in sorted(
            totals.items(),
            key=lambda item: (-item[1], item[0]),
        )[:20]
    ]


def _explanation_response(
    review_id: int,
    explanation: dict[str, Any],
    model: ModelPilihan,
) -> PenjelasanResponse:
    return PenjelasanResponse(
        id=review_id,
        model=model,
        prediksi=explanation["prediksi"],
        kata=explanation["kata"],
    )


def _http_explain(review: Ulasan, model: ModelPilihan) -> PenjelasanResponse:
    model_name = MODEL_NAMES[model]
    try:
        explanation = explain_text(review.komentar_raw, model_name)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(
            status_code=503,
            detail="Model belum tersedia untuk membuat penjelasan.",
        ) from exc
    return _explanation_response(review.id, explanation, model)


@app.get("/api/config", response_model=ConfigResponse)
def get_config() -> ConfigResponse:
    return ConfigResponse(
        demo_mode=DEMO_MODE,
        aspects=list(ASPECTS),
        labels=list(LABELS),
    )


@app.get("/api/program", response_model=list[ProgramResponse])
def get_programs(db: DbSession) -> list[ProgramResponse]:
    programs = db.query(Program).order_by(Program.id).all()
    return [
        ProgramResponse(
            id=program.id,
            nama=program.nama,
            deskripsi=program.deskripsi,
        )
        for program in programs
    ]


@app.get(
    "/api/public/ringkasan",
    response_model=list[PublicProgramSummaryResponse],
)
def get_public_summary(db: DbSession) -> list[PublicProgramSummaryResponse]:
    programs = (
        db.query(Program)
        .options(selectinload(Program.ulasan).selectinload(Ulasan.rating))
        .order_by(Program.id)
        .all()
    )
    summaries: list[PublicProgramSummaryResponse] = []
    for program in programs:
        rating_summary = calculate_rating_summary(list(program.ulasan))
        summaries.append(
            PublicProgramSummaryResponse(
                nama=program.nama,
                rating_overall=rating_summary.rating_overall,
                kategori_rating=rating_summary.kategori_rating,
                jumlah_responden=rating_summary.jumlah_responden,
                data_sedikit=rating_summary.data_sedikit,
            )
        )
    return summaries


@app.get("/api/metrics", response_model=MetricsResponse)
def get_metrics(_: AdminAccess) -> MetricsResponse:
    if not METRICS_PATH.exists():
        raise HTTPException(
            status_code=404,
            detail="Metrik pelatihan belum tersedia. Jalankan `python -m ml.train`.",
        )
    try:
        return MetricsResponse.model_validate_json(
            METRICS_PATH.read_text(encoding="utf-8")
        )
    except (ValueError, OSError) as exc:
        raise HTTPException(
            status_code=500,
            detail="File metrik tidak dapat dibaca atau formatnya tidak valid.",
        ) from exc


@app.get("/api/top-words", response_model=TopWordsResponse)
def get_top_words(_: AdminAccess) -> TopWordsResponse:
    if not TOP_WORDS_PATH.exists():
        raise HTTPException(
            status_code=404,
            detail="Daftar kata teratas belum tersedia. Jalankan `python -m ml.train`.",
        )
    try:
        return json.loads(TOP_WORDS_PATH.read_text(encoding="utf-8"))
    except (ValueError, OSError) as exc:
        raise HTTPException(
            status_code=500,
            detail="File kata teratas tidak dapat dibaca atau formatnya tidak valid.",
        ) from exc


@app.post(
    "/api/ulasan",
    status_code=201,
    response_model=UlasanDibuatResponse,
)
def create_ulasan(
    payload: InputUlasan,
    db: DbSession,
) -> UlasanDibuatResponse:
    program = db.get(Program, payload.program_id)
    if program is None:
        raise HTTPException(status_code=404, detail="Program tidak ditemukan.")

    komentar_bersih = preprocess_text(payload.komentar)
    if not komentar_bersih:
        raise HTTPException(
            status_code=422,
            detail="Komentar tidak berisi kata yang dapat dianalisis setelah preprocessing.",
        )
    try:
        predictions = predict_all(payload.komentar)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(
            status_code=503,
            detail="Model belum tersedia. Jalankan `python -m ml.train` terlebih dahulu.",
        ) from exc

    pred_nb, proba_nb = predictions["MultinomialNB"]
    pred_svm, proba_svm = predictions["SVC"]
    pred_ensemble, proba_ensemble = predictions["Ensemble"]
    tanggal = datetime.now()
    ulasan = Ulasan(
        program_id=payload.program_id,
        nama_peserta=payload.nama_peserta or "Peserta",
        komentar_raw=payload.komentar.strip(),
        komentar_bersih=komentar_bersih,
        prediksi_sentimen=pred_ensemble,
        kata_kunci=(
            json.dumps(payload.kata_kunci, ensure_ascii=False)
            if payload.kata_kunci
            else None
        ),
        tanggal=tanggal,
        pred_nb=pred_nb,
        pred_svm=pred_svm,
        pred_ensemble=pred_ensemble,
        proba_nb=json.dumps(proba_nb, ensure_ascii=False),
        proba_svm=json.dumps(proba_svm, ensure_ascii=False),
        proba_ensemble=json.dumps(proba_ensemble, ensure_ascii=False),
        sumber="demo" if DEMO_MODE else "form",
    )
    ulasan.rating = RatingAspek(
        **{aspect: getattr(payload, aspect) for aspect in ASPECTS}
    )
    db.add(ulasan)
    try:
        db.commit()
        db.refresh(ulasan)
    except Exception:
        db.rollback()
        raise

    return UlasanDibuatResponse(
        id=ulasan.id,
        message="Ulasan berhasil disimpan.",
    )


@app.get("/api/overview", response_model=OverviewResponse)
def get_overview(
    _: AdminAccess,
    db: DbSession,
    model: ModelPilihan = Query(default="ensemble"),
) -> OverviewResponse:
    programs = (
        db.query(Program)
        .options(selectinload(Program.ulasan).selectinload(Ulasan.rating))
        .order_by(Program.id)
        .all()
    )
    all_reviews = [review for program in programs for review in program.ulasan]
    rating_summary = calculate_rating_summary(all_reviews)
    summaries = [
        _program_summary(program, list(program.ulasan), model)
        for program in programs
    ]
    return OverviewResponse(
        model=model,
        total_ulasan=len(all_reviews),
        distribusi_sentimen=_distribution(all_reviews, model),
        rating_overall=rating_summary.rating_overall,
        kategori_rating=rating_summary.kategori_rating,
        jumlah_responden=rating_summary.jumlah_responden,
        data_sedikit=rating_summary.data_sedikit,
        rata_rata_aspek=rating_summary.rata_rata_aspek,
        jumlah_perlu_ditinjau=sum(
            review.status_tindak_lanjut == "baru"
            and review.pred_ensemble == "negatif"
            for review in all_reviews
        ),
        program=summaries,
    )


@app.get(
    "/api/admin/masukan",
    response_model=AdminMasukanListResponse,
)
def get_admin_masukan(
    _: AdminAccess,
    db: DbSession,
    program_id: int | None = Query(default=None, ge=1),
    sentimen: Literal["positif", "netral", "negatif"] | None = None,
    status: StatusTindakLanjut | None = None,
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
) -> AdminMasukanListResponse:
    base_query = db.query(Ulasan)
    if program_id is not None:
        base_query = base_query.filter(Ulasan.program_id == program_id)
    if sentimen is not None:
        base_query = base_query.filter(Ulasan.pred_ensemble == sentimen)

    counts = {value: 0 for value in STATUS_TINDAK_LANJUT}
    for status_value, count in (
        base_query.with_entities(
            Ulasan.status_tindak_lanjut,
            func.count(Ulasan.id),
        )
        .group_by(Ulasan.status_tindak_lanjut)
        .all()
    ):
        if status_value in counts:
            counts[status_value] = count

    jumlah_perlu_ditinjau = (
        base_query.filter(
            Ulasan.status_tindak_lanjut == "baru",
            Ulasan.pred_ensemble == "negatif",
        )
        .count()
    )
    query = base_query
    if status is not None:
        query = query.filter(Ulasan.status_tindak_lanjut == status)
    total = query.count()
    priority_order = case(
        (
            (Ulasan.status_tindak_lanjut == "baru")
            & (Ulasan.pred_ensemble == "negatif"),
            0,
        ),
        else_=1,
    )
    reviews = (
        query.options(selectinload(Ulasan.program))
        .order_by(priority_order, Ulasan.tanggal.desc(), Ulasan.id.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )
    return AdminMasukanListResponse(
        ulasan=[_admin_masukan_response(review) for review in reviews],
        jumlah_per_status=counts,
        jumlah_perlu_ditinjau=jumlah_perlu_ditinjau,
        total=total,
        limit=limit,
        offset=offset,
    )


@app.patch(
    "/api/admin/masukan/{ulasan_id}",
    response_model=AdminMasukanResponse,
)
def update_admin_masukan(
    ulasan_id: int,
    payload: InputPembaruanMasukan,
    _: AdminAccess,
    db: DbSession,
) -> AdminMasukanResponse:
    review = db.get(Ulasan, ulasan_id)
    if review is None:
        raise HTTPException(status_code=404, detail="Masukan tidak ditemukan.")
    if payload.status_tindak_lanjut is not None:
        review.status_tindak_lanjut = payload.status_tindak_lanjut
    if "catatan_admin" in payload.model_fields_set:
        review.catatan_admin = payload.catatan_admin
    review.diperbarui_pada = datetime.now()
    try:
        db.commit()
        db.refresh(review)
    except Exception:
        db.rollback()
        raise
    return _admin_masukan_response(review)


@app.get(
    "/api/program/{program_id}/detail",
    response_model=ProgramDetailResponse,
)
def get_program_detail(
    _: AdminAccess,
    program_id: int,
    db: DbSession,
    model: ModelPilihan = Query(default="ensemble"),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
) -> ProgramDetailResponse:
    program = db.query(Program).filter(Program.id == program_id).first()
    if program is None:
        raise HTTPException(status_code=404, detail="Program tidak ditemukan.")

    reviews = (
        db.query(Ulasan)
        .options(selectinload(Ulasan.rating))
        .filter(Ulasan.program_id == program_id)
        .order_by(Ulasan.tanggal.desc(), Ulasan.id.desc())
        .all()
    )
    rating_summary = calculate_rating_summary(reviews)
    monthly_totals: dict[str, Counter[str]] = defaultdict(Counter)
    for review in reviews:
        prediction = _prediction_for_review(review, model).casefold()
        month = review.tanggal.strftime("%Y-%m")
        monthly_totals[month][prediction] += 1

    sentiment_labels = _model_labels(model)
    monthly_trends = [
        TrenBulananResponse(
            bulan=month,
            distribusi_sentimen={
                label: counts[label] for label in sentiment_labels
            },
        )
        for month, counts in sorted(monthly_totals.items())
    ]
    page_reviews = reviews[offset : offset + limit]

    return ProgramDetailResponse(
        program=ProgramDetailInfoResponse(
            id=program.id,
            nama=program.nama,
            deskripsi=program.deskripsi,
        ),
        model=model,
        total_ulasan=len(reviews),
        distribusi_sentimen=_distribution(reviews, model),
        rating_overall=rating_summary.rating_overall,
        kategori_rating=rating_summary.kategori_rating,
        jumlah_responden=rating_summary.jumlah_responden,
        data_sedikit=rating_summary.data_sedikit,
        rata_rata_aspek=rating_summary.rata_rata_aspek,
        kata_kunci_populer=_popular_keywords(reviews),
        tren_bulanan=monthly_trends,
        limit=limit,
        offset=offset,
        ulasan=[_review_response(review) for review in page_reviews],
    )


@app.get(
    "/api/ulasan/{ulasan_id}/explain",
    response_model=PenjelasanResponse,
)
def get_ulasan_explanation(
    _: AdminAccess,
    ulasan_id: int,
    db: DbSession,
    model: ModelPilihan = Query(default="ensemble"),
) -> PenjelasanResponse:
    review = db.get(Ulasan, ulasan_id)
    if review is None:
        raise HTTPException(status_code=404, detail="Ulasan tidak ditemukan.")
    return _http_explain(review, model)


@app.post("/api/analisis", response_model=AnalisisResponse)
def analyze_comment(
    payload: InputAnalisis,
    _: AdminAccess,
) -> AnalisisResponse:
    steps = preprocess_steps(payload.komentar)
    if not steps["stemming"]:
        raise HTTPException(
            status_code=422,
            detail="Komentar tidak berisi kata yang dapat dianalisis setelah preprocessing.",
        )
    try:
        predictions = predict_all(payload.komentar)
        explanations = {
            model_key: explain_text(payload.komentar, model_name)
            for model_key, model_name in MODEL_NAMES.items()
        }
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(
            status_code=503,
            detail="Model belum tersedia. Jalankan `python -m ml.train` terlebih dahulu.",
        ) from exc

    prediction_response = {
        model_key: PrediksiModelResponse(
            prediksi=predictions[model_name][0],
            probabilitas=predictions[model_name][1],
        )
        for model_key, model_name in MODEL_NAMES.items()
    }
    explanation_response = {
        model_key: _explanation_response(
            0,
            explanations[model_key],
            model_key,
        )
        for model_key in MODEL_NAMES
    }
    return AnalisisResponse(
        komentar=payload.komentar,
        preprocessing=LangkahPreprocessingResponse(**steps),
        komentar_bersih=steps["stemming"],
        prediksi=prediction_response,
        penjelasan=explanation_response,
    )


@app.post(
    "/api/admin/import",
    response_model=ImportCSVResponse,
)
def import_csv_endpoint(
    _: AdminAccess,
    db: DbSession,
    file: Annotated[UploadFile, File(description="File CSV yang akan diimpor")],
) -> ImportCSVResponse:
    if not file.filename or Path(file.filename).suffix.casefold() != ".csv":
        raise HTTPException(
            status_code=400,
            detail="Unggah file dengan ekstensi .csv.",
        )
    try:
        content = file.file.read()
        dataframe = parse_csv_bytes(content)
        report = import_dataframe(dataframe, db)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(
            status_code=503,
            detail="Artifact model belum tersedia untuk mengimpor data.",
        ) from exc
    return ImportCSVResponse.model_validate(report)


@app.post("/api/admin/retrain", response_model=MetricsResponse)
def retrain_models(
    _: AdminAccess,
    db: DbSession,
) -> MetricsResponse:
    labeled_reviews = (
        db.query(Ulasan)
        .filter(Ulasan.label_manual.is_not(None))
        .order_by(Ulasan.id)
        .all()
    )
    training_data = (
        pd.DataFrame(
            [
                {"komentar": review.komentar_raw, "label": review.label_manual}
                for review in labeled_reviews
            ]
        )
        if labeled_reviews
        else None
    )
    try:
        metrics = train_pipeline(training_data=training_data)
        reload_models()
    except (ValueError, FileNotFoundError, OSError) as exc:
        raise HTTPException(
            status_code=422,
            detail=f"Pelatihan ulang gagal karena data atau artifact tidak valid: {exc}",
        ) from exc
    return MetricsResponse.model_validate(metrics)


@app.delete(
    "/api/admin/demo-data",
    response_model=DemoDataDeletedResponse,
)
def delete_demo_data(
    _: AdminAccess,
    db: DbSession,
) -> DemoDataDeletedResponse:
    demo_reviews = db.query(Ulasan).filter(Ulasan.sumber == "demo").all()
    deleted_count = len(demo_reviews)
    try:
        for review in demo_reviews:
            db.delete(review)
        db.commit()
    except Exception:
        db.rollback()
        raise
    return DemoDataDeletedResponse(
        terhapus=deleted_count,
        message=f"{deleted_count} ulasan demo berhasil dihapus.",
    )


app.mount("/", StaticFiles(directory=FRONTEND_DIR, html=True), name="frontend")
