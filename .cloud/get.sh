shopt -s globstar nullglob
for f in phone-sheet.jpg; do cp "$f" .cloud/out/; done
