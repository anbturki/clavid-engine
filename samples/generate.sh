#!/usr/bin/env bash
# Regenerates the engine's sample media (timeline/samples.ts lists them) with ffmpeg alone: no photos, no people, no logos.
set -euo pipefail
cd "$(dirname "$0")"
FF=(ffmpeg -nostdin -v error -y -hide_banner)

# One colour channel of a flat illustrated landscape: sky gradient (top to horizon), sun, far hills, near hills.
channel() {
  local top=$1 low=$2 sun=$3 far=$4 near=$5
  echo "st(0,Y/H);st(1,X/W);st(2,0.6+0.05*sin(ld(1)*9.42));st(3,0.72+0.06*sin(ld(1)*5.03+1));if(gt(ld(0),ld(3)),$near,if(gt(ld(0),ld(2)),$far,if(lt(hypot(X-0.68*W,Y-0.42*H),0.07*min(W,H)),$sun,$top+($low-$top)*min(ld(0)/0.6,1))))"
}

"${FF[@]}" -f lavfi -i "color=s=1920x1080:d=1,format=rgb24,geq=r='$(channel 40 250 255 70 30)':g='$(channel 90 180 236 92 58)':b='$(channel 170 140 190 128 66)'" -frames:v 1 -q:v 3 landscape.jpg
"${FF[@]}" -f lavfi -i "color=s=1080x1350:d=1,format=rgb24,geq=r='$(channel 52 236 255 90 40)':g='$(channel 40 132 214 70 36)':b='$(channel 110 120 170 120 70)'" -frames:v 1 -q:v 3 portrait.jpg

# A generic dashboard: top bar, side bar, stat cards and a bar chart.
"${FF[@]}" -f lavfi -i "color=c=0xF1F5F9:s=1920x1080:d=1" -vf "\
drawbox=x=0:y=0:w=iw:h=72:color=0xFFFFFF:t=fill,drawbox=x=0:y=72:w=280:h=ih:color=0x1E293B:t=fill,\
drawbox=x=40:y=130:w=200:h=24:color=0x475569:t=fill,drawbox=x=40:y=190:w=160:h=24:color=0x334155:t=fill,drawbox=x=40:y=250:w=180:h=24:color=0x334155:t=fill,\
drawbox=x=40:y=20:w=32:h=32:color=0x6366F1:t=fill,drawbox=x=1760:y=16:w=40:h=40:color=0xCBD5E1:t=fill,drawbox=x=1824:y=16:w=40:h=40:color=0xCBD5E1:t=fill,\
drawbox=x=340:y=120:w=480:h=200:color=0xFFFFFF:t=fill,drawbox=x=860:y=120:w=480:h=200:color=0xFFFFFF:t=fill,drawbox=x=1380:y=120:w=480:h=200:color=0xFFFFFF:t=fill,\
drawbox=x=380:y=160:w=160:h=20:color=0x94A3B8:t=fill,drawbox=x=380:y=210:w=260:h=56:color=0x0F172A:t=fill,\
drawbox=x=900:y=160:w=160:h=20:color=0x94A3B8:t=fill,drawbox=x=900:y=210:w=220:h=56:color=0x0F172A:t=fill,\
drawbox=x=1420:y=160:w=160:h=20:color=0x94A3B8:t=fill,drawbox=x=1420:y=210:w=300:h=56:color=0x0F172A:t=fill,\
drawbox=x=340:y=360:w=1520:h=660:color=0xFFFFFF:t=fill,\
drawbox=x=440:y=760:w=90:h=200:color=0x6366F1:t=fill,drawbox=x=600:y=660:w=90:h=300:color=0x6366F1:t=fill,drawbox=x=760:y=700:w=90:h=260:color=0x6366F1:t=fill,\
drawbox=x=920:y=560:w=90:h=400:color=0x6366F1:t=fill,drawbox=x=1080:y=600:w=90:h=360:color=0x6366F1:t=fill,drawbox=x=1240:y=480:w=90:h=480:color=0x22C55E:t=fill,\
drawbox=x=1400:y=520:w=90:h=440:color=0x6366F1:t=fill,drawbox=x=1560:y=440:w=90:h=520:color=0x6366F1:t=fill,drawbox=x=400:y=400:w=320:h=28:color=0x0F172A:t=fill" \
  -frames:v 1 screen-desktop.png

