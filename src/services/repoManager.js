const { logger } = require("../utils/logger");

class RepoManager {
  constructor(githubApp) {
    this.githubApp = githubApp;
    this.defaultSettings = {
      defaultBranch: process.env.DEFAULT_BRANCH || "main",
      requirePRReviews: process.env.REQUIRE_PR_REVIEWS === "true",
      dismissStaleReviews: process.env.DISMISS_STALE_REVIEWS === "true",
      requireCodeOwnerReviews:
        process.env.REQUIRE_CODE_OWNER_REVIEWS === "true",
      requiredApprovingReviewCount:
        parseInt(process.env.REQUIRED_APPROVING_REVIEW_COUNT) || 1,
      restrictPushesToMain: process.env.RESTRICT_PUSHES_TO_MAIN === "true",
      allowForcePushes: process.env.ALLOW_FORCE_PUSHES === "true",
      allowDeletions: process.env.ALLOW_DELETIONS === "true",
      requireStatusChecks: process.env.REQUIRE_STATUS_CHECKS === "true",
      requireBranchesUpToDate:
        process.env.REQUIRE_BRANCHES_UP_TO_DATE === "true",
      requiredStatusChecks: JSON.parse(
        process.env.REQUIRED_STATUS_CHECKS || "[]",
      ),
      usePRTitleAsCommitMessage:
        process.env.USE_PR_TITLE_AS_COMMIT_MESSAGE === "true",
      allowSquashMerge: process.env.ALLOW_SQUASH_MERGE === "true",
      allowRebaseMerge: process.env.ALLOW_REBASE_MERGE === "true",
      allowMergeCommit: process.env.ALLOW_MERGE_COMMIT === "true",
      deleteHeadBranchOnMerge:
        process.env.DELETE_HEAD_BRANCH_ON_MERGE === "true",
      createStagingEnv: process.env.CREATE_STAGING_ENV === "true",
      createProductionEnv: process.env.CREATE_PRODUCTION_ENV === "true",
      stagingEnvName: process.env.STAGING_ENV_NAME || "staging",
      productionEnvName: process.env.PRODUCTION_ENV_NAME || "production",
    };
  }

  async setupRepository(installationId, owner, repo) {
    logger.info(`Starting repository setup for ${owner}/${repo}`);
    logger.debug(
      `Installation ID: ${installationId}, Owner: ${owner}, Repo: ${repo}`,
    );
    logger.debug(`GitHub App instance:`, !!this.githubApp);
    logger.debug(
      `GitHub App getInstallationOctokit method:`,
      typeof this.githubApp.getInstallationOctokit,
    );

    try {
      let octokit;

      // Create installation-specific Octokit instance using proven manual approach
      logger.debug(
        `Creating installation-specific Octokit for installation ${installationId}`,
      );

      const { Octokit } = require("@octokit/rest");
      const { createAppAuth } = require("@octokit/auth-app");

      // Get private key
      let privateKey;
      if (process.env.GITHUB_APP_PRIVATE_KEY_PATH) {
        privateKey = require("fs").readFileSync(
          process.env.GITHUB_APP_PRIVATE_KEY_PATH,
          "utf8",
        );
      } else if (process.env.GITHUB_APP_PRIVATE_KEY) {
        privateKey = process.env.GITHUB_APP_PRIVATE_KEY.replace(/\\n/g, "\n");
      } else {
        throw new Error("No private key found in environment variables");
      }

      octokit = new Octokit({
        authStrategy: createAppAuth,
        auth: {
          appId: process.env.GITHUB_APP_ID,
          privateKey: privateKey,
          installationId: installationId,
        },
      });

      logger.debug(`Successfully created installation Octokit instance`);

      logger.debug(`Octokit instance created:`, !!octokit);
      logger.debug(`Octokit.rest available:`, !!octokit?.rest);
      logger.debug(`Octokit.rest.repos available:`, !!octokit?.rest?.repos);

      if (!octokit) {
        throw new Error("Failed to create Octokit instance");
      }

      if (!octokit.rest) {
        throw new Error("Octokit instance missing rest property");
      }

      if (!octokit.rest.repos) {
        throw new Error("Octokit instance missing rest.repos property");
      }

      const actions = [];

      // 1. Configure repository settings
      logger.debug(
        `About to call configureRepositorySettings with octokit:`,
        !!octokit,
      );
      const repoSettings = await this.configureRepositorySettings(
        octokit,
        owner,
        repo,
      );
      actions.push(repoSettings);

      // 2. Set up branch protection rules
      const branchProtection = await this.setupBranchProtection(
        octokit,
        owner,
        repo,
      );
      actions.push(branchProtection);

      // 3. Create rulesets
      const rulesets = await this.createRulesets(octokit, owner, repo);
      actions.push(rulesets);

      // 4. Set up environments
      const environments = await this.setupEnvironments(octokit, owner, repo);
      actions.push(environments);

      // 5. Add default labels
      const labels = await this.setupDefaultLabels(octokit, owner, repo);
      actions.push(labels);

      // 6. Create default issue templates and workflows (optional)
      const templates = await this.setupDefaultFiles(octokit, owner, repo);
      actions.push(templates);

      logger.info(`✅ Repository setup completed for ${owner}/${repo}`);
      return actions.flat();
    } catch (error) {
      logger.error(`❌ Repository setup failed for ${owner}/${repo}:`, error);
      logger.error(`Error message:`, error.message);
      logger.error(`Error stack:`, error.stack);
      throw error;
    }
  }

