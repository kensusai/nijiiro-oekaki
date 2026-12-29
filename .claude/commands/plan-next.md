---
description: プランの次の未完了タスクを1つ実行する
---

プランの次の未チェックタスクを**1つだけ**実行してください。対象プラン: $ARGUMENTS(省略時は `docs/plans/` 配下で未完了タスクが残る最初の PLAN.md)

`skills/execute-plan/SKILL.md` を読み、その手順とルールに従ってください。1タスクを終えたら停止して報告し、次のタスクには進みません。

進捗の確認は `agent-ready plan status`。連続実行したい場合は `/plan-all`(最後まで)か Claude Code の `/loop /plan-next` が使えます。
<!-- agent-ready:content-hash 16b94c03a012 -->
