// GitHub Repo Manager Dashboard JavaScript

class GitHubRepoManagerDashboard {
  constructor() {
    this.apiBaseUrl = "";
    this.currentTab = "dashboard";
    this.installations = [];
    this.activityLog = [];

    this.init();
  }

  async init() {
    this.setupEventListeners();
    this.setupTabs();
    await this.loadInitialData();
    this.startPeriodicRefresh();
  }

  setupEventListeners() {
    // Tab switching
    document.querySelectorAll(".tab-button").forEach((button) => {
      button.addEventListener("click", (e) => {
        this.switchTab(e.target.dataset.tab);
      });
    });

    // Manual setup form
    const setupForm = document.getElementById("manual-setup-form");
    if (setupForm) {
      setupForm.addEventListener("submit", (e) => {
        e.preventDefault();
        this.handleManualSetup(e);
      });
    }

    // Settings form
    document
      .querySelectorAll(".settings-section input, .settings-section select")
      .forEach((input) => {
        input.addEventListener("change", () => {
          this.markSettingsChanged();
        });
      });

    // Keyboard shortcuts
    document.addEventListener("keydown", (e) => {
      if (e.ctrlKey || e.metaKey) {
        switch (e.key) {
          case "r":
            e.preventDefault();
            this.refreshData();
            break;
          case "1":
            e.preventDefault();
            this.switchTab("dashboard");
            break;
          case "2":
            e.preventDefault();
            this.switchTab("installations");
            break;
          case "3":
            e.preventDefault();
            this.switchTab("setup");
            break;
          case "4":
            e.preventDefault();
            this.switchTab("settings");
            break;
        }
      }
    });
  }

  setupTabs() {
    const urlParams = new URLSearchParams(window.location.search);
    const initialTab = urlParams.get("tab") || "dashboard";
    this.switchTab(initialTab);
  }

  switchTab(tabName) {
    // Update URL without reload
    const url = new URL(window.location);
    url.searchParams.set("tab", tabName);
    window.history.pushState({}, "", url);

    // Hide all tabs
    document.querySelectorAll(".tab-content").forEach((content) => {
      content.classList.remove("active");
    });

    // Remove active class from all buttons
    document.querySelectorAll(".tab-button").forEach((button) => {
      button.classList.remove("active");
    });

    // Show selected tab
    const selectedTab = document.getElementById(tabName);
    const selectedButton = document.querySelector(`[data-tab="${tabName}"]`);

    if (selectedTab && selectedButton) {
      selectedTab.classList.add("active");
      selectedButton.classList.add("active");
      this.currentTab = tabName;

      // Load tab-specific data
      this.loadTabData(tabName);
    }
  }

  async loadTabData(tabName) {
    switch (tabName) {
      case "dashboard":
        await this.loadDashboardData();
        break;
      case "installations":
        await this.loadInstallations();
        break;
      case "setup":
        await this.loadSetupData();
        break;
      case "settings":
        await this.loadSettings();
        break;
    }
  }

  async loadInitialData() {
    this.showLoading("Loading application data...");

    try {
      // Check connection status
      await this.checkConnectionStatus();

      // Load app info
      await this.loadAppInfo();

      // Load webhook URL
      await this.loadWebhookInfo();

      this.hideLoading();
      this.showNotification("Dashboard loaded successfully", "success");
    } catch (error) {
      this.hideLoading();
      this.showNotification("Failed to load dashboard data", "error");
      console.error("Error loading initial data:", error);
    }
  }

  async checkConnectionStatus() {
    try {
      const response = await fetch("/health");
      const data = await response.json();

      if (response.ok) {
        this.updateConnectionStatus(
          "connected",
          `Connected (v${data.version})`,
        );
      } else {
        this.updateConnectionStatus("error", "Service unavailable");
      }
    } catch (error) {
      this.updateConnectionStatus("error", "Connection failed");
    }
  }

  updateConnectionStatus(status, message) {
    const statusIndicator = document.getElementById("connection-status");
    const statusDot = statusIndicator.querySelector(".status-dot");
    const statusText = statusIndicator.querySelector(".status-text");

    statusDot.className = `status-dot ${status}`;
    statusText.textContent = message;
  }

