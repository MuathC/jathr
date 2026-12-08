#!/bin/sh
# Render each slide HTML to a 3840x2160 PNG: sh render.sh
cd "$(dirname "$0")"
for f in layer-*.html system.html; do
  [ -f "$f" ] || continue
  google-chrome --headless=new --disable-gpu --hide-scrollbars --allow-file-access-from-files \
    --force-device-scale-factor=2 --window-size=1920,1080 --virtual-time-budget=2000 \
    --screenshot="$PWD/${f%.html}.png" "file://$PWD/$f" 2>/dev/null
done
