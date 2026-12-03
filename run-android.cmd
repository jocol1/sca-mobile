@echo off
set ANDROID_HOME=C:\Users\lytan\AppData\Local\Android\Sdk
set GRADLE_USER_HOME=E:\g
if not exist E:\g mkdir E:\g
cd /d E:\s
start "" "%ANDROID_HOME%\emulator\emulator.exe" -avd ScaPhone
timeout /t 20 /nobreak >nul
npx.cmd expo run:android
pause