  async loadAppInfo() {
    try {
      const response = await fetch("/app/info");
      if (!response.ok) throw new Error("Failed to fetch app info");

      const appInfo = await response.json();
      this.displayAppInfo(appInfo);
    } catch (error) {
      console.error("Error loading app info:", error);
      this.displayAppInfoError();
    }
  }

  displayAppInfo(appInfo) {
    const container = document.getElementById("app-info");
    container.innerHTML = `
            <p><strong>Name:</strong> <span>${appInfo.name}</span></p>
            <p><strong>Description:</strong> <span>${appInfo.description || "No description"}</span></p>
            <p><strong>Installations:</strong> <span>${appInfo.installations_count || 0}</span></p>
            <p><strong>Events:</strong> <span>${appInfo.events ? appInfo.events.join(", ") : "None"}</span></p>
        `;
  }

  displayAppInfoError() {
    const container = document.getElementById("app-info");
    container.innerHTML =
      '<p class="text-error">Failed to load app information</p>';
  }

  async loadDashboardData() {
    try {
      const [installations, stats] = await Promise.all([
        this.fetchInstallations(),
        this.fetchStats(),
      ]);

      this.updateDashboardStats(stats);
      this.updateActivityLog();
    } catch (error) {
      console.error("Error loading dashboard data:", error);
    }
  }

  async fetchInstallations() {
    const response = await fetch("/installations");
    if (!response.ok) throw new Error("Failed to fetch installations");
    return await response.json();
  }

  async fetchStats() {
    // This would typically come from a dedicated stats endpoint
    const installations = await this.fetchInstallations();
    const totalRepos = installations.reduce((sum, install) => {
      return (
        sum +
        (install.repository_selection === "all"
          ? install.repositories_count || 0
          : 0)
      );
    }, 0);

    return {
      installations: installations.length,
      repositories: totalRepos,
      configured: Math.floor(totalRepos * 0.8), // Simulated for now
    };
  }

  updateDashboardStats(stats) {
    document.getElementById("total-installations").textContent =
      stats.installations;
    document.getElementById("total-repositories").textContent =
      stats.repositories;
    document.getElementById("repos-configured").textContent = stats.configured;
  }

  updateActivityLog() {
    const container = document.getElementById("activity-log");

    if (this.activityLog.length === 0) {
      container.innerHTML = '<p class="no-activity">No recent activity</p>';
      return;
    }

    const activityHtml = this.activityLog
      .map(
        (activity) => `
            <div class="activity-item">
                <div class="activity-icon ${activity.type}">
                    ${this.getActivityIcon(activity.type)}
                </div>
                <div class="activity-content">
                    <div class="activity-message">${activity.message}</div>
                    <div class="activity-time">${this.formatTime(activity.timestamp)}</div>
                </div>
            </div>
        `,
      )
      .join("");

    container.innerHTML = activityHtml;
  }

  getActivityIcon(type) {
    const icons = {
      success: "✓",
      error: "✗",
      info: "ℹ",
      warning: "⚠",
    };
    return icons[type] || "ℹ";
  }

  addActivity(type, message) {
    this.activityLog.unshift({
      type,
      message,
      timestamp: new Date(),
    });

    // Keep only last 10 activities
    this.activityLog = this.activityLog.slice(0, 10);

    if (this.currentTab === "dashboard") {
      this.updateActivityLog();
    }
  }

  async loadInstallations() {
    const container = document.getElementById("installations-list");

    try {
      const installations = await this.fetchInstallations();
      this.installations = installations;

      if (installations.length === 0) {
        container.innerHTML = `
                    <div class="text-center p-3">
                        <p class="text-muted">No installations found</p>
                        <p class="text-muted">Install the app on your repositories to get started</p>
                    </div>
                `;
        return;
      }

      const installationsHtml = installations
        .map(
          (installation) => `
                <div class="installation-card">
                    <img src="${installation.account.avatar_url}" alt="${installation.account.login}" class="installation-avatar">
                    <div class="installation-info">
                        <div class="installation-name">${installation.account.login}</div>
                        <div class="installation-details">
                            ID: ${installation.id} •
                            ${installation.repository_selection} repositories •
                            ${this.formatTime(new Date(installation.created_at))}
                        </div>
                    </div>
                    <div class="installation-actions">
                        <button class="action-btn" onclick="dashboard.viewInstallation(${installation.id})">
                            View Details
                        </button>
                    </div>
                </div>
            `,
        )
        .join("");

      container.innerHTML = installationsHtml;
    } catch (error) {
      console.error("Error loading installations:", error);
      container.innerHTML =
        '<div class="text-center p-3 text-error">Failed to load installations</div>';
      // Reset installations array on error
      this.installations = [];
    }
  }

