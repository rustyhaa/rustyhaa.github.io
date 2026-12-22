"""답을 아는 가짜 데이터 sample.csv를 만든다(실제 회사·상품과 무관).

거점 4곳 × 상품 12개 × 120일. 하루 판매는 평균 4~9개 포아송. 짧은 품절을 무작위로 섞고, 아래 사건을 심었다.
"""
import os

import numpy as np
import pandas as pd

DAYS = 120
# (상품, 거점들, 시작일 번호, 판매 0 일수, 재고 표시)
EVENTS = [
    ("P01", ["S1"], 40, 12, 1),                      # 의심: 재고 있음인데 12일 판매 0
    ("P05", ["S3"], 70, 8, 1),                       # 의심: 재고 있음인데 8일 판매 0
    ("P02", ["S2"], 50, 10, 0),                      # 시스템도 아는 품절
    ("P08", ["S4"], 30, 30, 0),                      # 시스템도 아는 긴 품절
    ("P03", ["S1", "S2", "S3", "S4"], 60, 9, 1),     # 전 거점이 함께 멈춤 -> 의심 아님
    ("P07", ["S2"], 80, 40, None),                   # 단종(행이 없음) -> 의심 아님
    ("P10", ["S4"], 111, 9, 1),                      # 데이터 끝까지 판매 0 -> 지금 확인할 곳
]


def main():
    rng = np.random.default_rng(7)
    dates = pd.date_range("2025-01-01", periods=DAYS).strftime("%Y-%m-%d")
    rows = []
    for i in range(1, 13):
        product = f"P{i:02d}"
        for site in ["S1", "S2", "S3", "S4"]:
            sales = np.maximum(rng.poisson(rng.uniform(4, 9), DAYS), 1)
            stock = np.ones(DAYS)
            for t in np.nonzero(rng.random(DAYS) < 0.02)[0]:      # 짧은 품절 1~4일
                n = rng.integers(1, 5)
                sales[t:t + n], stock[t:t + n] = 0, 0
            for p, sites, start, n, flag in EVENTS:
                if p == product and site in sites:
                    lo, hi = max(start - 16, 0), min(start + n + 9, DAYS)     # 사건 앞뒤는 평소처럼 팔리게
                    sales[lo:hi] = np.maximum(sales[lo:hi], 3)
                    stock[lo:hi] = 1
                    sales[start:start + n] = 0
                    stock[start:start + n] = np.nan if flag is None else flag
            for t in range(DAYS):
                if not np.isnan(stock[t]):
                    rows.append((dates[t], product, site, sales[t], int(stock[t]), "AB"[i % 2]))
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "sample.csv")
    pd.DataFrame(rows, columns=["date", "product", "site", "sales", "stock", "category"]).to_csv(path, index=False)


if __name__ == "__main__":
    main()
