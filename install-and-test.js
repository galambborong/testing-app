#!/usr/bin/env node

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

console.log('🔧 GitHub Repo Manager App - Install and Test\n');

function runCommand(command, description) {
  console.log(`📦 ${description}...`);
  try {
    execSync(command, { stdio: 'inherit' });
    console.log(`✅ ${description} completed\n`);
    return true;
  } catch (error) {
    console.error(`❌ ${description} failed:`, error.message);
    return false;
  }
}

function checkFile(filePath, description) {
  const exists = fs.existsSync(filePath);
  console.log(`${exists ? '✅' : '❌'} ${description}: ${exists ? 'Found' : 'Missing'}`);
  return exists;
}

async function main() {
  console.log('Step 1: Checking prerequisites...');

  // Check Node.js version
  const nodeVersion = process.version;
  const majorVersion = parseInt(nodeVersion.slice(1).split('.')[0]);
  console.log(`Node.js version: ${nodeVersion}`);

  if (majorVersion < 16) {
    console.error('❌ Node.js 16+ required');
    process.exit(1);
  }

  // Check required files
  checkFile('package.json', 'package.json');
  checkFile('.env', 'Environment file (.env)');
  checkFile('config/private-key.pem', 'Private key file');

  console.log('\nStep 2: Installing dependencies...');
  if (!runCommand('npm install', 'Installing npm dependencies')) {
    console.error('Failed to install dependencies. Please run: npm install');
    process.exit(1);
  }

  console.log('Step 3: Testing GitHub App configuration...');
  if (!runCommand('node test-app.js', 'Testing GitHub App')) {
    console.log('⚠️ GitHub App test failed, but continuing...');
  }

  console.log('Step 4: Starting application...');
  console.log('If the app starts successfully, you can:');
  console.log('- Visit http://localhost:3000 for the dashboard');
  console.log('- Use Ctrl+C to stop the server');
  console.log('- Set up ngrok for webhook testing\n');

  // Start the application
  runCommand('node src/server.js', 'Starting GitHub Repo Manager App');
}

main().catch(error => {
  console.error('❌ Install and test failed:', error);
  process.exit(1);
});
