#!/bin/sh
# Builds dist/meridian.wbt.gz, the file Webmin's theme installer takes
set -e
cd "$(dirname "$0")/.."
mkdir -p dist
tar -czf dist/meridian.wbt.gz --owner=0 --group=0 \
  --exclude=./.git --exclude=./.gitignore --exclude=./dist --exclude=./tools --exclude=./screenshots --exclude='./manifest-*.json' \
  --transform='s,^\.,meridian,' .
ls -l dist/meridian.wbt.gz
