import * as core from '@actions/core';
import fs from 'fs';
import axios, { isAxiosError } from 'axios';
import { installBinaryen } from './binaryen/install.js';
import { installTinyGo } from './tinygo/install.js';

async function validateSubscription() {
  const eventPath = process.env.GITHUB_EVENT_PATH;
  let repoPrivate: boolean | undefined;

  if (eventPath && fs.existsSync(eventPath)) {
    const eventData = JSON.parse(fs.readFileSync(eventPath, 'utf8'));
    repoPrivate = eventData?.repository?.private;
  }

  const upstream = 'acifani/setup-tinygo';
  const action = process.env.GITHUB_ACTION_REPOSITORY;
  const docsUrl =
    'https://docs.stepsecurity.io/actions/stepsecurity-maintained-actions';

  core.info('');
  core.info('\u001b[1;36mStepSecurity Maintained Action\u001b[0m');
  core.info(`Secure drop-in replacement for ${upstream}`);
  if (repoPrivate === false)
    core.info('\u001b[32m\u2713 Free for public repositories\u001b[0m');
  core.info(`\u001b[36mLearn more:\u001b[0m ${docsUrl}`);
  core.info('');

  if (repoPrivate === false) return;

  const serverUrl = process.env.GITHUB_SERVER_URL || 'https://github.com';
  const body: Record<string, string> = { action: action || '' };
  if (serverUrl !== 'https://github.com') body.ghes_server = serverUrl;
  try {
    await axios.post(
      `https://agent.api.stepsecurity.io/v1/github/${process.env.GITHUB_REPOSITORY}/actions/maintained-actions-subscription`,
      body,
      { timeout: 3000 },
    );
  } catch (error) {
    if (isAxiosError(error) && error.response?.status === 403) {
      core.error(
        `\u001b[1;31mThis action requires a StepSecurity subscription for private repositories.\u001b[0m`,
      );
      core.error(
        `\u001b[31mLearn how to enable a subscription: ${docsUrl}\u001b[0m`,
      );
      process.exit(1);
    }
    core.info('Timeout or API not reachable. Continuing to next step.');
  }
}

setup();

async function setup() {
  try {
    await validateSubscription();

    const tinyGoVersion = core.getInput('tinygo-version');
    core.info(`Setting up tinygo version ${tinyGoVersion}`);
    await installTinyGo(tinyGoVersion);

    const shouldInstallBinaryen = core.getInput('install-binaryen');
    if (shouldInstallBinaryen === 'false') {
      core.info('Skipping binaryen installation');
    } else {
      const binaryenVersion = core.getInput('binaryen-version');
      core.info(`Setting up binaryen version ${binaryenVersion}`);
      await installBinaryen(binaryenVersion);
    }
  } catch (error: any) {
    core.setFailed(error.message);
  }
}
