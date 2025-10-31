# Troubleshooting Guide - GitHub Repo Manager App

This guide helps you resolve common issues when setting up and running the GitHub Repo Manager App.

## Quick Diagnosis

If you're getting an authentication error, run the test script first:

```bash
node test-app.js
```

This will help identify the specific issue with your setup.

## Common Issues and Solutions

### 1. "Cannot read properties of undefined (reading 'apps')" Error

**Symptoms:**
```
ERROR ❌ Failed to authenticate GitHub App: Cannot read properties of undefined (reading 'apps')
```

**Causes & Solutions:**

#### A. Missing or Invalid Private Key
```bash
# Check if private key file exists
ls -la config/private-key.pem

# Check private key format
head -n 3 config/private-key.pem
# Should show: -----BEGIN RSA PRIVATE KEY----- or -----BEGIN PRIVATE KEY-----
```

**Solutions:**
- Re-download private key from GitHub App settings
- Ensure file is saved as `config/private-key.pem`
- Check file permissions: `chmod 600 config/private-key.pem`

#### B. Incorrect App ID
```bash
# Check your .env file
cat .env | grep GITHUB_APP_ID
```

**Solution:**
- Verify App ID matches your GitHub App (found in App settings URL)
- Ensure no spaces or quotes around the value

#### C. Wrong Octokit Version
**Solution:**
```bash
# Install specific compatible versions
npm install @octokit/app@13.1.8 @octokit/rest@19.0.13 @octokit/webhooks@11.1.0
```

### 2. "GitHub App private key not found" Error

**Symptoms:**
```
Error: GitHub App private key not found. Set GITHUB_APP_PRIVATE_KEY_PATH or GITHUB_APP_PRIVATE_KEY
```

**Solutions:**

#### Check Environment Variables
```bash
# Verify .env file exists and contains private key path
cat .env | grep GITHUB_APP_PRIVATE_KEY_PATH
```

#### Verify Private Key File
```bash
# Check if file exists at specified path
ls -la ./config/private-key.pem

# Check file content format
file config/private-key.pem
# Should show: ASCII text
```

#### Fix Private Key Path
Update your `.env` file:
```env
GITHUB_APP_PRIVATE_KEY_PATH=./config/private-key.pem
```

### 3. "ENOTFOUND" or Network Connection Errors

**Symptoms:**
```
Error: getaddrinfo ENOTFOUND api.github.com
```

**Solutions:**

#### Check Internet Connection
```bash
# Test GitHub API connectivity
curl -I https://api.github.com

# Test with different DNS
nslookup api.github.com
```

#### Corporate Firewall Issues
```bash
# Set proxy if behind corporate firewall
export HTTPS_PROXY=http://your-proxy:port
export HTTP_PROXY=http://your-proxy:port

# Or add to .env file:
echo "HTTPS_PROXY=http://your-proxy:port" >> .env
```

### 4. "Invalid JWT" or "Bad credentials" Error

**Symptoms:**
```
Error: Bad credentials
Error: Invalid JWT
```

**Solutions:**

#### Check Clock Synchronization
```bash
# Ensure system time is correct
date
# Should match current UTC time closely
```

#### Verify Private Key Format
```bash
# Check private key starts correctly
head -1 config/private-key.pem
# Should be: -----BEGIN RSA PRIVATE KEY----- or -----BEGIN PRIVATE KEY-----

# Check private key ends correctly
tail -1 config/private-key.pem
# Should be: -----END RSA PRIVATE KEY----- or -----END PRIVATE KEY-----
```

#### Re-generate Private Key
1. Go to your GitHub App settings
2. Scroll to "Private keys" section
3. Click "Generate a private key"
4. Download new .pem file
5. Replace `config/private-key.pem` with new file

### 5. "Permission denied" or "Not Found" Repository Errors

**Symptoms:**
```
Error: Not Found
Error: Resource not accessible by integration
```

**Solutions:**

#### Check App Installation
1. Go to GitHub App settings
2. Click "Advanced" tab
3. Check "Recent Deliveries" for webhook events
4. Verify app is installed on target repositories

#### Verify Permissions
Ensure your GitHub App has these permissions:
- **Repository permissions:**
  - Contents: Read & write
  - Metadata: Read
  - Pull requests: Read & write
  - Administration: Write
  - Environments: Write
  - Issues: Write
  - Actions: Read

#### Check Repository Access
```bash
# Test repository access via API
curl -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  https://api.github.com/repos/OWNER/REPO
```

### 6. Webhook Not Receiving Events

**Symptoms:**
- Repository created but not automatically configured
- No webhook deliveries in GitHub App settings

**Solutions:**

#### Verify Webhook URL
1. Check GitHub App settings
2. Ensure webhook URL is publicly accessible
3. For development, use ngrok:
```bash
# Install ngrok
npm install -g ngrok

# Start tunnel
ngrok http 3000

# Update GitHub App webhook URL to: https://your-id.ngrok.io/webhook
```

#### Check Webhook Secret
```bash
# Verify webhook secret in .env
cat .env | grep GITHUB_WEBHOOK_SECRET
```

#### Test Webhook Endpoint
```bash
# Test webhook endpoint is responding
curl -X GET http://localhost:3000/webhook
# Should return: {"message": "Webhook endpoint is ready", "app_id": "..."}
```

### 7. Module Not Found Errors

**Symptoms:**
```
Error: Cannot find module '@octokit/app'
Error: Cannot find module 'express'
```

**Solutions:**

