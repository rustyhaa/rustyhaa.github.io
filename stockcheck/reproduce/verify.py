"""①②③편에 실린 숫자를 이 도구로 다시 계산해 나란히 적는다.

  python reproduce/verify.py                 # data/ 에 받아 둔 것 모두 (fetch.py 먼저)
  python reproduce/verify.py freshretail     # 하나만
결과: reproduce/COMPARISON.md(대조표), reproduce/results.json(소개 페이지에 쓰는 집계값)
월마트는 메모리 7GB쯤, 나머지는 1GB 안팎이면 된다.
"""
import gzip
import json
import math
import os
import re
import sys
from dataclasses import replace

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path[:0] = [ROOT, HERE]
from review_rules import PATTERNS, match  # noqa: E402
from stockcheck import LONG, SHORT, analyze, load_csv  # noqa: E402

DATA = os.path.join(ROOT, "data")


def curve(rec, prefix):
    return {int(r.day): [int(r[f"{prefix}_runs"]), r[f"{prefix}_next_day"]]
            for _, r in rec.iterrows() if r[f"{prefix}_runs"]}


def walmart():
    r = analyze(load_csv(os.path.join(DATA, "walmart", "csv")), LONG)
    s, h = r.summary, curve(r.recovery, "all")
    base, strict = s["resumed"], s["strict"]
    fix = "avoidable_share_if_fixed_on_day_7"
    rows = [
        ("의심 구간, 기본", 4852, base["runs"]), ("〃 상품×점포 수", 3450, base["series"]),
        ("의심 구간, 엄격(글 기준)", 3484, strict["runs"]), ("〃 상품×점포 수", 2669, strict["series"]),
        ("꾸준히 팔리던 날 수", 6581675, s["steady_days"]),
        ("우연으로 생길 기대 건수", 14.586114187269148, s["runs_by_chance"]),
        ("놓친 매출 추정, 기본($)", 664551.455153008, base["lost_revenue"]),
        ("놓친 매출 추정, 엄격($)", 389105.53, strict["lost_revenue"]),
        ("놓친 매출 비중, 기본(%)", 0.3468848991378365, base["lost_revenue_share"] * 100),
        ("7일째 고쳤다면 막을 몫, 기본(%)", 53.0, base[fix] * 100),
        ("7일째 고쳤다면 막을 몫, 엄격(%)", 47.5, strict[fix] * 100),
    ]
    for d, n, v in [(3, 47233, 0.5091143903626701), (7, 6692, 0.2275851763299462),
                    (14, 2005, 0.09027431421446384), (28, 730, 0.038356164383561646)]:
        rows += [(f"{d}일째 남은 구간", n, h[d][0]), (f"{d}일째 회복률(%)", v * 100, h[d][1] * 100)]
    return rows, {"recovery": h, "strict_runs": strict["runs"]}


def freshretail():
    p = load_csv(os.path.join(DATA, "freshretail", "csv"))
    r = analyze(p, SHORT)
    s, b = r.summary, r.summary["resumed"]
    week = analyze(p, replace(SHORT, min_zero_days=7)).summary["resumed"]
    rows = [
        ("판매 0이던 날(상품×거점×일)", 215323, s["zero_days"]),
        ("긴 판매 0 구간", 612, b["runs"]), ("〃 상품×거점 수", 576, b["series"]),
        ("그중 품절로 찍힘", 595, b["by_stock"]["stockout"]), ("그중 섞임", 12, b["by_stock"]["mixed"]),
        ("그중 재고 있음으로 찍힘(의심 구간)", 5, s["suspicious_runs"]),
        ("품절로 찍힌 일수", 3907, b["zero_days_by_stock"]["stockout"]),
        ("엄격 목록", 245, s["strict"]["runs"]),
        ("7일 이상 기준", 189, week["runs"]), ("〃 품절로 찍힘", 184, week["by_stock"]["stockout"]),
        ("꾸준히 팔리던 날 수", 3653609, s["steady_days"]),
        ("우연으로 생길 기대 건수", 12.16436272392814, s["runs_by_chance"]),
        ("놓친 판매 비중(%)", 0.06432072871396362, b["lost_sales_share"] * 100),
    ]
    known = {"stockout": ("품절", [(3, 3414, 0.5190392501464558), (7, 272, 0.3602941176470588), (14, 27, 0.2222222222222222)]),
             "in_stock": ("재고 있음", [(1, 16995, 0.9449249779346867), (3, 73, 0.6986301369863014), (7, 1, 0.0)])}
    for key, (label, pts) in known.items():
        h = curve(r.recovery, key)
        for d, n, v in pts:
            rows += [(f"{label} {d}일째 남은 구간", n, h[d][0]), (f"{label} {d}일째 회복률(%)", v * 100, h[d][1] * 100)]
    return rows, {"by_stock": b["by_stock"], "runs": b["runs"]}


