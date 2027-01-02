# デプロイ — にじいろおえかき

最終更新: 2026-12-29

サーバーは無い。「デプロイ」は、端末にアプリを入れることを指す。

## 前提

- Node 24(`mise.toml`)。mise のシェル連携が無い環境では、コマンドの前に `mise exec --` を付ける。
- JDK 21、Android SDK(`~/Library/Android/sdk`。Platform 37 が要る。無ければ初回のビルドで Gradle が自動で入れる)。
- Android Studio は不要。ビルドは Gradle のコマンドで行う。
- アプリID: `app.nijiiro.oekaki`(2026-12-29 にオーナーが確定。配ったあとに変えると別のアプリ扱いになるので、変えない)。

## Android(開発用)

| やりたいこと | コマンド |
|---|---|
| Web の成果物を Android プロジェクトに反映 | `npm run android:sync` |
| デバッグ版をビルド | `npm run android:build`(出力: `android/app/build/outputs/apk/debug/app-debug.apk`) |
| つないだ端末に入れる | `npm run android:install` |
| 起動 | `adb shell am start -n app.nijiiro.oekaki.debug/app.nijiiro.oekaki.MainActivity`(デバッグ版はパッケージ名の末尾に `.debug` が付く) |

実機(Pixel)に入れる準備(初回だけ、端末側の操作):

1. 設定 → デバイス情報 → 「ビルド番号」を7回タップして開発者向けオプションを出す。
2. 設定 → システム → 開発者向けオプション → 「USB デバッグ」をオンにする。
3. USB ケーブルで Mac につなぎ、端末に出る「USB デバッグを許可しますか」で許可する。
4. `~/Library/Android/sdk/platform-tools/adb devices` に端末が `device` と出れば準備完了。

エミュレータで確認する場合: `~/Library/Android/sdk/emulator/emulator -list-avds` で一覧を見て、`emulator -avd <名前>` で起動してから `npm run android:install`。

## iOS(開発用・シミュレータ)

Xcode 27 以上が要る(Capacitor 9 の条件)。この Mac の既定の Xcode は古いので、切り替えずに `DEVELOPER_DIR` で Xcode 27.3 を指定する(`npm run ios:build` に入れてある)。

1. ビルド: `npm run ios:build`(成果物は `ios/App/build/Build/Products/Debug-iphonesimulator/App.app`)
2. シミュレータを起動: `DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer xcrun simctl boot "iPhone 16"`
3. インストール: `… xcrun simctl install booted ios/App/build/Build/Products/Debug-iphonesimulator/App.app`
4. 起動: `… xcrun simctl launch booted app.nijiiro.oekaki`

- アプリ独自の iOS のコード(写真・動画の保存)は `ios/App/App/CapacitorView.swift` にある。
- アイコンと起動画面は `ios/App/App/Assets.xcassets/`。元絵は `design/icon/`。

## 環境

| 環境 | 用途 | 入れ方 |
|---|---|---|
| 開発 | 作りながら確かめる | デバッグ版を USB で入れる(上の「開発用」)、またはシミュレータ |
| 配布 | 家族・知人の端末で使ってもらう | 配布用ファイルを作って渡す(下の「配る」) |
| ブラウザ版 | URL を開くだけで使ってもらう | main に入ると自動で公開される(下の「ブラウザ版」) |

自前のサーバー・データベース・環境変数は無い。ストアには出していない。

## ブラウザ版

- URL: https://kensusai.github.io/nijiiro-oekaki/
- main が変わるたびに、GitHub Actions(`.github/workflows/pages.yml`)が `npm run build` の成果物を GitHub Pages に公開する。手で公開し直すときは、GitHub の Actions の画面で「Publish the web version」を実行する。
- 開いた人のブラウザは、アプリのファイルを控えている。更新は、次に通信できる状態で開いたときに取り込まれ、その次に開いたときから新しい版になる。
- 作品はブラウザの中(IndexedDB)に保存される。ブラウザや OS の都合で消されることがある。相手には、ホーム画面への追加(iPhone は Safari の共有 →「ホーム画面に追加」)を勧める。
- 前の版に戻すには、戻したい変更を打ち消すプルリクエストを main に入れる(公開は自動でやり直される)。作品のデータは各自のブラウザにあり、作り手の側からは戻せない。

