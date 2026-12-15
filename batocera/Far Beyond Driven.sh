#!/bin/bash
export DISPLAY="${DISPLAY:-:0.0}"
mkdir -p /userdata/saves/ports/FarBeyondDriven
export LD_LIBRARY_PATH=/userdata/system/far-beyond
exec /userdata/system/far-beyond/far-beyond --no-sandbox > /userdata/system/logs/far-beyond.log 2>&1
