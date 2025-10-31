const express = require("express");
const { createNodeMiddleware } = require("@octokit/webhooks");
const { App } = require("@octokit/app");
const helmet = require("helmet");
const cors = require("cors");
const morgan = require("morgan");
const path = require("path");
require("dotenv").config();

const RepoManager = require("./services/repoManager");
const WebhookHandler = require("./handlers/webhookHandler");
const { logger } = require("./utils/logger");

class GitHubRepoManagerApp {
  constructor() {
    this.app = express();
    this.port = process.env.PORT || 3000;

    // Initialize GitHub App
    this.githubApp = new App({
      appId: process.env.GITHUB_APP_ID,
      privateKey: this.getPrivateKey(),
      webhooks: {
        secret: process.env.GITHUB_WEBHOOK_SECRET,
      },
    });

    // Initialize services
    this.repoManager = new RepoManager(this.githubApp);
    this.webhookHandler = new WebhookHandler(this.repoManager);

    this.setupMiddleware();
    this.setupRoutes();
    this.setupWebhooks();
    this.setupErrorHandling();
  }

  getPrivateKey() {
    const fs = require("fs");
    const path = require("path");
    const privateKeyPath = process.env.GITHUB_APP_PRIVATE_KEY_PATH;

    logger.debug("Private key path:", privateKeyPath);
    logger.debug("App ID:", process.env.GITHUB_APP_ID);
    logger.debug("Webhook secret set:", !!process.env.GITHUB_WEBHOOK_SECRET);

    if (privateKeyPath) {
      const fullPath = path.resolve(privateKeyPath);
      logger.debug("Full private key path:", fullPath);
      logger.debug("Private key file exists:", fs.existsSync(fullPath));

      if (fs.existsSync(fullPath)) {
        const keyContent = fs.readFileSync(fullPath, "utf8");
        logger.debug("Private key loaded, length:", keyContent.length);
        return keyContent;
      }
    }

    // Fallback to environment variable (for cloud deployment)
    if (process.env.GITHUB_APP_PRIVATE_KEY) {
      logger.debug("Using private key from environment variable");
      return process.env.GITHUB_APP_PRIVATE_KEY.replace(/\\n/g, "\n");
    }

    throw new Error(
      "GitHub App private key not found. Set GITHUB_APP_PRIVATE_KEY_PATH or GITHUB_APP_PRIVATE_KEY",
    );
  }

  setupMiddleware() {
    // Security middleware
    this.app.use(
      helmet({
        contentSecurityPolicy: {
          directives: {
            defaultSrc: ["'self'"],
            styleSrc: ["'self'", "'unsafe-inline'"],
            scriptSrc: ["'self'"],
            imgSrc: ["'self'", "data:", "https:"],
          },
        },
      }),
    );

    // CORS
    this.app.use(
      cors({
        origin: process.env.ALLOWED_ORIGINS?.split(",") || [
          "http://localhost:3000",
        ],
        credentials: true,
      }),
    );

    // Logging
    this.app.use(
      morgan("combined", {
        stream: {
          write: (message) => logger.info(message.trim()),
        },
      }),
    );

    // Body parsing
    this.app.use(express.json({ limit: "10mb" }));
    this.app.use(express.urlencoded({ extended: true, limit: "10mb" }));

    // Static files
    this.app.use(express.static(path.join(__dirname, "../public")));
  }

  setupRoutes() {
    // Health check
    this.app.get("/health", (req, res) => {
      res.json({
        status: "healthy",
        timestamp: new Date().toISOString(),
        version: process.env.npm_package_version || "1.0.0",
        environment: process.env.NODE_ENV || "development",
      });
    });

    // GitHub App installation URL
    this.app.get("/install", (req, res) => {
      const installUrl = `https://github.com/apps/${process.env.GITHUB_APP_NAME || "your-app-name"}/installations/new`;
      res.redirect(installUrl);
    });

    // App info endpoint
    this.app.get("/app/info", async (req, res) => {
      try {
        const appOctokit = await this.getAppOctokit();
        const { data: app } = await appOctokit.rest.apps.getAuthenticated();
        res.json({
          name: app.name,
          description: app.description,
          permissions: app.permissions,
          events: app.events,
          installations_count: app.installations_count,
        });
      } catch (error) {
        logger.error("Error fetching app info:", error);
        res.status(500).json({ error: "Failed to fetch app information" });
      }
    });

    // Installation management
    this.app.get("/installations", async (req, res) => {
      try {
        const installations = [];
        for await (const {
          installation,
        } of this.githubApp.eachInstallation.iterator()) {
          installations.push({
            id: installation.id,
            account: installation.account,
            app_id: installation.app_id,
            created_at: installation.created_at,
            permissions: installation.permissions,
            repository_selection: installation.repository_selection,
          });
        }
        res.json(installations);
      } catch (error) {
        logger.error("Error fetching installations:", error);
        res.status(500).json({ error: "Failed to fetch installations" });
      }
    });

    // Manual repository setup endpoint
    this.app.post("/setup-repository", async (req, res) => {
      try {
        const { installationId, owner, repo } = req.body;

        if (!installationId || !owner || !repo) {
          return res.status(400).json({
            error: "Missing required fields: installationId, owner, repo",
          });
        }

        logger.info(`Manual setup requested for ${owner}/${repo}`);

        const result = await this.repoManager.setupRepository(
          installationId,
          owner,
          repo,
        );

        res.json({
          success: true,
          repository: `${owner}/${repo}`,
          actions_performed: result,
        });
      } catch (error) {
        logger.error("Error in manual repository setup:", error);
        res.status(500).json({
          error: "Failed to setup repository",
          message: error.message,
        });
      }
    });

    // Repository configuration endpoint
    this.app.get("/repository/:owner/:repo/config", async (req, res) => {
      try {
        const { owner, repo } = req.params;
        const { installationId } = req.query;

        if (!installationId) {
          return res.status(400).json({ error: "Installation ID required" });
        }

        const config = await this.repoManager.getRepositoryConfig(
          installationId,
          owner,
          repo,
        );
        res.json(config);
      } catch (error) {
        logger.error("Error fetching repository config:", error);
        res.status(500).json({
          error: "Failed to fetch repository configuration",
          message: error.message,
        });
      }
    });

    // Serve frontend
    this.app.get("/", (req, res) => {
      res.sendFile(path.join(__dirname, "../public/index.html"));
    });

    // 404 handler
    this.app.use("*", (req, res) => {
      res.status(404).json({ error: "Not found" });
    });
  }

