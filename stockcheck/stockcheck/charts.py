"""그림 공통 모양과, 도구가 내는 회복 곡선."""
import logging

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
from matplotlib import font_manager  # noqa: E402

BLUE, ORANGE, AQUA = "#257de0", "#f47230", "#00b894"
INK, SUB, GRID, AXIS = "#191919", "#666666", "#e7e7e7", "#c2c2c2"
KOREAN = ["Noto Sans KR", "Noto Sans CJK KR", "Apple SD Gothic Neo", "AppleGothic", "Malgun Gothic", "NanumGothic",
          "WenQuanYi Zen Hei"]
logging.getLogger("matplotlib.font_manager").setLevel(logging.ERROR)
_have = {f.name for f in font_manager.fontManager.ttflist}
plt.rcParams.update({
    "font.family": [f for f in KOREAN if f in _have][:1] + ["DejaVu Sans"], "axes.unicode_minus": False,
    "text.color": INK, "axes.labelcolor": SUB, "xtick.color": SUB, "ytick.color": SUB, "axes.edgecolor": AXIS,
    "font.size": 10,
})


def canvas(title, subtitle, source="", size=(8, 4)):
    fig, ax = plt.subplots(figsize=size, layout="constrained")
    w, h = size
    top, bottom = 1 - 0.95 / h, (0.38 / h if source else 0.05 / h)
    fig.get_layout_engine().set(rect=(0.01, bottom, 0.97, top - bottom))
    fig.text(0.02, 1 - 0.18 / h, title, fontsize=14, va="top")
    fig.text(0.02, 1 - 0.52 / h, subtitle, fontsize=10, color=SUB, va="top")
    if source:
        fig.text(0.02, 0.12 / h, source, fontsize=8, color=SUB)
    ax.spines[["top", "right", "left"]].set_visible(False)
    ax.tick_params(length=0)
    ax.set_axisbelow(True)
    return fig, ax


def save(fig, path):
    fig.savefig(path, dpi=200)
    plt.close(fig)


def recovery(rec, path, title, subtitle, source="", start=1, end=28, min_runs=5):
    """판매 0이 k일째일 때 다음 날 다시 팔린 비율. 남은 구간이 min_runs건보다 적은 날은 그리지 않는다."""
    fig, ax = canvas(title, subtitle, source)
    names = [("stockout", "품절로 찍힘", BLUE), ("in_stock", "재고 있음으로 찍힘", ORANGE)]
    if "stockout_runs" not in rec:
        names = [("all", "전체", BLUE)]
    last = start
    for key, label, color in names:
        d = rec[(rec.day >= start) & (rec.day <= end) & (rec[f"{key}_runs"] >= min_runs)]
        if d.empty:
            continue
        last = max(last, int(d.day.max()))
        ax.plot(d.day, d[f"{key}_next_day"] * 100, color=color, lw=2, label=label, marker="o", ms=3)
        for _, r in d[d.day.isin([3, 7, 14, 28])].iterrows():
            v = r[f"{key}_next_day"] * 100
            ax.plot(r.day, v, "o", color=color, ms=8, mec="white", mew=1.5)
            ax.annotate(f"{v:.0f}%", (r.day, v), (0, 9), textcoords="offset points", ha="center", color=INK)
    if len(names) > 1 and last > start:
        ax.legend(frameon=False, labelcolor=INK)
    ax.set_xlabel("판매 0이 이어진 날 수")
    ax.set_ylabel("다음 날 다시 팔린 비율(%)")
    ax.set_ylim(0, min(ax.get_ylim()[1] * 1.12, 109))
    ax.set_xlim(start - 0.5, last + 0.8)
    ax.set_xticks([d for d in ([1, 2] if last < 14 else [1]) + [3, 7, 14, 21, 28] if start <= d <= last])
    ax.yaxis.grid(True, color=GRID, lw=0.8)
    save(fig, path)
