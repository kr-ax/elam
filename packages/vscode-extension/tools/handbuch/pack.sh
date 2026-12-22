# pack.sh ODT-ORDNER NAME → NAME.odt und NAME.pdf neben dem Ordner
D=$(cd "$1" && pwd); O=$(dirname "$D"); cd "$D" && rm -f "$O/$2.odt" "$O/$2.pdf"
zip -q -X -0 "$O/$2.odt" mimetype && zip -q -X -r "$O/$2.odt" . -x mimetype
cd "$O" && timeout 900 soffice -env:UserInstallation=file:///tmp/lo_$2 --headless --convert-to pdf "$2.odt" >/dev/null 2>&1; pdfinfo "$2.pdf" | grep Pages
