"""Serve the built Mini Netflix UI.

`uv run mini-netflix` serves dist/ on port 8000. If dist/ is missing and npm
is on PATH, it installs the JavaScript dependencies and builds first.
`uv run mini-netflix --dev` starts the Vite dev server instead.
"""

from __future__ import annotations

import argparse
import shutil
import subprocess
import sys
from pathlib import Path

import uvicorn
from fastapi import FastAPI
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_DIST = ROOT / "dist"


def create_app(dist: Path) -> FastAPI:
    dist = dist.resolve()
    app = FastAPI(title="Mini Netflix", docs_url=None, redoc_url=None)

    @app.get("/health")
    def health() -> dict[str, bool]:
        return {"ok": True}

    assets = dist / "assets"
    if assets.is_dir():
        app.mount("/assets", StaticFiles(directory=assets), name="assets")

    @app.get("/", include_in_schema=False)
    def index() -> FileResponse:
        return FileResponse(dist / "index.html")

    @app.get("/{full_path:path}", include_in_schema=False, response_model=None)
    def spa(full_path: str) -> FileResponse | JSONResponse:
        candidate = (dist / full_path).resolve()
        if candidate.is_file() and candidate.is_relative_to(dist):
            return FileResponse(candidate)
        if Path(full_path).suffix:
            return JSONResponse({"detail": "Not found"}, status_code=404)
        return FileResponse(dist / "index.html")

    return app


def ensure_dist(dist: Path) -> Path:
    index = dist / "index.html"
    if index.is_file():
        return dist
    npm = shutil.which("npm")
    if not npm:
        raise SystemExit(
            "dist/index.html is missing and npm is not installed.\n"
            "Build the UI with Node (`npm install && npm run build`) or run `docker compose up --build`."
        )
    print("dist/ is missing. Installing JavaScript dependencies and building the UI...", flush=True)
    subprocess.check_call([npm, "install"], cwd=ROOT)
    subprocess.check_call([npm, "run", "build"], cwd=ROOT)
    if not index.is_file():
        raise SystemExit("npm run build finished without writing dist/index.html.")
    return dist


def main() -> None:
    parser = argparse.ArgumentParser(description="Run the Mini Netflix lab.")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--dist", type=Path, default=DEFAULT_DIST)
    parser.add_argument("--dev", action="store_true", help="Start the Vite dev server instead of the built UI.")
    args = parser.parse_args()

    if args.dev:
        npm = shutil.which("npm")
        if not npm:
            raise SystemExit("npm is required for --dev.")
        if not (ROOT / "node_modules").exists():
            subprocess.check_call([npm, "install"], cwd=ROOT)
        command = [npm, "run", "dev", "--", "--host", args.host, "--port", str(args.port)]
        raise SystemExit(subprocess.call(command, cwd=ROOT))

    dist = ensure_dist(args.dist)
    print(f"Mini Netflix at http://{args.host}:{args.port}", flush=True)
    uvicorn.run(create_app(dist), host=args.host, port=args.port, log_level="info")


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        sys.exit(130)
