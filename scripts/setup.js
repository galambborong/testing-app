#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const readline = require('readline');
const crypto = require('crypto');

class GitHubAppSetup {
  constructor() {
    this.rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout
    });

    this.config = {};
  }

  async run() {
    console.log('🚀 GitHub Repo Manager App Setup\n');
    console.log('This script will help you configure your GitHub App for automated repository management.\n');

    try {
      await this.checkPrerequisites();
      await this.gatherAppInfo();
      await this.setupEnvironment();
      await this.validateConfiguration();
      await this.generateDocumentation();

      console.log('\n✅ Setup completed successfully!');
      console.log('\nNext steps:');
      console.log('1. Start the application: npm start');
      console.log('2. Set up a tunnel (ngrok) for webhook development');
      console.log('3. Configure your GitHub App webhook URL');
      console.log('4. Install your app on repositories');

    } catch (error) {
      console.error('\n❌ Setup failed:', error.message);
      process.exit(1);
    } finally {
      this.rl.close();
    }
  }

  async checkPrerequisites() {
    console.log('🔍 Checking prerequisites...\n');

    // Check Node.js version
    const nodeVersion = process.version;
    const majorVersion = parseInt(nodeVersion.slice(1).split('.')[0]);

    if (majorVersion < 18) {
      throw new Error(`Node.js 18+ required. Current version: ${nodeVersion}`);
    }
    console.log(`✅ Node.js version: ${nodeVersion}`);

    // Check if package.json exists
    const packageJsonPath = path.join(__dirname, '..', 'package.json');
    if (!fs.existsSync(packageJsonPath)) {
      throw new Error('package.json not found. Run npm init first.');
    }
    console.log('✅ package.json found');

    // Check if dependencies are installed
    const nodeModulesPath = path.join(__dirname, '..', 'node_modules');
    if (!fs.existsSync(nodeModulesPath)) {
      console.log('⚠️  Dependencies not installed. Run: npm install');
    } else {
      console.log('✅ Dependencies installed');
    }

    console.log('');
  }

  async gatherAppInfo() {
    console.log('📝 GitHub App Configuration\n');
    console.log('You need to create a GitHub App first:');
    console.log('1. Go to https://github.com/settings/apps/new');
    console.log('2. Fill in the basic information');
    console.log('3. Set permissions and events (see documentation)');
    console.log('4. Generate a private key and download it\n');

    // App ID
    this.config.appId = await this.prompt('Enter your GitHub App ID: ');
    if (!this.config.appId || isNaN(this.config.appId)) {
      throw new Error('Valid App ID is required');
    }

    // Client ID and Secret
    this.config.clientId = await this.prompt('Enter your GitHub App Client ID: ');
    this.config.clientSecret = await this.prompt('Enter your GitHub App Client Secret: ');

    // Webhook secret
    const useRandomSecret = await this.promptYesNo('Generate random webhook secret? (recommended)', true);
    if (useRandomSecret) {
      this.config.webhookSecret = this.generateWebhookSecret();
      console.log(`Generated webhook secret: ${this.config.webhookSecret}`);
    } else {
      this.config.webhookSecret = await this.prompt('Enter your webhook secret: ');
    }

    // Private key
    await this.setupPrivateKey();

    // App name (optional, for installation URL)
    this.config.appName = await this.prompt('Enter your GitHub App name (optional): ');
  }

  async setupPrivateKey() {
    console.log('\n🔐 Private Key Setup\n');

    const keyOptions = [
      'I have a private key file (.pem)',
      'I have the private key content',
      'I need to generate/download one'
    ];

    console.log('How do you want to provide the private key?');
    keyOptions.forEach((option, index) => {
      console.log(`${index + 1}. ${option}`);
    });

    const choice = await this.prompt('Choose an option (1-3): ');

    switch (choice) {
      case '1':
        await this.setupPrivateKeyFromFile();
        break;
      case '2':
        await this.setupPrivateKeyFromContent();
        break;
      case '3':
        this.showPrivateKeyInstructions();
        throw new Error('Please generate a private key and run setup again');
      default:
        throw new Error('Invalid choice');
    }
  }

  async setupPrivateKeyFromFile() {
    const keyPath = await this.prompt('Enter path to private key file: ');
    const resolvedPath = path.resolve(keyPath);

    if (!fs.existsSync(resolvedPath)) {
      throw new Error(`Private key file not found: ${resolvedPath}`);
    }

    // Copy to config directory
    const configDir = path.join(__dirname, '..', 'config');
    if (!fs.existsSync(configDir)) {
      fs.mkdirSync(configDir, { recursive: true });
    }

    const targetPath = path.join(configDir, 'private-key.pem');
    fs.copyFileSync(resolvedPath, targetPath);

    console.log(`✅ Private key copied to: ${targetPath}`);
    this.config.privateKeyPath = './config/private-key.pem';
  }

  async setupPrivateKeyFromContent() {
    console.log('Paste your private key content (press Enter twice when done):');

    let keyContent = '';
    let emptyLineCount = 0;

    return new Promise((resolve) => {
      const tempRl = readline.createInterface({
        input: process.stdin,
        output: process.stdout
      });

      tempRl.on('line', (line) => {
        if (line.trim() === '') {
          emptyLineCount++;
          if (emptyLineCount >= 2) {
            tempRl.close();
            return;
          }
        } else {
          emptyLineCount = 0;
        }
        keyContent += line + '\n';
      });

      tempRl.on('close', () => {
        if (!keyContent.includes('BEGIN RSA PRIVATE KEY') && !keyContent.includes('BEGIN PRIVATE KEY')) {
          throw new Error('Invalid private key format');
        }

        // Save to config directory
        const configDir = path.join(__dirname, '..', 'config');
        if (!fs.existsSync(configDir)) {
          fs.mkdirSync(configDir, { recursive: true });
        }

        const keyPath = path.join(configDir, 'private-key.pem');
        fs.writeFileSync(keyPath, keyContent.trim(), { mode: 0o600 });

        console.log(`✅ Private key saved to: ${keyPath}`);
        this.config.privateKeyPath = './config/private-key.pem';
        resolve();
      });
    });
  }

  showPrivateKeyInstructions() {
    console.log('\n📋 Private Key Generation Instructions:');
    console.log('1. Go to your GitHub App settings');
    console.log('2. Scroll down to "Private keys" section');
    console.log('3. Click "Generate a private key"');
    console.log('4. Download the .pem file');
    console.log('5. Run this setup script again\n');
  }

  async setupEnvironment() {
    console.log('\n⚙️  Environment Configuration\n');

    // Server configuration
    this.config.port = await this.prompt('Server port (default: 3000): ') || '3000';
    this.config.nodeEnv = await this.prompt('Environment (development/production) [development]: ') || 'development';

    // Repository defaults
    console.log('\n📁 Repository Default Settings:');
    this.config.defaultBranch = await this.prompt('Default branch name [main]: ') || 'main';
    this.config.requirePRReviews = await this.promptYesNo('Require pull request reviews?', true);
    this.config.requiredReviews = await this.prompt('Required approving reviews (1-6) [1]: ') || '1';
    this.config.allowSquashMerge = await this.promptYesNo('Allow squash merging?', false);
    this.config.allowRebaseMerge = await this.promptYesNo('Allow rebase merging?', false);
    this.config.usePRTitle = await this.promptYesNo('Use PR title as commit message?', true);

    // Environments
    console.log('\n🌍 Environment Setup:');
    this.config.createStaging = await this.promptYesNo('Create staging environment?', true);
    this.config.createProduction = await this.promptYesNo('Create production environment?', true);

    // Optional integrations
    console.log('\n🔔 Optional Integrations:');
    this.config.slackWebhook = await this.prompt('Slack webhook URL (optional): ');
    this.config.discordWebhook = await this.prompt('Discord webhook URL (optional): ');
  }

  async validateConfiguration() {
    console.log('\n🔍 Validating configuration...\n');

    // Validate required fields
    const requiredFields = ['appId', 'clientId', 'clientSecret', 'webhookSecret'];
    for (const field of requiredFields) {
      if (!this.config[field]) {
        throw new Error(`Missing required field: ${field}`);
      }
    }

    // Validate private key
    if (this.config.privateKeyPath) {
      const keyPath = path.resolve(__dirname, '..', this.config.privateKeyPath);
      if (!fs.existsSync(keyPath)) {
        throw new Error(`Private key file not found: ${keyPath}`);
      }
      console.log('✅ Private key file validated');
    }

    // Validate numeric values
    if (isNaN(this.config.appId) || isNaN(this.config.port)) {
      throw new Error('App ID and port must be numeric');
    }

    const reviews = parseInt(this.config.requiredReviews);
    if (reviews < 1 || reviews > 6) {
      throw new Error('Required reviews must be between 1 and 6');
    }

    console.log('✅ Configuration validated');
  }

  async generateDocumentation() {
    console.log('\n📚 Generating configuration files...\n');

    // Create .env file
    const envContent = this.generateEnvFile();
    fs.writeFileSync(path.join(__dirname, '..', '.env'), envContent);
    console.log('✅ .env file created');

    // Create app-config.json for reference
    const configContent = JSON.stringify({
      app_id: this.config.appId,
      name: this.config.appName || 'GitHub Repo Manager',
      created: new Date().toISOString(),
      settings: {
        default_branch: this.config.defaultBranch,
        require_pr_reviews: this.config.requirePRReviews,
        required_reviews: parseInt(this.config.requiredReviews),
        allow_squash_merge: this.config.allowSquashMerge,
        allow_rebase_merge: this.config.allowRebaseMerge,
        use_pr_title_as_commit: this.config.usePRTitle,
        create_staging_env: this.config.createStaging,
        create_production_env: this.config.createProduction
      }
    }, null, 2);

    const configDir = path.join(__dirname, '..', 'config');
    if (!fs.existsSync(configDir)) {
      fs.mkdirSync(configDir, { recursive: true });
    }

    fs.writeFileSync(path.join(configDir, 'app-config.json'), configContent);
    console.log('✅ Configuration file created');

    // Create README for the config
    const readmeContent = this.generateConfigReadme();
    fs.writeFileSync(path.join(configDir, 'README.md'), readmeContent);
    console.log('✅ Configuration documentation created');
  }

  generateEnvFile() {
    const jwtSecret = crypto.randomBytes(32).toString('hex');

    return `# GitHub App Configuration
GITHUB_APP_ID=${this.config.appId}
GITHUB_APP_PRIVATE_KEY_PATH=${this.config.privateKeyPath}
GITHUB_WEBHOOK_SECRET=${this.config.webhookSecret}
GITHUB_CLIENT_ID=${this.config.clientId}
GITHUB_CLIENT_SECRET=${this.config.clientSecret}

# Server Configuration
PORT=${this.config.port}
NODE_ENV=${this.config.nodeEnv}
HOST=localhost

# Security
JWT_SECRET=${jwtSecret}

# Repository Default Settings
DEFAULT_BRANCH=${this.config.defaultBranch}
REQUIRE_PR_REVIEWS=${this.config.requirePRReviews}
DISMISS_STALE_REVIEWS=true
REQUIRE_CODE_OWNER_REVIEWS=false
REQUIRED_APPROVING_REVIEW_COUNT=${this.config.requiredReviews}
RESTRICT_PUSHES_TO_MAIN=true
ALLOW_FORCE_PUSHES=false
ALLOW_DELETIONS=false

# Pull Request Settings
USE_PR_TITLE_AS_COMMIT_MESSAGE=${this.config.usePRTitle}
ALLOW_SQUASH_MERGE=${this.config.allowSquashMerge}
ALLOW_REBASE_MERGE=${this.config.allowRebaseMerge}
ALLOW_MERGE_COMMIT=true
DELETE_HEAD_BRANCH_ON_MERGE=true

# Environment Settings
CREATE_STAGING_ENV=${this.config.createStaging}
CREATE_PRODUCTION_ENV=${this.config.createProduction}
STAGING_ENV_NAME=staging
PRODUCTION_ENV_NAME=production

# Branch Protection Settings
REQUIRE_STATUS_CHECKS=true
REQUIRE_BRANCHES_UP_TO_DATE=true
REQUIRED_STATUS_CHECKS=["continuous-integration"]

# Logging
LOG_LEVEL=info
LOG_WEBHOOK_EVENTS=true

# Optional Notifications
${this.config.slackWebhook ? `SLACK_WEBHOOK_URL=${this.config.slackWebhook}` : '# SLACK_WEBHOOK_URL='}
${this.config.discordWebhook ? `DISCORD_WEBHOOK_URL=${this.config.discordWebhook}` : '# DISCORD_WEBHOOK_URL='}
NOTIFY_ON_REPO_CREATION=true
`;
  }

  generateConfigReadme() {
    return `# GitHub Repo Manager Configuration

## App Information
- **App ID**: ${this.config.appId}
- **Client ID**: ${this.config.clientId}
- **Setup Date**: ${new Date().toISOString()}

## Required Permissions

Your GitHub App needs the following permissions:

### Repository Permissions
- **Contents**: Read & Write (for creating files)
- **Metadata**: Read (for repository information)
- **Pull requests**: Read & Write (for PR settings)
- **Administration**: Write (for repository settings)
- **Environments**: Write (for deployment environments)
- **Issues**: Write (for labels and templates)
- **Actions**: Read (for workflow files)

### Organization Permissions
- **Members**: Read (for team assignments, optional)

### Events
Subscribe to these webhook events:
- Repository (created)
- Installation (created, deleted)
- Installation repositories (added, removed)
- Pull request (opened, closed)
- Push

## Webhook Configuration

1. Set your webhook URL to: \`https://your-domain.com/webhook\`
2. Set the webhook secret to the value in your .env file
3. Enable SSL verification (recommended)

## Development Setup

For local development with webhooks:

1. Install ngrok: \`npm install -g ngrok\`
2. Start your app: \`npm start\`
3. In another terminal: \`ngrok http ${this.config.port}\`
4. Update your GitHub App webhook URL to the ngrok URL + \`/webhook\`

## Security Notes

- Keep your private key file secure and never commit it
- Rotate your webhook secret periodically
- Use environment variables for all sensitive data
- Enable SSL verification for webhooks in production

## Repository Settings Applied

When a repository is created or the app is installed, these settings are applied:

- Default branch: ${this.config.defaultBranch}
- Branch protection enabled: Yes
- Required PR reviews: ${this.config.requiredReviews}
- Allow squash merge: ${this.config.allowSquashMerge}
- Allow rebase merge: ${this.config.allowRebaseMerge}
- Use PR title as commit message: ${this.config.usePRTitle}
- Create staging environment: ${this.config.createStaging}
- Create production environment: ${this.config.createProduction}

## Troubleshooting

1. **Authentication Issues**: Check your App ID and private key
2. **Webhook Issues**: Verify the webhook secret and URL
3. **Permission Issues**: Ensure all required permissions are granted
4. **Rate Limiting**: The app respects GitHub's rate limits automatically

For more help, check the logs or open an issue in the repository.
`;
  }

  generateWebhookSecret() {
    return crypto.randomBytes(32).toString('hex');
  }

  async prompt(question) {
    return new Promise((resolve) => {
      this.rl.question(question, (answer) => {
        resolve(answer.trim());
      });
    });
  }

  async promptYesNo(question, defaultValue = false) {
    const defaultText = defaultValue ? 'Y/n' : 'y/N';
    const answer = await this.prompt(`${question} (${defaultText}): `);

    if (answer.toLowerCase() === 'y' || answer.toLowerCase() === 'yes') {
      return true;
    } else if (answer.toLowerCase() === 'n' || answer.toLowerCase() === 'no') {
      return false;
    } else if (answer === '') {
      return defaultValue;
    }

    console.log('Please answer y/n');
    return this.promptYesNo(question, defaultValue);
  }
}

// Run the setup if this file is executed directly
if (require.main === module) {
  const setup = new GitHubAppSetup();
  setup.run().catch((error) => {
    console.error('Setup failed:', error);
    process.exit(1);
  });
}

module.exports = GitHubAppSetup;
