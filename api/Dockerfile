# Production image for the API. Same image locally (docker compose) and on the host (e.g. Render).
FROM python:3.12-slim-bookworm

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    UPLOAD_DIR=/data/uploads

WORKDIR /app
COPY requirements.txt .
RUN pip install -r requirements.txt

COPY . .
# Make the code readable (but not writable) by everyone, whatever permissions the files had on the
# machine that built the image. The app user below must be able to read it.
RUN chmod -R a+rX,go-w /app

# Run as an unprivileged user. It owns only the uploads folder, so it cannot change the app's own code.
RUN useradd --system --uid 10001 --no-create-home app \
    && mkdir -p /data/uploads \
    && chown -R app /data
USER app

EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
    CMD python -c "import os, urllib.request; urllib.request.urlopen('http://127.0.0.1:%s/api/config' % os.environ.get('PORT', '8000'), timeout=4)"

# PORT is set by hosts like Render; 8000 otherwise. Client IPs come from TRUSTED_PROXY_HOPS in the app,
# so uvicorn's own proxy-header handling is switched off.
CMD ["sh", "-c", "exec uvicorn main:app --host 0.0.0.0 --port ${PORT:-8000} --no-proxy-headers --no-server-header"]
