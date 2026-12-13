import { Api } from "grammy";
const bot = new Api(process.env.TELEGRAM_BOT_TOKEN);
try {
  switch (process.argv[2]) {
    case "register": {
      const url = new URL(
        "/api/webhooks/telegram",
        process.env.NEXT_PUBLIC_APP_URL,
      );
      const secret_token = process.env.TELEGRAM_WEBHOOK_SECRET;
      if (
        url.protocol !== "https:" ||
        !/^[-\w]{32,256}$/.test(secret_token ?? "")
      )
        throw Error();
      await bot.setWebhook(url.href, {
        secret_token,
        allowed_updates: ["message"],
      });
      break;
    }
    case "inspect":
      break;
    case "remove":
      await bot.deleteWebhook();
      break;
    default:
      throw Error();
  }
  const info = await bot.getWebhookInfo();
  console.log({
    registered: !!info.url,
    pending: info.pending_update_count,
    lastError: info.last_error_date,
  });
} catch {
  console.error("Check command, HTTPS URL, bot token and webhook secret.");
  process.exitCode = 1;
}
