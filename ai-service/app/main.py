"""AI Service - Capstone A26-CS024 (Sun Orange Caravan).

Jalankan:  uvicorn app.main:app --reload
Dokumentasi otomatis: http://127.0.0.1:8000/docs
"""
from dotenv import load_dotenv
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from app import model, summary
from app.schemas import (
    DetectRequest,
    DetectResponse,
    ErrorResponse,
    SummaryRequest,
    SummaryResponse,
)

load_dotenv()

app = FastAPI(title="Sun Orange Caravan - AI Service", version="0.3.0")


# 400: format data salah / kolom kurang (default FastAPI 422, disesuaikan kontrak)
@app.exception_handler(RequestValidationError)
async def validation_error_handler(request: Request, exc: RequestValidationError):
    return JSONResponse(
        status_code=400,
        content={"error": "Format data salah atau kolom kurang", "detail": exc.errors()},
    )


@app.get("/health")
def health():
    return {"status": "ok", "model": model.model_status()}


@app.post(
    "/detect-anomaly",
    response_model=DetectResponse,
    responses={400: {"model": ErrorResponse}, 500: {"model": ErrorResponse}},
)
def detect_anomaly(req: DetectRequest):
    try:
        results = model.detect(req.transactions)
    except ValueError as e:
        # mis. format tanggal bukan YYYY-MM-DD HH:MM:SS
        return JSONResponse(
            status_code=400,
            content={"error": "Format data salah", "detail": str(e)},
        )
    except Exception:
        return JSONResponse(status_code=500, content={"error": "Model gagal memproses data"})
    return DetectResponse(
        results=results,
        total_anomali=sum(r.is_anomaly for r in results),
    )


@app.post(
    "/summary",
    response_model=SummaryResponse,
    responses={400: {"model": ErrorResponse}, 503: {"model": ErrorResponse}},
)
def create_summary(req: SummaryRequest):
    try:
        text = summary.generate_summary(req)
    except summary.GeminiUnavailable:
        return JSONResponse(
            status_code=503,
            content={"error": "Ringkasan sedang tidak tersedia"},
        )
    return SummaryResponse(ringkasan=text)
