#!/bin/sh
# Test videos and a throwaway certificate for the local test page.
set -e
mkdir -p fixtures
cd fixtures
openssl req -x509 -newkey rsa:2048 -nodes -keyout k.pem -out c.pem -days 30 -subj /CN=www.youtube.com 2>/dev/null
# Flash and beep, 200 ms every second.
ffmpeg -v error -y -f lavfi -i "color=black:s=1280x720:r=30:d=14,drawbox=c=white:t=fill:enable='lt(mod(t,1),0.2)'" \
  -f lavfi -i "aevalsrc='0.4*sin(2*PI*440*t)*lt(mod(t,1),0.2)':s=48000:d=14" \
  -c:v libvpx -deadline realtime -b:v 1M -c:a libopus flash.webm
# Speech-like: a voiced tone, a silence, then a noise burst.
ffmpeg -v error -y -f lavfi -i "color=gray:s=320x180:r=10:d=20" \
  -f lavfi -i "aevalsrc='0.1*(sin(2*PI*140*t)+sin(2*PI*280*t)+sin(2*PI*420*t))*lt(mod(t,0.6),0.3)+0.3*(random(0)-0.5)*between(mod(t,0.6),0.4,0.5)':s=48000:d=20" \
  -c:v libvpx -c:a libopus speech.webm
