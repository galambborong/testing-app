const { logger } = require("../utils/logger");

class WebhookHandler {
  constructor(repoManager) {
    this.repoManager = repoManager;
  }

  async handleRepositoryCreated(event) {
    const { repository, installation } = event.payload;
    const owner = repository.owner.login;
    const repo = repository.name;

    logger.info(`🎯 Repository created webhook received: ${owner}/${repo}`);

    try {
      // Wait a bit for the repository to be fully initialized
      await this.delay(2000);

      const result = await this.repoManager.setupRepository(
        installation.id,
        owner,
        repo,
      );

      logger.info(`✅ Automated setup completed for ${owner}/${repo}:`, result);

      // Optional: Send notification to Slack/Discord/Teams
      await this.sendNotification("repository_created", {
        repository: `${owner}/${repo}`,
        actions: result,
        url: repository.html_url,
      });
    } catch (error) {
      logger.error(`❌ Failed to setup repository ${owner}/${repo}:`, error);

      // Optional: Send error notification
      await this.sendNotification("repository_setup_failed", {
        repository: `${owner}/${repo}`,
        error: error.message,
        url: repository.html_url,
      });
    }
  }

  async handleInstallationCreated(event) {
    const { installation, repositories } = event.payload;
    const account = installation.account.login;

    logger.info(`🔧 App installed for account: ${account}`);
    logger.info(`📦 Repositories included: ${repositories?.length || 0}`);

    try {
      // Setup repositories that were selected during installation
      if (repositories && repositories.length > 0) {
        const setupPromises = repositories.map((repo) =>
          this.setupRepositoryWithDelay(
            installation.id,
            repo.owner.login,
            repo.name,
          ),
        );

        const results = await Promise.allSettled(setupPromises);

        const successful = results.filter(
          (r) => r.status === "fulfilled",
        ).length;
        const failed = results.filter((r) => r.status === "rejected").length;

        logger.info(
          `✅ Installation setup completed: ${successful} successful, ${failed} failed`,
        );

        await this.sendNotification("installation_created", {
          account,
          repositoriesCount: repositories.length,
          successful,
          failed,
        });
      }
    } catch (error) {
      logger.error(`❌ Failed to setup installation for ${account}:`, error);
    }
  }

  async handleRepositoriesAdded(event) {
    const { installation, repositories_added } = event.payload;

    logger.info(
      `📦 Repositories added to installation: ${repositories_added.length}`,
    );

    try {
      const setupPromises = repositories_added.map((repo) =>
        this.setupRepositoryWithDelay(
          installation.id,
          repo.owner.login,
          repo.name,
        ),
      );

      await Promise.allSettled(setupPromises);

      logger.info(`✅ Added repositories setup completed`);
    } catch (error) {
      logger.error("❌ Failed to setup added repositories:", error);
    }
  }

  async handleRepositoriesRemoved(event) {
    const { repositories_removed } = event.payload;

    logger.info(
      `📦 Repositories removed from installation: ${repositories_removed.length}`,
    );

    // Log which repositories were removed for audit purposes
    repositories_removed.forEach((repo) => {
      logger.info(`🗑️ Repository removed: ${repo.owner.login}/${repo.name}`);
    });
  }

  async handleInstallationDeleted(event) {
    const { installation } = event.payload;
    const account = installation.account.login;

    logger.info(`🗑️ App uninstalled from account: ${account}`);

    await this.sendNotification("installation_deleted", {
      account,
    });
  }

  async handlePullRequestOpened(event) {
    const { pull_request, repository, installation } = event.payload;

    logger.info(
      `🔄 Pull request opened: ${repository.owner.login}/${repository.name}#${pull_request.number}`,
    );

    try {
      // Add any custom PR handling logic here
      // For example: auto-assign reviewers, add labels, etc.

      const octokit = await this.repoManager.githubApp.getInstallationOctokit(
        installation.id,
      );

      // Auto-assign labels based on PR title/content
      const labels = this.suggestLabelsForPR(pull_request);
      if (labels.length > 0) {
        await octokit.rest.issues.addLabels({
          owner: repository.owner.login,
          repo: repository.name,
          issue_number: pull_request.number,
          labels,
        });

        logger.info(
          `🏷️ Auto-assigned labels to PR #${pull_request.number}: ${labels.join(", ")}`,
        );
      }
    } catch (error) {
      logger.error("Error handling pull request opened:", error);
    }
  }

