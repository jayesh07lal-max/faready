#!/bin/sh
# Cloudflare Pages build: output directory = site
set -e
mkdir -p site/data
cp -r data/* site/data/
