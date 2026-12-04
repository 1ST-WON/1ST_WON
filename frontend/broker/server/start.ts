import { app } from "./index";

const host = process.env.PORTAL_API_HOST ?? "127.0.0.1";
const port = Number(process.env.PORTAL_API_PORT ?? 3102);
app.listen(port, host, () =>
  console.log(`Broker portal API listening on ${host}:${port}`),
);
