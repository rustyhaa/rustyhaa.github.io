"""소개 페이지(docs/index.html)가 읽는 docs/data.js 를 만든다. verify.py 를 먼저 돌려 results.json 이 있어야 한다.

월마트 사례 8건 = 엄격 목록 중 멈춘 기간이 두 달(62일) 이하이고 놓친 매출 추정이 큰 순서.
"""
import json
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, ROOT)
from stockcheck import LONG, analyze, load_csv  # noqa: E402

AROUND = 35      # 구간 앞뒤로 보여 줄 날


def main():
    p = load_csv(os.path.join(ROOT, "data", "walmart", "csv"))
    r = analyze(p, LONG)
    top = r.runs[r.runs.strict & (r.runs.zero_days <= 62)].sort_values("lost_revenue", ascending=False).head(8)
    dates = list(p.dates)
    cases = []
    for _, c in top.iterrows():
        same = (p.series["product"] == c["product"]).to_numpy()
        own = same & (p.series.site == c.site).to_numpy()
        s, e = dates.index(c.start), dates.index(c.end) + 1
        lo, hi = max(s - AROUND, 0), min(e + AROUND, len(dates))
        others = p.sales[same & ~own].sum(axis=0)
        others = others / others[s - LONG.pre_days:s].mean() * c.usual_daily_sales      # 이 점포의 평소 크기에 맞춤
        cases.append({
            "product": c["product"], "site": c.site, "start": c.start, "end": c.end, "days": int(c.zero_days),
            "usual": round(c.usual_daily_sales, 1), "after": round(c.after_daily_sales, 1),
            "lost": round(c.lost_sales), "revenue": round(c.lost_revenue),
            "others_pct": round(c.other_sites_vs_usual * 100),
            "from": dates[lo], "gap": [s - lo, e - lo],
            "sales": p.sales[own][0][lo:hi].astype(int).tolist(), "others": [round(float(v), 1) for v in others[lo:hi]],
        })
    res = json.load(open(os.path.join(HERE, "results.json"), encoding="utf-8"))
    data = {
        "cases": cases, "runs": res["walmart"]["strict_runs"],
        "avoidable": round(r.summary["strict"]["avoidable_share_if_fixed_on_day_7"] * 100),
        "recovery": [[int(d), v[0], round(v[1] * 100, 1)] for d, v in res["walmart"]["recovery"].items() if 3 <= int(d) <= 28],
        "stock": res["freshretail"]["by_stock"],
        "reviews": [[v["name"], v["count"], v["mean_rating"]] for k, v in res["reviews"]["categories"].items() if k != "fulfil_fail"],
    }
    with open(os.path.join(ROOT, "docs", "data.js"), "w", encoding="utf-8") as f:
        f.write("window.DATA = " + json.dumps(data, ensure_ascii=False) + ";\n")


if __name__ == "__main__":
    main()
