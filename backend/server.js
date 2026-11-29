
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const path = require("path");
const os = require("os");
require("dotenv").config();

// Validate environment variables
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error(
        "JWT_SECRET must be set to a private value with at least 32 characters."
    );
}

if (!process.env.MONGO_URI) {
    throw new Error("MONGO_URI must be configured.");
}

// Middleware and services
const { requireAuth } = require("./middleware/auth");
const apiRateLimit = require("./middleware/rateLimit");
const { redis, connectRedis } = require("./services/redisService");

// Routes
const authRoutes = require("./routes/authRoutes");
const subjectRoutes = require("./routes/subjectRoutes");
const assignmentRoutes = require("./routes/assignmentRoutes");
const studySessionRoutes = require("./routes/studySessionRoutes");
const attendanceRoutes = require("./routes/attendanceRoutes");
const goalRoutes = require("./routes/goalRoutes");
const progressRoutes = require("./routes/progressRoutes");

const app = express();

const serviceName = process.env.SERVICE_NAME || "all";

// Metrics
const httpMetrics = {
    requests: new Map(),
    durations: new Map()
};

const durationBuckets = [0.05, 0.1, 0.25, 0.5, 1, 2.5, 5];

const serviceRoutes = {
    auth: ["/api/auth", authRoutes, false],
    subjects: ["/api/subjects", subjectRoutes, true],
    assignments: ["/api/assignments", assignmentRoutes, true],
    planner: ["/api/study-sessions", studySessionRoutes, true],
    attendance: ["/api/attendance", attendanceRoutes, true],
    goals: ["/api/goals", goalRoutes, true],
    progress: ["/api/progress", progressRoutes, true]
};

if (serviceName !== "all" && !serviceRoutes[serviceName]) {
    throw new Error(`Unknown SERVICE_NAME: ${serviceName}`);
}

// Reuse MongoDB connection across serverless requests
let dbConnectionPromise = null;

mongoose.connection.on("disconnected", () => {
    dbConnectionPromise = null;
});

async function connectDatabase() {
    if (mongoose.connection.readyState === 1) {
        return;
    }

    if (!dbConnectionPromise) {
        dbConnectionPromise = mongoose.connect(process.env.MONGO_URI)
            .then(() => {
                console.log("MongoDB connected successfully");
            })
            .catch((error) => {
                dbConnectionPromise = null;
                throw error;
            });
    }

    return dbConnectionPromise;
}

// Security settings
app.disable("x-powered-by");
app.set("trust proxy", 1);

app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader(
        "Referrer-Policy",
        "strict-origin-when-cross-origin"
    );
    res.setHeader(
        "Permissions-Policy",
        "camera=(), microphone=(), geolocation=()"
    );
    next();
});

// Request metrics
app.use((req, res, next) => {
    const startedAt = process.hrtime.bigint();

    res.on("finish", () => {
        const durationSeconds =
            Number(process.hrtime.bigint() - startedAt) / 1e9;

        const method = req.method.replace(/[^A-Z]/g, "");
        const status = String(res.statusCode);
        const label = `${method}|${status}`;

        httpMetrics.requests.set(
            label,
            (httpMetrics.requests.get(label) || 0) + 1
        );

        const duration = httpMetrics.durations.get(label) || {
            count: 0,
            sum: 0,
            buckets: new Array(durationBuckets.length).fill(0)
        };

        duration.count += 1;
        duration.sum += durationSeconds;

        durationBuckets.forEach((bound, index) => {
            if (durationSeconds <= bound) {
                duration.buckets[index] += 1;
            }
        });

        httpMetrics.durations.set(label, duration);

        console.log(JSON.stringify({
            event: "http_request",
            service: serviceName,
            method,
            status: res.statusCode,
            durationMs: Math.round(durationSeconds * 1000)
        }));
    });

    next();
});

// CORS
app.use(cors({
    origin: process.env.CLIENT_ORIGIN || "http://localhost:5173"
}));

app.use(express.json({ limit: "100kb" }));

// Root endpoint
app.get("/", (req, res) => {
    res.json({
        message: "Student Academic Planner Backend is running"
    });
});

