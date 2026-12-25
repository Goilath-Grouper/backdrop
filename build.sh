#!/bin/bash
# Builds the Windows app into dist/ (from Linux or WSL with mingw-w64 installed)
set -e; cd "$(dirname "$0")"
x86_64-w64-mingw32-gcc -shared -O2 -s -Wall -static-libgcc -DNAPI_VERSION=8 -Inode_modules/node-api-headers/include native/desktop.c -o src/desktop.node -luser32
V=$(node -p "require('electron/package.json').version"); T=$(mktemp -d); cp -r src package.json "$T"
npx electron-packager "$T" Backdrop --platform=win32 --arch=x64 --electron-version=$V --icon="$PWD/icon.ico" --out=dist --no-prune --no-asar --overwrite
find dist/Backdrop-win32-x64/locales -type f ! -name 'en-US.pak' -delete
# Store sign-in cookies encrypted with the Windows account, and don't let the exe be reused as a script runner
npx electron-fuses write --app dist/Backdrop-win32-x64/Backdrop.exe EnableCookieEncryption=on RunAsNode=off EnableNodeCliInspectArguments=off
VER=$(node -p "require('./package.json').version")
makensis -V2 -DVERSION=$VER -DSIZEKB=$(du -sk dist/Backdrop-win32-x64 | cut -f1) installer.nsi
# The note that tells installed copies about this version
node -e "const fs=require('fs'),f='Backdrop-Setup.exe',b=fs.readFileSync(f);fs.writeFileSync('latest.json',JSON.stringify({version:'$VER',size:b.length,sha512:require('crypto').createHash('sha512').update(b).digest('hex'),notes:fs.existsSync('NOTES.txt')?fs.readFileSync('NOTES.txt','utf8').trim():''}))"
