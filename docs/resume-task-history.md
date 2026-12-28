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

## 2026-12-21 週次セキュリティ点検

- 対象: `origin/develop`（`508cb93`）。点検開始時に未マージPRはなく、前回のテスト修正PR #32はdevelopへ統合済み。既存の未コミット変更を保持し、機能別の専用worktreeで対策を分離した。
- 依存監査: `pnpm audit` でModerate脆弱性 `GHSA-rfgr-cjwv-66j6` を1件確認。経路はWrangler→Miniflare→Sharp→semver `7.8.5`。Sharpの既存許容範囲内でsemverを修正版`7.8.6`へ再解決し、lockfileだけを変更するDraft PR [#42](https://github.com/refrain62/baseball-pitch-counter/pull/42) を作成した。修正後の監査は0件、テスト41件・ビルド・差分検査・CIは成功。
- 保存データ境界: 起動時の`savedGames`が件数上限と各snapshot構造を検証せず、破損履歴の閲覧例外や過大処理につながるLowを独立レビューで確認。`MAX_SAVED_GAMES`上限、既存バックアップ検証の適用、不正履歴の安全な除外、正常履歴維持の回帰テストをDraft PR [#43](https://github.com/refrain62/baseball-pitch-counter/pull/43) として分離した。初回実装の既存8件回帰を検出して修正し、最終テスト43件・ビルド・差分検査・CIは成功。
- 敵対的レビュー: Critical / High / Mediumなし。上記の新規Low 1件を#43で対策。LPのinline JSON-LDと厳格CSPの不整合は2026-10-26からの既知Lowであり、今回の新規対策には含めない。
- HTTP確認: ローカル配信が200を返し、CSP、HSTS、nosniff、X-Frame-Options、Referrer-Policy、COOP、CORP、Permissions-Policyを配信することを確認した。
- 制約: 利用可能なブラウザがなく、今回のブラウザE2Eは未実施。実装PR #42 / #43はDraftのまま、週次点検ではマージ・本番反映していない。

## 2026-12-28 週次セキュリティ点検

- 対象: `origin/develop`（`523eec2`）。前回点検対象からの差分は週次点検記録のみで、実装コードに変更はない。未マージのDraft PR #42 / #43と重複する対策は行っていない。
- 依存監査: `pnpm audit` はModerate 1件（`semver 7.8.5`、`GHSA-rfgr-cjwv-66j6`）を検出した。修正版`7.8.6`への更新は既存Draft PR #42の対象であり、新規PRは作成していない。
- 自動検証: `pnpm test` は41件成功、`pnpm build` とHTTP 200の確認は成功した。CSP、HSTS、nosniff、X-Frame-Options、Referrer-Policy、COOP、CORP、Permissions-Policyの配信を確認した。
- 敵対的レビュー: Critical / High / 新規Mediumなし。起動時の保存履歴検証不足は既存Draft PR #43と重複し、LPのinline JSON-LDと厳格CSPの不整合は既知Lowのため、新規対策PRは不要と判断した。
- 制約: ブラウザ接続を利用できず、今回のブラウザE2Eは未実施。実装PR #42 / #43はDraftのまま、週次点検ではマージ・本番反映していない。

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

- 状態: 実装・独立敵対的レビュー・ローカル検証・CI完了。2026-12-17（日本時間）にdevelopへ統合済み。
- 仕様: [投手再登板](./specs/pitcher-reentry.md)。
- 実装PR: [#34](https://github.com/refrain62/baseball-pitch-counter/pull/34)。実装コミットf461117、マージa53edf67121a42ce4568a68ca1a08fcbb7d2faba。
- 実施内容: 内部IDと現在投手参照、登板順履歴を分離。同回・別回の再登板を同じ投手へ合算し、旧v3の球数・未設定分・overflowを保持。任意表示名/背番号、999球上限、100人上限時の既存投手選択に対応。
- 敵対的レビュー: 破損した空ID配列による初期化失敗を先行修正。overflow時の交代先番号ずれ、表示名とIDの切出し範囲ずれを修正。最終独立レビューでCritical / Highなし。
- 自動検証: pnpm test 13件成功、pnpm build dry-run成功、git diff --check成功。管理担当も再実行して成功。
- 画面検証: 1人目→新規投手→1人目へ戻って同回加算、再読込後の現在投手/累計維持、360px幅の交代ダイアログを確認。

## PC-003 試合結果保存・履歴訂正・共通選手登録

- 状態: 実装・独立敵対的レビュー・ローカル検証・CI完了。2026-12-17（日本時間）にdevelopへ統合済み。
- 仕様: [試合保存](./specs/game-results.md)。
- 実装PR: [#36](https://github.com/refrain62/baseball-pitch-counter/pull/36)。独自コミット9128d15（実装）・e7b0910（テスト）、マージbe80e990210f975f204f22d2330f347106840962。
- 実施内容: 試合日/チーム/任意スコア/メモと投手別回別記録を終了保存して次試合へ移行。進行自動保存、共通選手IDによる先発/救援の試合間再利用・左右入替、履歴の閲覧/明示訂正、JSONバックアップ書出し/復元に対応。
- 記録保護: 日付不明旧データはnull保持。容量不足・検証エラーでは既存データを維持。全リセットは現在試合だけを初期化し、履歴と登録簿を保持。試合100件・登録選手1000件・入力JSON2MBの上限で新規保存/登録を拒否し、古い記録は自動で捨てない。
- 敵対的レビュー: 不完全backupの保存破損、巨大イニング値の配列拡張、球数/ID/配列長不整合、救援投手の再利用不可、左右入替の衝突、上限超過、リセット時の登録候補増殖を修正。最終Critical / Highなし。Lowの文字数/ID trim検証も解消。
- 自動検証: pnpm test 28件成功（既存13＋新規15）、pnpm build dry-run・git diff --check成功。管理担当も最終再実行して成功。
- 画面検証: 投手名/背番号登録→試合保存→次試合→反対側で再利用→再読込、履歴の球数1→2の明示訂正、閲覧/訂正見出しと入力ラベルを確認。360px指定時document幅345/scroll幅345/dialog幅307、console errorなし。

## PC-004 同日投球数合算・日次上限

- 状態: 実装・独立敵対的レビュー・ローカル検証・CI完了。2026-12-17（日本時間）にdevelopへ統合済み。
- 仕様: [同日合算・日次上限](./specs/daily-pitch-limits.md)。
- 実装PR: [#37](https://github.com/refrain62/baseball-pitch-counter/pull/37)。独自コミット0f4ccac（実装）・ee9083c（テスト）、マージad924749ff88b4e52b38114a442c0e7b706522e9。
- 実施内容: 現在試合の日付と一致する全保存試合＋進行中を共通選手IDで合算。固有投手記録だけを走査し、再登板・保存/次試合・左右入替で二重計上しない。当日合計は999球に丸めず、日付不明/識別不能な記録は除外を注記し不完全集計では残り不明と表示。
- 上限設定: 選手ごとに任意の日次上限（1〜99999球、未設定は上限なし）。到達と超過を区別し、超過後も実投球を記録。投球開始後も設定・変更・解除可能。旧PC-003バックアップは上限なしとして復元でき、新設定も書出し/再読込/復元で保持。
- 敵対的レビュー: 日付null/overflow欠損の無注記除外、破損した個別球数、初期選択/新規登録/投手交代での上限保存失敗時の状態変更を修正。全UI経路で候補データを保存してから反映し、最終Critical / Highなし。初回修復警告、単位位置、超過時残り表現も調整。
- 自動検証: pnpm test全41件成功（PC-004新規13件）、pnpm build dry-run・git diff --check成功。独立レビュアーもPC-004テスト13件成功を確認。依存未導入によるbuild失敗はpnpm install --frozen-lockfile後に解消し、Wrangler4.171.0で成功。
- 画面検証: 第1試合45球保存→同日第2試合20球で当日65/上限70/残り5、25球への訂正で70到達、追加1球で71超過後も記録継続。投球後に上限80へ変更し再読込で71/残り9維持。360px指定時document/scroll幅345、console errorなし。
- アセット: JS53・CSS59・Service Worker cache65で同期。

## PC-002〜PC-004 共通運用記録

- 記録PR: [#35](https://github.com/refrain62/baseball-pitch-counter/pull/35)。仕様・台帳・アーキテクチャ・検証/レビュー記録のみを含み、実装コードは含めない。
- ブランチ運用: 元ワークツリーの未コミット変更を保持し、develop起点の専用worktreeを機能ごとに作成。マージ承認待ちの間は検証済み前提コミットを取り込み、後続の独自コミットとレビューを分離。ユーザーの順次マージ承認後、レビュー/CI成功を確認して#34→#36→#37の順で統合した。mainへの変更や手動の本番デプロイは行っていない。
- 環境: Wrangler devがspawn UNKNOWNで起動不可だったため、画面検証は専用ポートのローカル静的Nodeサーバーで実施。buildのWranglerログ出力先は作業領域内へ指定。依存導入ではネットワーク制限を除いて固定ロックファイルで導入した。

## LP-001 LPの機能説明更新

- 状態: 実装・検証・独立敵対的レビュー・CI完了。2026-12-17（日本時間）に実装PR #38をdevelopへ統合済み。
- 仕様: [LP機能説明の更新](./specs/lp-game-features.md)。
- 実装PR: [#38](https://github.com/refrain62/baseball-pitch-counter/pull/38)。実装コミット0bf06ea、マージ5b1f224180ce0ea777d8f5a0186212dc659057c5。
- 監査結果: PC-002〜PC-004の実装後もLPは交代時に次投手を0球から開始する旧説明が残り、再登板・試合保存・同日合算の案内が不足していた。
- 実施内容: public/index.htmlの導入文、ナレッジ、利用例、FAQ、meta description/OG/Twitter、WebSite/WebApplication/FAQPageの構造化データを同期。保存済み試合と進行中の同日合算、同じ登録選手を選ぶ条件、任意上限と超過後も記録可能、日付不明除外、現在試合だけのリセット、端末内保存、JSON復元先置換とURL共有/自動同期なしを説明した。
- 敵対的レビュー: 上限を無制限整数に読める表現を修正し、進行中球数も含むことを明記。FAQ再生成時の既存WebSite/WebApplication欠落を修正。最終独立レビューでCritical / Highなし。
- 検証: pnpm test 41件、pnpm build dry-run、git diff --check成功。JSON-LD2ブロックでWebSite/WebApplication/FAQPageの全3種を保持し、可視FAQ13件と質問/回答が完全一致。新機能featureListも管理担当・独立レビュアーが確認。
- 変更範囲: 実装PRはpublic/index.htmlだけ。CSS/JS/画像/カウンター動作/パッケージは変更していない。元ワークツリーの未コミット変更も保持。
- 運用: 機能完了時のLP本文・FAQ・meta/OG/Twitter/JSON-LD照合をdocs/SEO.mdに追加。仕様・台帳・レビュー記録は実装と別の記録PRへ分離する。

## REL-001 再登板・試合保存・同日合算・LP更新の本番反映

- 状態: 2026-12-17にmain統合・Cloudflare Workers本番デプロイ・公開内容照合まで完了。
- ユーザー指示: mainへマージしてデプロイする明示承認に基づくリリース。
- リリースPR: [#40](https://github.com/refrain62/baseball-pitch-counter/pull/40)。release/pitcher-games候補c1ab0b1a173eca995d0a57183ef6c447af1cb1f6、mainマージ32325b9e98413d4240757e1177b8fdad6cfa06f8（2026-12-17 13:15:16 UTC）。
- 内容: PC-002再登板、PC-003試合保存/履歴訂正/共通選手/バックアップ、PC-004同日合算/任意日次上限、LP-001機能説明更新と関連仕様/テスト/記録。候補ツリーは検証済みdevelop 2ce9492と完全一致。mainの既存リリース履歴を候補へ統合して競合なしを確認。
- 独立レビュー: mainとの差分19ファイルは対象機能・LP・テスト・文書だけ。依存/lock/Wrangler設定変更なし。Worker名・配信先・旧v3保存キー/バックアップ形式維持・JS53/CSS59/SW cache65同期を確認し、Critical / High・リリース阻害事項なし。
- ローカル検証: 固定ロックファイルで依存を導入し、リリース候補でpnpm test全41件、pnpm build（Wrangler4.171.0 dry-run）、git diff --check成功。
- CI/デプロイ: リリース候補のWorkers Builds成功後mainへマージ。mainコミットの[本番Workers Builds](https://dash.cloudflare.com/0ce8bfca3ab57458c19293f4dcb52e76/workers/services/view/baseball-pitch-counter/production/builds/983fd523-90bc-48a7-99c7-1739bfdb2b8c)成功を確認。設定済みの自動デプロイを利用し、重複する手動deployは行っていない。
- 公開照合: [LP](https://baseball-pitch-counter.refrain62.workers.dev/)・[カウンター](https://baseball-pitch-counter.refrain62.workers.dev/counter/)・JS53・CSS59・SW65がすべてHTTP 200。改行コードをLFへ正規化したSHA-256でリリース候補との完全一致を確認。反映前はJS49・新LP機能説明/日次上限UIなし、反映後は新内容へ切り替わった。
- 公開ファイルSHA-256: LP 725dbae29ad98612a638ee062dd2b53957acfda3ca79bbc6c6885828048c20aa、counter ad14faa981584cede2d5975fa6c0a039b7a4f0bf58b287ab321d19d0c7ce405d、JS53 249b47f705ee1fadbf2a90684da2c094c09cf1c8566da0ece09c389261ce1ce1、CSS59 2fb1db4e47539bf33fa34e3abb52d5699f5a15dbe893f8db129ef65d6151f696、SW65 2c03de12dd9fa9ac194dfea15ffe43f833350fd3b178189453f77d833081815e。
- 運用: 元ワークツリーの未コミット変更は保持し、mainへの直接コミット/pushや強制pushは未実施。本記録は文書だけの別PRでdevelopへ統合する。DEPLOY.mdの旧main直接push手順をPR経由のリリース手順へ更新。
