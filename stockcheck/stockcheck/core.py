"""의심 구간과 품절 후 회복률 계산.

꾸준히 팔리던 상품이 한 거점에서만 오래 안 팔리다가 되살아난 구간을 찾고,
그동안 재고 기록이 무엇이라고 했는지로 가른다.
  in_stock  재고는 있다고 찍힘       -> 의심 구간
  stockout  품절로 찍힘              -> 시스템도 아는 품절
  mixed     섞임
  unknown   재고 기록이 없음          -> 의심 구간(재고로 확인은 못 함)
"""
from dataclasses import dataclass

import numpy as np
import pandas as pd

EPS = 1e-9
DAYS = (3, 7, 14, 28)


@dataclass(frozen=True)
class Rules:
    pre_days: int                 # 직전 비교 창
    post_days: int                # 직후 비교 창
    min_pre_days: int             # 직전 창에서 기록이 있어야 하는 날
    max_zero_share: float         # 직전 창에서 판매 0인 날 비율 한도
    min_zero_days: int            # 판매 0이 이어진 최소 일수
    min_mean: float = 0.0         # 직전 하루 평균 판매량(판매가 개수일 때만 의미가 있다)
    min_expected: float = 0.0     # 평소라면 그동안 팔렸을 최소 수량(〃)
    other_sites: float = 0.5      # 같은 상품이 다른 거점에서 평소의 몇 배 이상 팔렸나
    same_site: float = 0.7        # 같은 거점 같은 분류가 평소의 몇 배 이상 팔렸나
    resume: float = 0.5           # 끝난 뒤 평균이 직전 평균의 몇 배 이상으로 돌아왔나
    min_post_days: int = 1        # 직후 창에서 기록이 있어야 하는 날
    full_window: bool = False     # 직전·직후 창이 데이터 안에 온전히 들어와야 하나
    closed_day: float = 0.0       # 거점 판매가 중앙값의 이 비율 미만인 날은 휴무로 뺀다
    strict_site_batch: int = 0    # 엄격: 같은 거점 같은 날 이 건수 이상 함께 멈추면 뺀다(0이면 안 씀)
    strict_region: float = 0.5    # 엄격: 같은 지역 다른 거점도 평소의 이 비율 미만이면 뺀다


# ①편(5년치, 판매가 개수)과 ②편(97일, 판매가 정규화값)에서 쓴 기준
LONG = Rules(pre_days=28, post_days=28, min_pre_days=24, max_zero_share=0.2, min_zero_days=7,
             min_mean=1.0, min_expected=7.0, full_window=True, closed_day=0.1, strict_site_batch=3)
SHORT = Rules(pre_days=14, post_days=7, min_pre_days=12, max_zero_share=2 / 14, min_zero_days=5, min_post_days=3)


def pick_rules(n_days):
    """기간이 반년 이상이면 LONG, 아니면 SHORT."""
    return LONG if n_days >= 180 else SHORT


def _csum(a):
    c = np.zeros((a.shape[0], a.shape[1] + 1))
    np.cumsum(a, axis=1, out=c[:, 1:])
    return c


def _wsum(c, rows, s, e):
    return c[rows, e] - c[rows, s]


def _div(a, b, empty=np.nan):
    return np.divide(a, b, out=np.full(np.shape(a), empty, dtype=float), where=np.asarray(b) > 0)


def _group(keys, X):
    """묶음별 일별 판매 합의 누적과, 행마다의 묶음 번호."""
    codes, idx = np.unique(np.asarray(keys, dtype=str), return_inverse=True)
    G = np.zeros((len(codes), X.shape[1]))
    np.add.at(G, idx, X)
    return _csum(G), idx


def _runs(Z):
    pad = np.zeros((Z.shape[0], Z.shape[1] + 2), dtype=np.int8)
    pad[:, 1:-1] = Z
    d = np.diff(pad, axis=1)
    rows, s = np.nonzero(d == 1)
    return rows, s, np.nonzero(d == -1)[1]     # 끝은 다음 날 번호


@dataclass
class Result:
    rules: Rules
    runs: pd.DataFrame        # 조건 1~4를 만족한 구간 전부
    recovery: pd.DataFrame    # 판매 0이 k일째일 때의 회복률
    summary: dict

    @property
    def suspicious(self):
        r = self.runs
        return r[(r.outcome == "resumed") & r.stock_class.isin(["in_stock", "unknown"])]

    @property
    def open_now(self):
        r = self.runs
        return r[(r.outcome == "open") & r.stock_class.isin(["in_stock", "unknown"])]