# A generic phone app: status bar, header, a hero card, list rows and a tab bar.
"${FF[@]}" -f lavfi -i "color=c=0xF8FAFC:s=1080x2340:d=1" -vf "\
drawbox=x=0:y=0:w=iw:h=420:color=0x4F46E5:t=fill,drawbox=x=72:y=180:w=520:h=64:color=0xFFFFFF:t=fill,drawbox=x=72:y=280:w=360:h=36:color=0xC7D2FE:t=fill,\
drawbox=x=72:y=480:w=936:h=420:color=0xFFFFFF:t=fill,drawbox=x=120:y=530:w=300:h=32:color=0x94A3B8:t=fill,drawbox=x=120:y=600:w=560:h=96:color=0x0F172A:t=fill,\
drawbox=x=120:y=760:w=840:h=24:color=0xE2E8F0:t=fill,drawbox=x=120:y=760:w=560:h=24:color=0x22C55E:t=fill,\
drawbox=x=72:y=960:w=936:h=180:color=0xFFFFFF:t=fill,drawbox=x=112:y=1000:w=100:h=100:color=0xE0E7FF:t=fill,drawbox=x=252:y=1015:w=420:h=32:color=0x0F172A:t=fill,drawbox=x=252:y=1065:w=300:h=24:color=0x94A3B8:t=fill,\
drawbox=x=72:y=1170:w=936:h=180:color=0xFFFFFF:t=fill,drawbox=x=112:y=1210:w=100:h=100:color=0xFCE7F3:t=fill,drawbox=x=252:y=1225:w=380:h=32:color=0x0F172A:t=fill,drawbox=x=252:y=1275:w=260:h=24:color=0x94A3B8:t=fill,\
drawbox=x=72:y=1380:w=936:h=180:color=0xFFFFFF:t=fill,drawbox=x=112:y=1420:w=100:h=100:color=0xDCFCE7:t=fill,drawbox=x=252:y=1435:w=460:h=32:color=0x0F172A:t=fill,drawbox=x=252:y=1485:w=280:h=24:color=0x94A3B8:t=fill,\
drawbox=x=72:y=1590:w=936:h=180:color=0xFFFFFF:t=fill,drawbox=x=112:y=1630:w=100:h=100:color=0xFEF3C7:t=fill,drawbox=x=252:y=1645:w=340:h=32:color=0x0F172A:t=fill,drawbox=x=252:y=1695:w=240:h=24:color=0x94A3B8:t=fill,\
drawbox=x=0:y=2140:w=iw:h=200:color=0xFFFFFF:t=fill,drawbox=x=150:y=2200:w=64:h=64:color=0x4F46E5:t=fill,drawbox=x=420:y=2200:w=64:h=64:color=0xCBD5E1:t=fill,drawbox=x=690:y=2200:w=64:h=64:color=0xCBD5E1:t=fill,drawbox=x=900:y=2200:w=64:h=64:color=0xCBD5E1:t=fill" \
  -frames:v 1 screen-mobile.png

# Abstract motion: a slowly turning gradient with a card sliding across and a progress bar filling, so every frame differs.
"${FF[@]}" -f lavfi -i "gradients=s=1280x720:r=30:d=6:n=3:c0=0x1E3A8A:c1=0x6D28D9:c2=0x0EA5E9:speed=0.006:seed=7" \
  -f lavfi -i "color=c=white@0.85:s=200x200:r=30:d=6,format=rgba" -f lavfi -i "color=c=white:s=1280x12:r=30:d=6" \
  -filter_complex "[0][1]overlay=x='-200+t*280':y=260[a];[a][2]overlay=x='-W+W*t/6':y=640" \
  -c:v libx264 -preset slow -crf 30 -pix_fmt yuv420p -movflags +faststart clip.mp4

# A presenter stand-in: a neutral head-and-shoulders silhouette that sways, for picture-in-picture layouts.
"${FF[@]}" -f lavfi -i "color=s=720x720:r=30:d=6,format=rgb24,geq=\
r='st(0,W/2+12*sin(T*1.6));if(lt(hypot(X-ld(0),Y-0.40*H),0.15*H),206,if(lt(hypot((X-ld(0))/0.36,(Y-1.02*H)/0.34),W),120,28+20*Y/H))':\
g='st(0,W/2+12*sin(T*1.6));if(lt(hypot(X-ld(0),Y-0.40*H),0.15*H),214,if(lt(hypot((X-ld(0))/0.36,(Y-1.02*H)/0.34),W),138,52+24*Y/H))':\
b='st(0,W/2+12*sin(T*1.6));if(lt(hypot(X-ld(0),Y-0.40*H),0.15*H),226,if(lt(hypot((X-ld(0))/0.36,(Y-1.02*H)/0.34),W),178,74+30*Y/H))'" \
  -c:v libx264 -preset slow -crf 30 -pix_fmt yuv420p -movflags +faststart presenter.mp4
