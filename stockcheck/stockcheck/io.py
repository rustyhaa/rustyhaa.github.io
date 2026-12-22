"""표준 CSV를 읽어 (상품×거점) × 날짜 표로 바꾼다. 형식 설명은 README의 'CSV 형식'."""
import glob
import os
from dataclasses import dataclass, field

import numpy as np
import pandas as pd
import pyarrow as pa
import pyarrow.csv as pacsv

ALIASES = {
    "date": ["date", "날짜", "일자"],
    "product": ["product", "상품", "상품코드"],
    "site": ["site", "거점", "점포"],
    "sales": ["sales", "판매량", "판매"],
    "stock": ["stock", "재고", "재고상태", "재고 상태"],
    "category": ["category", "분류"],
    "region": ["region", "지역"],
    "price": ["price", "가격"],
}
REQUIRED = ["date", "product", "site", "sales", "stock"]
NUMERIC = {"sales", "price"}
STOCK_WORDS = {"": np.nan, "in": 1.0, "있음": 1.0, "재고있음": 1.0, "out": 0.0, "없음": 0.0, "품절": 0.0}


class InputError(ValueError):
    """입력 CSV가 형식에 맞지 않을 때."""


@dataclass
class Panel:
    series: pd.DataFrame          # 행마다 product, site, category, region
    dates: np.ndarray             # 'YYYY-MM-DD'
    sales: np.ndarray             # (n, T) float32
    present: np.ndarray           # (n, T) bool. 기록이 있는 날
    stock: np.ndarray | None      # (n, T) 재고 있음 비율 0~1, 모르면 NaN. 기록이 하나도 없으면 None
    price: np.ndarray | None      # (n, T)
    warnings: list = field(default_factory=list)


def _files(paths):
    out = []
    for p in [paths] if isinstance(paths, str) else paths:
        out += sorted(glob.glob(os.path.join(p, "*.csv*"))) if os.path.isdir(p) else [p]
    if not out:
        raise InputError("CSV 파일이 없습니다.")
    return out


def _read(path):
    def read(encoding):
        with pacsv.open_csv(path, read_options=pacsv.ReadOptions(encoding=encoding)) as r:
            header = r.schema.names
        names = {}
        for col in header:
            for std, al in ALIASES.items():
                if col.strip().lower() in al:
                    if std in names.values():
                        raise InputError(f"{path}: '{std}'에 해당하는 칸이 둘 이상입니다.")
                    names[col] = std
        missing = [c for c in REQUIRED if c not in names.values()]
        if missing:
            raise InputError(f"{path}: 필요한 칸이 없습니다: {', '.join(missing)} (있는 칸: {', '.join(header)})")
        text = pa.dictionary(pa.int32(), pa.string())
        types = {c: pa.float64() if s in NUMERIC else text for c, s in names.items()}
        t = pacsv.read_csv(path, read_options=pacsv.ReadOptions(encoding=encoding),
                           convert_options=pacsv.ConvertOptions(include_columns=list(names), column_types=types))
        return t.rename_columns([names[c] for c in t.column_names])

    try:
        try:
            return read("utf8")
        except (UnicodeDecodeError, pa.ArrowInvalid) as e:
            if "utf" not in str(e).lower():
                raise
            return read("cp949")      # 엑셀에서 저장한 한글 CSV
    except pa.ArrowInvalid as e:
        raise InputError(f"{path}: 읽지 못했습니다. {e}") from e


def _codes(table, name):
    """글자 칸 -> (행별 번호, 값 목록)."""
    col = table.column(name).unify_dictionaries()
    if col.null_count:
        raise InputError(f"'{name}' 칸이 빈 행이 {col.null_count:,}개 있습니다.")
    values = np.array(col.chunk(0).dictionary.to_pylist(), dtype=object)
    idx = np.concatenate([c.indices.to_numpy(zero_copy_only=False) for c in col.chunks])
    return idx, values