決めた理由と注意点は `docs/adr/0008`。

## Android を配る

### はじめに1回だけ: 署名の鍵を作る(オーナーの作業)

配布用のアプリには、作り手の「署名の鍵」が要る。**同じ鍵で署名したものだけが、上書きで更新できる。** 鍵をなくすと、以後は更新を配れず、相手にいったん消して入れ直してもらうことになる(作品は消える)。鍵とパスワードはリポジトリに入れない。

1. 鍵を作る(パスワードを聞かれるので決めて入力する):

   ```
   mkdir -p ~/.nijiiro-oekaki
   keytool -genkeypair -v -keystore ~/.nijiiro-oekaki/release.jks -alias nijiiro -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=nijiiro-oekaki"
   ```

2. `~/.nijiiro-oekaki/keystore.properties` を作り、次の4行を書く(`storeFile` は `~` を使わず、最初から全部書く):

   ```
   storeFile=/Users/<ユーザー名>/.nijiiro-oekaki/release.jks
   storePassword=<決めたパスワード>
   keyAlias=nijiiro
   keyPassword=<決めたパスワード>
   ```

3. `~/.nijiiro-oekaki/` の2つのファイルを、この Mac 以外の安全な場所にも控える。

### 配布用ファイルを作る

1. 更新を配るときは、`android/app/build.gradle` の `versionCode` を 1 つ増やし、`versionName` を変える(同じか小さい番号のものは上書きで入らない)。
2. リリース前チェック(下)を通す。
3. `npm run android:release`
4. 出力: `android/app/build/outputs/apk/release/app-release.apk`(鍵の設定が無いと `app-release-unsigned.apk` になり、そのままでは端末に入らない)。

### GitHub の Releases に置く

配布用ファイルはリポジトリには入れず、GitHub の Releases に添付する。リポジトリは公開なので、誰でもダウンロードできる。

1. 上の手順で `app-release.apk` を作る(main の内容で作る)。
2. 中身に個人の情報や鍵が入っていないことを確かめる(初回に確認済み: 自分の名前・メールアドレス・Mac のフォルダ名・端末の番号・鍵やパスワードは含まれない。通信先も無い)。
3. 版の番号でタグを付けて公開する:

   ```
   cp android/app/build/outputs/apk/release/app-release.apk /tmp/nijiiro-oekaki-<版>.apk
   gh release create v<版> /tmp/nijiiro-oekaki-<版>.apk --target main --title "にじいろおえかき <版>" --notes "<変わったこと>"
   ```

公開したファイルを取り下げるには `gh release delete v<版>`(すでにダウンロードされたものは戻せない)。

### 相手の端末に入れてもらう

対応は Android 8 以上。写真・動画の保存は Android 10 以上。

1. `app-release.apk` を相手に渡す(GitHub の Releases のリンク、ファイル共有、メッセージアプリ、USB など)。
2. 相手は、端末でそのファイルを開く。「この提供元のアプリを許可」を求められたら、開くのに使ったアプリ(ファイルやブラウザなど)に対して許可する。
3. 「インストール」を押す。Google Play プロテクトの確認が出たら、内容を読んで進める(ストアを通していないアプリには出ることがある)。

更新も同じ手順で、上書きで入る。作品は残る。

### 自分の Pixel に配布用を入れる

`~/Library/Android/sdk/platform-tools/adb install -r android/app/build/outputs/apk/release/app-release.apk`

開発用(デバッグ版)はパッケージ名が `app.nijiiro.oekaki.debug` で別のアプリになるので、配布用と同じ端末に並べて入れられる(2027-01-02 から。作品はそれぞれ別に持つ)。見分けがつくように、デバッグ版はアプリの名前が「おえかき(テスト)」になる(`android/app/src/debug/res/values/strings.xml`)。それより前のデバッグ版(パッケージ名が配布用と同じ)が入っている端末には、署名が違うので上書きできない。いったんアプリを消してから入れる(その端末の作品は消える)。

