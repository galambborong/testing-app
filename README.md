# GitHub Repo Manager App

A powerful GitHub App that automatically configures repositories with sensible defaults, enforces best practices, and streamlines development workflows. When a repository is created, this app automatically sets up branch protection, PR settings, environments, and more.

## 🚀 Features

### Automated Repository Configuration
- **Branch Protection**: Automatically protects main branch with customizable rules
- **Pull Request Settings**: Configures PR title as commit message, disables squash/rebase merging
- **Repository Rulesets**: Creates advanced rulesets to enforce push protection
- **Environment Management**: Sets up staging and production environments with protection rules
- **Default Labels**: Creates a consistent set of labels for issue management
- **Workflow Templates**: Adds basic CI/CD workflows and PR templates

### Web Dashboard
- **Real-time Monitoring**: Track app installations and repository configurations
- **Manual Setup**: Configure existing repositories through the web interface
- **Settings Management**: Customize default configurations
- **Activity Logging**: Monitor all app activities and webhook events
- **Installation Management**: View and manage app installations across organizations

### Webhook Integration
- **Repository Events**: Automatically configure new repositories
- **Installation Events**: Handle app installations and removals
- **Pull Request Automation**: Auto-assign labels and perform checks
- **Audit Logging**: Track all changes and activities

## 📋 Prerequisites

- Node.js 18+ 
- A GitHub account with permission to create GitHub Apps
- For production: A public domain for webhooks

## 🛠️ Quick Start

### 1. Clone and Install

```bash
git clone <your-repo-url>
cd testing-app
npm install
```

### 2. Create GitHub App

