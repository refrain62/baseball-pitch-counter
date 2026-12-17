# Deploy

本番: https://baseball-pitch-counter.refrain62.workers.dev/

## Cloudflare Workers Builds

1. Cloudflare Dashboard → **Workers & Pages**
2. **Create application** → **Import a repository**
3. GitHubの `refrain62/baseball-pitch-counter` を選択
4. Production branch: `main`
5. Build command: 空欄
6. Deploy command: `pnpm run deploy`
7. Save and Deploy

`package.json` でWranglerを完全一致バージョンに固定し、`pnpm-lock.yaml` をコミットする。依存関係は `pnpm install --frozen-lockfile` で再現する。

## ローカル確認

```bash
pnpm install --frozen-lockfile
pnpm run dev
```

## 更新

変更は `develop` 起点の専用ブランチで実装・検証し、PR経由で `develop` へ統合する。本番反映は `main` 宛てのリリースPRを作成し、独立レビュー・`pnpm test`・`pnpm build`・必要なCIの成功を確認してからマージする。`main` へ直接コミット・pushしない。

`main` のマージ後はCloudflare Workers Buildsの成功に加え、公開LP・カウンターとJS/CSS/Service Workerの内容をリリース候補と照合して反映を確認する。アプリ自体のビルド工程はない。