  setupWebhooks() {
    // Register webhook handlers
    this.githubApp.webhooks.on(
      "repository.created",
      this.webhookHandler.handleRepositoryCreated.bind(this.webhookHandler),
    );
    this.githubApp.webhooks.on(
      "installation.created",
      this.webhookHandler.handleInstallationCreated.bind(this.webhookHandler),
    );
    this.githubApp.webhooks.on(
      "installation_repositories.added",
      this.webhookHandler.handleRepositoriesAdded.bind(this.webhookHandler),
    );

    // Add webhook middleware
    this.app.use(
      "/webhook",
      createNodeMiddleware(this.githubApp.webhooks, { path: "/" }),
    );

    // Webhook verification endpoint
    this.app.get("/webhook", (req, res) => {
      res.json({
        message: "Webhook endpoint is ready",
        app_id: process.env.GITHUB_APP_ID,
      });
    });
  }

  setupErrorHandling() {
    // Global error handler
    this.app.use((error, req, res, next) => {
      logger.error("Unhandled error:", {
        error: error.message,
        stack: error.stack,
        url: req.url,
        method: req.method,
        body: req.body,
      });

      res.status(500).json({
        error: "Internal server error",
        message:
          process.env.NODE_ENV === "development"
            ? error.message
            : "Something went wrong",
      });
    });

    // Handle unhandled promise rejections
    process.on("unhandledRejection", (reason, promise) => {
      logger.error("Unhandled Rejection at:", promise, "reason:", reason);
    });

    // Handle uncaught exceptions
    process.on("uncaughtException", (error) => {
      logger.error("Uncaught Exception:", error);
      process.exit(1);
    });
  }

  async start() {
    try {
      // Verify GitHub App configuration
      await this.verifyGitHubApp();

      this.server = this.app.listen(this.port, () => {
        logger.info(`🚀 GitHub Repo Manager App started`);
        logger.info(`📡 Server running on port ${this.port}`);
        logger.info(
          `🔗 Webhook URL: ${process.env.WEBHOOK_URL || `http://localhost:${this.port}/webhook`}`,
        );
        logger.info(`🏠 Dashboard: http://localhost:${this.port}`);

        if (process.env.NODE_ENV === "development") {
          logger.info(`📝 App Info: http://localhost:${this.port}/app/info`);
          logger.info(`🏥 Health Check: http://localhost:${this.port}/health`);
        }
      });
    } catch (error) {
      logger.error("Failed to start server:", error);
      process.exit(1);
    }
  }

  async getAppOctokit() {
    // For @octokit/app v13+, we need to create an authenticated Octokit instance
    const { Octokit } = require("@octokit/rest");
    const { createAppAuth } = require("@octokit/auth-app");

    return new Octokit({
      authStrategy: createAppAuth,
      auth: {
        appId: process.env.GITHUB_APP_ID,
        privateKey: this.getPrivateKey(),
      },
    });
  }

  async verifyGitHubApp() {
    try {
      // Get authenticated Octokit instance
      const appOctokit = await this.getAppOctokit();
      const { data: app } = await appOctokit.rest.apps.getAuthenticated();
      logger.info(`✅ GitHub App authenticated: ${app.name} (ID: ${app.id})`);

      // Log app permissions for debugging
      logger.debug("App permissions:", app.permissions);

      return app;
    } catch (error) {
      logger.error("❌ Failed to authenticate GitHub App:", error.message);
      logger.error("Full error:", error);
      logger.error("Error stack:", error.stack);

      // Check if environment variables are set
      if (!process.env.GITHUB_APP_ID) {
        throw new Error("GITHUB_APP_ID environment variable is not set");
      }
      if (!process.env.GITHUB_WEBHOOK_SECRET) {
        throw new Error(
          "GITHUB_WEBHOOK_SECRET environment variable is not set",
        );
      }

      // Log more debugging info
      logger.debug("GitHub App instance:", !!this.githubApp);
      logger.debug(
        "Can create app octokit:",
        typeof this.getAppOctokit === "function",
      );

      throw new Error(`GitHub App authentication failed: ${error.message}`);
    }
  }

  async stop() {
    if (this.server) {
      return new Promise((resolve) => {
        this.server.close(resolve);
        logger.info("🛑 Server stopped");
      });
    }
  }
}

// Create and start the app
if (require.main === module) {
  const app = new GitHubRepoManagerApp();

  // Graceful shutdown
  const gracefulShutdown = async () => {
    logger.info("🔄 Received shutdown signal, closing server...");
    await app.stop();
    process.exit(0);
  };

  process.on("SIGTERM", gracefulShutdown);
  process.on("SIGINT", gracefulShutdown);

  // Start the server
  app.start().catch((error) => {
    logger.error("💥 Failed to start application:", error);
    process.exit(1);
  });
}

module.exports = GitHubRepoManagerApp;
