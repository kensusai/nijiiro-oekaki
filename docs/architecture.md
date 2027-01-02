# アーキテクチャ — にじいろおえかき

最終更新: 2026-12-29

v1 と v2(かめら・ぬりえ・空間)は実装済み。ここに書いた構成と、現状のコードとの乖離は無い。技術の選定理由は `docs/tech-stack.md`。

## 採用アーキテクチャ

**機能ごとのモジュール + エンジンと画面の分離**。

- 端末の中だけで完結するアプリで、サーバーも DB も無い。層を厚くせず、機能(描く・立体にする・遊ぶ・残す)で分ける。
- 性能が要る処理(お絵描き・3D)は React に依存しない「エンジン」にし、React は道具バーなどの画面だけを受け持つ(`docs/adr/0003`)。

## レイヤー構成

| 置き場所 | 責務 | 使ってよいもの |
|---|---|---|
| `src/core/` | 作品・線・色などの型と、計算だけの処理(履歴、塗りつぶし、輪郭の抽出、形状の生成) | 標準機能のみ。React・three.js・Capacitor・DOM を使わない |
| `src/engine/draw/` | 平面のお絵描きエンジン(指の入力 → Canvas 2D への描画) | `core`、Canvas 2D |
| `src/engine/stage/` | 3D エンジン(立体の表示・回転・タップの反応・複数配置) | `core`、three.js |
| `src/platform/` | 端末の機能の窓口(ファイル保存、写真アプリへの書き出し、音、向き、カメラ) | `core`、Capacitor、Web API |
| `src/features/<機能>/` | 画面(React)。機能は `draw` `sculpt` `play` `gallery`、v2 で `camera` `coloring` `space` | `core`、`engine`、`platform`、`ui` |
| `src/ui/` | 共通の画面部品(ボタン、ダイアログ、アイコン)とデザインの決まり(色・余白・動き) | React、CSS |
| `src/app/` | 起動、画面の切り替え、エンジンと窓口の組み立て | すべて |
| `android/` `ios/` | Capacitor が作るネイティブのプロジェクト | — |

## 依存方向

```
app → features → engine → core
          │         
          ├→ platform → core
          └→ ui
```

- 許可: 上の矢印の向きだけ。
- 禁止:
  - `core` が他のどこかを import する。
  - `engine` と `platform` が React や `features` を import する。
  - `engine` が `platform` を import する(保存や音が要るときは `features` か `app` がつなぐ)。
  - `@capacitor/*` を `src/platform/` の外で import する。
  - `three` を `src/engine/stage/` の外で import する(`core` の形状生成は頂点の数値配列を返し、three.js の型を使わない)。
  - 機能どうしの直接 import(`features/draw` → `features/gallery` など)。共有したいものは `core`・`engine`・`ui` に置く。

## モジュール分割

| 機能 | 対応する要件 | 主な中身 |
|---|---|---|
| draw(描く) | REQ-001〜011 | ペン・消しゴム・スタンプ・バケツ塗り・取り消し |
| sculpt(立体にする) | REQ-020〜023 | 絵の輪郭の抽出、膨らませる形・厚みを付ける形の生成、絵を表面に貼る |
| play(立体で遊ぶ) | REQ-030〜033 | 回す・拡大、タップの反応、複数を場面に置く |
| gallery(残す) | REQ-040〜044 | 作品ばこ、画像・動画の書き出し、描きかけの自動保存 |
| camera(かめらモード。v2) | REQ-063, 066〜068 | カメラの映像の上に立体を1つ重ねる、動かす・回す・大きさを変える、写真 |
| coloring(ぬりえ。v2) | REQ-060 | 用意された立体を選ぶ、部分を塗る、ペンで描く |
| space(くうかんに かく。v2) | REQ-061 | 空間に線を描く、空間を回す |
| album(しゃしんを みる) | REQ-070, 071 | このアプリで撮った写真と動画を並べる、大きく見る、消す |

