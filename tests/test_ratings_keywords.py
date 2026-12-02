from types import SimpleNamespace

import pytest

from backend import main
from backend.normalization import normalize_keywords


def _review(**ratings: int) -> SimpleNamespace:
    return SimpleNamespace(rating=SimpleNamespace(**ratings))


def _same_rating(value: int) -> SimpleNamespace:
    return _review(
        fasilitas=value,
        pengajar=value,
        materi=value,
        pelaksanaan=value,
        pelayanan=value,
        manfaat=value,
    )


@pytest.mark.parametrize(
    ("score", "category"),
    [
        (5, "Sangat baik"),
        (4, "Baik"),
        (3, "Cukup"),
        (2, "Kurang"),
        (1, "Sangat kurang"),
    ],
)
def test_rating_summary_assigns_rating_categories(
    score: int,
    category: str,
) -> None:
    summary = main.calculate_rating_summary([_same_rating(score)])

    assert summary.rating_overall == score
    assert summary.kategori_rating == category


def test_rating_summary_applies_configured_aspect_weights(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(
        main,
        "ASPECT_WEIGHTS",
        {
            "fasilitas": 5.0,
            "pengajar": 1.0,
            "materi": 1.0,
            "pelaksanaan": 1.0,
            "pelayanan": 1.0,
            "manfaat": 1.0,
        },
    )
    review = _review(
        fasilitas=5,
        pengajar=1,
        materi=1,
        pelaksanaan=1,
        pelayanan=1,
        manfaat=1,
    )

    summary = main.calculate_rating_summary([review])

    assert summary.rating_overall == 3.0
    assert summary.kategori_rating == "Cukup"
    assert summary.jumlah_responden == 1
    assert summary.data_sedikit is True


def test_rating_category_includes_the_one_point_five_boundary() -> None:
    summary = main.calculate_rating_summary(
        [_same_rating(1), _same_rating(2)]
    )

    assert summary.rating_overall == 1.5
    assert summary.kategori_rating == "Kurang"


def test_rating_summary_averages_reviews_and_marks_ten_respondents_sufficient() -> None:
    reviews = [_same_rating(value) for value in [4, 5] + [4] * 8]

    summary = main.calculate_rating_summary(reviews)

    assert summary.rating_overall == 4.1
    assert summary.jumlah_responden == 10
    assert summary.data_sedikit is False
    assert summary.rata_rata_aspek["fasilitas"] == 4.1


def test_rating_summary_without_ratings_returns_empty_score() -> None:
    summary = main.calculate_rating_summary([SimpleNamespace(rating=None)])

    assert summary.rating_overall is None
    assert summary.kategori_rating is None
    assert summary.jumlah_responden == 0
    assert summary.data_sedikit is True


def test_normalize_keywords_splits_deduplicates_and_limits_to_three() -> None:
    assert normalize_keywords(" Materi, RAMAH; fasilitas, pengajar ") == [
        "materi",
        "ramah",
        "fasilitas",
    ]


def test_normalize_keywords_ignores_out_of_range_lengths() -> None:
    assert normalize_keywords(
        ["x", "a" * 31, " Jadwal ", "jadwal", "internet"]
    ) == ["jadwal", "internet"]


def test_normalize_keywords_accepts_optional_empty_value() -> None:
    assert normalize_keywords(None) == []
