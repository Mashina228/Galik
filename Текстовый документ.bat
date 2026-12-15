@echo off
chcp 65001 > nul
echo COP/ > .gitignore
echo upload.bat >> .gitignore
rmdir /s /q .git
git init
git add .
git commit -m "Чистая загрузка справочника"
git branch -M main
git remote add origin https://github.com/Mashina228/Galik.git
git push -u origin main -f
pause
