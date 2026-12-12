# CLAUDE.md

## プロジェクト概要

maguro-alternative のポートフォリオサイト。HonoX (Hono ベースの SSR フレームワーク) 製。デプロイ先は Vercel と Cloudflare Workers の2系統を維持している。

## Tech Stack

- **HonoX**: ファイルベースルーティング + JSX SSR
- **Vercel Functions / Cloudflare Workers**: デプロイ先（`DEPLOY_TARGET` で切り替え）
- **Cloudflare R2**: プライベートブログ記事のストレージ
- **Tailwind CSS v4**: スタイリング（vite プラグイン経由）
- **@mdx-js/rollup**: MDX サポート（ビルド時）

## コマンド

```sh
npm run dev        # 開発サーバー（Vite）
npm run check      # typecheck + lint + test（push 前にこれ）
npm run typecheck  # tsc --noEmit
npm run lint       # ESLint（--fix は npm run lint:fix）
npm run test       # Vitest（--watch は npm run test:watch）
npm run test:e2e   # Playwright。先に npm run build:cf が要る（wrangler dev で成果物を起動して叩く）
npm run build      # Vercel 向け 2段ビルド
npm run deploy     # ビルド後 vercel deploy --prod
npm run build:cf   # Cloudflare 向け 2段ビルド
npm run deploy:cf  # ビルド後 wrangler deploy（通常は Workers Builds が main への push で実行する）
npm run smoke -- <url> [manifest]  # 本番確認。manifest を渡すとそのビルドに切り替わるまで待つ
npm run deploy:ci  # Workers Builds のデプロイコマンド。deploy → smoke → 失敗なら rollback
npm run upload-image -- <slug> <画像...>  # 記事用画像を縮小・WebP 化して R2 へ上げ、貼る Markdown を出す
npm run preview    # Cloudflare 向けビルド + wrangler dev
```

## アーキテクチャの注意点

- `vite.config.ts` はクライアントビルドとサーバービルドを `mode` で分岐している
- サーバービルドのターゲットは `DEPLOY_TARGET` 環境変数で決まる（未指定 = `@hono/vite-build/vercel`、`cloudflare` = `@hono/vite-build/cloudflare-workers`）。クライアント成果物は共通で `dist/` に出す（honox が `/dist/.vite/manifest.json` を決め打ちで読むため、この出力先は変更しない）
- デプロイは、Vercel も Cloudflare もそれぞれの Git 連携（Cloudflare は Workers Builds）で、main への push で走る。GitHub Actions はデプロイしない。Workers Builds の設定（ビルドコマンド `npm run build:cf`、デプロイコマンド `npm run deploy:ci`）はリポジトリの外、Cloudflare 側にある。`deploy:ci` は `scripts/smoke.mjs` で本番を確認し、失敗したらデプロイ前の版へ `wrangler rollback` してビルドを失敗させる。確認するルートを増やしたら `smoke.mjs` の `ROUTES` も直す
- 依存更新は Dependabot（`.github/dependabot.yml`）が PR を作る（バージョン更新は週1回、セキュリティ更新は cooldown なしで随時）。`dependabot-review.yml` が、機械的なチェック（`scripts/inspect-dep-update.mjs` と `npm audit signatures`）→ Claude のレビュー → 判定 の順に通し、パッチ・マイナーで、危険信号がなく、Claude が approve したものだけ auto-merge する（`check` が通ってから merge → デプロイ）。それ以外（inspect の失敗、`.github/workflows/` を変更する更新を含む）は `needs-review` ラベルが付き、理由がコメントされる。`dependabot.yml` の `ignore` にある `vite` と `@types/node` のメジャーは、理由（コメント参照）が解消したら手で上げて外す。機械的なチェックの危険信号は Claude の判断で覆らないようにしてある（README などに仕込まれた指示でだまされるため）。ジョブごとに権限を分けてあり、Claude や依存のコードが動くジョブに書き込み権限を渡さないこと。Claude API の認証は Workload Identity Federation（`review` ジョブの `id-token: write`）で、API キーを Secrets に置かない
- npm のレジストリは `.npmrc` で Takumi Guard（`https://npm.flatt.tech/`）に向けてある。悪性と判定されたパッケージは `403 Package blocked by security policy` で止まる（ローカル・CI・Vercel・Workers Builds 共通）。許可されたものは npm 本家へリダイレクトされるだけなので lockfile はそのまま。`npm publish` はできない（Guard は読み取り専用）
- Workers Builds は `.node-version` で Node を決める。`engines` を変えたらこちらも直す
- Cloudflare 版では `dist/` をそのまま静的アセットとして配信するので、Worker 本体（`dist/index.js`）と manifest は `build:cf` が生成する `dist/.assetsignore` で除外する
- ランタイム非依存を保つこと（`node:*` や `fs` を使わない。記事読み込みは `import.meta.glob`、外部取得は `fetch`）
- 依存の向きは `app/lib/` → `app/features/` → `app/islands/` の一方通行。逆流は ESLint が弾く
- 上記のルール（ランタイム非依存・フックの置き場所・依存の向き・Tailwind の動的クラス）は `eslint.config.js` で機械的に検査している。ルールを変えるときは設定も直す。自作ルールは `eslint-rules/` に置き、必ず `RuleTester` のテストを添える
- テストは対象ファイルの隣に `*.test.ts` で置く。画面操作の E2E だけは `e2e/*.spec.ts` に置き、Playwright で `build:cf` の成果物を相手にする（CI の `check` ジョブで smoke と一緒に走る）。外部サイトの画像と iframe は `e2e/fixtures.ts` で差し替え・遮断しているので、外部に依存するテストを足すときはそこを通す。ルートやツールを増やしたら `e2e/` と `scripts/smoke.mjs` の両方に足す。設定は `vitest.config.ts`（`vite.config.ts` は honox と build プラグインを積んでいてテストに使えないので分けてある）
- `renderTalk.ts` / `renderShinomasTalk.ts` は、実測値を REF_W 基準の比率で持ち、`unit(W)` を掛けてキャンバス座標にする。**ローカル変数は必ず px 空間（`* u` 済み）に揃えること**。REF 空間のまま持ち回ると、離れた場所で掛け忘れ・二重掛けが起きる。例外は `r / BTN_R` のような px÷REF の無次元スケール係数
- 用途の違う string は `app/lib/brand.ts` のブランド型で区別する（`ProxiedUrl` / `SourceUrl` / `CharacterSlug` / `EmblemId` / `LogoId`）。値を作れるのは各モジュールの生成関数だけで、呼び出し側で `as` を書かない
- Cloudflare Bindings（R2 等）は `c.env` 経由でアクセスする。型は `wrangler types` で生成した `worker-configuration.d.ts` を使う

