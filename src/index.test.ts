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
 * Run the real entry point in its own process, started in an empty directory so no environment file is
 * read. SONG and EGO point at a local port nothing listens on, so no request leaves the machine.
 */
const runJob = (environment: Record<string, string>) =>
	spawnSync(path.join(REPOSITORY_ROOT, 'node_modules', '.bin', 'tsx'), [path.join(__dirname, 'index.ts')], {
		cwd: mkdtempSync(path.join(tmpdir(), 'schema-migration-job-')),
		encoding: 'utf8',
		env: {
			EGO_CLIENT_ID: 'test-client',
			EGO_CLIENT_SECRET: 'test-secret',
			EGO_HOST: 'http://127.0.0.1:1',
			NODE_ENV: 'production',
			PATH: process.env.PATH ?? '',
			SONG_HOST: 'http://127.0.0.1:1',
			TSX_TSCONFIG_PATH: path.join(REPOSITORY_ROOT, 'tsconfig.json'),
			...environment,
		},
		timeout: 30000,
	});

suite('the job entry point', () => {
	test('logs the failed check, lists no study and exits with status 0 when the schema version lookup fails', () => {
		const startedAt = Date.now();

		const result = runJob({ MIGRATION_CHAIN: 'prod' });

		assert.equal(result.status, 0, result.stderr);
		assert.ok(Date.now() - startedAt < 8000, 'the process lingered after the run stopped');
		assert.match(result.stdout, /Schema version check failed, no analysis was read/);
		assert.doesNotMatch(result.stdout, /Fetching all studies from Song/);
	});

	test('exits with a non-zero status, after logging, when no application credentials are available', () => {
		const result = runJob({ EGO_CLIENT_ID: '', EGO_CLIENT_SECRET: '' });

		assert.equal(result.status, 1, result.stderr);
		assert.match(result.stdout, /no Application Credentials are available/);
	});
});