  async configureRepositorySettings(octokit, owner, repo) {
    logger.info(`Configuring repository settings for ${owner}/${repo}`);
    logger.debug(`Octokit parameter:`, !!octokit);
    logger.debug(`Octokit.rest:`, !!octokit?.rest);
    logger.debug(`Octokit.rest.repos:`, !!octokit?.rest?.repos);
    logger.debug(
      `Octokit.rest.repos.update:`,
      typeof octokit?.rest?.repos?.update,
    );

    const actions = [];

    try {
      // Update repository settings
      const updateData = {
        owner,
        repo,
        has_issues: true,
        has_projects: true,
        has_wiki: false, // Usually better to keep docs in repo
        has_downloads: true,
        allow_squash_merge: this.defaultSettings.allowSquashMerge,
        allow_rebase_merge: this.defaultSettings.allowRebaseMerge,
        allow_merge_commit: this.defaultSettings.allowMergeCommit,
        delete_branch_on_merge: this.defaultSettings.deleteHeadBranchOnMerge,
        allow_auto_merge: false, // Keep manual control
        merge_commit_title: "PR_TITLE",
        merge_commit_message: "PR_BODY",
      };

      logger.debug(`Merge settings being applied:`, {
        allow_squash_merge: this.defaultSettings.allowSquashMerge,
        allow_rebase_merge: this.defaultSettings.allowRebaseMerge,
        allow_merge_commit: this.defaultSettings.allowMergeCommit,
      });

      // Only add squash merge settings if squash merge is enabled
      if (this.defaultSettings.allowSquashMerge) {
        logger.debug(`Adding squash merge settings since squash merge is enabled`);
        updateData.use_squash_pr_title_as_default = this.defaultSettings.usePRTitleAsCommitMessage;
        updateData.squash_merge_commit_title = "PR_TITLE";
        updateData.squash_merge_commit_message = "PR_BODY";
      } else {
        logger.debug(`Skipping squash merge settings since squash merge is disabled`);
      }

      await octokit.rest.repos.update(updateData);
      actions.push("✅ Repository settings updated");

      // Set default branch if not already set
      const { data: repoData } = await octokit.rest.repos.get({ owner, repo });
      if (repoData.default_branch !== this.defaultSettings.defaultBranch) {
        try {
          await octokit.rest.repos.update({
            owner,
            repo,
            default_branch: this.defaultSettings.defaultBranch,
          });
          actions.push(
            `✅ Default branch set to ${this.defaultSettings.defaultBranch}`,
          );
        } catch (error) {
          if (error.status === 422) {
            actions.push(
              `⚠️ Cannot set default branch to ${this.defaultSettings.defaultBranch} (branch may not exist yet)`,
            );
          } else {
            throw error;
          }
        }
      }

      return actions;
    } catch (error) {
      logger.error("Error configuring repository settings:", error);
      throw error;
    }
  }

