#!/usr/bin/env bash
# GodotScript bridge launcher (Linux).
set -e
cd "$(dirname "$0")/../bridge"
exec python3 bridge.py "$@"
