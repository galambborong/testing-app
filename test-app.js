#!/usr/bin/env node

// Test script to debug GitHub App initialization
const { App } = require("@octokit/app");
const fs = require("fs");
const path = require("path");
require("dotenv").config();

async function testGitHubApp() {
  console.log("🔍 Testing GitHub App initialization...\n");

  // Check environment variables
  console.log("Environment Variables:");
  console.log(
    `- GITHUB_APP_ID: ${process.env.GITHUB_APP_ID ? "Set" : "Not set"}`,
  );
  console.log(
    `- GITHUB_WEBHOOK_SECRET: ${process.env.GITHUB_WEBHOOK_SECRET ? "Set" : "Not set"}`,
  );
  console.log(
    `- GITHUB_APP_PRIVATE_KEY_PATH: ${process.env.GITHUB_APP_PRIVATE_KEY_PATH || "Not set"}`,
  );
  console.log("");

  // Check private key file
  const privateKeyPath = process.env.GITHUB_APP_PRIVATE_KEY_PATH;
  if (privateKeyPath) {
    const fullPath = path.resolve(privateKeyPath);
    console.log(`Private Key File Check:`);
    console.log(`- Path: ${fullPath}`);
    console.log(`- Exists: ${fs.existsSync(fullPath)}`);

    if (fs.existsSync(fullPath)) {
      const keyContent = fs.readFileSync(fullPath, "utf8");
      console.log(`- Length: ${keyContent.length} characters`);
      console.log(
        `- Starts with PEM header: ${keyContent.includes("-----BEGIN")}`,
      );
      console.log(`- Contains RSA: ${keyContent.includes("RSA PRIVATE KEY")}`);
      console.log(
        `- Contains PRIVATE KEY: ${keyContent.includes("PRIVATE KEY")}`,
      );
    }
    console.log("");
  }

  try {
    // Try to create GitHub App instance
    console.log("Creating GitHub App instance...");

    let privateKey;
    if (privateKeyPath && fs.existsSync(privateKeyPath)) {
      privateKey = fs.readFileSync(privateKeyPath, "utf8");
    } else if (process.env.GITHUB_APP_PRIVATE_KEY) {
      privateKey = process.env.GITHUB_APP_PRIVATE_KEY.replace(/\\n/g, "\n");
    } else {
      throw new Error("No private key found");
    }

    const app = new App({
      appId: process.env.GITHUB_APP_ID,
      privateKey: privateKey,
      webhooks: {
        secret: process.env.GITHUB_WEBHOOK_SECRET,
      },
    });

    console.log("✅ GitHub App instance created successfully");
    console.log(`- App ID: ${app.appId || "undefined"}`);
    console.log(`- Octokit available: ${!!app.octokit}`);
    console.log("");

    // Test authentication
    console.log("Testing GitHub App authentication...");

    // Test authentication using @octokit/auth-app approach
    try {
      console.log("\nTesting with @octokit/auth-app approach...");
      const { Octokit } = require("@octokit/rest");
      const { createAppAuth } = require("@octokit/auth-app");

      const appOctokit = new Octokit({
        authStrategy: createAppAuth,
        auth: {
          appId: process.env.GITHUB_APP_ID,
          privateKey: privateKey,
        },
      });

      const { data: appInfo } = await appOctokit.rest.apps.getAuthenticated();
      console.log("✅ Authentication successful!");
      console.log(`- App Name: ${appInfo.name}`);
      console.log(`- App ID: ${appInfo.id}`);
      console.log(`- Owner: ${appInfo.owner?.login || "N/A"}`);
      console.log(`- Installations: ${appInfo.installations_count || 0}`);
    } catch (authError) {
      console.error("❌ Authentication failed:", authError.message);
      console.error("Full error:", authError);

      // Try fallback JWT approach
      console.log("\nTrying fallback JWT authentication...");
      const { Octokit } = require("@octokit/rest");

      try {
        // Try with simple token auth first to test connectivity
        const testOctokit = new Octokit();
        await testOctokit.rest.meta.get();
        console.log("✅ GitHub API connectivity confirmed");
      } catch (connectError) {
        console.error(
          "❌ GitHub API connectivity failed:",
          connectError.message,
        );
      }

      // Try with app authentication using JWT
      try {
        const jwt = require("jsonwebtoken");
        const now = Math.floor(Date.now() / 1000);

        const payload = {
          iat: now - 60, // issued 60 seconds ago
          exp: now + 10 * 60, // expires in 10 minutes
          iss: process.env.GITHUB_APP_ID,
        };

        const token = jwt.sign(payload, privateKey, { algorithm: "RS256" });
        console.log("✅ JWT token generated successfully");
        console.log(`- Token length: ${token.length}`);

        const appOctokit = new Octokit({
          auth: token,
        });

        const { data: appInfo } = await appOctokit.rest.apps.getAuthenticated();
        console.log("✅ Manual JWT authentication successful!");
        console.log(`- App Name: ${appInfo.name}`);
        console.log(`- App ID: ${appInfo.id}`);
        console.log(`- Owner: ${appInfo.owner?.login || "N/A"}`);
      } catch (jwtError) {
        console.error("❌ JWT authentication failed:", jwtError.message);
      }
    }

    // Test installation access
    console.log("\nTesting installations...");
    try {
      const installations = [];
      for await (const { installation } of app.eachInstallation.iterator()) {
        installations.push(installation);
      }
      console.log(`✅ Found ${installations.length} installation(s)`);
      installations.forEach((inst) => {
        console.log(
          `- Installation ${inst.id}: ${inst.account.login} (${inst.account.type})`,
        );
      });
    } catch (instError) {
      console.log("⚠️ Could not fetch installations:", instError.message);
      console.log("This is normal if no installations exist yet.");
    }
  } catch (error) {
    console.error("❌ Failed to create GitHub App:", error.message);
    console.error("Full error:", error);

    // Additional debugging
    console.log("\nDebugging information:");
    console.log(`- Node.js version: ${process.version}`);
    console.log(`- Working directory: ${process.cwd()}`);
    console.log(`- Environment: ${process.env.NODE_ENV || "not set"}`);

    // Check if required modules are available
    try {
      require("@octokit/app");
      console.log("✅ @octokit/app module available");
    } catch (moduleError) {
      console.log("❌ @octokit/app module not available:", moduleError.message);
    }

    try {
      require("@octokit/rest");
      console.log("✅ @octokit/rest module available");
    } catch (moduleError) {
      console.log(
        "❌ @octokit/rest module not available:",
        moduleError.message,
      );
    }

    try {
      require("jsonwebtoken");
      console.log("✅ jsonwebtoken module available");
    } catch (moduleError) {
      console.log("❌ jsonwebtoken module not available:", moduleError.message);
    }
  }
}

// Run the test
testGitHubApp().catch((error) => {
  console.error("Test script failed:", error);
  process.exit(1);
});