#### Install Dependencies
```bash
# Clean install
rm -rf node_modules package-lock.json
npm install

# Or force reinstall specific packages
npm install @octokit/app @octokit/rest @octokit/webhooks express dotenv
```

#### Check Node.js Version
```bash
node --version
# Should be 18.0.0 or higher

# If older, update Node.js or use nvm
nvm install 18
nvm use 18
```

## Environment Setup Validation

### Complete Environment Check Script

Save this as `check-env.js` and run with `node check-env.js`:

```javascript
const fs = require('fs');
const path = require('path');
require('dotenv').config();

console.log('🔍 Environment Validation\n');

// Check Node.js version
const nodeVersion = process.version;
console.log(`Node.js: ${nodeVersion}`);
if (parseInt(nodeVersion.slice(1)) < 18) {
  console.log('❌ Node.js 18+ required');
}

// Check required files
const files = [
  '.env',
  'config/private-key.pem',
  'src/server.js',
  'package.json'
];

files.forEach(file => {
  const exists = fs.existsSync(file);
  console.log(`${exists ? '✅' : '❌'} ${file}: ${exists ? 'Found' : 'Missing'}`);
});

// Check environment variables
const requiredEnvVars = [
  'GITHUB_APP_ID',
  'GITHUB_WEBHOOK_SECRET',
  'GITHUB_CLIENT_ID',
  'GITHUB_CLIENT_SECRET',
  'GITHUB_APP_PRIVATE_KEY_PATH'
];

console.log('\nEnvironment Variables:');
requiredEnvVars.forEach(varName => {
  const value = process.env[varName];
  console.log(`${value ? '✅' : '❌'} ${varName}: ${value ? 'Set' : 'Missing'}`);
});

// Check private key format
if (process.env.GITHUB_APP_PRIVATE_KEY_PATH) {
  const keyPath = path.resolve(process.env.GITHUB_APP_PRIVATE_KEY_PATH);
  if (fs.existsSync(keyPath)) {
    const keyContent = fs.readFileSync(keyPath, 'utf8');
    const isValidFormat = keyContent.includes('-----BEGIN') && keyContent.includes('PRIVATE KEY');
    console.log(`${isValidFormat ? '✅' : '❌'} Private key format: ${isValidFormat ? 'Valid' : 'Invalid'}`);
  }
}

console.log('\n📝 Next Steps:');
console.log('1. Fix any ❌ issues above');
console.log('2. Run: node test-app.js');
console.log('3. Run: npm start');
```

### Manual Verification Steps

1. **Test GitHub API Access:**
```bash
curl -I https://api.github.com
# Should return: HTTP/2 200
```

2. **Verify JWT Generation:**
```bash
node -e "
const jwt = require('jsonwebtoken');
const fs = require('fs');
const key = fs.readFileSync('config/private-key.pem');
const token = jwt.sign({iss: process.env.GITHUB_APP_ID, iat: Math.floor(Date.now()/1000)}, key, {algorithm: 'RS256'});
console.log('JWT generated:', token.length > 100);
"
```

3. **Test App Authentication:**
```bash
node -e "
const {App} = require('@octokit/app');
const fs = require('fs');
require('dotenv').config();
const app = new App({
  appId: process.env.GITHUB_APP_ID,
  privateKey: fs.readFileSync(process.env.GITHUB_APP_PRIVATE_KEY_PATH, 'utf8')
});
console.log('App created:', !!app);
console.log('Octokit available:', !!app.octokit);
"
```

## GitHub App Configuration Checklist

### Required GitHub App Settings

1. **Basic Information:**
   - [ ] App name is unique
   - [ ] Homepage URL is set
   - [ ] Webhook URL is publicly accessible
   - [ ] Webhook secret matches your .env file

2. **Repository Permissions:**
   - [ ] Contents: Read & write
   - [ ] Metadata: Read  
   - [ ] Pull requests: Read & write
   - [ ] Administration: Write
   - [ ] Environments: Write
   - [ ] Issues: Write
   - [ ] Actions: Read

3. **Subscribe to Events:**
   - [ ] Repository
   - [ ] Installation
   - [ ] Installation repositories
   - [ ] Pull request
   - [ ] Push

4. **Security:**
   - [ ] Private key generated and downloaded
   - [ ] Webhook secret is strong (auto-generated recommended)
   - [ ] SSL verification enabled (production)

## Getting Help

### Debug Information to Collect

When asking for help, include:

1. **System Information:**
```bash
node --version
npm --version
cat package.json | grep -A 10 '"dependencies"'
```

2. **Environment Status:**
```bash
ls -la .env config/private-key.pem
cat .env | grep -v SECRET  # Don't share secrets!
```

3. **Error Logs:**
```bash
# Run with debug logging
LOG_LEVEL=debug node src/server.js
```

4. **GitHub App Configuration:**
   - App ID (not secret)
   - Which permissions are granted
   - Which events are subscribed to

### Common Solutions Summary

| Error | Quick Fix |
|-------|-----------|
| "Cannot read properties of undefined" | Check private key file and App ID |
| "Private key not found" | Verify .env file and private key path |
| "Bad credentials" | Re-download private key from GitHub |
| "Network error" | Check internet/firewall settings |
| "Permission denied" | Verify app installation and permissions |
| "Module not found" | Run `npm install` |
| "Webhook not working" | Use ngrok for development, check URL |

### Support Resources

- **GitHub App Documentation:** https://docs.github.com/en/developers/apps
- **Octokit Documentation:** https://octokit.github.io/rest.js/
- **Project Issues:** [Create an issue](https://github.com/your-repo/issues) with debug info

Remember: Never share your private key, client secret, or webhook secret in public forums!