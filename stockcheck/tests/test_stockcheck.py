import os
import subprocess
import sys

import numpy as np
import pandas as pd
import pytest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from stockcheck import InputError, analyze, load_csv  # noqa: E402

SAMPLE = os.path.join(ROOT, "examples", "sample.csv")


@pytest.fixture(scope="module")
def result():
    return analyze(load_csv(SAMPLE))


def found(df):
    return {(r["product"], r.site, r.zero_days) for _, r in df.iterrows()}


def write(tmp_path, text, encoding="utf-8"):
    p = tmp_path / "x.csv"
    p.write_text(text, encoding=encoding)
    return str(p)


def test_심어_둔_의심_구간만_잡는다(result):
    assert found(result.suspicious) == {("P01", "S1", 12), ("P05", "S3", 8)}
    assert result.suspicious.set_index("product").start["P01"] == "2025-02-10"


def test_품절로_찍힌_구간은_따로_나온다(result):
    r = result.runs
    assert found(r[(r.stock_class == "stockout") & (r.zero_days >= 7)]) == {("P02", "S2", 10), ("P08", "S4", 30)}


def test_전_거점이_멈춘_상품과_단종_상품은_빠진다(result):
    assert not result.runs["product"].isin(["P03", "P07"]).any()


def test_지금도_멈춰_있는_구간(result):
    assert found(result.open_now) == {("P10", "S4", 9)}


def test_회복률을_원본에서_따로_센_값과_같다(result):
    """재고 기록이 품절인 채 판매 0이 7일째인 구간: 심어 둔 P02(10일), P08(30일)뿐이고 둘 다 다음 날은 안 팔렸다."""
    d = result.recovery.set_index("day")
    assert (d.stockout_runs[7], d.stockout_next_day[7]) == (2, 0)
    assert (d.stockout_runs[10], d.stockout_next_day[10]) == (2, 0.5)
    assert (d.stockout_runs[28], d.stockout_next_day[30]) == (1, 1)
    assert d.all_within.is_monotonic_increasing


def test_재고를_모르면_판매만으로_의심한다(tmp_path):
    d = pd.read_csv(SAMPLE)
    d["stock"] = ""
    d.to_csv(tmp_path / "x.csv", index=False)
    s = analyze(load_csv(str(tmp_path / "x.csv"))).suspicious
    assert set(s.stock_class) == {"unknown"}
    assert {("P01", "S1", 12), ("P02", "S2", 10)} <= found(s)


def test_팔린_날만_있는_데이터(tmp_path):
    d = pd.read_csv(SAMPLE)
    d[d.sales > 0].to_csv(tmp_path / "x.csv", index=False)
    path = str(tmp_path / "x.csv")
    assert "--fill-missing" in load_csv(path).warnings[0]
    assert ("P01", "S1", 12) in found(analyze(load_csv(path, fill_missing=True)).suspicious)


def test_엑셀에서_저장한_한글_CSV(tmp_path):
    p = load_csv(write(tmp_path, "날짜,상품,거점,판매량,재고상태\n2025-01-01,사과,1호,3,있음\n2025-01-02,사과,1호,0,품절\n", "cp949"))
    assert p.series["product"][0] == "사과"
    assert np.array_equal(p.stock, [[1, 0]])


@pytest.mark.parametrize("text, message", [
    ("date,product,site,sales\n2025-01-01,a,b,1\n", "stock"),
    ("date,product,site,sales,stock\n2025-01-01,a,b,1,37\n", "수량"),
    ("date,product,site,sales,stock\n2025-01-01,a,b,1,1\n2025-01-01,a,b,2,1\n", "겹치는"),
    ("date,product,site,sales,stock\n2025-01-01,a,b,many,1\n", "읽지 못했습니다"),
    ("date,product,site,sales,stock\n어제,a,b,1,1\n", "날짜"),
])
def test_형식이_틀리면_이유를_알려_준다(tmp_path, text, message):
    with pytest.raises(InputError, match=message):
        load_csv(write(tmp_path, text))


def test_명령줄(tmp_path):
    r = subprocess.run([sys.executable, "-m", "stockcheck", SAMPLE, "--out", str(tmp_path)], cwd=ROOT,
                       capture_output=True, text=True, env={**os.environ, "PYTHONIOENCODING": "utf-8"}, encoding="utf-8")
    assert r.returncode == 0, r.stderr
    assert "의심 구간: 2건" in r.stdout
    assert {"suspicious.csv", "open_now.csv", "recovery.csv", "recovery.png"} <= set(os.listdir(tmp_path))
