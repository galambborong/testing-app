const util = require("util");

class Logger {
  constructor() {
    this.levels = {
      error: 0,
      warn: 1,
      info: 2,
      debug: 3,
    };

    this.currentLevel = this.levels[process.env.LOG_LEVEL || "debug"];
    this.colors = {
      error: "\x1b[31m", // Red
      warn: "\x1b[33m", // Yellow
      info: "\x1b[36m", // Cyan
      debug: "\x1b[90m", // Gray
      reset: "\x1b[0m",
    };
  }

  formatMessage(level, message, ...args) {
    const timestamp = new Date().toISOString();
    const color = this.colors[level] || "";
    const reset = this.colors.reset;

    // Format additional arguments
    let formattedMessage = message;
    if (args.length > 0) {
      const formattedArgs = args
        .map((arg) => {
          if (typeof arg === "object" && arg !== null) {
            return util.inspect(arg, {
              colors: false,
              depth: 3,
              maxArrayLength: 10,
              breakLength: 80,
            });
          }
          return String(arg);
        })
        .join(" ");

      formattedMessage = `${message} ${formattedArgs}`;
    }

    // Create structured log entry
    const logEntry = {
      timestamp,
      level: level.toUpperCase(),
      message: formattedMessage,
      pid: process.pid,
    };

    // For console output, use colored format in development
    if (process.env.NODE_ENV === "development") {
      return `${color}[${timestamp}] ${level.toUpperCase()}${reset} ${formattedMessage}`;
    }

    // For production, use JSON format for better parsing
    return JSON.stringify(logEntry);
  }

  log(level, message, ...args) {
    if (this.levels[level] > this.currentLevel) {
      return;
    }

    const formattedMessage = this.formatMessage(level, message, ...args);

    // Write to appropriate stream
    if (level === "error") {
      console.error(formattedMessage);
    } else {
      console.log(formattedMessage);
    }

    // Log webhook events to separate stream if enabled
    if (
      process.env.LOG_WEBHOOK_EVENTS === "true" &&
      message.includes("webhook")
    ) {
      this.logWebhookEvent(level, message, ...args);
    }
  }

  logWebhookEvent(level, message, ...args) {
    // In a production environment, you might want to log webhook events
    // to a separate file or service for audit purposes
    const webhookLogEntry = {
      timestamp: new Date().toISOString(),
      type: "webhook",
      level: level.toUpperCase(),
      message,
      data: args.length > 0 ? args : undefined,
    };

    // For now, just log with a prefix
    console.log(`[WEBHOOK] ${JSON.stringify(webhookLogEntry)}`);
  }

  error(message, ...args) {
    this.log("error", message, ...args);
  }

  warn(message, ...args) {
    this.log("warn", message, ...args);
  }

  info(message, ...args) {
    this.log("info", message, ...args);
  }

  debug(message, ...args) {
    this.log("debug", message, ...args);
  }

  // Helper methods for common logging patterns
  logRequest(req, res, next) {
    const start = Date.now();

    res.on("finish", () => {
      const duration = Date.now() - start;
      const logData = {
        method: req.method,
        url: req.url,
        status: res.statusCode,
        duration: `${duration}ms`,
        userAgent: req.get("User-Agent"),
        ip: req.ip || req.connection.remoteAddress,
      };

      if (res.statusCode >= 400) {
        this.warn("HTTP Request", logData);
      } else {
        this.info("HTTP Request", logData);
      }
    });

    if (next) next();
  }

  logGitHubAPI(action, repo, result, error = null) {
    const logData = {
      action,
      repository: repo,
      success: !error,
      timestamp: new Date().toISOString(),
    };

    if (error) {
      this.error("GitHub API Error", { ...logData, error: error.message });
    } else {
      this.info("GitHub API Success", { ...logData, result });
    }
  }

  logWebhookReceived(eventType, payload) {
    const logData = {
      event: eventType,
      repository: payload.repository?.full_name,
      installation: payload.installation?.id,
      sender: payload.sender?.login,
      timestamp: new Date().toISOString(),
    };

    this.info("Webhook Received", logData);
  }

  // Security logging
  logSecurityEvent(eventType, details) {
    const securityLog = {
      type: "security",
      event: eventType,
      details,
      timestamp: new Date().toISOString(),
      pid: process.pid,
    };

    this.warn("Security Event", securityLog);
  }

  // Performance logging
  time(label) {
    this._timers = this._timers || new Map();
    this._timers.set(label, Date.now());
  }

  timeEnd(label) {
    if (!this._timers || !this._timers.has(label)) {
      this.warn(`Timer '${label}' does not exist`);
      return;
    }

    const duration = Date.now() - this._timers.get(label);
    this._timers.delete(label);

    this.debug(`Timer '${label}': ${duration}ms`);
    return duration;
  }
}

// Create singleton instance
const logger = new Logger();

// Export both the instance and the class
module.exports = {
  logger,
  Logger,
};
