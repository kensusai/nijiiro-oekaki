# 0004: 作品は端末内のファイルに、作品ごとのフォルダで保存する
- ステータス: 採用
- 日付: 2026-12-28
## コンテキスト(なぜ判断が必要か)
作品はアプリの終了・更新で消えてはならない(REQ-040)。保存の形は、後から変えると既存の作品を読めなくなるので、最初に決めて記録する。
## 決定(何をどうするか)
アプリ専用領域(Capacitor の `Directory.Data`)に、次の形で保存する。

```
works/<作品ID>/meta.json   … { version, id, createdAt, updatedAt, shape }
works/<作品ID>/paper.txt   … 絵(1024×1024 の PNG を data URL の文字列にしたもの)
works/<作品ID>/thumb.txt   … 一覧用の小さい絵(同じく data URL)
draft.json                 … 描きかけ { version, artworkId, shape, paper }
settings.json              … 設定 { version, music }(music は曲の名前か null)
plaza.json                 … ひろば { version, pieces: [{ artworkId, u, v }], background }
```

- `meta.json` を最後に書く。`meta.json` が無い・読めないフォルダは一覧に出さない(書きかけで止まった作品を見せないため)。
- ひろばの位置 `u`(左 -1 〜 右 1)と `v`(手前 0 〜 奥 1)は、床に対する割合で持つ。画面の向きや大きさが変わっても並びが保たれる。決まりは `src/core/plaza.ts`。
- `version` は 1。形を変えるときは番号を上げ、古い番号の読み方を残す。
- 保存の決まりは `src/core/artworkStore.ts` に置き、ファイルの読み書きは `src/platform/fileStore.ts` の窓口を通す。開発時のブラウザとテストでは、同じ窓口の別の実装を使う。
## 検討した代替案(採用しなかった案と理由)
- IndexedDB / localStorage — WebView 内の保存領域は OS の都合で消されることがある(`docs/tech-stack.md`)。
- PNG をバイナリのファイルで保存 — 読み書きのたびに base64 との変換が要る。絵は 1 枚数百 KB なので、文字列のまま保存しても困らない。
- 全作品を 1 つのファイルにまとめる — 1 作品の保存で全体を書き直すことになり、途中で止まると全部を失う。
## 影響(この決定で生じるトレードオフ)
- data URL は元の PNG より約 33% 大きい。
- 立体の形状は保存しない(開くたびに絵から作り直す)。立体化の処理を変えると、既存の作品の立体の見た目も変わる。
