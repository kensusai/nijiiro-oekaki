# CLAUDE.md

このファイルは、Claude Code (claude.ai/code) がこのリポジトリで作業する際のガイドです。

## プロジェクト概要

**nijiiro-oekaki** — 5〜6才以上の子ども向けお絵描きアプリ「にじいろおえかき」。指で描いた絵が立体になり、回す・動かす・並べるで遊べる。

- 概要は `docs/project-overview.md`、要件は `docs/requirements.md`(要件ID `REQ-xxx`)。実装判断はこの2つを根拠にする。
- `design/reference/sample.html` は参考のサンプル。仕様の根拠にしない。
- 動作確認の実機は Android スマホのみ。iOS はシミュレータで確認する。

検出された技術スタック: **React + TypeScript + Vitest**

## 設計の決まり(docs/architecture.md の要約)

- 技術: TypeScript + Vite + React + three.js を Capacitor 9 で Android / iOS アプリにする。選定理由と未選定の項目は `docs/tech-stack.md`。新しい依存を足す前にここと照合し、方針に無いものは先に提案する。
- 依存方向: `app → features → engine → core`、`features → platform → core`、`features → ui`。逆向きと、機能どうしの直接 import は禁止。
- `@capacitor/*` は `src/platform/` だけ、`three` は `src/engine/stage/` だけで import する。`src/core/` は React・three.js・Capacitor・DOM を使わない。
- 指の座標・描画中の線・毎フレームの更新を React の状態に入れない(エンジンの中で持つ)。
- 通信をするコードや SDK を入れない(例外は、ブラウザ版が自分のファイルを読み込んで控える `public/sw.js` だけ。`docs/adr/0008`)。
- 設計に関わる変更は、実装前に `docs/adr/` に ADR を書く。

## 技術スタック


## ディレクトリ構成

- `android/` — Capacitor が作る Android のプロジェクト(`npm run android:sync` で Web の成果物を反映する)
- `ios/` — Capacitor が作る iOS のプロジェクト(`npm run ios:sync` で Web の成果物を反映する。ビルドの手順は `docs/deployment.md`)
- `public/` — ブラウザ版のためのファイル(アイコン、マニフェスト、サービスワーカー)。ビルドでそのまま成果物に入る
- `src/` — アプリのコード。中の構成と依存方向は `docs/architecture.md`
- `tests/` — リポジトリ全体の決まりのテスト
- `design/mockups/` — デザインモック(B2案が仕様)。`design/reference/sample.html` は参考のサンプルで仕様ではない
- `docs/` — 要件・設計・プラン

## 開発コマンド

Node 24 を使う(`mise.toml` で固定)。mise のシェル連携が効いていない環境では、各コマンドの前に `mise exec --` を付ける。

- インストール: `npm install`
- 開発サーバー: `npm run dev`
- ビルド: `npm run build`
- テスト: `npm run test`
- テスト(1ファイル): `npx vitest run <path/to/file.test.ts>`
- Lint: `npm run lint`
- フォーマット(自動修正): `npm run format`
- 型チェック: `npm run typecheck`

変更を終える前に、lint・型チェック・テスト・ビルドの4つを通す。

## テスト

Vitest を使う。テストは対象の隣に `*.test.ts` として置く。リポジトリ全体の決まり(依存方向など)のテストは `tests/` に置く。

- テスト: `npm run test`
- テスト(1ファイル): `npx vitest run <path/to/file.test.ts>`

## 開発ワークフロー

このプロジェクトでは、以下の順序で開発を進めます。

1. **プロジェクト概要** — 何を・誰のために・なぜ作るのかを整理し、AIエージェントの前提知識をつくる(手順: `skills/project-overview/SKILL.md` / 成果物: `docs/project-overview.md`)
2. **要件定義** — 機能要件・非機能要件・スコープ外を docs/requirements.md に整理し、以降の設計とタスクの根拠をつくる(手順: `skills/requirements-definition/SKILL.md` / 成果物: `docs/requirements.md`)
3. **アーキテクチャ設計** — レイヤー構成・依存方向・モジュール分割を決め、ADR運用を始める(手順: `skills/architecture-design/SKILL.md` / 成果物: `docs/architecture.md`)
4. **技術選定** — 言語・フレームワーク・DB等の選定理由と不採用案を docs/tech-stack.md に明文化する(手順: `skills/tech-selection/SKILL.md` / 成果物: `docs/tech-stack.md`)
5. **機能設計** — 要件を機能・画面・APIに落とし、docs/functional-design.md に整理する(手順: `skills/functional-design/SKILL.md` / 成果物: `docs/functional-design.md`)
6. **CI構築** — lint・テスト・ビルドを自動実行するCIパイプラインを構築し、方針を docs/ci.md に整理する(手順: `skills/ci-construction/SKILL.md` / 成果物: `docs/ci.md`)
7. **フロントエンド開発** — 画面設計・コンポーネント・state管理・a11yなどフロントエンド実装ルールに沿って開発する(手順: `skills/frontend-development/SKILL.md` / 成果物: `docs/frontend.md`)
8. **デプロイ** — 環境・リリース手順・ロールバックを docs/deployment.md に整理し、誰でも同じ手順でリリースできる状態にする(手順: `skills/deployment/SKILL.md` / 成果物: `docs/deployment.md`)

実装に着手する前に、該当フェーズの docs と `skills/` の手順書を確認してください(前のフェーズで決めたことが実装の前提になります)。成果物ドキュメントが存在しない場合は、該当フェーズの SKILL.md に従って先に作成してください。

## AIエージェントへの注意事項

- 再利用可能なタスク手順書は `skills/` にあります。該当する SKILL.md があれば従ってください。
- 作業中に気づいた範囲外の問題(別のバグ・重複・古いパターン)は、その場で直さず `docs/review-findings.md` に追記する(`skills/codebase-review/SKILL.md` の手順がこの一覧を読んで1件ずつ解消するため。形式は同スキルの「指摘一覧の形式」)。
- スラッシュコマンドは `.claude/commands/` にあります(`/guide`, `/review`, `/codebase-review`, `/test`, `/design`)。コマンドの無いスキルは `.claude/skills/` の入口から使えます(`/refactor` など)。入口に迷ったら `/guide`。
- **このリポジトリを古いまま放置しない。** 依存ライブラリ・言語/ランタイムのバージョン・古いパターンの最新化は、`docs/plans/modernize/PLAN.md` があればそれに従って `/plan-next` で1タスクずつ進める。無い場合、EOL間近のランタイムや大きく遅れた依存に気づいたら `agent-ready modernize` によるプラン生成を提案する。更新は必ず検証とセットで行い、破壊的変更を含むメジャー更新は1つずつ切り戻せる単位で行う。
- 生成ドキュメント・skills への気づき(誤り・曖昧・不足・あると良いスキル)は、`skills/feedback/SKILL.md` の形式で `docs/agent-ready-feedback.md` に記録する。スキルが無い技術に出会ったら、ローカルスキルを起案して new-skill として記録してよい。

## 禁止事項

- 秘密情報・認証情報・`.env` ファイルはコミットしない(履歴に残ると取り消せない)。
- lockファイルと生成物は手で編集しない(次のインストールや生成で上書きされる)。パッケージマネージャやジェネレータ経由で更新する。
- テストや Lint の失敗は、無効化・スキップせず原因を直す(無効化すると問題が見えないまま残る)。ルール自体が不要だと考えるなら、理由を添えて提案する。
- 新しい依存を足すときは、必要な理由を示す(保守の負担と供給網のリスクが増えるため)。
