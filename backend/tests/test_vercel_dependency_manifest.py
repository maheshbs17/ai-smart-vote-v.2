import json
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[1]


def _direct_packages(filename: str) -> set[str]:
    packages = set()
    for raw_line in (BACKEND_ROOT / filename).read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith(("#", "-")):
            continue
        package = line.split(";")[0].split("<")[0].split(">")[0].split("=")[0]
        packages.add(package.split("[")[0].strip().lower())
    return packages


def test_vercel_runtime_manifest_omits_local_and_native_dependencies():
    runtime = _direct_packages("requirements.txt")

    assert {"fastapi", "sqlalchemy", "alembic", "httpx"} <= runtime
    assert not {
        "uvicorn",
        "redis",
        "celery",
        "numpy",
        "opencv-python-headless",
        "onnxruntime",
        "scikit-learn",
        "pytest",
        "ruff",
    } & runtime


def test_local_and_development_manifests_install_required_extras():
    local_manifest = (BACKEND_ROOT / "requirements-local.txt").read_text(encoding="utf-8")
    dev_manifest = (BACKEND_ROOT / "requirements-dev.txt").read_text(encoding="utf-8")

    assert "-r requirements.txt" in local_manifest
    assert "-r requirements-biometric.txt" in local_manifest
    assert "uvicorn[standard]" in local_manifest
    assert "redis" in local_manifest
    assert "celery" in local_manifest
    assert "-r requirements-local.txt" in dev_manifest
    assert "pytest" in dev_manifest
    assert "ruff" in dev_manifest


def test_vercel_backend_excludes_test_and_bytecode_artifacts():
    config = json.loads((BACKEND_ROOT.parent / "vercel.json").read_text(encoding="utf-8"))
    function = config["services"]["backend"]["functions"]["app/main.py"]
    exclusions = function["excludeFiles"]

    assert "tests/**" in exclusions
    assert "**/__pycache__/**" in exclusions
    assert "**/*.pyc" in exclusions
    assert "**/*.pyo" in exclusions