def reviews():
    """규칙에 걸린 리뷰의 건수와 별점만 센다. 리뷰 원문은 어디에도 저장하지 않는다."""
    n, total = 0, 0.0
    agg = {c: [0, 0.0] for c in [*PATTERNS, "fulfil_fail", "none"]}
    with gzip.open(os.path.join(DATA, "reviews", "reviews_sample_300k.jsonl.gz"), "rt", encoding="utf-8") as f:
        for line in f:
            d = json.loads(line)
            hit = set(match((d.get("title") or "").lower() + " \n " + (d.get("text") or "").lower()))
            tags = hit | ({"fulfil_fail"} if hit - {"out_of_stock"} else set()) or {"none"}
            n, total = n + 1, total + d["rating"]
            for c in tags:
                agg[c][0] += 1
                agg[c][1] += d["rating"]
    out = {c: {"count": k, "mean_rating": round(v / k, 3)} for c, (k, v) in agg.items()}
    names = {"out_of_stock": ("품절·구하기 어려움", 3758, 4.614), "late_lost_delivery": ("배송 지연·분실", 120, 3.325),
             "damaged_leaking": ("파손·누수", 4120, 2.933), "melted_heat": ("녹음", 697, 2.584),
             "wrong_item": ("오배송·수량 부족", 362, 2.439), "stale_spoiled": ("눅눅함·산패·곰팡이", 3463, 2.209),
             "expired_shortdate": ("유통기한 지남·임박", 749, 2.103),
             "fulfil_fail": ("품절 뺀 6가지 중 하나 이상", 9121, 2.592), "none": ("실패 언급 없음", 287207, 4.390)}
    rows = [("리뷰 수", 300000, n), ("전체 평균 별점", 4.339, round(total / n, 3))]
    for c, (label, k, v) in names.items():
        rows += [(f"{label}, 건수", k, out[c]["count"]), (f"{label}, 평균 별점", v, out[c]["mean_rating"])]
    return rows, {"n": n, "categories": {c: {"name": names[c][0], **out[c]} for c in names}}


def show(v):
    return f"{v:,}" if isinstance(v, int) else f"{v:,.3f}".rstrip("0").rstrip(".")


def same(old, new):
    if isinstance(old, int):
        return old == new
    digits = len(re.sub(r"^\d+\.?", "", repr(old)))          # 글에 반올림해 실은 값은 그 자리까지만 견준다
    return math.isclose(old, new, rel_tol=1e-6) or (digits <= 3 and round(new, digits) == old)


def main():
    path = os.path.join(HERE, "results.json")
    results = json.load(open(path, encoding="utf-8")) if os.path.exists(path) else {}
    titles = {"walmart": "① 월마트 M5", "freshretail": "② 딩동 FreshRetailNet-50K", "reviews": "③ 아마존 식품 리뷰(집계만)"}
    for name, fn in [("walmart", walmart), ("freshretail", freshretail), ("reviews", reviews)]:
        if sys.argv[1:] and name not in sys.argv[1:]:
            continue
        if not os.path.isdir(os.path.join(DATA, name)):
            print(f"{titles[name]}: 데이터가 없어 건너뜁니다 (python reproduce/fetch.py {name})")
            continue
        rows, extra = fn()
        table = [[label, show(old), show(new), "같음" if same(old, new) else "다름"] for label, old, new in rows]
        results[name] = {"table": table, **extra}
        bad = [t for t in table if t[3] != "같음"]
        print(f"{titles[name]}: {len(table)}개 중 {len(table) - len(bad)}개 같음", *bad, sep="\n  ")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(results, f, ensure_ascii=False, indent=1)
    md = ["# 숫자 대조표", "", "글을 쓸 때 따로 짠 분석 코드의 값과, 이 저장소의 도구로 다시 계산한 값입니다. "
          "`python reproduce/verify.py`가 만듭니다.", ""]
    for name, title in titles.items():
        if name in results:
            md += [f"## {title}", "", "| 항목 | 글 | 도구 | 비교 |", "|---|---:|---:|---|"]
            md += ["| " + " | ".join(t) + " |" for t in results[name]["table"]] + [""]
    with open(os.path.join(HERE, "COMPARISON.md"), "w", encoding="utf-8") as f:
        f.write("\n".join(md))


if __name__ == "__main__":
    main()
