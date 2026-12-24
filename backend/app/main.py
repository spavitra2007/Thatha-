from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import router as api_router
from app.core.config import FRONTEND_ORIGIN
from app.services.voice import shutdown_voice_worker


@asynccontextmanager
async def lifespan(_app: FastAPI):
    yield
    shutdown_voice_worker()


app = FastAPI(title="THATA API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[FRONTEND_ORIGIN],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def root():
    return {
        "status": "ok",
        "service": "THATA API",
    }


app.include_router(api_router, prefix="/api")