## iOS を配る

執筆時点の理解。申し込みや配布の前に、Apple の最新の案内で確かめること。

| 方法 | 費用 | できること | 制限 |
|---|---|---|---|
| 無料の Apple ID + Xcode | 無料 | 手元の iPhone / iPad を Mac に USB でつないで入れる | 7日で使えなくなり、入れ直しが要る。離れた相手には配れない |
| Apple Developer Program | 年額(有料) | TestFlight で知人を招待して配る。または端末を登録して直接配る | 登録と、配布用の署名の設定が要る |

無料の方法で手元の端末に入れる手順:

1. `npm run ios:sync`
2. Xcode 27.3 で `ios/App/App.xcodeproj` を開く。
3. App ターゲットの「Signing & Capabilities」で、自分の Apple ID のチームを選ぶ(「Automatically manage signing」をオン)。アプリID が他人と重なると言われたら、自分だけの ID に変える。
4. 端末を USB でつなぎ、実行先に選んで実行する。端末側で「デベロッパを信頼」の操作が要る。

チームの設定は `project.pbxproj` に書き込まれる。個人のチームID をリポジトリに入れないよう、コミットしない。

iOS の実機では未確認: 音(消音スイッチで止まるか)、指での操作感、写真への追加の許可を断ったときの案内。

## リリース前チェック

1. `npm run lint && npm run typecheck && npm run test && npm run build` がすべて通る。
2. 保存の形を変えた場合は、古い版で保存した作品が新しい版で開けることを確かめる(`docs/adr/0004`)。
3. 配布用ファイルを自分の端末に入れ、次を確かめる: 描く → りったい → さくひんばこに入れる → アプリを閉じて開き直す → ひろば → しゃしん・どうが → 音(メディアの音量で大きさが変わる)。

## 確認の記録

- 2026-12-28: デバッグ版を Android エミュレータ(Android 16、タブレット 2560×1600)に入れ、起動して画面が出ることを確認。
- 2026-12-28: Pixel 11 Pro XL(Android 17)に入れ、起動して画面が出ることを確認。
- 2026-12-29: iOS 18.3 のシミュレータ(iPhone 16、iPad (A16))に入れ、起動して主な流れが動くことを確認。

- 2026-12-29: 配布用のビルド(コードを縮める処理つき)を、試し用にデバッグの鍵で署名して Pixel に入れた。アプリ独自の Android のコード(マナーモードの判定、写真・動画の保存)が縮める処理で消えていないことは、ビルドの記録で確認。動作はオーナーの確認待ち。

- 2026-12-29: オーナーが、試し用の配布ビルドを Pixel で確認(描く・保存・音・写真と動画)。オーナーが作った鍵で `npm run android:release` が通り、署名された `app-release.apk` ができた。

- 2026-12-29: 本番の鍵で署名した `app-release.apk` を、手順どおり Pixel に入れた(開発用を消してから)。

- 2026-12-29: 版 1.0 を GitHub の Releases に公開。

- 2027-01-02: 署名の鍵を作り直した。`~/.nijiiro-oekaki/` が Mac から無くなっており(理由は不明)、控えはパスワードの文字列だけでファイルが無かったため。これより前の鍵で署名した版(2.1 まで)からは上書きで更新できず、いったん消して入れ直すことになる(作品は消える)。オーナーによると、ほかの人にはまだ配っていない。オーナーの Pixel は、新しい鍵で署名したものに入れ直した。

## ロールバック

- 前の版の配布用ファイルは、配るたびに手元に残しておく。
- Android は、番号の小さい版を上書きでは入れられない。前の版に戻すには、アプリを消して入れ直す(**その端末の作品は消える**)。不具合のときは、戻すより、直した新しい版を配る。
- 作品のデータは端末の中だけにあり、作り手の側からは戻せない。保存の形を変える更新は、古い作品を読めることを確かめてから配る。
