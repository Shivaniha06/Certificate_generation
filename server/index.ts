import express, { type Request, Response, NextFunction } from "express";
import dotenv from "dotenv";
import path from "path";
import cors from "cors";
import { createServer } from "http";

import { registerRoutes } from "./routes";
import { authRouter } from "./auth";

dotenv.config({ path: path.resolve(process.cwd(), ".env") });

console.log("DEBUG DATABASE_URL =", process.env.DATABASE_URL);

const app = express();

// ✅ Global CORS
app.use(
  cors({
    origin: "http://localhost:5173",
    methods: ["GET", "POST", "PUT", "DELETE"],
    credentials: true,
  })
);

// ✅ JSON middleware
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

// ✅ IMPORTANT → uploaded templates with CORS
app.use(
  "/uploads",
  cors({
    origin: "http://localhost:5173",
    methods: ["GET"],
  }),
  express.static(path.join(process.cwd(), "uploads"))
);

// ✅ Logging middleware
app.use((req, res, next) => {
  const start = Date.now();
  const reqPath = req.path;
  let capturedJsonResponse: Record<string, any> | undefined = undefined;

  const originalResJson = res.json;
  res.json = function (bodyJson, ...args) {
    capturedJsonResponse = bodyJson;
    return originalResJson.apply(res, [bodyJson, ...args]);
  };

  res.on("finish", () => {
    const duration = Date.now() - start;

    if (reqPath.startsWith("/api")) {
      let logLine = `${req.method} ${reqPath} ${res.statusCode} in ${duration}ms`;

      if (capturedJsonResponse) {
        logLine += ` :: ${JSON.stringify(capturedJsonResponse)}`;
      }

      if (logLine.length > 120) {
        logLine = logLine.slice(0, 119) + "…";
      }

      console.log(logLine);
    }
  });

  next();
});

// ✅ Routes
await registerRoutes(app);
app.use("/auth", authRouter);

// ✅ Error handler
app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  console.error("SERVER ERROR:", err);

  const status = err.status || err.statusCode || 500;
  const message = err.message || "Internal Server Error";

  res.status(status).json({ message });
});

// ✅ HTTP server
const port = parseInt(process.env.PORT || "5000", 10);
const server = createServer(app);

server.listen(port, () => {
  console.log(`✅ Backend running on http://localhost:${port}`);
});