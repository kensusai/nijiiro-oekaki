# アプリのアイコン

- `icon.svg` — アイコンの元絵(背景つき)。紙に描いた虹から、ふくらんだ星が飛び出している絵。
- `foreground.svg` — Android のアダプティブアイコンの前景(絵だけ。ランチャーが切り抜いても欠けない中央の範囲に収めてある)。

`android/app/src/main/res/` の `mipmap-*/ic_launcher*.png` と `drawable*/splash.png` は、この2つを PNG にして各サイズに縮めたもの。背景のグラデーション(ピンク → むらさき → 水色)は元絵と同じ色。元絵を変えたら、同じ手順で作り直す。
