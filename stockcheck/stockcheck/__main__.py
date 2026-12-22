"""명령줄: python -m stockcheck 판매재고.csv --out out"""
import argparse
import json
import os
import sys
from dataclasses import replace

import pandas as pd

from .core import DAYS, LONG, SHORT, analyze, pick_rules
from .io import InputError, load_csv


def pct(v):
    return "-" if v is None or pd.isna(v) else f"{v * 100:.0f}%"


def report(res):
    s, r = res.summary, res.runs
    back = r[r.outcome == "resumed"]
    lines = [f"데이터: {s['date_from']} ~ {s['date_to']} ({s['days']}일), 상품 {s['products']:,}개 × 거점 {s['sites']:,}곳",
             f"기준: 꾸준히 팔리던 상품이 {res.rules.min_zero_days}일 이상 판매 0이었다가 되살아난 구간", ""]
    known = int(back.stock_class.isin(["stockout"]).sum())
    lines += [f"의심 구간: {s['suspicious_runs']:,}건"
              + (" (재고 기록이 없어 판매만으로 고른 것)" if (res.suspicious.stock_class == "unknown").any() else ""),
              f"  비교: 품절로 찍힌 구간 {known:,}건, 재고 표시가 섞인 구간 {int((back.stock_class == 'mixed').sum()):,}건",
              f"  비교: 우연만으로 생길 만한 구간 {s['runs_by_chance']:.1f}건(재고 표시와 상관없이)",
              f"지금도 판매 0인데 품절 표시가 없는 구간: {s['open_now_runs']:,}건  <- 먼저 확인할 곳", ""]
    lines += ["품절 후 회복률", "  판매 0   다음 날 다시 팔림(전체 / 재고 있음 / 품절)   그날까지 이미 돌아옴"]
    for d in DAYS:
        x = s["recovery"].get(str(d))
        if x:
            lines.append(f"  {d:>2}일째   {pct(x['all_next_day']):>4} / {pct(x.get('in_stock_next_day')):>4} / "
                         f"{pct(x.get('stockout_next_day')):>4}   (남은 구간 {int(x['all_runs']):,}건)      {pct(x['all_within'])}")
        else:
            lines.append(f"  {d:>2}일째   해당 구간 없음")
    return "\n".join(lines + [""] + [f"참고: {n}" for n in s["notes"]])


def main(argv=None):
    ap = argparse.ArgumentParser(prog="stockcheck", description="판매·재고 CSV에서 의심 구간과 품절 후 회복률을 뽑습니다.")
    ap.add_argument("csv", nargs="+", help="CSV 파일(여러 개 가능) 또는 CSV가 든 폴더")
    ap.add_argument("--out", default="out", help="결과 폴더(기본 out)")
    ap.add_argument("--rules", choices=["auto", "long", "short"], default="auto",
                    help="long=직전 28일 기준·판매 0 7일 이상, short=직전 14일 기준·5일 이상. auto는 180일부터 long")
    ap.add_argument("--min-zero-days", type=int, help="판매 0이 며칠 이상이면 볼지 바꾸기")
    ap.add_argument("--fill-missing", action="store_true", help="기록이 빠진 날을 판매 0으로 보기(팔린 날만 있는 데이터용)")
    a = ap.parse_args(argv)
    if a.min_zero_days is not None and a.min_zero_days < 1:
        ap.error("--min-zero-days 는 1 이상이어야 합니다.")
    try:
        panel = load_csv(a.csv, a.fill_missing)
    except (InputError, OSError) as e:
        sys.exit(f"오류: {e}")
    rules = {"auto": pick_rules(len(panel.dates)), "long": LONG, "short": SHORT}[a.rules]
    if a.min_zero_days:
        rules = replace(rules, min_zero_days=a.min_zero_days)
    if len(panel.dates) <= rules.pre_days:
        sys.exit(f"오류: 기간이 {len(panel.dates)}일이라 짧습니다. 직전 {rules.pre_days}일과 견주므로 그보다 길어야 합니다.")
    res = analyze(panel, rules)

    os.makedirs(a.out, exist_ok=True)
    path = lambda name: os.path.join(a.out, name)  # noqa: E731
    csv = dict(index=False, encoding="utf-8-sig", float_format="%.4f")      # 엑셀에서 한글이 깨지지 않게
    res.suspicious.to_csv(path("suspicious.csv"), **csv)
    res.open_now.to_csv(path("open_now.csv"), **csv)
    res.runs.to_csv(path("all_runs.csv"), **csv)
    res.recovery.to_csv(path("recovery.csv"), **csv)
    with open(path("summary.json"), "w", encoding="utf-8") as f:
        json.dump(res.summary, f, ensure_ascii=False, indent=1)
    if len(res.recovery):
        from . import charts
        charts.recovery(res.recovery, path("recovery.png"), "판매 0이 길어질수록 얼마나 돌아오나",
                        f"{res.summary['date_from']} ~ {res.summary['date_to']}, 꾸준히 팔리던 상품만")
    print(report(res))
    print(f"\n결과 파일: {a.out}/ (suspicious.csv, open_now.csv, all_runs.csv, recovery.csv, recovery.png, summary.json)")


if __name__ == "__main__":
    main()
