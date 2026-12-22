/*
 * Copyright (c) 2026 The Ontario Institute for Cancer Research. All rights reserved
 *
 * This program and the accompanying materials are made available under the terms of
 * the GNU Affero General Public License v3.0. You should have received a copy of the
 * GNU Affero General Public License along with this program.
 *  If not, see <http://www.gnu.org/licenses/>.
 *
 * THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY
 * EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES
 * OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT
 * SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT,
 * INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED
 * TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS;
 * OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER
 * IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN
 * ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
 */

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { suite, test } from 'node:test';

const REPOSITORY_ROOT = path.resolve(__dirname, '..');

/**
 * Load the real config module in its own process, started in an empty directory so no environment file
 * is read, with exactly the environment variables given.
 */
const evaluateInChild = (expression: string, environment: Record<string, string>) =>
	spawnSync(
		path.join(REPOSITORY_ROOT, 'node_modules', '.bin', 'tsx'),
		['-e', `console.log(JSON.stringify(${expression}))`],
		{
			cwd: mkdtempSync(path.join(tmpdir(), 'schema-migration-config-')),
			encoding: 'utf8',
			env: {
				NODE_ENV: 'production',
				PATH: process.env.PATH ?? '',
				TSX_TSCONFIG_PATH: path.join(REPOSITORY_ROOT, 'tsconfig.json'),
				...environment,
			},
			timeout: 30000,
		},
	);

const configModule = `require(${JSON.stringify(path.join(__dirname, 'config.ts'))})`;

const loadConfig = (environment: Record<string, string>) =>
	evaluateInChild(`${configModule}.default.migration`, environment);

const readSecrets = (environment: Record<string, string>) =>
	evaluateInChild(`${configModule}.getSecrets()`, environment);

suite('config', () => {
	test('selects the dev chain when MIGRATION_CHAIN is unset', () => {
		const result = loadConfig({});

		assert.equal(result.status, 0, result.stderr);
		assert.match(result.stdout, /"chainName":"dev"/);
	});

	test('selects the prod chain when MIGRATION_CHAIN is prod', () => {
		const result = loadConfig({ MIGRATION_CHAIN: 'prod' });

		assert.equal(result.status, 0, result.stderr);
		assert.match(result.stdout, /"chainName":"prod"/);
	});

	test('stops at startup, naming MIGRATION_CHAIN, when its value is neither dev nor prod', () => {
		const result = loadConfig({ MIGRATION_CHAIN: 'staging' });

		assert.notEqual(result.status, 0);
		assert.match(result.stderr, /MIGRATION_CHAIN must be either 'dev' or 'prod'/);
	});

	suite('getSecrets', () => {
		test('reads the Ego application credentials from EGO_CLIENT_ID and EGO_CLIENT_SECRET', () => {
			const result = readSecrets({ EGO_CLIENT_ID: 'client-1', EGO_CLIENT_SECRET: 'secret-1' });

			assert.equal(result.status, 0, result.stderr);
			assert.deepEqual(JSON.parse(result.stdout), { credentials: { id: 'client-1', secret: 'secret-1' } });
		});

		test('returns empty credentials when the variables are unset', () => {
			const result = readSecrets({});

			assert.equal(result.status, 0, result.stderr);
			assert.deepEqual(JSON.parse(result.stdout), { credentials: { id: '', secret: '' } });
		});

		test('ignores VAULT_* variables', () => {
			const result = readSecrets({
				EGO_CLIENT_ID: 'client-1',
				EGO_CLIENT_SECRET: 'secret-1',
				VAULT_ENABLED: 'true',
				VAULT_SECRETS_PATH: 'secret/path',
				VAULT_URL: 'http://127.0.0.1:1',
			});

			assert.equal(result.status, 0, result.stderr);
			assert.deepEqual(JSON.parse(result.stdout), { credentials: { id: 'client-1', secret: 'secret-1' } });
		});
	});
});
