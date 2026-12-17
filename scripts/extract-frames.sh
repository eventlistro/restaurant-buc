#!/usr/bin/env bash
# Transformă clipurile din clips/ în secvențe WebP pentru scrub-ul pe scroll.
# Folosire: npm run frames   (variabile opționale: FPS=20 W=1600 MW=720)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
FPS="${FPS:-20}"; W="${W:-1600}"; MW="${MW:-720}"
OUT="$ROOT/public/frames"; TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
declare -a CLIPS=(
  "c1:clips/clip1-cortina-vita.mp4"
  "c2:clips/clip2-plating-somon.mp4"
  "c3:clips/clip3-caracatita-v2.mp4"
  "c4:clips/clip4-vin-final.mp4"
)
render() { # set dir video filter quality
  local dir="$OUT/$1/$2"; rm -rf "$dir" "$TMP/$1$2"; mkdir -p "$dir" "$TMP/$1$2"
  ffmpeg -loglevel error -i "$3" -an -vf "fps=$FPS,$4" "$TMP/$1$2/f_%04d.png"
  ls "$TMP/$1$2"/*.png | xargs -P 8 -I{} sh -c 'f="{}"; cwebp -quiet -q '"$5"' -m 5 "$f" -o "'"$dir"'/$(basename "${f%.png}").webp"'
}
echo "{" > "$TMP/m.json"; first=1
for c in "${CLIPS[@]}"; do
  id="${c%%:*}"; src="$ROOT/${c#*:}"
  render "$id" d "$src" "scale=$W:-2:flags=lanczos" 66
  render "$id" m "$src" "crop=ih*9/16:ih,scale=$MW:-2:flags=lanczos" 64
  n=$(ls "$OUT/$id/d" | wc -l | tr -d ' ')
  [ $first = 1 ] || echo "," >> "$TMP/m.json"; first=0
  printf '"%s": %s' "$id" "$n" >> "$TMP/m.json"
  echo "✓ $id: $n cadre, desktop $(du -sh "$OUT/$id/d" | cut -f1), mobil $(du -sh "$OUT/$id/m" | cut -f1)"
done
echo "}" >> "$TMP/m.json"; cp "$TMP/m.json" "$OUT/manifest.json"