def analyze(p, rules=None, fix_day=7):
    q = rules or pick_rules(len(p.dates))
    n, T = p.sales.shape
    W, notes = q.pre_days, list(p.warnings)
    one_site = p.series.site.nunique() == 1
    one_product = p.series["product"].nunique() == 1
    if one_site:
        notes.append("거점이 하나라 '다른 거점에서는 팔렸나'를 확인하지 못했습니다.")
    if one_product:
        notes.append("상품이 하나라 '그 거점의 다른 상품은 팔렸나'를 확인하지 못했습니다.")

    avail = p.present
    if q.closed_day:
        _, site = np.unique(p.series.site.to_numpy(dtype=str), return_inverse=True)
        S = np.zeros((site.max() + 1, T))
        np.add.at(S, site, p.sales)
        avail = avail & ~(S < q.closed_day * np.median(S, axis=1, keepdims=True))[site]
    X = np.where(avail, p.sales, 0)
    Z = avail & (X <= EPS)
    c_x, c_av, c_z = _csum(X), _csum(avail), _csum(Z)

    # 1) 직전 창에서 꾸준히 팔렸나
    rows, s, e = _runs(Z)
    if q.full_window:
        k = s >= W
        rows, s, e = rows[k], s[k], e[k]
    ps = np.maximum(s - W, 0)
    av = _wsum(c_av, rows, ps, s)
    mean = _div(_wsum(c_x, rows, ps, s), av, 0)
    zero = _div(_wsum(c_z, rows, ps, s), av, 1)
    k = (av >= q.min_pre_days) & (zero <= q.max_zero_share + EPS) & (mean > 0) & (mean >= q.min_mean)
    rows, s, e, ps, mean, zero = rows[k], s[k], e[k], ps[k], mean[k], zero[k]
    L = e - s
    own = _wsum(c_x, rows, ps, s)

    def versus_usual(keys):
        c, idx = _group(keys, X)
        g = idx[rows]
        return _div(_wsum(c, g, s, e), (_wsum(c, g, ps, s) - own) / np.maximum(s - ps, 1) * L)

    # 2) 다른 거점의 같은 상품, 3) 같은 거점의 같은 분류
    ser = p.series
    r_other = versus_usual(ser["product"])
    site_key = ser.site.astype(str)
    r_site = versus_usual(site_key + "|" + ser.category.astype(str) if "category" in ser else site_key)
    if not one_site and not one_product:
        blind = int(((L >= q.min_zero_days) & (np.isnan(r_other) | np.isnan(r_site))).sum())
        if blind:
            notes.append(f"견줄 다른 거점이나 같은 분류 상품이 없어 판단하지 못한 긴 판매 0 구간이 {blind:,}건 있습니다.")
    normal = np.ones(len(rows), dtype=bool)
    if not one_site:
        normal &= r_other >= q.other_sites
    if not one_product:
        normal &= r_site >= q.same_site

    # 4) 끝난 뒤 되살아났나
    pe = np.minimum(e + q.post_days, T)
    post_av = _wsum(c_av, rows, e, pe)
    post = _div(_wsum(c_x, rows, e, pe), post_av, 0)
    at_end = e >= T
    delisted = ~at_end & ~avail[rows, np.minimum(e, T - 1)]
    cut = (e + q.post_days > T) if q.full_window else at_end
    resumed = ~cut & ~delisted & (post_av >= q.min_post_days) & (post >= q.resume * mean)
    outcome = np.select([at_end, resumed, cut], ["open", "resumed", "too_recent"], "not_resumed")

    # 재고 기록으로 가르기
    if p.stock is None:
        stock_in, stock_class = np.full(len(rows), np.nan), np.full(len(rows), "unknown")
        lead = {}
    else:
        known = avail & ~np.isnan(p.stock)
        share = np.where(known, p.stock, 0)
        stock_in = _div(_wsum(_csum(share), rows, s, e), _wsum(_csum(known), rows, s, e))
        stock_class = np.select([np.isnan(stock_in), stock_in >= 0.9, stock_in <= 0.1],
                                ["unknown", "in_stock", "stockout"], "mixed")
        lead = {"in_stock": _csum(known & (share >= 0.9)), "stockout": _csum(known & (share <= 0.1))}

    # 회복률: 판매 0이 k일째인 구간 중 다음 날 다시 팔린 비율.
    # 재고별 회복률은 첫 k일의 기록만으로 나눈다(나중에 어떻게 됐는지를 미리 쓰지 않는다)
    pr, ps_, pL = rows[normal], s[normal], L[normal]
    done = (~cut & ~delisted)[normal]
    rec, still = [], 1.0
    for d in range(1, min(60, int(pL.max(initial=0))) + 1):
        risk = pL >= d
        line = {"day": d}
        groups = {"all": risk}
        for name, c in lead.items():
            g = risk.copy()
            g[risk] = _wsum(c, pr[risk], ps_[risk], ps_[risk] + d) == d
            groups[name] = g
        for name, g in groups.items():
            a, b = int(g.sum()), int((g & (pL == d) & done).sum())
            line |= {f"{name}_runs": a, f"{name}_next_day": b / a if a else np.nan}
        rec.append(line | {"all_within": 1 - still})     # d일째까지 이미 돌아온 비율
        still *= 1 - (line["all_next_day"] if line["all_runs"] else 0)
    recovery = pd.DataFrame(rec)

    # 결과 표
    k = normal & (L >= q.min_zero_days) & (mean * L >= q.min_expected)
    r = pd.DataFrame({
        "product": ser["product"].to_numpy()[rows[k]], "site": ser.site.to_numpy()[rows[k]],
        "start": p.dates[s[k]], "end": p.dates[e[k] - 1], "zero_days": L[k],
        "stock_class": stock_class[k], "in_stock_share": stock_in[k], "outcome": outcome[k],
        "usual_daily_sales": mean[k], "usual_zero_share": zero[k], "lost_sales": (mean * L)[k],
        "other_sites_vs_usual": r_other[k], "same_site_vs_usual": r_site[k], "after_daily_sales": post[k],
    })
    c_rev = _csum(X * np.nan_to_num(p.price)) if p.price is not None else None
    if c_rev is not None:
        r["lost_revenue"] = r.lost_sales * _div(_wsum(c_rev, rows, ps, s), own, 0)[k]
    # 엄격 목록: 함께 멈춘 묶음(진열 변경·지역 공급 문제로 보임)을 뺀다. 되살아난 구간끼리만 센다
    back = r[r.outcome == "resumed"]
    strict = back.groupby(["product", "start"]).site.transform("size") < 2
    if q.strict_site_batch:
        strict &= back.groupby(["site", "start"])["product"].transform("size") < q.strict_site_batch
    if "region" in ser:
        reg = versus_usual(ser.region.astype(str) + "|" + ser["product"].astype(str))
        r["same_region_vs_usual"] = reg[k]
        strict &= r.same_region_vs_usual[back.index] >= q.strict_region
    r["strict"] = strict.reindex(r.index, fill_value=False)
    r = r.sort_values("lost_sales", ascending=False, ignore_index=True)

    res = Result(q, r, recovery, {})
    res.summary = _summary(p, res, X, Z, avail, c_rev, _chance(c_x, c_av, c_z, T, q), fix_day, notes)
    return res


