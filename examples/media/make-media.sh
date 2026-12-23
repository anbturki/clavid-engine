#!/usr/bin/env bash
# Generates the example's test media with ffmpeg (nothing binary is kept in git).
set -euo pipefail
cd "$(dirname "$0")"
# 6 s colour test pattern with a 440 Hz tone.
ffmpeg -v error -y -f lavfi -i "testsrc2=size=1280x720:rate=30:duration=6" -f lavfi -i "sine=frequency=440:duration=6" -c:v libx264 -pix_fmt yuv420p -c:a aac -shortest clip.mp4
# 12 s two-note bed.
ffmpeg -v error -y -f lavfi -i "sine=frequency=220:duration=12" -f lavfi -i "sine=frequency=330:duration=12" -filter_complex "amix=inputs=2,volume=0.5" -c:a aac music.m4a
# Beeps at 1 s intervals: the sync reference.
ffmpeg -v error -y -f lavfi -i "aevalsrc='if(lt(mod(t,1),0.1),sin(2*PI*880*t),0)':d=4:s=48000" beeps.wav
echo "media ready in $(pwd)"