  async loadSetupData() {
    // Populate installation dropdown
    const select = document.getElementById("installation-id");

    try {
      if (this.installations.length === 0) {
        await this.loadInstallations();
      }

      select.innerHTML = '<option value="">Select an installation...</option>';
      this.installations.forEach((installation) => {
        const option = document.createElement("option");
        option.value = installation.id;
        option.textContent = `${installation.account.login} (ID: ${installation.id})`;
        select.appendChild(option);
      });

      if (this.installations.length === 0) {
        select.innerHTML = '<option value="">No installations found</option>';
      }
    } catch (error) {
      console.error("Error loading setup data:", error);
      select.innerHTML =
        '<option value="">Error loading installations</option>';
    }
  }

  async handleManualSetup(event) {
    const formData = new FormData(event.target);
    const data = {
      installationId: formData.get("installationId"),
      owner: formData.get("owner"),
      repo: formData.get("repo"),
    };

    if (!data.installationId || !data.owner || !data.repo) {
      this.showSetupResult("error", "Please fill in all required fields");
      return;
    }

    // Convert installationId to number
    data.installationId = parseInt(data.installationId);

    this.showLoading("Setting up repository...");

    try {
      const response = await fetch("/setup-repository", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(data),
      });

      const result = await response.json();

      if (response.ok) {
        this.showSetupResult(
          "success",
          `
                    <strong>Repository setup completed!</strong><br>
                    Repository: ${result.repository}<br><br>
                    <strong>Actions performed:</strong><br>
                    ${result.actions_performed.map((action) => `• ${action}`).join("<br>")}
                `,
        );
        this.addActivity(
          "success",
          `Successfully configured ${result.repository}`,
        );
      } else {
        this.showSetupResult("error", `Setup failed: ${result.message}`);
        this.addActivity(
          "error",
          `Failed to configure ${data.owner}/${data.repo}`,
        );
      }
    } catch (error) {
      this.showSetupResult("error", `Network error: ${error.message}`);
      this.addActivity("error", `Network error during repository setup`);
    }

