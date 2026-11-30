# One image: the built app and the scoring server that serves it.
FROM node:22-slim AS web
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json frontend/
RUN npm ci --prefix frontend
COPY content content
COPY frontend frontend
RUN npm run build --prefix frontend

FROM python:3.13-slim
WORKDIR /app
COPY backend/requirements.txt backend/
RUN pip install --no-cache-dir -r backend/requirements.txt
COPY backend/*.py backend/
COPY content content
COPY --from=web /app/frontend/dist frontend/dist
RUN useradd --system abhyas
USER abhyas
WORKDIR /app/backend
# The host provides PORT, and SARVAM_KEY as a secret; neither belongs in the image.
CMD ["sh", "-c", "exec uvicorn main:app --host 0.0.0.0 --port ${PORT:-8000} --proxy-headers --forwarded-allow-ips='*'"]
