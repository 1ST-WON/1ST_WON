import argparse
import csv
import hashlib
import shutil
from pathlib import Path
from uuid import UUID
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.cidfonts import UnicodeCIDFont
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle


def make_pdf(path, product, kind, font):
    ink = colors.HexColor("#172e45")
    muted = colors.HexColor("#42566b")
    body = ParagraphStyle(
        "body", fontName=font, fontSize=11, leading=19, textColor=muted,
        wordWrap="CJK", alignment=TA_LEFT,
    )
    title = ParagraphStyle("title", parent=body, fontSize=25, leading=34, textColor=ink)
    heading = ParagraphStyle("heading", parent=body, fontSize=13, leading=22, textColor=ink)

    def paragraph(value, style=body):
        return Paragraph(escape(value), style)

    quantity = int(product["quantity"])
    story = [
        paragraph(f'1ST_WON  /  가상 시연 자료  /  WO{product["code"]}'),
        Spacer(1, 12),
        paragraph(kind, title),
        paragraph(f'{product["company"]}  |  {product["title"]}', heading),
        Spacer(1, 16),
    ]
    table = Table([[paragraph("총사업비"), paragraph("목표 모집액"), paragraph("1좌 가격")],
                   [paragraph(f'{int(product["budget"]):,}원'), paragraph(f'{quantity * 10000:,}원'),
                    paragraph("10,000원")]], colWidths=[163, 163, 163])
    table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#edf4f9")),
        ("TOPPADDING", (0, 0), (-1, -1), 7),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
        ("LEFTPADDING", (0, 0), (-1, -1), 12),
    ]))
    story.extend([table, Spacer(1, 16)])
    sections = [
        ("사업 개요", product["summary"]),
        ("자금 사용 계획", product["purpose"]),
        ("수익 구조", product["revenue"]),
        ("모집 및 분배 조건", f'목표 {quantity:,}좌 · 1인 한도 {int(product["limit"]):,}좌 · 증거금률 100%. 사업 이익의 {product["share"]}%를 기준일 보유 좌수에 비례해 배분합니다.'),
        ("투자 위험", product["risk"] + " 원금과 수익은 보장되지 않습니다."),
    ]
    if kind == "사업계획서":
        sections = [("사업 요약", product["summary"]), ("자금 사용 계획", product["purpose"])]
    for label, value in sections:
        story.extend([paragraph(label, heading), paragraph(value), Spacer(1, 10)])
    story.append(paragraph("이 자료는 기능 검증을 위한 예시이며 실제 청약 권유, 제출 문서 또는 투자 판단 자료로 사용할 수 없습니다."))
    SimpleDocTemplate(
        str(path), title=f'{product["title"]} - {kind}', pageCompression=True,
        leftMargin=53, rightMargin=53, topMargin=48, bottomMargin=46, invariant=True,
    ).build(story)


def write_cases(output, products, profiles, companies):
    with (output / "cases.tsv").open("w", encoding="utf-8", newline="") as stream:
        writer = csv.writer(stream, delimiter="\t")
        writer.writerow(["bundle", "stage", "company", "product", "first_path", "next_path"])
        for bundle, namespace in (("rehearsal", "21"), ("judging", "22")):
            for stage in range(1, 5):
                for product in products:
                    code = product["code"]
                    suffix = f"-0000-4000-8000-00000000{stage}{code}"
                    if stage == 1:
                        review = UUID(hashlib.md5(
                            f"showcase:v1:{bundle}:{stage}:{code}:review".encode(),
                            usedforsecurity=False,
                        ).hexdigest())
                        path, follow = f"/broker/applications?id={review}", ""
                    elif stage == 2:
                        offering = f"ad{namespace}0001{suffix}"
                        path, follow = f"/broker/offerings?id={offering}", f"/mts/subscriptions/{offering}"
                    elif stage == 3:
                        path, follow = f"/mts/products/ad{namespace}0002{suffix}", ""
                    else:
                        path = f"/broker/distribution-payouts?id=ad{namespace}0007{suffix}"
                        follow = f"/mts/payouts?securityId=ad{namespace}0002{suffix}"
                    title = profiles[(stage, code)]["title"] if stage == 1 else product["title"]
                    writer.writerow([bundle, stage, companies[(stage, code)][bundle], title, path, follow])


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("output", type=Path)
    parser.add_argument("--font", type=Path, help="한글 글리프를 지원하는 TrueType 폰트")
    args = parser.parse_args()
    if args.font:
        font = "Showcase"
        pdfmetrics.registerFont(TTFont(font, str(args.font)))
    else:
        font = "HYSMyeongJo-Medium"
        pdfmetrics.registerFont(UnicodeCIDFont(font))
    repo = Path(__file__).resolve().parents[3]
    catalog = repo / "frontend/mts/src/features/offering/mocks/showcase.tsv"
    photos = repo / "frontend/mts/public/images"
    args.output.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(catalog, args.output / "showcase.tsv")
    with catalog.open(encoding="utf-8") as stream:
        products = list(csv.DictReader(stream, delimiter="\t"))
    profile_path = Path(__file__).with_name("project_profiles.tsv")
    shutil.copyfile(profile_path, args.output / profile_path.name)
    with profile_path.open(encoding="utf-8") as stream:
        profiles = {(int(row["stage"]), row["code"]): row for row in csv.DictReader(stream, delimiter="\t")}

    company_path = catalog.with_name("showcase-companies.tsv")
    shutil.copyfile(company_path, args.output / company_path.name)
    with company_path.open(encoding="utf-8") as stream:
        companies = {(int(row["stage"]), row["code"]): row for row in csv.DictReader(stream, delimiter="\t")}

    write_cases(args.output, products, profiles, companies)

    with (args.output / "evidence.tsv").open("w", encoding="utf-8", newline="") as stream:
        writer = csv.writer(stream, delimiter="\t")
        writer.writerow(["bundle", "code", "checksum"])
        for bundle in ("rehearsal", "judging"):
            for product in products:
                code = product["code"]
                directory = args.output / "demo/showcase" / bundle / f"WO{code}"
                directory.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(photos / product["image"], directory / "cover.jpg")
                for stage in range(1, 5):
                    company = companies[(stage, code)][bundle]
                    target = directory / f"stage-{stage}"
                    target.mkdir(exist_ok=True)
                    data = dict(product, company=company)
                    if stage == 1:
                        evidence = target / "business-plan-v4.pdf"
                        make_pdf(evidence, {**data, **profiles[(stage, code)]}, "사업계획서", font)
                        writer.writerow([bundle, code, hashlib.sha256(evidence.read_bytes()).hexdigest()])
                    else:
                        make_pdf(target / "filing-v3.pdf", data, "증권신고서", font)
                        make_pdf(target / "disclosure-v3.pdf", data, "투자설명서", font)


if __name__ == "__main__":
    main()