  async setupBranchProtection(octokit, owner, repo) {
    logger.info(`Setting up branch protection for ${owner}/${repo}`);

    const actions = [];

    try {
      const protectionConfig = {
        owner,
        repo,
        branch: this.defaultSettings.defaultBranch,
        required_status_checks: this.defaultSettings.requireStatusChecks
          ? {
              strict: this.defaultSettings.requireBranchesUpToDate,
              contexts: this.defaultSettings.requiredStatusChecks,
              checks: [],
            }
          : null,
        enforce_admins: false, // Allow admins to bypass in emergencies
        required_pull_request_reviews: this.defaultSettings.requirePRReviews
          ? {
              required_approving_review_count:
                this.defaultSettings.requiredApprovingReviewCount,
              dismiss_stale_reviews: this.defaultSettings.dismissStaleReviews,
              require_code_owner_reviews:
                this.defaultSettings.requireCodeOwnerReviews,
              require_last_push_approval: true,
            }
          : null,
        restrictions: null, // No user/team restrictions by default
        allow_force_pushes: this.defaultSettings.allowForcePushes,
        allow_deletions: this.defaultSettings.allowDeletions,
        block_creations: false,
      };

      await octokit.rest.repos.updateBranchProtection(protectionConfig);
      actions.push(
        `✅ Branch protection enabled for ${this.defaultSettings.defaultBranch}`,
      );

      return actions;
    } catch (error) {
      if (error.status === 404) {
        actions.push(
          `⚠️ Cannot set branch protection on ${this.defaultSettings.defaultBranch} (branch may not exist yet)`,
        );
        return actions;
      }

      logger.error("Error setting up branch protection:", error);
      throw error;
    }
  }

  async createRulesets(octokit, owner, repo) {
    logger.info(`Creating repository rulesets for ${owner}/${repo}`);

    const actions = [];

    try {
      // Create ruleset for main branch protection
      const rulesetConfig = {
        owner,
        repo,
        name: `Protect ${this.defaultSettings.defaultBranch} branch`,
        target: "branch",
        enforcement: "active",
        conditions: {
          ref_name: {
            include: [`refs/heads/${this.defaultSettings.defaultBranch}`],
            exclude: [],
          },
        },
        rules: [
          {
            type: "deletion",
          },
          {
            type: "non_fast_forward",
          },
        ],
      };

      logger.debug(`Ruleset configuration settings:`, {
        requirePRReviews: this.defaultSettings.requirePRReviews,
        requireStatusChecks: this.defaultSettings.requireStatusChecks,
        requiredStatusChecks: this.defaultSettings.requiredStatusChecks,
        requiredStatusChecksLength: this.defaultSettings.requiredStatusChecks.length,
      });

      // Add pull request rule if PR reviews are required
      if (this.defaultSettings.requirePRReviews) {
        rulesetConfig.rules.push({
          type: "pull_request",
          parameters: {
            required_approving_review_count:
              this.defaultSettings.requiredApprovingReviewCount,
            dismiss_stale_reviews_on_push:
              this.defaultSettings.dismissStaleReviews,
            require_code_owner_review:
              this.defaultSettings.requireCodeOwnerReviews,
            require_last_push_approval: true,
            required_review_thread_resolution: false,
          },
        });
      }

      // Add required status checks if enabled
      if (
        this.defaultSettings.requireStatusChecks &&
        this.defaultSettings.requiredStatusChecks.length > 0
      ) {
        const statusChecksRule = {
          type: "required_status_checks",
          parameters: {
            required_status_checks:
              this.defaultSettings.requiredStatusChecks.map((check) => ({
                context: check,
              })),
            strict_required_status_checks_policy:
              this.defaultSettings.requireBranchesUpToDate,
          },
        };

        logger.debug(`Adding status checks rule:`, statusChecksRule);
        rulesetConfig.rules.push(statusChecksRule);
      } else {
        logger.debug(`Skipping status checks rule - requireStatusChecks: ${this.defaultSettings.requireStatusChecks}, checks length: ${this.defaultSettings.requiredStatusChecks.length}`);
      }

      logger.debug(`Final ruleset config:`, JSON.stringify(rulesetConfig, null, 2));
      await octokit.rest.repos.createRepoRuleset(rulesetConfig);
      actions.push(
        `✅ Repository ruleset created for ${this.defaultSettings.defaultBranch} protection`,
      );

      return actions;
    } catch (error) {
      // Repository rulesets might not be available for all repos
      if (error.status === 404 || error.status === 403) {
        actions.push(
          "⚠️ Repository rulesets not available (requires GitHub Pro or Enterprise)",
        );
        return actions;
      }

      logger.error("Error creating repository rulesets:", error);
      throw error;
    }
  }

