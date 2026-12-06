import app from "./app.js";
import cloudinary from "cloudinary";
import mongoose from "mongoose";
import { isMockMode } from "./services/aiService.js";

cloudinary.v2.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME, // CLOUDINARY_CLIENT_NAME
  api_key: process.env.CLOUDINARY_API_KEY,       // CLOUDINARY_CLIENT_API
  api_secret: process.env.CLOUDINARY_API_SECRET, // CLOUDINARY_CLIENT_SECRET
});

// Warn (never crash, never print values) if a required variable is missing.
const REQUIRED_ENV_VARS = [
  "MONGO_URI",
  "JWT_SECRET_KEY",
  "JWT_EXPIRE",
  "COOKIE_EXPIRE",
  "FRONTEND_URL",
  "CLOUDINARY_CLOUD_NAME",
  "CLOUDINARY_API_KEY",
  "CLOUDINARY_API_SECRET",
  // The keys are only required for LIVE calls: mock mode (AI_MOCK_MODE=true,
  // or simply no key yet) runs without them on purpose (report §10). All
  // three names are listed so a half-configured pool is noticed at startup.
  ...(isMockMode()
    ? []
    : ["GROQ_API_KEY_1", "GROQ_API_KEY_2", "GROQ_API_KEY_3"]),
];
const missingEnvVars = REQUIRED_ENV_VARS.filter((name) => !process.env[name]);
if (missingEnvVars.length > 0) {
  console.warn(
    `WARNING: missing environment variables (names only): ${missingEnvVars.join(", ")}`
  );
}

// Without these two the server cannot function — fail fast, names only.
const fatalEnvVars = ["MONGO_URI", "JWT_SECRET_KEY"].filter(
  (name) => !process.env[name]
);
if (fatalEnvVars.length > 0) {
  console.error(
    `FATAL: required environment variables missing (names only): ${fatalEnvVars.join(", ")}`
  );
  process.exit(1);
}

const PORT = Number(process.env.PORT) || 4000;
// Hosted platforms (Render) require binding to every interface so the router
// in front of the container can reach the process. Binding to 127.0.0.1 would
// make the service unreachable ("port did not open").
const HOST = process.env.HOST || "0.0.0.0";

const server = app.listen(PORT, HOST, () => {
  console.log(`Server listening on ${HOST}:${PORT}`);
});

server.on("error", (error) => {
  if (error.code === "EADDRINUSE") {
    console.error(`FATAL: port ${PORT} is already in use.`);
  } else {
    console.error(`FATAL: server error: ${error.message}`);
  }
  process.exit(1);
});

// Render stops a service by sending SIGTERM, then SIGKILL after a grace period.
// Closing the listener and the Mongo connection keeps restarts clean instead of
// leaving sockets in TIME_WAIT.
let shuttingDown = false;
const shutdown = (signal) => {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`${signal} received — shutting down gracefully.`);
  const finish = () => process.exit(0);
  const forceExit = setTimeout(finish, 8000);
  forceExit.unref();
  server.close(() => {
    mongoose.connection
      .close(false)
      .catch(() => {})
      .finally(finish);
  });
};
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

// A rejected promise must never take the process down (a free-tier instance
// that dies stays asleep until someone pokes it). Log it and keep serving.
process.on("unhandledRejection", (reason) => {
  console.error(
    "Unhandled promise rejection:",
    reason instanceof Error ? reason.message : reason
  );
});
process.on("uncaughtException", (error) => {
  console.error("Uncaught exception:", error.message);
});
