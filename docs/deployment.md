# デプロイ — にじいろおえかき

最終更新: 2026-12-28(M0-3 時点のメモ。配布の手順は M7-4 で整理する)

サーバーは無い。「デプロイ」は、端末にアプリを入れることを指す。

## 前提

- Node 24(`mise.toml`)。mise のシェル連携が無い環境では、コマンドの前に `mise exec --` を付ける。
- JDK 21、Android SDK(`~/Library/Android/sdk`。Platform 37 が要る。無ければ初回のビルドで Gradle が自動で入れる)。
- Android Studio は不要。ビルドは Gradle のコマンドで行う。
- アプリID: `app.nijiiro.oekaki`(仮。知人に配り始める前なら変えられる。配った後に変えると別のアプリ扱いになる)。

## Android(開発用)

| やりたいこと | コマンド |
|---|---|
| Web の成果物を Android プロジェクトに反映 | `npm run android:sync` |
| デバッグ版をビルド | `npm run android:build`(出力: `android/app/build/outputs/apk/debug/app-debug.apk`) |
| つないだ端末に入れる | `npm run android:install` |
| 起動 | `adb shell am start -n app.nijiiro.oekaki/.MainActivity` |

実機(Pixel)に入れる準備(初回だけ、端末側の操作):

1. 設定 → デバイス情報 → 「ビルド番号」を7回タップして開発者向けオプションを出す。
2. 設定 → システム → 開発者向けオプション → 「USB デバッグ」をオンにする。
3. USB ケーブルで Mac につなぎ、端末に出る「USB デバッグを許可しますか」で許可する。
4. `~/Library/Android/sdk/platform-tools/adb devices` に端末が `device` と出れば準備完了。

エミュレータで確認する場合: `~/Library/Android/sdk/emulator/emulator -list-avds` で一覧を見て、`emulator -avd <名前>` で起動してから `npm run android:install`。

## iOS

未整備(M0-4)。Xcode 27 以上が要る。開発機の既定は 16.2 なので、ビルド時に `DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer` を付ける。Xcode 27.3 は使用許諾への同意が済んでいないため、先に `sudo DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer xcodebuild -license` の実行が要る(オーナーの作業)。

## 確認の記録

- 2026-12-28: デバッグ版を Android エミュレータ(Android 16、タブレット 2560×1600)に入れ、起動して画面が出ることを確認。
- 2026-12-28: Pixel 11 Pro XL(Android 17)に入れ、起動して画面が出ることを確認。

## ロールバック

配布を始めていないため未定。M7-4 で決める。
