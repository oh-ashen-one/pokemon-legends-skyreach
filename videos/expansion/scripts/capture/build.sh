#!/bin/sh
set -e
cd "$(dirname "$0")/../.."
mkdir -p out
node scripts/capture/record.mjs --fps 30
S=assets/scratch/capture
D=$(ffprobe -v error -show_entries format=duration -of csv=p=0 $S/video.mp4)
F=$(echo "$D - 0.8" | bc)
ffmpeg -y -loglevel error -i $S/video.mp4 -i $S/audio.wav -vf "fade=t=in:d=0.4,fade=t=out:st=$F:d=0.8" -af "loudnorm=I=-16:TP=-1.5:LRA=11" -ar 48000 -c:v libx264 -preset medium -crf 22 -maxrate 8M -bufsize 16M -pix_fmt yuv420p -c:a aac -b:a 192k -movflags +faststart -shortest out/pokemon-expansion-playthrough.mp4
cp $S/marks.json src/chapters.json
