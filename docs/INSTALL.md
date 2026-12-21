# Установка и решение проблем

## Шаг 1. Подготовка шлюза

### 1.1. FFmpeg

Нужен FFmpeg **6.0 или новее**. Проверка:

```bash
ffmpeg -version
ffmpeg -filters | grep -E "zscale|tonemap|libplacebo"
ffmpeg -encoders | grep -E "libx264|libx265|aac|ac3|eac3"
```

Если `zscale` или `tonemap` нет — тонмаппинг HDR→SDR работать не будет.

* **Ubuntu/Debian**: `sudo apt install ffmpeg` (в Ubuntu 22.04+ уже достаточно свежий)
* **macOS**: `brew install ffmpeg`
* **Windows**: скачать с [gyan.dev](https://www.gyan.dev/ffmpeg/builds/) и положить в `PATH`
* **Docker**: уже в образе

### 1.2. dovi_tool (для Dolby Vision)

Нужен только если хотите конвертировать DV в HDR10/SDR.

```bash
# Linux x86_64
curl -L -o dovi_tool.tar.gz https://github.com/quietvoid/dovi_tool/releases/download/2.1.2/dovi_tool-linux-x86_64.tar.gz
tar -xzf dovi_tool.tar.gz
sudo mv dovi_tool /usr/local/bin/
dovi_tool --version
```

Без `dovi_tool` шлюз всё равно работает, но в `warnings` появится сообщение, что
конвертация DV недоступна, а HDR-контент будет обработан generic-тонмаппингом по
базовому слою.

### 1.3. libplacebo (рекомендуется)

Нужен для корректной работы с Dolby Vision профиля 5 и точных цветов.
Проверка: `ffmpeg -filters | grep libplacebo`. Если нет — пересобрать FFmpeg с
`--enable-libplacebo` или взять готовую сборку.

### 1.4. Запуск

```bash
cd server
node server.js
```

Проверка:

```bash
curl http://127.0.0.1:8090/lv/health
```

Ожидаемый ответ:

```json
{
  "ok": true,
  "name": "Vision Player Transcoder",
  "version": "1.0.0",
  "ffmpeg": { "version": "6.1.1", "has_libplacebo": true, "has_libass": true },
  "dovi": { "available": true, "version": "2.1.2" }
}
```

Если `ffmpeg.available: false` — шлюз не найёл FFmpeg. Укажите путь через `FFMPEG_PATH`
или добавьте FFmpeg в `PATH`.

---

## Шаг 2. Сборка плагина

```bash
npm install
npm run build
```

Результат: `dist/vision-player.js` — один файл.

Проверка, что файл пригоден для Lampa:

```bash
grep -c "Lampa\." dist/vision-player.js     # должно быть > 0
```

---

## Шаг 3. Раздача файла

Нужен HTTPS (или HTTP, если Lampa открыт в браузере с ТВ по локальной сети без TLS —
но HTTPS надёжнее).

**Готовый вариант (уже настроен):**

* `https://ihanatos.github.io/vision-player/vision-player.js` — GitHub Pages, файл
  пересобирается и публикуется при каждом коммите в `main`.
* `https://raw.githubusercontent.com/iHanatos/vision-player/main/dist/vision-player.js` —
  запасная ссылка напрямую из репозитория.

Свои варианты:

* **nginx** на своём сервере:

```nginx
server {
    listen 443 ssl;
    server_name plugins.example.com;

    root /var/www/vision-player;

    location /vision-player.js {
        add_header Cache-Control "public, max-age=300";
    }
}
```

* **python** для теста: `python -m http.server 8000 --directory dist`

### Чёрный список Lampa

Lampa жёстко блокирует эти домены (подстрока в URL):
`lipp.xyz`, `llpp.xyz`, `scabrum.github.io`, `bylampa.github.io`, `tinyurl.com`, `t.me`,
`4pda.`, `teletype.in`, `yotube.com`. Плюс серверный список CUB. Используйте свой домен
или GitHub Pages.

---

## Шаг 4. Установка в Lampa

1. **Настройки → Расширения → Добавить плагин**.
2. Вставьте полный URL файла (до 300 символов).
3. При первом добавлении Lampa покажет соглашение — примите его.
4. После установки Lampa покажет «Плагин успешно подключён».
5. Перезапустите Lampa (плагины грузятся при старте).

---

## Шаг 5. Настройка

**Настройки → Vision Player**:

| Параметр | Что поставить |
|---|---|
| Адрес шлюза | `http://192.168.1.10:8090` (IP компьютера/NAS) |
| Токен шлюза | Если на шлюзе задан `LV_TOKEN` — тот же токен |
| Режим | `Авто` |
| Профиль устройства | `LG G5 OLED (webOS 3.0)` для вашего ТВ |
| Дизайн плеера | На вкус |

Затем нажмите **Проверить шлюз**.

---

## Проверка в работе

1. Откройте любой фильм с DTS-дорожкой (или 4K HEVC 10-bit).
2. В меню Lampa включите **Vision Player** и посмотрите HUD: режим должен быть `transcode`.
3. Если в HUD `native`, а кодек телевизор не тянет — проверьте, что профиль устройства
   выбран верно.

---

## Решение проблем

### Шлюз недоступен

* Адрес шлюза должен быть доступен **с телевизора**, не только с компьютера:
  `curl http://<ip>:8090/lv/health` с другого устройства в той же сети.
* Проверьте, не блокирует ли брандмауэр Windows порт 8090:
  `New-NetFirewallRule -DisplayName "Vision Player" -Direction Inbound -LocalPort 8090 -Protocol TCP -Action Allow`
* Телевизор и шлюз должны быть в одной подсети (без изоляции гостевой Wi-Fi сети).

### Видео не запускается, в консоли ошибка HLS

* Проверьте, что `dist/vision-player.js` отдаётся как `application/javascript`.
* Убедитесь, что в файле нет незакрытых `</script>`.

### Транскодирование идёт с отставанием

* Снизьте разрешение вывода: профиль устройства → «Универсальный» или свой профиль
  с `720p`.
* Используйте HEVC вместо H.264 (меньше битрейт при том же качестве) — профиль
  `LG webOS 2018` и новее.
* Проверьте загрузку CPU шлюза: `top` / `htop`.

### Dolby Vision показывается неправильно (зелёный/фиолетовый)

Это признак того, что профиль DV 5 отдан телевизору без конвертации. Варианты:

* В настройках включите «Не трогать HDR, если телевизор умеет» → **выключите**
  (эта опция включает passthrough, который G5 не поддерживает).
* Установите режим HDR = `SDR` — шлюз приведёт DV к HDR10 и затем с тонмаппингом к SDR.
* Убедитесь, что в шлюзе доступен `dovi_tool` и/или `libplacebo`.

### Субтитры не показываются

* В настройках Vision Player: «Движок субтитров» → `Vision Player`.
* «Субтитры включены» — включены.
* Проверьте, что файл субтитров доступен телевизору по HTTP и отдаёт текст, а не HTML.

### Плеер тормозит

* Отключите нормализацию звука в плеере (WebAudio на слабых ТВ заметно нагружает CPU).
* Выберите скин `Minimal` — он меньше перерисовывает.
* Отключите HUD (настройка «Показывать панель диагностики»).

---

## Обновление плагина

Пересоберите и замените файл по тому же URL. Lampa кэширует плагины, поэтому после
обновления откройте **Настройки → Расширения**, найдите плагин и нажмите «Проверить»,
или просто перезапустите Lampa.

Для сброса кеша плагинов: `localStorage.removeItem('plugins')` — сделайте это из
консоли браузера на ТВ, либо в Lampa удалите плагин и добавьте заново.
