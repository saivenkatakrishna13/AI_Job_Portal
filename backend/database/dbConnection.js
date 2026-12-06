import mongoose from "mongoose"; //just mongoose import!

// Database connection here!
//
// Deployment notes (Render free tier + MongoDB Atlas):
// - The API must still start when Mongo is briefly unreachable (a cold start, a
//   paused Atlas cluster, a network blip), so a failed attempt is logged and
//   retried with exponential backoff instead of crashing the process. /health
//   reports 503 until the connection is up.
// - serverSelectionTimeoutMS keeps a bad URI from hanging for 30 s per attempt.
// - Only the driver's error message is logged — never the connection string,
//   which contains the database password.
const RETRY_BASE_MS = Number(process.env.MONGO_RETRY_MS) || 3000;
const RETRY_MAX_MS = 30000;

const dbConnection = () => {
  let attempt = 0;

  const connect = async () => {
    attempt += 1;
    try {
      await mongoose.connect(process.env.MONGO_URI, {
        dbName: "Job_Portal",
        serverSelectionTimeoutMS: 10000,
      });
      console.log("MongoDB Connected Sucessfully !");
    } catch (error) {
      const delay = Math.min(RETRY_BASE_MS * 2 ** (attempt - 1), RETRY_MAX_MS);
      console.error(
        `Failed to connect (attempt ${attempt}): ${error.message}. Retrying in ${Math.round(
          delay / 1000
        )}s.`
      );
      setTimeout(connect, delay);
    }
  };

  // A dropped connection after startup is re-established by the driver; log it
  // (message only) so a silent outage is still visible in the Render logs.
  mongoose.connection.on("error", (error) => {
    console.error(`MongoDB connection error: ${error.message}`);
  });
  mongoose.connection.on("disconnected", () => {
    console.warn("MongoDB disconnected — the driver will retry automatically.");
  });

  return connect();
};

export default dbConnection;
