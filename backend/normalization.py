import re


def normalize_keywords(value: object) -> list[str]:
    if value is None:
        return []
    if isinstance(value, str):
        values = re.split(r"[,;]", value)
    elif isinstance(value, (list, tuple)):
        values = list(value)
    else:
        raise ValueError("Kata kunci harus berupa teks atau daftar teks.")

    normalized: list[str] = []
    seen: set[str] = set()
    for item in values:
        if not isinstance(item, str):
            raise ValueError("Setiap kata kunci harus berupa teks.")
        keyword = item.strip().casefold()
        if not 2 <= len(keyword) <= 30 or keyword in seen:
            continue
        seen.add(keyword)
        normalized.append(keyword)
        if len(normalized) == 3:
            break
    return normalized
