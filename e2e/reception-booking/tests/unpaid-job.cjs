// Runs the backend's unpaid job once, the code the API runs every 15 minutes
// (ReservationActions.cancelUnpaid of back/dist, with back/.env), and prints `{"cancelled":n}`.
// The deadline scenario moves the booking's deadline into the past first (as if 24 hours went by),
// so the real job cancels it now instead of at the next quarter hour.
const path = require("node:path");

const back = path.resolve(process.env.BACK_DIR ?? path.join(__dirname, "..", "..", "..", "back"));
process.chdir(back);
process.loadEnvFile(path.join(back, ".env"));

const fromBack = (name) => require(require.resolve(name, { paths: [back] }));
const { NestFactory } = fromBack("@nestjs/core");
const { AppModule } = require(path.join(back, "dist", "app.module.js"));
const { ReservationActions } = require(
  path.join(back, "dist", "reservations", "lifecycle", "reservation-actions.service.js"),
);

(async () => {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ["error"] });
  const cancelled = await app.get(ReservationActions).cancelUnpaid();
  await app.close();
  console.log(JSON.stringify({ cancelled }));
  process.exit(0);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
