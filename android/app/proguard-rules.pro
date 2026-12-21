# Правила ProGuard/R8.
# Приложение не использует рефлексию и сериализацию, поэтому минимизация
# выключена (isMinifyEnabled = false). Файл оставлен на случай включения
# минификации в release-сборке.

-keep class org.nanohttpd.** { *; }
-dontwarn org.nanohttpd.**
