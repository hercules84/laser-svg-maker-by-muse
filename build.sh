#!/bin/sh
# Packs the app for the web: copies public/ to dist/, then bundles and minifies the JavaScript and CSS with esbuild
# (shared code goes into hashed chunk files that browsers may keep for a year; see public/_headers).
set -e
rm -rf dist
cp -r public dist
rm -rf dist/core
npx --yes esbuild@0.28.2 public/app.js public/build-worker.js public/ui.js --bundle --minify --splitting --format=esm \
  --outdir=dist --outbase=public --external:node:* --legal-comments=none --log-level=warning --allow-overwrite
npx --yes esbuild@0.28.2 public/style.css --minify --outfile=dist/style.css --log-level=warning --allow-overwrite
