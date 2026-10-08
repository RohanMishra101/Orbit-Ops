#!/usr/bin/env bash
# Converts raw audio into the game-ready files in assets/audio/.
#   SFX:   mono, 44.1 kHz, silence trimmed, loudness-normalised, OGG + MP3
#   Music: lead-in trimmed for a gapless loop, -18 LUFS, 112 kbps, OGG + MP3
# Usage: tools/audio/process.sh <raw-dir>
#   <raw-dir> must contain shoot.wav, destroyShip.wav, explosion.wav, bgSpace.mp3
# (the original files, recoverable with: git show efb81c3:Music/<file> > <file>)
set -euo pipefail

RAW="${1:?usage: process.sh <raw-dir>}"
OUT="$(cd "$(dirname "$0")/../.." && pwd)/assets/audio"
mkdir -p "$OUT"
ff() { ffmpeg -hide_banner -loglevel error -y "$@"; }

TRIM="silenceremove=start_periods=1:start_threshold=-55dB,areverse,silenceremove=start_periods=1:start_threshold=-55dB,areverse"

sfx() { # <src> <name>
  ff -i "$RAW/$1" -ac 1 -ar 44100 -af "$TRIM,loudnorm=I=-16:TP=-1.5:LRA=7" -c:a libvorbis -q:a 5 "$OUT/$2.ogg"
  ff -i "$OUT/$2.ogg" -c:a libmp3lame -q:a 4 "$OUT/$2.mp3"
}

sfx destroyShip.wav explode
sfx explosion.wav explode_big

# The shot is too short for loudness measurement, so it is peak-limited instead.
ff -i "$RAW/shoot.wav" -ac 1 -ar 44100 -af "silenceremove=start_periods=1:start_threshold=-55dB,volume=-1.5dB,alimiter=limit=0.8" \
  -c:a libvorbis -q:a 5 "$OUT/shoot.ogg"
ff -i "$OUT/shoot.ogg" -c:a libmp3lame -q:a 4 "$OUT/shoot.mp3"

# Music: drop the 0.37 s of leading silence so the loop has no gap.
ff -ss 0.37 -i "$RAW/bgSpace.mp3" -af "loudnorm=I=-18:TP=-1.5:LRA=11" -ar 44100 -c:a libvorbis -b:a 112k "$OUT/music.ogg"
ff -i "$OUT/music.ogg" -c:a libmp3lame -b:a 112k "$OUT/music.mp3"

ls -la "$OUT"
