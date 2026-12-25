#!/bin/bash
# Builds the Windows app into dist/ (from Linux or WSL with mingw-w64 installed)
set -e; cd "$(dirname "$0")"
x86_64-w64-mingw32-gcc -shared -O2 -s -Wall -static-libgcc -DNAPI_VERSION=8 -Inode_modules/node-api-headers/include native/desktop.c -o src/desktop.node -luser32
V=$(node -p "require('electron/package.json').version"); T=$(mktemp -d); cp -r src package.json "$T"
# The video converter for antenna channels (ffmpeg, GPL). Its sources: https://ffmpeg.org and the page in the notice
FF="$T.ff"; mkdir -p "$FF" ff-cache; G=https://github.com/eugeneware/ffmpeg-static/releases/download/b6.1.1
[ -f ff-cache/ffmpeg.gz ] || curl -fsSL --retry 3 -o ff-cache/ffmpeg.gz $G/ffmpeg-win32-x64.gz
echo "8883a3dffbd0a16cf4ef95206ea05283f78908dbfb118f73c83f4951dcc06d77  ff-cache/ffmpeg.gz" | sha256sum -c - || { rm -f ff-cache/ffmpeg.gz; exit 1; }
gunzip -c ff-cache/ffmpeg.gz > "$FF/ffmpeg.exe"; cp ffmpeg-LICENSE.txt "$FF/"
npx electron-packager "$T" Backdrop --platform=win32 --arch=x64 --electron-version=$V --icon="$PWD/icon.ico" --out=dist --extra-resource="$FF/ffmpeg.exe" --extra-resource="$FF/ffmpeg-LICENSE.txt" --no-prune --no-asar --overwrite
find dist/Backdrop-win32-x64/locales -type f ! -name 'en-US.pak' -delete
# Store sign-in cookies encrypted with the Windows account, and don't let the exe be reused as a script runner
npx electron-fuses write --app dist/Backdrop-win32-x64/Backdrop.exe EnableCookieEncryption=on RunAsNode=off EnableNodeCliInspectArguments=off
VER=$(node -p "require('./package.json').version")
makensis -V2 -DVERSION=$VER -DSIZEKB=$(du -sk dist/Backdrop-win32-x64 | cut -f1) installer.nsi
# The note that tells installed copies about this version
node -e "const fs=require('fs'),f='Backdrop-Setup.exe',b=fs.readFileSync(f);fs.writeFileSync('latest.json',JSON.stringify({version:'$VER',size:b.length,sha512:require('crypto').createHash('sha512').update(b).digest('hex'),notes:fs.existsSync('NOTES.txt')?fs.readFileSync('NOTES.txt','utf8').trim():''}))"
