# Vision Player Gateway — приложение для Android TV

Мини-приложение, которое ставится на **Android TV / ТВ-приставку** и превращает
её в постоянный шлюз транскодирования для плагина **Vision Player** в Lampa.
Служба работает в фоне, поднимается сама после загрузки приставки и отдаёт
тот же HTTP-контракт `/lv/*`, что и Node.js-шлюз из `server/`.

```
Телевизор LG (webOS, Lampa + плагин Vision Player)
        │  http://<IP-приставки>:8090/lv/*
        ▼
ТВ-приставка (Vision Player Gateway APK)
        │  ffmpeg / ffprobe — локально
        ▼
HLS-поток обратно в Lampa
```

## Готовый APK

Скачайте файл из релиза:
[**vision-player-gateway.apk**](https://github.com/iHanatos/vision-player/releases/latest/download/vision-player-gateway.apk)
(~3.3 МБ, debug-подпись, Android 5.0+ / `minSdk 21`).

Сборка: Gradle 8.5, Android Gradle Plugin 8.2.2, Kotlin 1.9.22, `compileSdk 34`,
JDK 17. APK подписан debug-ключом и проверен `apksigner verify`; на реальной
приставке ещё не запускался.

## Что умеет

* **Постоянная работа.** Foreground-служба с уведомлением (порт, число сессий),
  кнопки «Обновить» и «Стоп» прямо в уведомлении.
* **Автозапуск** после перезагрузки приставки (можно выключить в настройках).
* **Тот же API, что у Node.js-шлюза:** `health`, `probe`, `session`, `status`,
  `playlist.m3u8`, `segment/*`, `subs/*`, `sessions`, `DELETE session`,
  с CORS и поддержкой `Range` — плагин не различает, где шлюз.
* **Поиск FFmpeg:** явный путь → `filesDir/ffmpeg/bin` → `nativeLibraryDir` →
  Termux → `PATH`.
* **Установка FFmpeg одной кнопкой:** приложение скачивает сборку под
  архитектуру устройства (`arm64-v8a`, `armeabi-v7a`, `x86_64`), распаковывает
  и проверяет запуск (`ffmpeg -version`).
* **Настройки:** порт, токен `X-LV-Token`, автозапуск, режим транскодирования
  (`auto` / `audio_only` / `always` / `disabled`), loudnorm и целевой LUFS,
  путь к ffmpeg, URL сборки FFmpeg.
* **Экран состояния:** адрес шлюза в LAN, FFmpeg/ffprobe и версия, активные
  сессии с кнопкой «Стоп», uptime.
* **Плагин сам находит локальный шлюз:** при пустом адресе в настройках он
  проверяет `http://127.0.0.1:8090` (актуально, когда Lampa стоит на той же
  приставке). Если Lampa на телевизоре — укажите в настройках плагина адрес
  приставки, например `http://192.168.1.50:8090` (он показан на главном экране
  приложения).

## Сборка

Требования: **JDK 17**, Android SDK (compileSdk 34). Android Studio — самый
простой путь: открыть папку `android/` и собрать проект.

Из командной строки:

```bash
cd android
./gradlew assembleDebug      # debug APK
./gradlew assembleRelease    # release APK (подпишите своим ключом)
```

APK появится в `android/app/build/outputs/apk/`.

Зависимости: только `androidx.core`, `androidx.appcompat` и `NanoHTTPD` —
никаких сторонних SDK.

## Установка на приставку

1. Скачайте готовый APK из [релиза](https://github.com/iHanatos/vision-player/releases/latest/download/vision-player-gateway.apk)
   или соберите свой (см. «Сборка»).
2. Установите его на приставку: через `adb install app-debug.apk`, флешку или
   файловый менеджер.
3. Запустите **Vision Player Gateway** и нажмите **Старт шлюза** (или просто
   перезагрузите приставку — при включённом автозапуске шлюз поднимется сам).
4. Нажмите **Скачать FFmpeg** — приложение скачает архив
   `ffmpeg-android-<abi>.tar.gz` по URL из настроек и проверит запуск.
   Готовых сборок FFmpeg в релизах репозитория пока нет: укажите в настройках URL
   своей сборки под архитектуру приставки (`arm64-v8a`, `armeabi-v7a`, `x86_64`)
   либо путь к уже установленному статическому FFmpeg (например, из Termux).
5. На главном экране скопируйте **Адрес шлюза** (например
   `http://192.168.1.50:8090`).
6. На телевизоре в Lampa: **Настройки → Vision Player → Адрес шлюза** — вставьте
   этот адрес (если Lampa стоит на самой приставке — можно оставить пустым или
   указать `http://127.0.0.1:8090`), сохраните и нажмите **Проверить шлюз**.

## Как это стыкуется с плагином

Плагин при старте воспроизведения:

1. Берёт пробу источника через шлюз (`POST /lv/probe`).
2. Решает, нужен ли транскодинг (профиль устройства, кодеки, HDR/DV).
3. Если нужен — создаёт сессию (`POST /lv/session`) и отдаёт Lampa
   HLS-плейлист шлюза (`/lv/session/:id/playlist.m3u8`).
4. Опрашивает `/lv/session/:id/status` и перезапускает сессию с `-ss` при
   перемотке за пределы окна HLS.

Пример для LG G5 OLED (2025, webOS 25): телевизор сам играет HEVC Main10 4K,
HDR10/HLG и Dolby Vision 5/7/8, но **не декодирует DTS и TrueHD**. Плагин
видит, что видео подходит, и просит у шлюза режим **«только звук»**: видео
копируется без изменений, перекодируется лишь аудиодорожка в AAC/EAC3.

## Ограничения

* **Dolby Vision → HDR10/SDR конвертация** доступна только Node.js-шлюзу с
  `dovi_tool`. Android-приложение отдаёт `dovi.available: false`; для G5 это
  не мешает, так как DV он играет нативно (`keep`).
* **Скорость** ограничена процессором приставки: 4K HEVC с перекодированием
  звука тянет большинство приставок, полное перекодирование видео в 4K —
  только мощные боксы.
* **FFmpeg не входит в APK** из-за размера. Приложение ищет бинарь в таком
  порядке: явный путь из настроек → `filesDir/ffmpeg/bin` → `nativeLibraryDir`
  (в том числе `libffmpeg.so`) → Termux → `PATH`. Кнопка «Скачать FFmpeg»
  скачивает архив по URL из настроек и пробует запустить бинарь — это работает
  на старых Android и устройствах с root; на Android 10+ запуск файлов из
  `filesDir` запрещён (W^X), поэтому статический FFmpeg нужно положить в APK:
  * `app/src/main/jniLibs/<abi>/libffmpeg.so` — PIE-исполняемый файл FFmpeg;
  * `app/src/main/jniLibs/<abi>/libffprobe.so` — то же для ffprobe;
  * пересобрать APK; приложение подхватит их из `nativeLibraryDir`.
  Если у вас уже есть статический FFmpeg (например, в Termux на root-приставке),
  просто укажите путь к нему в настройках.
* Шлюз слушает `0.0.0.0` — держите его в доверенной локальной сети и при
  желании задайте токен `X-LV-Token` (тогда тот же токен укажите в настройках
  плагина).
* APK собран в этом репозитории (Gradle 8.5, Android Gradle Plugin 8.2.2,
  `compileSdk 34`, JDK 17) и прошёл `apksigner verify`, но на реальной
  приставке ещё не запускался; при первом запуске Gradle может запросить
  докачать зависимости.

## Структура

```
android/
  app/src/main/java/com/hanatos/visionplayer/gateway/
    App.kt, MainActivity.kt, SettingsActivity.kt
    GatewayService.kt          foreground-служба + уведомление
    BootReceiver.kt            автозапуск после загрузки
    ActionReceiver.kt          кнопки уведомления
    GatewayRuntime.kt          состояние шлюза в процессе
    Net.kt                     IP приставки в LAN
    http/GatewayServer.kt      HTTP API /lv/* (NanoHTTPD)
    core/                      лог, JSON, настройки
    ffmpeg/                    поиск/установка ffmpeg, проба, план, процессы
    session/                   сессии и управление процессами ffmpeg
  app/src/main/res/            экраны, строки (ru/en), тема
```
