# Telegram setup

Use a private sandbox bot and controlled chats. Obtain a token via [BotFather](https://t.me/BotFather). Identify the numeric group or private chat ID from an authorized test update. Preserve negative group IDs. Use a different private staff chat and keep it off the reporting allowlist. Tell participants that submitted text and media are processed by AI and authorized reviewers. Pin the notice before inviting anyone.

Enable ordinary group messages only where the bot has explicit consent. Check [Telegram privacy mode](https://core.telegram.org/bots/faq#what-messages-will-my-bot-get). The bot may need administrator access or privacy mode disabled and a fresh invite. Grant the minimum necessary permissions.

Set the five Telegram variables in [Environment](ENVIRONMENT.md). Choose a distinct, unpredictable webhook secret. Set `NEXT_PUBLIC_APP_URL` to an HTTPS deployment or a temporary HTTPS tunnel forwarding to localhost port 3000. Keep public tunnels away from real data. Use the same bot token and secret at both ends.

```sh
npm run telegram -- register
npm run telegram -- inspect
npm run telegram -- remove
```

Run remove only to decommission the endpoint or before switching to a different consumer. A bot supports one webhook. Do not poll concurrently. The registration script targets `/api/webhooks/telegram` and requests message updates. It prints status without tokens. The [Bot API](https://core.telegram.org/bots/api#setwebhook) sends the secret in a dedicated header.

In privacy mode send `/report@YourBotUsername details`, then reply to the bot with a pin or send `/location@YourBotUsername landmark`. Check progress with `/status@YourBotUsername`. Set `TELEGRAM_BOT_USERNAME` to match the registered bot. Updates from outside the allowlist are acknowledged and ignored.

### When the bot stays silent

In a group with privacy mode enabled, start with `/help@YourBotUsername`. Use Telegram’s **Reply** on the bot message to attach the photo and its `/report@YourBotUsername` caption together. For GPS, use **Reply** on the acknowledgement before sharing the pin. For text, use `/location@YourBotUsername` followed by the landmark. Sending an unrelated photo or pin to the group can leave the webhook with no update to process. Check the reporting allowlist, bot username and webhook status before changing permissions. Use one fictional report at a time.

### Commands and attachments

- `/start`, `/help` and an empty `/report` explain the flow. Ordinary messages and `/report details` create reports.
- Attach a photo, Ogg voice message, supported audio, image document or PDF. Each message is an individual report. Captions are preserved. File downloads use Telegram's own file path and a 4 MB ceiling. Audio works best under 30 seconds.
- Send a location pin or `/location landmark` within 15 minutes. It applies to the latest pending submission by the same sender in that chat. Landmark text alone creates no coordinates.
- `/status` looks up the sender's latest report in this chat. Status notices are generic. Staff alerts exclude names, photographs, transcripts and medical details.
- IDs, content fingerprints and evidence hashes inform duplicate handling. Group messages are visible to group members. Prefer an allowlisted private chat for sensitive material.

Unconfigured storage or unsupported files can leave the raw submission in failed processing. Check AI workflows before retrying. Never test using an active emergency group.
