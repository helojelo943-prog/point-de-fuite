#!/bin/sh
# Recopie la branche experimental dans beta/ (à lancer depuis main), puis commit et push à part.
set -e
cd "$(dirname "$0")"
git fetch -q origin experimental
rm -rf beta && mkdir beta
git archive FETCH_HEAD index.html sw.js manifest.webmanifest icon.png css js | tar -x -C beta
sed -i 's/"Point de fuite"/"PdF Bêta"/g' beta/manifest.webmanifest
sed -i 's#<title>Point de fuite</title>#<title>PdF Bêta</title>#' beta/index.html
