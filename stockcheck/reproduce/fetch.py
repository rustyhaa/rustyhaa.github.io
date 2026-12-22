"""공개 데이터를 원래 자리에서 받아 도구가 읽는 표준 CSV로 바꾼다.

  python reproduce/fetch.py walmart       # Zenodo 48MB  -> data/walmart/csv/   (CC BY 4.0)
  python reproduce/fetch.py freshretail   # HF 115MB     -> data/freshretail/csv/ (CC BY 4.0)
  python reproduce/fetch.py reviews       # HF 원본 앞 30만 줄만 -> data/reviews/ (라이선스 표기 없음. 다시 배포하지 말 것)

이미 받아 둔 원본이 있으면 --raw <폴더>로 내려받기를 건너뛴다. data/ 는 .gitignore 에 들어 있다.
"""
import argparse
import gzip
import hashlib
import os
import urllib.request
import zipfile

import numpy as np
import pandas as pd
import pyarrow as pa
import pyarrow.csv as pacsv
import pyarrow.parquet as pq

ROOT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data")
HF = "https://huggingface.co/datasets"
FILES = {
    "walmart": {"m5-forecasting-accuracy.zip": (
        "https://zenodo.org/records/12636070/files/m5-forecasting-accuracy.zip?download=1",
        "0349ba38a2efd30d0f5acc6394c1110e140e1a990c650d7b5ca44c5b25dd12f5")},
    "freshretail": {
        "train.parquet": (f"{HF}/Dingdong-Inc/FreshRetailNet-50K/resolve/main/data/train.parquet",
                          "6706832db892bbae4969c19d87e07975d2543d2ba7d7d4756360654785de5a3d"),
        "eval.parquet": (f"{HF}/Dingdong-Inc/FreshRetailNet-50K/resolve/main/data/eval.parquet",
                         "1b118840664280c6b88bffc84c80ee1f54c05d911e354b7599e5da10995e960e")},
}
REVIEWS = f"{HF}/McAuley-Lab/Amazon-Reviews-2023/resolve/main/raw/review_categories/Grocery_and_Gourmet_Food.jsonl"
REVIEW_LINES = 300_000


def download(name, raw):
    os.makedirs(raw, exist_ok=True)
    for fn, (url, sha) in FILES[name].items():
        path = os.path.join(raw, fn)
        if not os.path.exists(path):
            print("받는 중:", url)
            urllib.request.urlretrieve(url, path + ".tmp")
            os.replace(path + ".tmp", path)
        h = hashlib.sha256()
        with open(path, "rb") as f:
            while b := f.read(1 << 20):
                h.update(b)
        if h.hexdigest() != sha:
            raise SystemExit(f"{fn}: 글을 쓸 때 받은 파일과 내용이 다릅니다(sha256 불일치). 원본이 바뀌었는지 확인해 주세요.")


def walmart(raw, out):
    """판매표(가로)를 세로로 펴고 주별 가격을 붙인다. 가격이 없는 주는 판매하지 않던 때라 행을 만들지 않는다."""
    with zipfile.ZipFile(os.path.join(raw, "m5-forecasting-accuracy.zip")) as z:
        cal = pd.read_csv(z.open("calendar.csv"))
        sales = pd.read_csv(z.open("sales_train_evaluation.csv"))
        price = pd.read_csv(z.open("sell_prices.csv"))
    days = [c for c in sales.columns if c.startswith("d_")]
    cal = cal.set_index("d").loc[days]
    weeks, day_week = np.unique(cal.wm_yr_wk, return_inverse=True)
    for store, s in sales.groupby("store_id"):
        w = price[price.store_id == store].pivot(index="item_id", columns="wm_yr_wk", values="sell_price")
        P = w.reindex(index=s.item_id, columns=weeks).to_numpy()[:, day_week]
        X = s[days].to_numpy()
        on = ~np.isnan(P)
        assert X[~on].sum() == 0, "가격 없는 날에 판매가 있음"
        i, t = np.nonzero(on)
        pacsv.write_csv(pa.table({
            "date": cal.date.to_numpy()[t].tolist(), "product": s.item_id.to_numpy()[i].tolist(),
            "site": [store] * len(i), "sales": X[on], "stock": [""] * len(i),
            "category": s.dept_id.to_numpy()[i].tolist(), "region": [s.state_id.iloc[0]] * len(i), "price": P[on],
        }), os.path.join(out, f"{store}.csv"))
        print(store, f"{len(i):,}행")


def freshretail(raw, out):
    """시간별 품절 표시는 1=품절이다. 6~22시 16시간 중 재고가 있던 시간 비율로 바꾼다."""
    for part in ["train", "eval"]:
        d = pd.read_parquet(os.path.join(raw, part + ".parquet"),
                            columns=["dt", "product_id", "store_id", "sale_amount", "stock_hour6_22_cnt",
                                     "first_category_id"])
        pd.DataFrame({"date": d.dt, "product": d.product_id, "site": d.store_id, "sales": d.sale_amount,
                      "stock": 1 - d.stock_hour6_22_cnt / 16, "category": d.first_category_id,
                      }).to_csv(os.path.join(out, part + ".csv"), index=False)
        print(part, f"{len(d):,}행")


def reviews(raw):
    path = os.path.join(raw, "reviews_sample_300k.jsonl.gz")
    if os.path.exists(path):
        return
    os.makedirs(raw, exist_ok=True)
    print("앞 30만 줄만 받는 중:", REVIEWS)
    with urllib.request.urlopen(REVIEWS) as r, gzip.open(path + ".tmp", "wb") as f:
        for _, line in zip(range(REVIEW_LINES), r):
            f.write(line)
    os.replace(path + ".tmp", path)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("name", choices=["walmart", "freshretail", "reviews"])
    ap.add_argument("--raw", help="이미 받아 둔 원본 폴더")
    a = ap.parse_args()
    if a.name == "reviews":
        return reviews(a.raw or os.path.join(ROOT, "reviews"))
    raw = a.raw or os.path.join(ROOT, a.name, "raw")
    out = os.path.join(ROOT, a.name, "csv")
    download(a.name, raw)
    os.makedirs(out, exist_ok=True)
    {"walmart": walmart, "freshretail": freshretail}[a.name](raw, out)


if __name__ == "__main__":
    main()