// Health endpoint
app.get("/health", (req, res) => {
    res.json({
        status: "OK",
        service: serviceName,
        instance: process.env.HOSTNAME || os.hostname(),
        cache: redis.isReady ? "connected" : "disconnected",
        database: mongoose.connection.readyState === 1
            ? "connected"
            : "disconnected"
    });
});

// Metrics endpoint
app.get("/metrics", (req, res) => {
    const lines = [
        "# HELP planner_http_requests_total Completed HTTP requests.",
        "# TYPE planner_http_requests_total counter"
    ];

    for (const [key, value] of httpMetrics.requests) {
        const [method, status] = key.split("|");

        lines.push(
            `planner_http_requests_total{service="${serviceName}",method="${method}",status="${status}"} ${value}`
        );
    }

    lines.push(
        "# HELP planner_http_request_duration_seconds HTTP request duration.",
        "# TYPE planner_http_request_duration_seconds histogram"
    );

    for (const [key, value] of httpMetrics.durations) {
        const [method, status] = key.split("|");

        durationBuckets.forEach((bound, index) => {
            lines.push(
                `planner_http_request_duration_seconds_bucket{service="${serviceName}",method="${method}",status="${status}",le="${bound}"} ${value.buckets[index]}`
            );
        });

        lines.push(
            `planner_http_request_duration_seconds_bucket{service="${serviceName}",method="${method}",status="+Inf"} ${value.count}`
        );

        lines.push(
            `planner_http_request_duration_seconds_sum{service="${serviceName}",method="${method}",status="${status}"} ${value.sum}`
        );

        lines.push(
            `planner_http_request_duration_seconds_count{service="${serviceName}",method="${method}",status="${status}"} ${value.count}`
        );
    }

    res.set(
        "Content-Type",
        "text/plain; version=0.0.4; charset=utf-8"
    ).send(`${lines.join("\n")}\n`);
});

// Optional static frontend support
if (process.env.STATIC_WEB_ROOT) {
    const webRoot = path.resolve(process.env.STATIC_WEB_ROOT);

    app.use(express.static(webRoot, {
        index: false,
        maxAge: "1h"
    }));

    app.use((req, res, next) => {
        if (
            req.method !== "GET" ||
            req.path === "/health" ||
            req.path === "/metrics" ||
            req.path === "/api" ||
            req.path.startsWith("/api/")
        ) {
            return next();
        }

        res.sendFile(path.join(webRoot, "index.html"));
    });
}

// Connect to MongoDB before processing API requests
app.use("/api", async (req, res, next) => {
    try {
        await connectDatabase();
        next();
    } catch (error) {
        console.error("MongoDB connection failed:", error.message);

        res.status(503).json({
            message: "Database connection unavailable"
        });
    }
});

// API rate limiting
app.use("/api", apiRateLimit());

// Mount routes
const routesToMount = serviceName === "all"
    ? Object.values(serviceRoutes)
    : [serviceRoutes[serviceName]];

for (const [routePath, router, protectedRoute] of routesToMount) {
    app.use(
        routePath,
        ...(protectedRoute ? [requireAuth, router] : [router])
    );
}

// Error handling
app.use((error, req, res, next) => {
    if (error.code === 11000) {
        return res.status(409).json({
            message: "This record already exists."
        });
    }

    if (
        error.name === "ValidationError" ||
        error.name === "CastError"
    ) {
        return res.status(400).json({
            message: error.message
        });
    }

    console.error(error);

    res.status(500).json({
        message: "Something went wrong. Please try again."
    });
});

// Export Express app for Vercel
module.exports = app;

// Start a normal HTTP server for local development and Docker.
// Vercel imports the app and manages the server itself.
if (!process.env.VERCEL) {
    const PORT = process.env.PORT || 5000;

    (async () => {
        await connectDatabase();

        try {
            await connectRedis();
        } catch (error) {
            console.warn(
                "Redis unavailable. Continuing without Redis:",
                error.message
            );
        }

        app.listen(PORT, () => {
            console.log(`Server running on port ${PORT}`);
        });
    })().catch((error) => {
        console.error("Server startup failed:", error);
        process.exit(1);
    });
}
