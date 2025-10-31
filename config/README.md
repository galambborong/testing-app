# GitHub Repo Manager Configuration

## App Information
- **App ID**: 2211720
- **Client ID**: Iv23lilXNJixRNjY5ZrS
- **Setup Date**: 2025-10-31T11:43:42.964Z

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

1. Set your webhook URL to: `https://your-domain.com/webhook`
2. Set the webhook secret to the value in your .env file
3. Enable SSL verification (recommended)

## Development Setup

For local development with webhooks:

1. Install ngrok: `npm install -g ngrok`
2. Start your app: `npm start`
3. In another terminal: `ngrok http 3000`
4. Update your GitHub App webhook URL to the ngrok URL + `/webhook`

## Security Notes

- Keep your private key file secure and never commit it
- Rotate your webhook secret periodically
- Use environment variables for all sensitive data
- Enable SSL verification for webhooks in production

## Repository Settings Applied

When a repository is created or the app is installed, these settings are applied:

- Default branch: main
- Branch protection enabled: Yes
- Required PR reviews: 1
- Allow squash merge: false
- Allow rebase merge: false
- Use PR title as commit message: true
- Create staging environment: true
- Create production environment: true

## Troubleshooting

1. **Authentication Issues**: Check your App ID and private key
2. **Webhook Issues**: Verify the webhook secret and URL
3. **Permission Issues**: Ensure all required permissions are granted
4. **Rate Limiting**: The app respects GitHub's rate limits automatically

For more help, check the logs or open an issue in the repository.