  async setupEnvironments(octokit, owner, repo) {
    logger.info(`Setting up environments for ${owner}/${repo}`);

    const actions = [];

    try {
      const environments = [];

      if (this.defaultSettings.createStagingEnv) {
        environments.push({
          name: this.defaultSettings.stagingEnvName,
          protection_rules: [
            {
              type: "required_reviewers",
              reviewers: [],
            },
          ],
          deployment_branch_policy: {
            protected_branches: false,
            custom_branch_policies: true,
          },
        });
      }

      if (this.defaultSettings.createProductionEnv) {
        environments.push({
          name: this.defaultSettings.productionEnvName,
          protection_rules: [
            {
              type: "required_reviewers",
              reviewers: [],
            },
            {
              type: "wait_timer",
              wait_timer: 5, // 5 minute delay before deployment
            },
          ],
          deployment_branch_policy: {
            protected_branches: true,
            custom_branch_policies: false,
          },
        });
      }

      for (const env of environments) {
        try {
          await octokit.rest.repos.createOrUpdateEnvironment({
            owner,
            repo,
            environment_name: env.name,
            wait_timer: env.protection_rules.find(
              (r) => r.type === "wait_timer",
            )?.wait_timer,
            reviewers:
              env.protection_rules.find((r) => r.type === "required_reviewers")
                ?.reviewers || [],
            deployment_branch_policy: env.deployment_branch_policy,
          });

          actions.push(`✅ Environment '${env.name}' created`);
        } catch (envError) {
          if (envError.status === 422) {
            actions.push(`⚠️ Environment '${env.name}' already exists`);
          } else {
            throw envError;
          }
        }
      }

      return actions;
    } catch (error) {
      logger.error("Error setting up environments:", error);
      // Don't fail the entire setup if environments fail
      actions.push(
        "⚠️ Failed to set up some environments (may require specific permissions)",
      );
      return actions;
    }
  }

  async setupDefaultLabels(octokit, owner, repo) {
    logger.info(`Setting up default labels for ${owner}/${repo}`);

    const actions = [];

    const defaultLabels = [
      { name: "bug", color: "d73a4a", description: "Something isn't working" },
      {
        name: "documentation",
        color: "0075ca",
        description: "Improvements or additions to documentation",
      },
      {
        name: "enhancement",
        color: "a2eeef",
        description: "New feature or request",
      },
      {
        name: "good first issue",
        color: "7057ff",
        description: "Good for newcomers",
      },
      {
        name: "help wanted",
        color: "008672",
        description: "Extra attention is needed",
      },
      {
        name: "priority: high",
        color: "b60205",
        description: "High priority issue",
      },
      {
        name: "priority: medium",
        color: "fbca04",
        description: "Medium priority issue",
      },
      {
        name: "priority: low",
        color: "0e8a16",
        description: "Low priority issue",
      },
      {
        name: "wontfix",
        color: "ffffff",
        description: "This will not be worked on",
      },
      {
        name: "duplicate",
        color: "cfd3d7",
        description: "This issue or pull request already exists",
      },
    ];

    try {
      for (const label of defaultLabels) {
        try {
          await octokit.rest.issues.createLabel({
            owner,
            repo,
            name: label.name,
            color: label.color,
            description: label.description,
          });
          actions.push(`✅ Label '${label.name}' created`);
        } catch (labelError) {
          if (labelError.status === 422) {
            // Label already exists, try to update it
            try {
              await octokit.rest.issues.updateLabel({
                owner,
                repo,
                name: label.name,
                color: label.color,
                description: label.description,
              });
              actions.push(`✅ Label '${label.name}' updated`);
            } catch (updateError) {
              actions.push(`⚠️ Could not update label '${label.name}'`);
            }
          } else {
            throw labelError;
          }
        }
      }

      return actions;
    } catch (error) {
      logger.error("Error setting up default labels:", error);
      actions.push("⚠️ Failed to set up some default labels");
      return actions;
    }
  }

