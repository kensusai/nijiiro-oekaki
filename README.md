# にじいろおえかき

5〜6才以上の子ども向けのお絵描きアプリです。指で描いた絵が立体になり、回したり、タップしたり、ひろばに並べたりして遊べます。

- 指で描く(ペン、にじ、きらきら、けしごむ、スタンプ、バケツ)
- 描いた絵を立体にする(ふうせん / くっきー)
- 作品を保存して、ひろばに並べる
- 写真と動画を端末の写真アプリに保存する

通信はしません。作品は端末の中だけに保存されます。アカウント登録・広告・解析はありません。

## 使ってみる(ブラウザ)

https://kensusai.github.io/nijiiro-oekaki/ を、スマホやタブレットのブラウザで開きます。インストールは要りません。

- ホーム画面に追加すると、アプリのように開けます(iPhone は Safari の共有 →「ホーム画面に追加」)。
- 作品はブラウザの中に保存されます。ブラウザのデータを消したり、長く使わなかったりすると、消えることがあります。作品をしっかり残したいときは、下のアプリ版を使ってください。

## 使ってみる(Android)

[Releases](https://github.com/kensusai/nijiiro-oekaki/releases/latest) から `nijiiro-oekaki-<版>.apk` を Android の端末でダウンロードして開きます。入れ方はそのページに書いてあります。Android 8 以上で動きます(写真と動画の保存は Android 10 以上)。

iPhone / iPad 用は、シミュレータで動くところまでです。配布はしていません。

## 開発する

### 必要なもの

- Node 24(`mise.toml` で固定。[mise](https://mise.jdx.dev/) を使うなら `mise install`)
- Android のビルドをする場合: JDK 21 と Android SDK
- iOS のビルドをする場合: Xcode 27 以上

### ブラウザで動かす

```
npm install
npm run dev
```

表示された URL(ふつうは http://localhost:5173 )をブラウザで開きます。スマホの大きさで見るには、ブラウザの開発者ツールで端末の表示に切り替えます。ブラウザでは、作品はブラウザの中に保存され、写真と動画は共有かダウンロードになります。

### 端末で動かす

| やりたいこと | コマンド |
|---|---|
| Android の端末に開発用を入れる(USB でつないで) | `npm run android:install` |
| Android の配布用ファイルを作る | `npm run android:release` |
| iOS のシミュレータ用にビルドする | `npm run ios:build` |

端末の準備、署名の鍵、シミュレータでの起動、配り方は [docs/deployment.md](docs/deployment.md) にあります。

### 変更したら

```
npm run lint
npm run typecheck
npm run test
npm run build
```

この4つは、プルリクエストと main への push のたびに GitHub Actions でも実行されます([docs/ci.md](docs/ci.md))。main に入った変更は、ブラウザ版として自動で公開されます。書式の自動修正は `npm run format` です。

## しくみ

TypeScript + Vite + React + three.js で作った Web アプリを、Capacitor で Android / iOS のアプリにしています。

| 場所 | 中身 |
|---|---|
| `src/core/` | 画面に依存しない決まりと計算(立体の形づくり、バケツ塗り、保存の形など) |
| `src/engine/` | お絵描きと 3D の描画 |
| `src/platform/` | 端末の機能の窓口(ファイル、音、写真アプリ) |
| `src/features/` | 画面(おえかき、りったい、ひろば、さくひんばこ) |
| `src/ui/` | 共通の部品と見た目 |
| `android/`、`ios/` | アプリとしての入れ物 |
| `public/` | ブラウザ版のためのファイル(アイコン、ホーム画面への追加の設定、オフライン用の仕組み) |
| `design/` | デザインモックとアイコンの元絵 |

## ドキュメント

- [プロジェクト概要](docs/project-overview.md)
- [要件](docs/requirements.md)(受け入れ確認の記録を含む)
- [アーキテクチャ](docs/architecture.md) と [決めたことの記録(ADR)](docs/adr/)
- [技術スタック](docs/tech-stack.md)
- [機能設計](docs/functional-design.md)
- [CI](docs/ci.md)
- [ビルドと配布](docs/deployment.md)
