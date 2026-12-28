import argparse
import csv
import hashlib
import shutil
from pathlib import Path
from uuid import UUID


def stable_id(key):
    return str(UUID(hashlib.md5(key.encode(), usedforsecurity=False).hexdigest()))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("package", type=Path)
    parser.add_argument("--broker-backend", action="store_true")
    args = parser.parse_args()
    frontend = Path(__file__).resolve().parents[3] / "frontend"

    with (args.package / "evidence.tsv").open(encoding="utf-8", newline="") as stream:
        evidence = list(csv.DictReader(stream, delimiter="\t"))
    if len(evidence) != 16 or len({(row["bundle"], row["code"]) for row in evidence}) != 16:
        raise ValueError("Expected 16 showcase document references")

    files = []
    namespaces = {"rehearsal": "21", "judging": "22"}
    for row in evidence:
        bundle, code = row["bundle"], row["code"]
        if bundle not in namespaces or code not in {"101", "202", "303", "404", "505", "606", "707", "808"}:
            raise ValueError("Unexpected showcase case")
        source = args.package / "demo/showcase" / bundle / f"WO{code}"
        plan = source / "stage-1/business-plan-v4.pdf"
        if hashlib.sha256(plan.read_bytes()).hexdigest() != row["checksum"]:
            raise ValueError(f"Business plan checksum mismatch: {plan}")
        key = f"showcase:v1:{bundle}:1:{code}"
        name = f"{stable_id(key + ':review')}/{stable_id(key + ':document')}.pdf"
        files.append((plan, frontend / "broker/public/showcase-pdf" / name))
        offering = f"ad{namespaces[bundle]}0001-0000-4000-8000-000000002{code}"
        files.append((
            source / "stage-2/disclosure-v3.pdf",
            frontend / "mts/public/showcase-pdf" / f"{offering}/1.pdf",
        ))
        if args.broker_backend:
            files.append((
                source / "stage-2/disclosure-v3.pdf",
                frontend.parent / "backend/broker/build/showcase-disclosures" / offering / "1.pdf",
            ))

    for source, _ in files:
        with source.open("rb") as stream:
            if stream.read(5) != b"%PDF-":
                raise ValueError(f"Missing PDF signature: {source}")
    for source, target in files:
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, target)
    print(f"Copied {len(files)} showcase PDFs for the build")


if __name__ == "__main__":
    main()
