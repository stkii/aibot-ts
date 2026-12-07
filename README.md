# AIbot-ts

<a href="https://www.typescriptlang.org" target="_blank"><img src="https://img.shields.io/badge/TypeScript-3178C6.svg?logo=typescript&logoColor=white&style=flat" alt="TypeScript-Badge"></a>

会話をすることができる Discord BOT です。メンションすると返事をしてくれるほか、`/talk` コマンドで質問用のスレッドを立ててやり取りすることもできます。

## Features

### メンションで話しかける

チャンネルで BOT をメンションすると、返答します。そのユーザーが過去に送った直近 20 件の発言を踏まえて答えます。

### `/talk` でスレッドを立てて質問する

テキストチャンネルで `/talk` を実行すると、テキストを入力するモーダルが開きます。送信するとスレッドが作成され、その中で会話を続けることができます。他の人が書き込むことも可能です。

## Characteristics

### エージェント

BOT の中には、数学・法律・自然科学・歴史・プログラミングの 5 人のエージェントが設定されています。最初は窓口となる一般モデルがメッセージを受け取り、専門的な質問は適した専門家に引き継ぎます。雑談や相談には一般のモデルがそのまま答えます。

### 長期記憶

メンションでの会話中に、BOT はあとで役立ちそうなことを自分で記憶します。次に話しかけたときには、そのメッセージに関係のある記憶を思い出して返事に活かします。

**次の点に注意して、個人情報や機密事項は書かないようにしてください。**

- 記憶を保存しても、BOT は知らせないことがあります。
- 記憶は DB に保存され、管理者は閲覧することが可能です。また、会話の返答を通じて周りの人に知られることがあります。

自分について BOT が記憶していることは、次のコマンドで確認・削除できます。**結果は自分にしか表示されません**。

| コマンド | 内容 |
| --- | --- |
| `/memory-list` | 自分についての記憶を 15 件ずつ表示します。ボタンでページをめくれます。 |
| `/memory-forget id` | 記憶を 1 件削除します。入力中に候補が表示されます |
| `/memory-forget-all` | 自分についての記憶と、メンションで送った発言の履歴をすべて削除します。 |

**記憶の削除はコマンド経由でのみ可能です。会話で「忘れて」と頼んでも消えません。** また、`/memory-forget-all` で記憶を全削除しても、`/talk` のスレッドでの発言とログは消えません。

### サーバー管理者向けの設定

サーバーにおいて、管理者権限を持つメンバーは、`/settings-` で始まるコマンドで BOT の設定を変更できます。

**キャラクター設定**：ボットの名前・性格・口調・一人称などを、サーバーごとに決められます。設定しない場合は、デフォルト設定が使用されます。キャラクター設定はメンションでの会話と `/talk` のスレッドの両方に反映されます。

| コマンド | 内容 |
| --- | --- |
| `/settings-persona-show` | 今のキャラクター設定を表示します |
| `/settings-persona-edit` | 入力フォームを開いてキャラクター設定を編集します（2000 文字まで） |
| `/settings-persona-reset` | デフォルトのキャラクターに戻します |

**反応するチャンネル**：メンションに反応するチャンネルを設定できます。設定しない場合、すべてのチャンネルで反応します。スレッドは、個別の設定がなければ親チャンネルの設定に従います。すべてのチャンネルをまとめて切り替えると、個別の設定は消えてしまい、元に戻せません。`/talk` で作ったスレッドは、この設定に関係なく返答します。

| コマンド | 内容 |
| --- | --- |
| `/settings-channels-set channel` | 選んだチャンネルの設定を、「反応する」「反応しない」「全体の設定に合わせる」（スレッドでは「親チャンネルに合わせる」）から選びます。 |
| `/settings-channels-enable-all` | すべてのチャンネルで反応するように戻します。 |
| `/settings-channels-disable-all` | すべてのチャンネルで反応しないようにします。 |
| `/settings-channels-list` | 今の設定を一覧表示します |

**記憶の管理**：サーバー内のすべての記憶を確認・削除できます。

| コマンド | 内容 |
| --- | --- |
| `/settings-memory-list [user]` | 記憶を 15 件ずつ表示します。`user` を指定すると、その人についての記憶だけを表示します。 |
| `/settings-memory-add content` | サーバー共通の記憶を追加します（500 文字まで）。よく似た共通の記憶があると、上書きします |
| `/settings-memory-delete id` | `id` を指定して記憶を 1 件削除します。 |
| `/settings-memory-purge user` | 指定した人についての記憶と、その人がメンションで送った発言の履歴をすべて削除します。 |

**使用量**：`/usage` で、このサーバーでボットが使ったトークン数を確認できます。時間ごと（今日）または日ごと（今週・今月）のグラフ、会話と記憶の検索・保存それぞれの合計、よく話しかけている人の上位 5 人が表示されます。

## Prerequisites

- Node.js >= 24
- pnpm
- OpenAI API Key

## Set up

### 1. BOT を作成する

1. [Discord Developer Portal](https://discord.com/developers/applications) でアプリケーションを作成します。
2. 「Bot」タブでトークンを発行し、控えておきます。
3. 同じ「Bot」タブで **Message Content Intent** を有効にします。
4. 「OAuth2」タブの URL Generator で、スコープに `bot` と `applications.commands` を選びます。権限は次のものを付けてください。
   - View Channels
   - Send Messages
   - Send Messages in Threads
   - Create Public Threads
   - Read Message History
5. 生成された URL を開いて、BOT をサーバーに招待します。

### 2. インストールと設定

```bash
git clone https://github.com/stkii/aibot-ts.git
pnpm install
cp .env.sample .env
```

`.env` を開いて、次の 3 つを設定してください。

| 変数 | 内容 |
| --- | --- |
| `DISCORD_TOKEN` | 手順 1 で発行した BOT のトークン |
| `DISCORD_GUILD_ID` | BOT を使用するサーバーの ID。 |
| `OPENAI_API_KEY` | OpenAI API Key |

それ以外の設定は省略できます。詳細はファイル内のコメントを参照してください。

### 3. スラッシュコマンドの登録

```bash
pnpm deploy-commands
```

コマンドは `DISCORD_GUILD_ID` のサーバーにだけ登録されます。**コマンドを追加・変更したときは、もう一度実行してください。**

### 4. BOT の起動

```sh
pnpm start
```

## Docker

Docker での動作方法です。`.env` を設定したら、次を実行してください。

```sh
mkdir -p data logs
docker compose build
docker compose run --rm bot node --import tsx scripts/deploy-commands.ts  # コマンドの登録
docker compose up -d                                                      # 起動
```

停止は `docker compose down` です。コードを更新したときは、`build` からやり直してください。DB とログは `./data` と `./logs` に残ります。
