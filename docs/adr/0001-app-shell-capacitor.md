# 0001: アプリの器に Capacitor を採用し、3D は three.js で描く
- ステータス: 採用
- 日付: 2026-12-28
## コンテキスト(なぜ判断が必要か)
Android(必須)と iOS(希望)で動くネイティブアプリを、three.js を使って作りたい。確認に使える実機は Pixel(Android 17)1台で、iOS はまずシミュレータで確認する。
## 決定(何をどうするか)
Web 技術(TypeScript + Vite + three.js)で作り、Capacitor 9 で Android / iOS アプリに包む。
## 検討した代替案(採用しなかった案と理由)
- React Native(Expo)+ three.js — 公式ドキュメントが iOS シミュレータでの 3D 描画を不安定とし実機確認を求めている。平面のお絵描きに別の描画ライブラリが要る。
- Flutter — three.js が使えない。
- OS ごとのネイティブ実装(Kotlin / Swift)— three.js が使えず、実装が2倍になる。
## 影響(この決定で生じるトレードオフ)
- OS 標準の画面部品の手触りは得られない。画面の質は自前のデザインで作る(REQ-056)。
- AR(REQ-062)は追加のネイティブ実装が要る。
- 性能は端末の WebView に左右される。実装の最初に Pixel 実機と iOS シミュレータで確かめる。
- 開発には Node 24・Xcode 27 以上・Android SDK 37 が要る。