1. Go to [GitHub Apps](https://github.com/settings/apps/new)
2. Fill in basic information:
   - **Name**: `Your Repo Manager` (must be unique)
   - **Description**: `Automated repository configuration`
   - **Homepage URL**: `https://your-domain.com` (or localhost for dev)

3. Set Webhook URL: `https://your-domain.com/webhook` (use ngrok for development)

4. Configure Permissions:
   - **Repository Permissions**:
     - Contents: Read & Write
     - Metadata: Read
     - Pull requests: Read & Write
     - Administration: Write
     - Environments: Write
     - Issues: Write
     - Actions: Read
   
   - **Subscribe to Events**:
     - Repository
     - Installation
     - Installation repositories
     - Pull request
     - Push

5. Generate and download private key

### 3. Run Setup Script

```bash
npm run setup
```

This interactive script will:
- Guide you through GitHub App configuration
- Set up environment variables
- Configure repository defaults
- Generate necessary files

### 4. Start the Application

```bash
# Development
npm run dev

# Production
npm start
```

### 5. Set up Webhook Tunnel (Development)

```bash
# Install ngrok globally
npm install -g ngrok

# Start tunnel (in separate terminal)
ngrok http 3000

# Update your GitHub App webhook URL to: https://your-ngrok-url.ngrok.io/webhook
```

## 📚 Configuration

### Environment Variables

Key configuration options in `.env`:

```env
# GitHub App Credentials
GITHUB_APP_ID=your_app_id
GITHUB_CLIENT_ID=your_client_id
GITHUB_CLIENT_SECRET=your_client_secret
GITHUB_WEBHOOK_SECRET=your_webhook_secret
GITHUB_APP_PRIVATE_KEY_PATH=./config/private-key.pem

# Repository Defaults
DEFAULT_BRANCH=main
REQUIRE_PR_REVIEWS=true
REQUIRED_APPROVING_REVIEW_COUNT=1
ALLOW_SQUASH_MERGE=false
ALLOW_REBASE_MERGE=false
USE_PR_TITLE_AS_COMMIT_MESSAGE=true

# Environment Creation
CREATE_STAGING_ENV=true
CREATE_PRODUCTION_ENV=true
```

### Repository Settings Applied

When installed on a repository, the app automatically configures:

#### Branch Protection
- ✅ Require pull request reviews (1+ approvers)
- ✅ Dismiss stale reviews when new commits are pushed
- ✅ Require status checks to pass
- ✅ Require branches to be up to date
- ✅ Restrict pushes to main branch
- ❌ Allow force pushes (disabled for safety)

#### Pull Request Settings
- ✅ Use PR title as default commit message
- ❌ Allow squash merging (disabled to maintain history)
- ❌ Allow rebase merging (disabled to maintain history)
- ✅ Allow merge commits (default method)
- ✅ Automatically delete head branches after merge

#### Repository Rulesets
- 🔒 Main branch deletion protection
- 🔒 Force push prevention
- 🔒 Pull request requirement enforcement

#### Environments
- 🏗️ **Staging**: Basic protection with reviewers
- 🏭 **Production**: Enhanced protection with wait timer and restricted branches

#### Labels & Templates
- 📋 Standard label set (bug, enhancement, documentation, etc.)
- 📝 Pull request template with checklist
- ⚙️ Basic CI workflow template

## 🌐 Web Dashboard

Access the dashboard at `http://localhost:3000` to:

### Dashboard Tab
- View app statistics and health status
- Monitor recent activities
- Quick actions (refresh, test webhook, download logs)

### Installations Tab
- View all app installations
- See installation details and repository counts
- Install app on new organizations

### Manual Setup Tab
- Configure existing repositories manually
- Select installation and repository
- View configuration preview

### Settings Tab
- Customize default repository settings
- Configure branch protection rules
- Set up merge policies
- Manage environment creation

## 🔧 API Endpoints

### Health & Info
- `GET /health` - Application health check
- `GET /app/info` - GitHub App information
- `GET /installations` - List all installations

### Repository Management
- `POST /setup-repository` - Manually configure a repository
- `GET /repository/:owner/:repo/config` - Get repository configuration

### Webhooks
- `POST /webhook` - GitHub webhook endpoint
- `GET /webhook` - Webhook status check

## 🚨 Webhook Events Handled

### Repository Events
- **`repository.created`**: Automatically configure new repositories
- **`push`**: Log pushes to main branch for audit

### Installation Events
- **`installation.created`**: Set up all repositories on installation
- **`installation.deleted`**: Clean up and log removal
- **`installation_repositories.added`**: Configure newly added repositories
- **`installation_repositories.removed`**: Log removed repositories

### Pull Request Events
- **`pull_request.opened`**: Auto-assign labels based on content

## 🔒 Security Considerations

### Private Key Management
- Store private key securely in `config/private-key.pem`
- Never commit private keys to version control
- Use environment variables for deployment
- Rotate keys periodically

### Webhook Security
- Use strong webhook secrets (generated automatically)
- Verify webhook signatures
- Enable SSL verification in production
- Log security events

### Permissions
- Request minimal required permissions
- Review permissions regularly
- Monitor app usage and access

## 🐛 Troubleshooting

### Common Issues

**App Authentication Fails**
```bash
# Check your app credentials
curl -H "Authorization: Bearer $(cat config/private-key.pem)" \
  https://api.github.com/app
```

**Webhooks Not Received**
- Verify webhook URL is publicly accessible
- Check webhook secret matches environment variable
- Review GitHub App webhook settings
- Check application logs for errors

**Permission Denied Errors**
- Ensure all required permissions are granted
- Check if app is installed on the repository
- Verify installation has access to specific repositories

**Repository Setup Fails**
- Check repository exists and app has access
- Verify branch exists (some operations require main branch)
- Review error logs for specific permission issues

### Debug Mode

Enable debug logging:
```env
LOG_LEVEL=debug
LOG_WEBHOOK_EVENTS=true
```

### Logs

Application logs include:
- All webhook events received
- Repository configuration actions
- API calls and responses
- Security events and errors

## 📈 Monitoring & Observability

### Health Checks
- Application health: `/health`
- Webhook status: `/webhook`
- Connection status in dashboard

### Metrics
- Installation count and growth
- Repository configuration success rate
- Webhook processing times
- Error rates and types

### Notifications

Optional integrations:
- **Slack**: Repository setup notifications
- **Discord**: Installation and error alerts

Configure webhook URLs in environment:
```env
SLACK_WEBHOOK_URL=https://hooks.slack.com/services/...
DISCORD_WEBHOOK_URL=https://discord.com/api/webhooks/...
```

## 🚀 Deployment

### Local Development
```bash
npm run dev
# Use ngrok for webhook testing
```

### Production Deployment

#### Docker (Recommended)
```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
EXPOSE 3000
CMD ["npm", "start"]
```

#### Environment Variables for Production
- Set `NODE_ENV=production`
- Use proper webhook URL (not ngrok)
- Configure logging and monitoring
- Set up SSL certificates
- Configure reverse proxy (nginx/Apache)

### Cloud Platforms

**Heroku**
```bash
heroku create your-app-name
heroku config:set GITHUB_APP_ID=your_id
# ... set all environment variables
git push heroku main
```

**Vercel/Netlify**
- Configure environment variables in dashboard
- Set build command: `npm run build` (if applicable)
- Set start command: `npm start`

## 🤝 Contributing

### Development Setup
1. Fork the repository
2. Create feature branch: `git checkout -b feature/amazing-feature`
3. Make changes and test thoroughly
4. Commit: `git commit -m 'Add amazing feature'`
5. Push: `git push origin feature/amazing-feature`
6. Create Pull Request

### Code Style
- Use ESLint configuration provided
- Follow conventional commit messages
- Add tests for new features
- Update documentation

### Testing
```bash
npm test
npm run test:watch
npm run test:coverage
```

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🆘 Support

- **Documentation**: Check this README and `/config/README.md`
- **Issues**: [GitHub Issues](https://github.com/your-username/repo-name/issues)
- **Discussions**: [GitHub Discussions](https://github.com/your-username/repo-name/discussions)

## 🗺️ Roadmap

### Planned Features
- [ ] Repository templates integration
- [ ] Custom configuration profiles
- [ ] Bulk repository management
- [ ] Advanced analytics dashboard
- [ ] Integration with more CI/CD platforms
- [ ] Custom webhook handlers
- [ ] Multi-organization management
- [ ] Automated dependency updates

### Completed Features
- [x] Automated repository configuration
- [x] Web dashboard interface
- [x] Webhook event handling
- [x] Branch protection setup
- [x] Environment management
- [x] Pull request automation

---

**Made with ❤️ for better GitHub repository management**