v2 で `core` に足したもの: ぬりえの立体の定義(`core/models/`。部分の形・位置・表面の絵の割り付けを数値で持つ)、空間の線の計算(`core/space/`。指の位置 → 空間の点)、かめらモードの位置の計算(`core/overlay.ts`)。three.js の型は使わない。

`app` は、作品を2つに分けて扱う: 紙に描く絵(おえかき画面が持つ)と、専用の 3D 画面で作るもの(ぬりえ・空間。コードでは「スタジオ」と呼ぶ)。変更が保存されていないのは、いつもどちらか片方だけ。

境界の根拠: 子どもの遊びの流れ(描く → 立体にする → 遊ぶ → 残す)に合わせた。機能をまたいで受け渡すのは `core` の「作品」データだけにする。

## データの流れ

1. 描く: 指の入力 → `engine/draw` がキャンバスに描く → 絵(画像)と操作の履歴を持つ。
2. 立体にする: 絵 → `core` が輪郭を取り出し形状(頂点の数値配列)を作る → `engine/stage` が three.js の立体にして絵を表面に貼る。
3. ぬりえ・空間(v2): 画面が 3D の舞台(`engine/stage`)に直接描く。ぬりえは立体の表面の絵 1 枚、空間は線の一覧が作品の中身になる。りったい・ひろば・かめらは、作品の種類によらず、`engine/stage/workObject.ts` の同じ入口で立体を受け取る。
4. 残す: 作品(絵・立体の形の種類・場面の配置)→ `platform` が端末内のファイルに保存する。立体の形状そのものは保存せず、開くたびに絵から作り直す。

## 状態の持ち方

- 指の座標・描画中の線・毎フレームの姿勢: エンジンの中だけに持つ。React の状態に入れない。
- 選択中の道具・色・いまの画面: React の状態。
- 作品: `platform` のファイルが正。メモリ上の内容は写し。

## 外部サービス連携

なし。通信をしない(非機能要件: オフライン・プライバシー)。ネットワークへ出るコードやSDKを入れない。

## ADR作成ルール

- 書くとき: 新しい依存の追加、上の依存方向の変更、保存形式の変更、未選定の技術(`docs/tech-stack.md`)を決めたとき。
- 置き場所: `docs/adr/NNNN-<slug>.md`。番号は4桁の連番。
- テンプレート: ステータス / 日付 / コンテキスト / 決定 / 検討した代替案 / 影響。
- 既存の ADR は書き換えず、覆すときは新しい ADR を書いて古いほうを「廃止」にする。

## ADR 一覧

- `0001-app-shell-capacitor.md` — アプリの器に Capacitor を採用し、3D は three.js で描く
- `0002-ui-react.md` — 画面は React と素の CSS で作る
- `0003-engines-outside-react.md` — お絵描きと 3D のエンジンは React の外に置く
- `0004-artwork-save-format.md` — 作品は端末内のファイルに、作品ごとのフォルダで保存する
- `0005-sound-synthesis-and-silent-mode.md` — 効果音はアプリ内で合成し、マナーモードは Android 側のコードで見分ける
- `0009-camera-through-web-api.md` — かめらモードは、Web の標準機能でカメラの映像を受け取り、3D の画面の後ろに敷く
- `0010-artwork-kinds-save-format-v2.md` — 作品に「種類」を持たせ、保存形式を version 2 にする
- `0011-photo-album-inside-the-app.md` — アプリで撮った写真と動画の写しを、アプリの中にも持つ(しゃしんの画面)
- `0008-web-version-on-github-pages.md` — ブラウザで使える版を GitHub Pages で公開する
- `0007-sound-follows-media-volume.md` — 音はマナーモードではなく、メディアの音量に従う
- `0006-save-pictures-with-own-plugin.md` — 写真アプリへの保存は、Android の MediaStore を使う自前のプラグインで行う