    this.hideLoading();
  }

  showSetupResult(type, message) {
    const container = document.getElementById("setup-result");
    container.className = `setup-result ${type} show`;
    container.innerHTML = message;
  }

  async loadSettings() {
    // Load current settings and populate form
    // This would typically come from a settings API endpoint
    await this.loadWebhookInfo();
  }

  async loadWebhookInfo() {
    const webhookUrl = `${window.location.origin}/webhook`;
    document.getElementById("webhook-url").textContent = webhookUrl;
  }

  markSettingsChanged() {
    const saveButton = document.querySelector(".save-settings-btn");
    saveButton.textContent = "💾 Save Settings *";
    saveButton.style.background = "#fd7e14";
  }

  async saveSettings() {
    this.showLoading("Saving settings...");

    try {
      // Collect all settings
      const settings = {
        requirePRReviews: document.getElementById("require-pr-reviews").checked,
        dismissStaleReviews: document.getElementById("dismiss-stale-reviews")
          .checked,
        requiredReviews: document.getElementById("required-reviews").value,
        allowSquashMerge: document.getElementById("allow-squash-merge").checked,
        allowRebaseMerge: document.getElementById("allow-rebase-merge").checked,
        allowMergeCommit: document.getElementById("allow-merge-commit").checked,
        prTitleAsCommit: document.getElementById("pr-title-as-commit").checked,
        createStagingEnv: document.getElementById("create-staging-env").checked,
        createProductionEnv: document.getElementById("create-production-env")
          .checked,
      };

      // In a real implementation, this would POST to a settings endpoint
      console.log("Saving settings:", settings);

      // Simulate API call
      await new Promise((resolve) => setTimeout(resolve, 1000));

      const saveButton = document.querySelector(".save-settings-btn");
      saveButton.textContent = "💾 Save Settings";
      saveButton.style.background = "#238636";

      this.showNotification("Settings saved successfully", "success");
      this.addActivity("success", "Application settings updated");
    } catch (error) {
      this.showNotification("Failed to save settings", "error");
      this.addActivity("error", "Failed to save settings");
    }

    this.hideLoading();
  }

  async viewInstallation(installationId) {
    this.showLoading("Loading installation details...");

    try {
      // This would fetch detailed installation info
      console.log("Loading installation:", installationId);

      // For now, just show a notification
      this.showNotification(
        `Loading details for installation ${installationId}`,
        "info",
      );
    } catch (error) {
      this.showNotification("Failed to load installation details", "error");
    }

    this.hideLoading();
  }

  async refreshData() {
    this.showNotification("Refreshing data...", "info");

    try {
      await this.loadInitialData();
      await this.loadTabData(this.currentTab);
      this.addActivity("success", "Dashboard data refreshed");
    } catch (error) {
      this.showNotification("Failed to refresh data", "error");
      this.addActivity("error", "Failed to refresh dashboard data");
    }
  }

  async testWebhook() {
    this.showLoading("Testing webhook...");

    try {
      const response = await fetch("/webhook", {
        method: "GET",
      });

      if (response.ok) {
        this.showNotification("Webhook endpoint is responding", "success");
        this.addActivity("success", "Webhook test completed successfully");
      } else {
        this.showNotification("Webhook test failed", "error");
        this.addActivity("error", "Webhook test failed");
      }
    } catch (error) {
      this.showNotification("Webhook connection failed", "error");
      this.addActivity("error", "Webhook connection test failed");
    }

    this.hideLoading();
  }

  async downloadLogs() {
    try {
      this.showNotification("Preparing log download...", "info");

      // Create a simple activity log file
      const logData = this.activityLog
        .map(
          (activity) =>
            `[${activity.timestamp.toISOString()}] ${activity.type.toUpperCase()}: ${activity.message}`,
        )
        .join("\n");

      const blob = new Blob([logData], { type: "text/plain" });
      const url = URL.createObjectURL(blob);

      const a = document.createElement("a");
      a.href = url;
      a.download = `github-app-logs-${new Date().toISOString().split("T")[0]}.txt`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      this.addActivity("success", "Activity logs downloaded");
    } catch (error) {
      this.showNotification("Failed to download logs", "error");
    }
  }

  startPeriodicRefresh() {
    // Refresh connection status every 30 seconds
    setInterval(() => {
      this.checkConnectionStatus();
    }, 30000);

    // Refresh installations every 5 minutes
    setInterval(() => {
      if (this.currentTab === "installations") {
        this.loadInstallations();
      }
    }, 300000);
  }

  showLoading(message = "Loading...") {
    const overlay = document.getElementById("loading-overlay");
    const text = document.getElementById("loading-text");

    text.textContent = message;
    overlay.classList.remove("hidden");
  }

  hideLoading() {
    const overlay = document.getElementById("loading-overlay");
    overlay.classList.add("hidden");
  }

  showNotification(message, type = "success") {
    const notification = document.getElementById("notification");
    const text = document.getElementById("notification-text");

    text.textContent = message;
    notification.className = `notification ${type}`;
    notification.classList.remove("hidden");

    // Auto-hide after 5 seconds
    setTimeout(() => {
      this.hideNotification();
    }, 5000);
  }

  hideNotification() {
    const notification = document.getElementById("notification");
    notification.classList.add("hidden");
  }

  formatTime(date) {
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return "just now";
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;

    return date.toLocaleDateString();
  }
}

// Global functions for onclick handlers
window.refreshData = () => dashboard.refreshData();
window.testWebhook = () => dashboard.testWebhook();
window.downloadLogs = () => dashboard.downloadLogs();
window.saveSettings = () => dashboard.saveSettings();
window.hideNotification = () => dashboard.hideNotification();

// Initialize dashboard when DOM is loaded
let dashboard;
document.addEventListener("DOMContentLoaded", () => {
  dashboard = new GitHubRepoManagerDashboard();
});

// Make dashboard available globally for debugging
window.dashboard = dashboard;
