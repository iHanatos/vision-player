@echo off
rem Обёртка Gradle для Vision Player Gateway (Windows).
rem
rem Если gradle\wrapper\gradle-wrapper.jar отсутствует, используется
rem установленный в системе Gradle 8.2+.

setlocal
set DIR=%~dp0
set JAR=%DIR%gradle\wrapper\gradle-wrapper.jar

if exist "%JAR%" (
    java -classpath "%JAR%" org.gradle.wrapper.GradleWrapperMain %*
    exit /b %ERRORLEVEL%
)

where gradle >nul 2>nul
if %ERRORLEVEL%==0 (
    echo gradle-wrapper.jar не найден — используется системный Gradle. 1>&2
    gradle %*
    exit /b %ERRORLEVEL%
)

echo Ошибка: нет ни gradle\wrapper\gradle-wrapper.jar, ни системного Gradle. 1>&2
echo Установите Gradle 8.2+ ^(JDK 17^) или выполните в этой папке: 1>&2
echo     gradle wrapper --gradle-version 8.5 1>&2
exit /b 1