def _chance(c_x, c_av, c_z, T, q):
    """꾸준히 팔리던 날마다 '그날부터 우연히 0이 min_zero_days 이상 이어질' 확률을 더한 기대 건수."""
    W, total, days = q.pre_days, 0.0, 0
    for i in range(0, len(c_x), 2000):
        av, x, z = (c[i:i + 2000, W:T] - c[i:i + 2000, :T - W] for c in (c_av, c_x, c_z))
        mean, zero = _div(x, av, 0), _div(z, av, 1)
        ok = (av >= q.min_pre_days) & (zero <= q.max_zero_share + EPS) & (mean > 0) & (mean >= q.min_mean)
        if not q.full_window:                    # 데이터 끝에 붙어 길이를 채울 수 없는 날은 뺀다
            ok[:, max(T - W - q.min_zero_days + 1, 0):] = False
        zero, mean = zero[ok], mean[ok]
        need = np.maximum(q.min_zero_days, np.ceil(q.min_expected / mean))
        # 직전 창에 0인 날이 없어도 확률을 0으로 두지 않는다: 개수면 포아송, 아니면 창에서 0.5일로 둔다
        p0 = np.maximum(zero, np.exp(-mean) if q.min_mean else 0.5 / W)
        total += float(((1 - p0) * p0 ** need).sum())
        days += int(ok.sum())
    return {"steady_days": days, "runs_by_chance": total}


def _summary(p, res, X, Z, avail, c_rev, chance, fix_day, notes):
    r = res.runs
    back = r[r.outcome == "resumed"]
    out = {
        "date_from": str(p.dates[0]), "date_to": str(p.dates[-1]), "days": len(p.dates),
        "series": len(p.series), "products": int(p.series["product"].nunique()), "sites": int(p.series.site.nunique()),
        "zero_days": int(Z.sum()), "zero_day_share": float(Z.sum() / max(avail.sum(), 1)),
        **chance,
        "suspicious_runs": len(res.suspicious), "open_now_runs": len(res.open_now),
    }
    value = "lost_revenue" if c_rev is not None else "lost_sales"
    total = float(c_rev[:, -1].sum()) if c_rev is not None else float(X.sum(dtype=float))
    for name, d in [("resumed", back), ("strict", back[back.strict])]:
        lost = d[value].sum()
        saved = (d[value] * (d.zero_days - fix_day).clip(lower=0) / d.zero_days).sum()
        out[name] = {
            "runs": len(d), "series": len(d[["product", "site"]].drop_duplicates()),
            "by_stock": d.stock_class.value_counts().to_dict(),
            "zero_days_by_stock": d.groupby("stock_class").zero_days.sum().to_dict(),
            value: float(lost), f"{value}_share": float(lost / total) if total else None,
            f"avoidable_share_if_fixed_on_day_{fix_day}": float(saved / lost) if lost else None,
        }
    h = res.recovery.set_index("day") if len(res.recovery) else pd.DataFrame()
    out["recovery"] = {str(d): {c: (None if pd.isna(v) else float(v)) for c, v in h.loc[d].items()}
                       for d in DAYS if d in h.index}
    out["notes"] = notes
    return out
