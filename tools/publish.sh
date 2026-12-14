#!/bin/zsh
# Выложить Кубокрафт: код → main, сайт → gh-pages (GitHub Pages).
set -e
HERE=${0:A:h:h}
GH=~/CODE/hay-hunter/tools/gh/bin/gh
LOGIN=$($GH api user -q .login)
REPO="$LOGIN/kubocraft"
VER=$(grep -m1 "export const VERSION" $HERE/web/js/version.js | sed -E "s/.*'([0-9.]+)'.*/\1/")
CRED=(-c credential.helper= -c "credential.helper=!$GH auth git-credential")
# метки версии, чтобы телефон не брал старые файлы из кэша
sed -i '' -E "s/\?v=[A-Za-z0-9.]+/?v=$VER/g" $HERE/web/index.html
for f in $HERE/web/js/*.js; do sed -i '' -E "s/(from '\.\/[a-z0-9]+\.js)(\?v=[0-9.]+)?'/\1?v=$VER'/g" $f; done
printf '{"version": "%s"}\n' "$VER" > $HERE/web/version.json
cd $HERE
[ -d .git ] || git init -q -b main
$GH repo view $REPO >/dev/null 2>&1 || $GH repo create $REPO --public --description "Кубокрафт — своя кубическая песочница в браузере: копай, строй, выживай вместе с другом"
git config user.name "$LOGIN"; git config user.email "$LOGIN@users.noreply.github.com"
git add -A
git commit -q -m "Кубокрафт $VER" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" || true
git $CRED push -q "https://github.com/$REPO.git" main
SITE=$HERE/build/site
rm -rf "$SITE"; mkdir -p $HERE/build
cp -R $HERE/web $SITE
touch $SITE/.nojekyll
cd $SITE
git init -q -b gh-pages
git add -A
git -c user.name="$LOGIN" -c user.email="$LOGIN@users.noreply.github.com" commit -q -m "Сайт Кубокрафта $VER" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
git $CRED push -q -f "https://github.com/$REPO.git" gh-pages
$GH api "repos/$REPO/pages" >/dev/null 2>&1 || $GH api -X POST "repos/$REPO/pages" -f "source[branch]=gh-pages" -f "source[path]=/" >/dev/null 2>&1 || true
echo "Код:   https://github.com/$REPO"
echo "Сайт:  https://$LOGIN.github.io/kubocraft/"