### ファイルの置き場所

| 層 | 意味 | 例 |
|---|---|---|
| `app/lib/` | **素材と計算**。データ、描画エンジン、パーサ、外部取得、横断ユーティリティ | `nine/kaguraCharacters.ts`、`talk/renderTalk.ts`、`pickRandom.ts` |
| `app/components/` | **状態を持たない表示部品**。機能をまたいで使える | `layout/WaveFooter.tsx`、`card/*.tsx` |
| `app/features/<機能>/` | **画面の振る舞い**。フックと、その機能専用の UI 部品 | `talk/gesture.ts`、`nine/parts/SelectionGrid.tsx` |
| `app/islands/` | **ハイドレーション境界**。ルートが読む入口だけ | `KaguraClient.tsx` |

迷ったらこの順で判定する。

1. JSX を返さない関数・データか → はい なら 2、いいえ なら 3
2. `app/lib/` の他のファイル・サーバ（routes）・複数機能のどれかが使うか → 使うなら `app/lib/`、どれも使わないなら `app/features/<機能>/`
3. フック（クライアント状態）を持つか → 持たないなら、機能をまたいで使えるか次第で `app/components/` か `app/features/<機能>/parts/`。持つなら 4
4. ルートが直接描画する入口か → はい なら `app/islands/`、いいえ なら `app/features/<機能>/`

`app/lib/` と `app/features/` の線はフックの有無ではなく「素材・計算」か「画面の振る舞い」か。実際 `app/features/` にはフックを使わないファイルも多い。

2 の「lib から使われるか」だけは判断ではなく強制で、`app/lib/` は `app/features/` を import できない（ESLint）。lib の誰かが必要とするものは lib に置くしかない（例: `lib/nine/types.ts` は `lib/nine/canvasDownload.ts` と `lib/gacha/logic.ts` から使われている）。

共有部品を `app/islands/` に置くと、それ自体が別のハイドレーション境界になってバンドルが増え、状態が分断される。

## ブログシステム

- 公開記事: `app/content/posts/*.md` に Markdown を置く
- プライベート記事: 別のプライベートリポジトリで管理 → GitHub Actions が R2 へアップロード → `/private/*` ルートで Basic 認証付きで配信
- 記事の画像: リポジトリに入れず `npm run upload-image -- <slug> <画像...>` で R2（`maguro-blog-images`）へ上げ、`https://images.maguro-alternative.com/...` を記事に貼る
- 詳細は `docs/blog-system.md` を参照

## 環境変数 / シークレット

| 名前 | 用途 | 設定方法 |
|------|------|----------|
| `PRIVATE_PASSWORD` | プライベートブログの Basic 認証パスワード | `wrangler secret put PRIVATE_PASSWORD` |

## やってはいけないこと

- `app/islands/` と `app/features/` 以外でクライアントサイドの状態管理をしない
- `wrangler.jsonc` に秘密情報を直接書かない（Secrets を使う）
- コードのコメントにはwhy notのみを書く。
- Tailwind のクラス名を文字列結合で組み立てない（`bg-${color}-700` は v4 の JIT が拾えない）。可変にしたい場合は完全なクラス名を持つトークンを用意する（例: `app/features/talk/theme.ts`）。`local/no-dynamic-tailwind-class` が検査する