  async handlePushToMain(event) {
    const { repository, ref, commits } = event.payload;

    // Only handle pushes to main/master branch
    if (!ref.endsWith("/main") && !ref.endsWith("/master")) {
      return;
    }

    logger.info(
      `🔄 Push to main branch: ${repository.owner.login}/${repository.name}`,
    );

    // Log push details for audit
    logger.info(`📝 ${commits.length} commits pushed to ${ref}`);
    commits.forEach((commit) => {
      logger.info(`  - ${commit.id.substring(0, 7)}: ${commit.message}`);
    });
  }

  suggestLabelsForPR(pullRequest) {
    const title = pullRequest.title.toLowerCase();
    const body = (pullRequest.body || "").toLowerCase();
    const labels = [];

    // Suggest labels based on keywords
    if (
      title.includes("fix") ||
      title.includes("bug") ||
      body.includes("fixes #")
    ) {
      labels.push("bug");
    }

    if (
      title.includes("feat") ||
      title.includes("feature") ||
      title.includes("add")
    ) {
      labels.push("enhancement");
    }

    if (
      title.includes("doc") ||
      title.includes("readme") ||
      body.includes("documentation")
    ) {
      labels.push("documentation");
    }

    if (title.includes("test") || body.includes("test")) {
      labels.push("tests");
    }

    if (title.includes("breaking") || body.includes("breaking change")) {
      labels.push("breaking change");
    }

    return labels;
  }

  async setupRepositoryWithDelay(installationId, owner, repo) {
    // Add a small delay between repository setups to avoid rate limits
    await this.delay(Math.random() * 2000 + 1000); // 1-3 seconds

    return await this.repoManager.setupRepository(installationId, owner, repo);
  }

  async sendNotification(eventType, data) {
    // Skip notifications if not configured
    if (!process.env.SLACK_WEBHOOK_URL && !process.env.DISCORD_WEBHOOK_URL) {
      return;
    }

    try {
      const message = this.formatNotificationMessage(eventType, data);

      // Send to Slack if configured
      if (process.env.SLACK_WEBHOOK_URL) {
        await this.sendSlackNotification(message, data);
      }

      // Send to Discord if configured
      if (process.env.DISCORD_WEBHOOK_URL) {
        await this.sendDiscordNotification(message, data);
      }
    } catch (error) {
      logger.error("Error sending notification:", error);
    }
  }

  formatNotificationMessage(eventType, data) {
    switch (eventType) {
      case "repository_created":
        return `🎯 Repository ${data.repository} was created and automatically configured!\n\nActions performed:\n${data.actions.map((a) => `• ${a}`).join("\n")}`;

      case "repository_setup_failed":
        return `❌ Failed to setup repository ${data.repository}\n\nError: ${data.error}`;

      case "installation_created":
        return `🔧 GitHub Repo Manager App installed for ${data.account}!\n\nConfigured ${data.successful}/${data.repositoriesCount} repositories successfully.`;

      case "installation_deleted":
        return `🗑️ GitHub Repo Manager App was uninstalled from ${data.account}`;

      default:
        return `📡 GitHub event: ${eventType}`;
    }
  }

  async sendSlackNotification(message, data) {
    if (!process.env.SLACK_WEBHOOK_URL) return;

    const payload = {
      text: message,
      username: "GitHub Repo Manager",
      icon_emoji: ":robot_face:",
      attachments: data.url
        ? [
            {
              color: data.error ? "danger" : "good",
              actions: [
                {
                  type: "button",
                  text: "View Repository",
                  url: data.url,
                },
              ],
            },
          ]
        : undefined,
    };

    await fetch(process.env.SLACK_WEBHOOK_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    logger.info("📱 Slack notification sent");
  }

  async sendDiscordNotification(message, data) {
    if (!process.env.DISCORD_WEBHOOK_URL) return;

    const payload = {
      content: message,
      username: "GitHub Repo Manager",
      avatar_url:
        "https://github.githubassets.com/images/modules/logos_page/GitHub-Mark.png",
    };

    await fetch(process.env.DISCORD_WEBHOOK_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    logger.info("📱 Discord notification sent");
  }

  delay(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

module.exports = WebhookHandler;
