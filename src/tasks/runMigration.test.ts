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
import { suite, test } from 'node:test';
import { Logger } from '../logger';
import { migrationChains } from '../migration/transforms/consensus_sequence';
import { Result } from '../types';
import { failure, success } from '../types/result';
import { MigrationSummary } from './migrateAndUpdateStudy';
import { runMigration } from './runMigration';

const buildSummary = (study: string): MigrationSummary => ({
	completed: true,
	counts: { error: 0, processed: 0, skipped: 0, successful: 0, total: 0 },
	study,
});

/** Stand-ins for the SONG client and the study migration, recording the order of their calls. */
const buildHarness = (songVersion: Result<number>) => {
	const calls: string[] = [];
	const errorLogs: unknown[][] = [];
	const logger: Logger = {
		debug: () => undefined,
		error: (...messages) => {
			errorLogs.push(messages);
		},
		info: () => undefined,
		log: () => undefined,
		warn: () => undefined,
	};
	const songClient = {
		getLatestSchemaVersion: async (typeName: string) => {
			calls.push(`getLatestSchemaVersion:${typeName}`);
			return songVersion;
		},
		listStudies: async () => {
			calls.push('listStudies');
			return success(['STUDY-A', 'STUDY-B']);
		},
	};
	const migrateStudy = async (study: string) => {
		calls.push(`migrateStudy:${study}`);
		return buildSummary(study);
	};
	return { calls, errorLogs, logger, migrateStudy, songClient };
};

suite('runMigration', () => {
	suite('when SONG newest version equals the version the chain ends at', () => {
		test('checks the version, then lists the studies, then migrates each study in order', async () => {
			const { calls, logger, migrateStudy, songClient } = buildHarness(success(23));

			const result = await runMigration({
				chain: migrationChains.prod,
				chainName: 'prod',
				logger,
				migrateStudy,
				songClient,
			});

			assert.equal(result.success, true);
			assert.deepEqual(calls, [
				'getLatestSchemaVersion:consensus_sequence',
				'listStudies',
				'migrateStudy:STUDY-A',
				'migrateStudy:STUDY-B',
			]);
		});

		test('runs the dev chain against dev version 6', async () => {
			const { logger, migrateStudy, songClient } = buildHarness(success(6));

			const result = await runMigration({
				chain: migrationChains.dev,
				chainName: 'dev',
				logger,
				migrateStudy,
				songClient,
			});

			assert.equal(result.success, true);
		});
	});

	suite('when SONG newest version differs from the version the chain ends at', () => {
		test('reports failure without listing studies or migrating any', async () => {
			const { calls, logger, migrateStudy, songClient } = buildHarness(success(22));

			const result = await runMigration({
				chain: migrationChains.prod,
				chainName: 'prod',
				logger,
				migrateStudy,
				songClient,
			});

			assert.equal(result.success, false);
			assert.deepEqual(calls, ['getLatestSchemaVersion:consensus_sequence']);
		});

		test('logs one error naming the chain, its end version and SONG version', async () => {
			const { errorLogs, logger, migrateStudy, songClient } = buildHarness(success(22));

			await runMigration({ chain: migrationChains.prod, chainName: 'prod', logger, migrateStudy, songClient });

			assert.equal(errorLogs.length, 1);
			assert.match(JSON.stringify(errorLogs[0]), /"chainEndVersion":23.*"chainName":"prod".*"songVersion":22/);
		});

		test('reports failure when the dev chain meets the prod version', async () => {
			const { calls, logger, migrateStudy, songClient } = buildHarness(success(22));

			const result = await runMigration({
				chain: migrationChains.dev,
				chainName: 'dev',
				logger,
				migrateStudy,
				songClient,
			});

			assert.equal(result.success, false);
			assert.deepEqual(calls, ['getLatestSchemaVersion:consensus_sequence']);
		});
	});

	suite('when the version lookup fails', () => {
		test('reports failure without listing studies or migrating any', async () => {
			const { calls, logger, migrateStudy, songClient } = buildHarness(failure('request to SONG timed out'));

			const result = await runMigration({
				chain: migrationChains.prod,
				chainName: 'prod',
				logger,
				migrateStudy,
				songClient,
			});

			assert.equal(result.success, false);
			assert.deepEqual(calls, ['getLatestSchemaVersion:consensus_sequence']);
		});

		test('logs one error naming the chain and its end version, with no SONG version', async () => {
			const { errorLogs, logger, migrateStudy, songClient } = buildHarness(failure('request to SONG timed out'));

			await runMigration({ chain: migrationChains.prod, chainName: 'prod', logger, migrateStudy, songClient });

			assert.equal(errorLogs.length, 1);
			assert.match(JSON.stringify(errorLogs[0]), /"chainEndVersion":23.*"chainName":"prod".*"songVersion":null/);
		});
	});
});
