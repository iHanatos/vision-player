# Lampa Vision — шлюз транскодирования.
# Собирается из каталога server/:
#   docker build -t lampa-vision-gateway .

FROM debian:bookworm

# Версия dovi_tool и архитектура (x86_64 | aarch64).
ARG DOVI_VERSION=2.3.4
ARG DOVI_ARCH=x86_64
# Установка dovi_tool необязательна: 1 — ставить, 0 — пропустить.
ARG LV_INSTALL_DOVI=1

# ffmpeg из bookworm — версии 5.x/6.x с zscale/tonemap/libplacebo/libass.
RUN apt-get update && apt-get install -y --no-install-recommends \
        ffmpeg \
        libass1 \
        fonts-dejavu-core \
        fonts-noto-core \
        ca-certificates \
        curl \
        tar \
    && rm -rf /var/lib/apt/lists/*

# dovi_tool — опционально. Ошибка загрузки не должна ломать сборку.
RUN set -eu; \
    if [ "${LV_INSTALL_DOVI}" = "1" ]; then \
        ok=0; \
        for name in \
            "dovi_tool-${DOVI_VERSION}-${DOVI_ARCH}-unknown-linux-musl.tar.gz" \
            "dovi_tool-linux-${DOVI_ARCH}.tar.gz" ; \
        do \
            url="https://github.com/quietvoid/dovi_tool/releases/download/${DOVI_VERSION}/${name}"; \
            echo "пробую ${url}"; \
            if curl -fsSL --retry 2 "$url" -o /tmp/dovi_tool.tar.gz; then \
                if tar -xzf /tmp/dovi_tool.tar.gz -C /usr/local/bin dovi_tool 2>/dev/null; then ok=1; break; fi; \
                if tar -xzf /tmp/dovi_tool.tar.gz -C /tmp 2>/dev/null; then \
                    bin="$(find /tmp -type f -name dovi_tool | head -n 1)"; \
                    if [ -n "$bin" ]; then cp "$bin" /usr/local/bin/dovi_tool; ok=1; break; fi; \
                fi; \
            fi; \
        done; \
        rm -f /tmp/dovi_tool.tar.gz; \
        if [ "$ok" = "1" ]; then \
            chmod +x /usr/local/bin/dovi_tool; \
            /usr/local/bin/dovi_tool --version || true; \
        else \
            echo "ВНИМАНИЕ: dovi_tool установить не удалось — конвертация Dolby Vision будет недоступна"; \
        fi; \
    else \
        echo "LV_INSTALL_DOVI=0 — dovi_tool не устанавливается"; \
    fi

WORKDIR /app

COPY package.json server.js ./
COPY lib ./lib

ENV PORT=8090 \
    HOST=0.0.0.0 \
    LV_INSTALL_DOVI=1

EXPOSE 8090

CMD ["node", "server.js"]
