# 作業履歴

## PC-001 投手ごとのイニング別球数と交代後の訂正

- 状態: 完了。実装PR #2 と本記録PR #3 は `develop` へ統合済み。
- 仕様: [投手ごとのイニング別球数](./specs/pitch-count-innings.md)
- 実装範囲: 各側で独立したイニング選択モーダル（1〜9回、延長10〜99回）、現在回チップの強調、現在投手と交代済み投手の回別球数表示・訂正、±ダイアログ、累計との同期、Service Worker キャッシュ更新。仕様確定に合わせ、イニング変更は−／＋操作ではなく選択モーダルとし、確定後の投球から記録する。添付画面案の濃紺・青赤2カラムを保ち、PCのダイアログ横はみ出しを防止し、320〜360pxでも訂正行を横並びにする。320px未満は縦積みとし、回の選択肢は44×44px以上、投球数訂正の「＋／−」ボタンは56×56px以上。
- 互換性: 変更前の保存データには回別情報がないため、旧累計は「イニング未設定」として保持し、利用者が必要に応じて訂正できる。
- 制約: 1〜99回、投手ごとに最大999球、各側で表示・編集できる投手は直近100人。過去履歴を最大900人分保存し、異常データは1,000人分を読込上限とする。
- 検証: `pnpm test`、`pnpm build`、旧形式・新形式・大きな破損値の保存データ移行確認、`git diff --check` が成功。最終コミット後にも `pnpm test` と `pnpm build` を再実行済み。
- 実装コミット: `c443930`（`feature/inning-pitch-count-edit`）
- UIコミット: `7eeff92`（`feature/inning-pitch-count-edit`）
- 操作サイズ・ダイアログ調整: `7ed4441`、狭幅での横並び維持: `79fcb42`（`feature/inning-pitch-count-edit`）
- デザインレビュー: 320px・360pxでの横並び、±56pxボタン、320px未満での縦積み、対象箇所の横はみ出しなしを実画面で確認。重大な残課題なし。
- 実装PR: [#2](https://github.com/refrain62/baseball-pitch-counter/pull/2)（`develop` へ統合、マージコミット `b845dc45d9b4`）
- 記録PR: [#3](https://github.com/refrain62/baseball-pitch-counter/pull/3)（本記録を含めて `develop` へ統合）
- 実装ブランチ: `feature/inning-pitch-count-edit`（統合後に削除）
- 記録ブランチ: `docs/pc-001-pitch-count-records`（本記録PRの統合後に削除）

### 表示文言・LPの追加更新

- 投手情報と交代済み投手カードの見出しを「N人目の投手」に統一し、左右どちら側でも投手の順番が分かるようにした。
- LPの説明・FAQ・構造化データ、およびカウンター内の使い方説明を、投手ごとのイニング別記録と交代後の確認・訂正に合わせて更新した。
- `pnpm test`、`pnpm build`、`git diff --check` とPR CIが成功。静的レビューで重大な指摘なし。
- 追加実装PR: [#4](https://github.com/refrain62/baseball-pitch-counter/pull/4)（`develop` へ統合、マージコミット `165d55933a9c`）

### 投手情報の文字サイズ調整

- スマートフォンの投手見出し・累計球数・状態バッジ・履歴案内・イニングチップを拡大。狭幅時の基準を見出し12px、累計14px、バッジと案内10px、回表示10px、球数12pxとし、チップを74×36pxにした。
- 320px・360pxの画面で文字の切れ・重なりとページ横はみ出しがないことを確認。独立レビューで指摘なし。
- `pnpm test`、`pnpm build`、`git diff --check`、Workers Buildsが成功。
- CSSの参照をv51、Service Workerキャッシュをv56へ更新。
- 実装PR: [#7](https://github.com/refrain62/baseball-pitch-counter/pull/7)（`develop` へ統合、マージコミット `719690ed344d`）
- 実装コミット: `6532a52`（`feature/pitcher-info-readability`）

### 投手履歴の狭幅表示修正

- 投手履歴を展開したとき、投手名や3桁の累計球数がスマートフォンのカードからはみ出す問題を修正。2列表示を維持しつつ列を縮小できるようにし、390px以下では投手名・累計・状態を縦に配置して折り返す。
- 249px・320px・360px幅で、複数の投手履歴と3桁球数を使って実画面を確認。320pxではページ幅305px・カード幅138px、360pxではページ幅345px・カード幅158pxとなり、投手見出しを含む横はみ出しなし。249pxでもページ幅234px、投手見出しは92px内に収まることを確認。
- `pnpm test`、`pnpm build`、`git diff --check` が成功。独立レビューでCritical／Highの指摘なし。
- CSS参照をv52、Service Workerキャッシュをv57へ更新。
- 実装PR: [#10](https://github.com/refrain62/baseball-pitch-counter/pull/10)（`develop` へ統合、マージコミット `e200a8f417a0`）
- 実装コミット: `90d0387`（`feature/pitcher-details-overflow`）

### 操作ボタンの文字サイズ・アイコン位置調整

- 「1球戻す」「イニング変更」「選手交代」の主ラベルを同じサイズに揃え、ラベルはボタン中央、アイコンは左側の共通位置に配置した。狭い画面では3ボタンとも同じ文字サイズへ切り替わる。
- CSS参照をv53、Service Workerキャッシュをv58へ更新。
- 最新developを取り込んだ後に `pnpm test`、`pnpm build`、`git diff --check` が成功。
- 実装PR: [#13](https://github.com/refrain62/baseball-pitch-counter/pull/13)（`develop` へ統合、マージコミット `e8ccc32919fd`）。実装コミット: `5d746f4`。
- 本番デプロイ済み（Worker version `39b7d047-31c2-43fa-9b4a-07bb752d5f9c`）。
- 作業記録PR: [#14](https://github.com/refrain62/baseball-pitch-counter/pull/14)（`develop` へ統合、マージコミット `cf5a5d589f9f`）。

### 操作ボタンの配色統一と回別履歴の縦表示

- 1塁側は青、3塁側は赤で「1球戻す」と「選手交代」の配色を統一し、回別投球チップは横スクロールせず1行ずつ縦に表示する。
- CSS参照をv55、Service Workerキャッシュをv61へ更新した。
- 実装PR [#29](https://github.com/refrain62/baseball-pitch-counter/pull/29) を `develop` へ統合し、リリースPR [#31](https://github.com/refrain62/baseball-pitch-counter/pull/31) で `main` へ反映済み。
- 主作業ツリーに残る同内容のCSS／HTML差分は#29と一致するため再実装しない。Service Worker差分はキャッシュ参照範囲修正前の内容を含むため移植しない。

## SEC-001 依存関係とブラウザ保存境界の強化

- 状態: 完了。実装PR #17とリリースPR #20は統合済みで、本番反映を確認。
- 対応範囲: Wranglerと推移依存の既知High脆弱性、パッケージ管理の再現性、破損・改変された `localStorage` による初期化停止、Service Workerの不要な応答キャッシュ、CSPとHTTPS強制。
- 依存関係: Wranglerを `4.152.0` へ更新し、上流の完全一致依存に残る `undici` をpnpm overrideで修正版 `7.30.1` へ固定。`pnpm@10.26.0` と `pnpm-lock.yaml` に統一。
- ブラウザ境界: 保存データをサイズ・既知フィールド・文字列長・数値型で検証し、Service Workerの対象を列挙済みURLへ限定。HSTSと `script-src-attr 'none'` を追加。
- 敵対的レビュー: 独立レビューで依存解決、悪性保存値、任意queryキャッシュ、ヘッダー互換性を再確認し、Critical / High / Mediumの未解消指摘なし。
- 検証: `pnpm audit --audit-level high` は既知脆弱性なし、`pnpm test` は7件成功、`pnpm build` と `git diff --check` は成功。実インストールが `wrangler 4.152.0` → `miniflare` → `undici 7.30.1` となることを確認。
- ブラウザ確認: Wranglerローカル配信で球数、イニング、投球数訂正、投手交代、名称のキーボード入力、履歴、共有QR、インストール導線、再読込後の保存を確認。コンソールのerror / warnなし。サーバー停止後もService Workerから通常画面を表示でき、左右の加算と再読込後の保存を確認。
- HTTPヘッダー確認: ローカル配信の実応答でHSTS、CSP、COOP、CORP、Permissions-Policy、nosniff、X-Frame-Options、Referrer-Policyを確認。
- 制約: 悪性 `localStorage` のブラウザ直接注入はIABの書込み制約により未実施。Node VMを使った回帰テストで、オブジェクトの暗黙数値変換を拒否して初期化が継続することを確認。
- 実装コミット: `37fff6b`（`feature/security-hardening`）
- 実装PR: [#17](https://github.com/refrain62/baseball-pitch-counter/pull/17)（`develop` へ統合、マージコミット `d47cfcaf9c6d`）
- 作業記録PR: [#18](https://github.com/refrain62/baseball-pitch-counter/pull/18)、ブラウザ検証記録PR: [#19](https://github.com/refrain62/baseball-pitch-counter/pull/19)（ともに `develop` へ統合）
- リリースPR: [#20](https://github.com/refrain62/baseball-pitch-counter/pull/20)（`main` へ統合、マージコミット `1be71ed8edd9`）
- 本番確認: `https://baseball-pitch-counter.refrain62.workers.dev/counter/` が200を返し、更新済みJavaScriptとHSTS、CSP、nosniff、X-Frame-Optionsを配信していることを確認。

## 2026-12-06 週次セキュリティ点検

- 対象: `origin/develop`（`b521acb`）と未マージPR #22 / #24。既存PRと重複する変更は行っていない。
- 依存監査: `pnpm audit --audit-level high` で、WranglerからMiniflareを介して解決される `ws 8.21.0` にHigh脆弱性 `GHSA-37g9-w4hg-h9qr` を1件確認した。
- 対応: Wranglerを `4.152.0` から `4.171.0` へ更新し、推移依存の `ws` を修正版 `8.23.1` へ更新した。実装PRは [#25](https://github.com/refrain62/baseball-pitch-counter/pull/25) とし、週次点検ではマージ・デプロイしていない。
- 静的確認: 保存データ境界、DOM更新、Service Workerの取得・キャッシュ範囲、セキュリティヘッダー、依存メタデータを確認した。Service Workerのキャッシュ名前空間は既存Draft PR #22の対象として重複対応していない。
- 検証: 対応後の `pnpm audit --audit-level high` は既知脆弱性なし、`pnpm test` は7件成功、`pnpm build` と `git diff --check` は成功。Workers Buildsも成功した。
- HTTP確認: developスナップショットのローカル応答が200を返し、CSP、HSTS、nosniff、X-Frame-Options、Referrer-Policy、COOP、CORP、Permissions-Policyを配信することを確認した。
- 制約: 利用可能なブラウザがなかったため、今回のブラウザE2Eは未実施。既存の自動回帰テストとHTTP確認を実施し、ブラウザE2Eとは区別して記録した。
- 本番反映: リリースPR [#28](https://github.com/refrain62/baseball-pitch-counter/pull/28) を `main` へ統合（マージコミット `30296692cea08ee367629e28d56492004469c022`）。Workers Builds成功後、本番URLが200を返し、主要セキュリティヘッダーと名前付きキャッシュだけを参照する更新済みService Workerの配信を確認した。

## 2026-12-12 週次セキュリティ点検

- 対象: `origin/develop`（`f64ea9f`）。未マージはService Workerキャッシュ戦略のテスト修正Draft PR #32のみで、既存UI変更との重複実装は行っていない。
- 依存監査: `pnpm audit --audit-level high` は既知脆弱性なし。`pnpm build` と主要HTTPセキュリティヘッダーの確認は成功した。
- 発見事項: PR #29でService Workerの `CACHE_NAME` をv61へ更新した一方、回帰テストがv59を固定参照していたため、`pnpm test` が6/7件成功・1件失敗となった。テストがService Workerソースの現行キャッシュ名を参照する最小修正をDraft PR [#32](https://github.com/refrain62/baseball-pitch-counter/pull/32) として分離し、修正後は7/7件、`pnpm build`、`git diff --check`、Workers Buildsが成功した。
- 敵対的レビュー: PR #32はテスト1ファイルだけの変更で、本体動作を変更せず将来のキャッシュversion更新にも追随することを確認。Critical / High / Medium / Lowの未解消指摘なし。
- ブラウザ確認: onlineで左右の増減、5回への変更、球数訂正、投手交代・履歴、チーム名と再読込復元、共有QR、インストール導線を確認。サーバー停止後も画面表示、左右加算、再読込後の保持に成功し、consoleのerror / warnなし。
- HTTP確認: ローカル配信が200を返し、CSP、HSTS、nosniff、X-Frame-Options、Referrer-Policy、COOP、CORP、Permissions-Policyを配信することを確認した。

## 2026-10-26 週次セキュリティ点検

- 結果: Critical / High / Mediumの指摘なし。依存関係、入力、DOM、保存データ、Service Worker、キャッシュ、HTTPヘッダー、外部通信を確認。
- 依存・自動検証: `pnpm audit --audit-level high` は既知脆弱性なし。`pnpm test` は7件成功、`pnpm build` と `git diff --check` は成功。
- 発見事項: Service Workerがoffline応答をCacheStorage全体から検索し、別名キャッシュの同一URL応答を採用する余地があるLow問題を確認。参照を現行 `CACHE_NAME` へ限定し、別名cache poisonの拒否と同名cache hitを実行テストへ追加。
- 敵対的レビュー: 修正後にCritical / High / Mediumの未解消指摘なし。既存キャッシュ内容を変えないためcache version v59の維持は妥当と確認。
- ブラウザ確認: online/offlineで加算、戻す、回変更、訂正、投手交代・履歴、名称、再読込復元、共有QR、インストール導線を確認。修正後もoffline表示・加算・再読込復元に成功し、consoleのerror / warnなし。
- 実装コミット: `ddf9942`（`feature/sw-cache-namespace`）
- 実装PR: [#22](https://github.com/refrain62/baseball-pitch-counter/pull/22)（Draft、`develop` 向け。週次点検ではマージ・本番反映しない）
- 継続改善: リポジトリ内CI workflowの追加と、LPのinline JSON-LDと厳格CSPの整合確認は別タスク候補。今回の再現脆弱性には含めない。

## 2026-11-09 週次セキュリティ点検

- 状態: 自動検証は完了。指定レビューモデルとブラウザ実行環境が利用できず、独立ペアレビューとブラウザE2Eは未実施。
- 重複確認: 未マージはService Workerのキャッシュ参照範囲を限定するDraft PR #22のみ。前回レビュー後から実装差分はなく、`develop` 側の変更は点検記録だけ。
- 依存・自動検証: `pnpm audit --audit-level high` は既知脆弱性なし。`pnpm test` は7件成功、`pnpm build` は成功。Wrangler `4.158.0` の更新通知はあるが、現行 `4.152.0` に既知High脆弱性は検出されていない。
- PR状態: Draft PR [#22](https://github.com/refrain62/baseball-pitch-counter/pull/22) はCLEAN / MERGEABLE、Workers Builds成功。週次点検ではマージ・本番反映しない。
- HTTP確認: Wranglerローカル配信の `/counter/` が200を返し、HSTS、CSP、COOP、CORP、Permissions-Policy、nosniff、X-Frame-Options、Referrer-Policyを確認。
- 未実施理由: 実装・テスト担当に指定された `gpt-5.6-luna` が利用可能モデル一覧になく、代替モデルを選択しなかった。IABブラウザも利用できなかった。

## PC-002 投手再登板

- 状態: 実装・独立敵対的レビュー・ローカル検証済み。Draft PR #34 のCI成功・統合待ち。
- 仕様: [投手再登板](./specs/pitcher-reentry.md)
- 実装コミット: f461117。
- 実装PR: [#34](https://github.com/refrain62/baseball-pitch-counter/pull/34)。
- 実施内容: 内部IDと現在投手参照、登板順履歴を分離。同回・別回の再登板で同一投手へ合算し、旧v3の球数・未設定分・overflowを保持。任意表示名/背番号、999球上限、100人上限時の既存投手選択に対応。
- 敵対的レビュー: 破損した空ID配列による初期化失敗を先行修正。overflow時の交代先番号ずれ、表示名とIDの切出し範囲ずれを修正。最終独立レビューでCritical / Highなし。
- 自動検証: pnpm test 13件成功、pnpm build成功、git diff --check成功。管理担当もテスト・ビルドを再実行して成功。
- 画面検証: 専用ローカル環境で1人目→新規投手→1人目へ戻り同回加算、再読み込み後の現在投手/累計維持を確認。360px幅の交代ダイアログで選択/入力/キャンセルと収まりを確認。
- 環境制約: Wrangler devはspawn UNKNOWNで起動不可のため、画面検証はNodeの静的サーバーで実施。pnpm buildはdry-run成功（ログ出力先を作業領域内へ指定）。本番デプロイは実施していない。
