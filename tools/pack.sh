#!/bin/sh
# File:        pack.sh
# Created:     2026-12-30 07:29, by Mark Storey & Claude
# Modified:    2027-01-02 06:51
# Description: Builds dist/meridian.wbt.gz, the file Webmin's theme installer takes

set -e
cd "$(dirname "$0")/.."
mkdir -p dist
tar -czf dist/meridian.wbt.gz --owner=0 --group=0 \
  --exclude=./.git --exclude=./.gitignore --exclude=./dist --exclude=./tools --exclude=./screenshots --exclude='./manifest-*.json' \
  --transform='s,^\.,meridian,' .
ls -l dist/meridian.wbt.gz
