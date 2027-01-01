#!/bin/bash
# Downloads CC0 source textures (Poly Haven, ambientCG) into work/x5/env/raw for tools/x5e_tex.mjs.
cd "$(dirname "$0")/.." && mkdir -p work/x5/env/raw
PH="withered_grass forest_leaves_04 ganges_river_pebbles brown_mud_02 burned_ground_01 dry_ground_rocks"
ACG="Grass004 Ground037 Moss002 Ground103 Ground048 Ground097 Ground054 Snow006"
for n in $PH; do
  [ -f work/x5/env/raw/${n}_diff.jpg ] && continue
  ( curl -s -A x5e "https://api.polyhaven.com/files/$n" | node -e '
    const d=JSON.parse(require("fs").readFileSync(0));const n=process.argv[1];
    for(const [k,o] of [["Diffuse","diff"],["nor_gl","nor"],["Displacement","disp"],["AO","ao"],["Rough","rough"]]){const u=d[k]?.["1k"]?.jpg?.url||d[k]?.["1k"]?.png?.url;if(u)console.log(o,u)}' $n |
    while read o u; do curl -s -L -o work/x5/env/raw/${n}_$o.jpg "$u"; done ) &
done
for n in $ACG; do
  [ -f work/x5/env/raw/${n}_diff.jpg ] && continue
  ( d=work/x5/env/raw/$n; mkdir -p $d; curl -s -L -o $d/a.zip "https://ambientcg.com/get?file=${n}_1K-JPG.zip"; unzip -qo $d/a.zip -d $d
    for p in Color:diff NormalGL:nor Displacement:disp AmbientOcclusion:ao Roughness:rough; do f=$(ls $d/*_${p%%:*}.jpg 2>/dev/null); [ -n "$f" ] && cp "$f" work/x5/env/raw/${n}_${p##*:}.jpg; done; rm -rf $d ) &
done
wait