  async setupDefaultFiles(octokit, owner, repo) {
    logger.info(`Setting up default files for ${owner}/${repo}`);

    const actions = [];

    try {
      // Check if .github directory exists
      let githubDirExists = false;
      try {
        await octokit.rest.repos.getContent({
          owner,
          repo,
          path: ".github",
        });
        githubDirExists = true;
      } catch (error) {
        if (error.status !== 404) {
          throw error;
        }
      }

      // Create basic GitHub workflow for CI
      const workflowContent = `name: CI

on:
  push:
    branches: [ ${this.defaultSettings.defaultBranch} ]
  pull_request:
    branches: [ ${this.defaultSettings.defaultBranch} ]

jobs:
  test:
    runs-on: ubuntu-latest

    steps:
    - uses: actions/checkout@v4

    - name: Setup Node.js
      uses: actions/setup-node@v4
      with:
        node-version: '18'
        cache: 'npm'

    - name: Install dependencies
      run: npm ci

    - name: Run tests
      run: npm test

    - name: Run linting
      run: npm run lint
`;

      try {
        await octokit.rest.repos.createOrUpdateFileContents({
          owner,
          repo,
          path: ".github/workflows/ci.yml",
          message: "Add CI workflow",
          content: Buffer.from(workflowContent).toString("base64"),
        });
        actions.push("✅ CI workflow created");
      } catch (error) {
        if (error.status !== 422) {
          // File might already exist
          actions.push("⚠️ Could not create CI workflow");
        }
      }

      // Create pull request template
      const prTemplate = `## Description
Brief description of the changes in this PR.

## Type of change
- [ ] Bug fix (non-breaking change which fixes an issue)
- [ ] New feature (non-breaking change which adds functionality)
- [ ] Breaking change (fix or feature that would cause existing functionality to not work as expected)
- [ ] Documentation update

## Testing
- [ ] I have performed a self-review of my own code
- [ ] I have commented my code, particularly in hard-to-understand areas
- [ ] I have made corresponding changes to the documentation
- [ ] My changes generate no new warnings
- [ ] I have added tests that prove my fix is effective or that my feature works
- [ ] New and existing unit tests pass locally with my changes

## Screenshots (if applicable)
Add screenshots to help explain your changes.
`;

      try {
        await octokit.rest.repos.createOrUpdateFileContents({
          owner,
          repo,
          path: ".github/pull_request_template.md",
          message: "Add pull request template",
          content: Buffer.from(prTemplate).toString("base64"),
        });
        actions.push("✅ PR template created");
      } catch (error) {
        if (error.status !== 422) {
          actions.push("⚠️ Could not create PR template");
        }
      }

      return actions;
    } catch (error) {
      logger.error("Error setting up default files:", error);
      actions.push("⚠️ Failed to set up some default files");
      return actions;
    }
  }

  async getRepositoryConfig(installationId, owner, repo) {
    logger.info(`Fetching configuration for ${owner}/${repo}`);

    const octokit = await this.githubApp.getInstallationOctokit(installationId);

    try {
      const [repoData, branchProtection, environments, labels] =
        await Promise.allSettled([
          octokit.rest.repos.get({ owner, repo }),
          octokit.rest.repos.getBranchProtection({
            owner,
            repo,
            branch: this.defaultSettings.defaultBranch,
          }),
          octokit.rest.repos.getAllEnvironments({ owner, repo }),
          octokit.rest.issues.listLabelsForRepo({ owner, repo }),
        ]);

      return {
        repository:
          repoData.status === "fulfilled" ? repoData.value.data : null,
        branchProtection:
          branchProtection.status === "fulfilled"
            ? branchProtection.value.data
            : null,
        environments:
          environments.status === "fulfilled" ? environments.value.data : null,
        labels: labels.status === "fulfilled" ? labels.value.data : null,
        configuredBy: "GitHub Repo Manager App",
        lastUpdated: new Date().toISOString(),
      };
    } catch (error) {
      logger.error("Error fetching repository configuration:", error);
      throw error;
    }
  }
}

module.exports = RepoManager;