def _stock_value(v):
    w = v.strip().lower()
    if w in STOCK_WORDS:
        return STOCK_WORDS[w]
    try:
        x = float(w)
    except ValueError:
        x = -1.0
    if not 0 <= x <= 1:
        raise InputError(f"stock 값 '{v}'을 알 수 없습니다. 1(있음)·0(품절)·0~1 사이 비율·빈칸(모름)만 됩니다. "
                         "재고 수량이라면 0보다 크면 1, 아니면 0으로 바꿔 넣어 주세요.")
    return x


def load_csv(paths, fill_missing=False):
    """CSV 하나, 여러 개, 또는 CSV가 든 폴더를 읽는다.

    fill_missing: 상품×거점마다 첫 기록과 마지막 기록 사이의 빠진 날을 '판매 0, 재고 모름'으로 본다.
    """
    tabs = [_read(p) for p in _files(paths)]
    shared = [c for c in ALIASES if all(c in t.column_names for t in tabs)]
    t = pa.concat_tables([x.select(shared) for x in tabs])
    if t.num_rows == 0:
        raise InputError("데이터 행이 없습니다.")
    warnings = []

    di, dv = _codes(t, "date")
    try:
        days = pd.DatetimeIndex([pd.Timestamp(str(v).strip()) for v in dv]).normalize()
    except ValueError as e:
        raise InputError(f"날짜를 읽지 못했습니다(YYYY-MM-DD로 넣어 주세요): {e}") from e
    if days.isna().any():
        raise InputError("날짜가 빈 행이 있습니다.")
    cal = pd.date_range(days.min(), days.max())
    ti = np.asarray((days - cal[0]).days)[di]

    pi, pv = _codes(t, "product")
    si, sv = _codes(t, "site")
    key = pi.astype(np.int64) * len(sv) + si
    ukey, first, row = np.unique(key, return_index=True, return_inverse=True)
    n, T = len(ukey), len(cal)
    cell = row.astype(np.int64) * T + ti
    present = np.zeros(n * T, dtype=bool)
    present[cell] = True
    dup = len(cell) - int(present.sum())
    if dup:
        raise InputError(f"같은 날짜·상품·거점이 겹치는 행이 {dup:,}개 있습니다. 하루 한 줄로 합쳐 주세요.")

    series = pd.DataFrame({"product": pv[ukey // len(sv)], "site": sv[ukey % len(sv)]})
    for c in ["category", "region"]:
        if c in shared:
            ci, cv = _codes(t, c)
            series[c] = cv[ci[first]]

    def grid(values, dtype=np.float32, empty=np.nan):
        g = np.full(n * T, empty, dtype=dtype)
        g[cell] = values
        return g.reshape(n, T)

    amount = t.column("sales").to_numpy()
    blank = np.isnan(amount)
    if blank.any():
        warnings.append(f"판매량이 빈 행 {int(blank.sum()):,}개는 기록 없는 날로 봤습니다.")
        present[cell[blank]] = False
        amount = np.where(blank, 0, amount)
    if (amount < 0).any():
        warnings.append(f"판매량이 음수인 행 {int((amount < 0).sum()):,}개는 판매 0으로 봤습니다(반품으로 추정).")
        amount = np.maximum(amount, 0)
    sales = grid(amount, empty=0)
    present = present.reshape(n, T)

    ki, kv = _codes(t, "stock")
    state = np.array([_stock_value(v) for v in kv])
    stock = None if np.isnan(state).all() else grid(state[ki])
    price = grid(t.column("price").to_numpy()) if "price" in shared else None

    if fill_missing:
        span = np.maximum.accumulate(present, axis=1) & np.maximum.accumulate(present[:, ::-1], axis=1)[:, ::-1]
        warnings.append(f"빠진 날 {int((span & ~present).sum()):,}칸을 판매 0으로 채웠습니다.")
        present = span
    elif not (present & (sales <= 0)).any():
        warnings.append("판매 0인 행이 하나도 없습니다. 팔린 날만 뽑은 데이터라면 --fill-missing 을 붙여 주세요.")
    return Panel(series, cal.strftime("%Y-%m-%d").to_numpy(), sales, present, stock, price, warnings)
