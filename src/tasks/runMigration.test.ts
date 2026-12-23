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
import { unknownToString } from '../utils/typeUtils';
import { MigrationSummary } from './migrateAndUpdateStudy';
import { reportRunEnd, runMigration } from './runMigration';

const buildSummary = (study: string, error: number = 0, completed: boolean = true): MigrationSummary => ({
	completed,
	counts: { error, processed: error + 5, skipped: 0, successful: 5, total: error + 5 },
	study,
});

/** Stand-ins for the SONG client and the study migration, recording the order of their calls. */
type HarnessOptions = {
	errorsByStudy?: Record<string, number>;
	incompleteStudies?: string[];
	studies?: Result<string[]>;
};

const buildHarness = (songVersion: Result<number>, options: HarnessOptions = {}) => {
	const { errorsByStudy = {}, incompleteStudies = [], studies = success(['STUDY-A', 'STUDY-B']) } = options;
	const calls: string[] = [];
	const errorLogs: unknown[][] = [];
	const infoLogs: unknown[][] = [];
	const logger: Logger = {
		debug: () => undefined,
		error: (...messages) => {
			errorLogs.push(messages);
		},
		info: (...messages) => {
			infoLogs.push(messages);
		},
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
			return studies;
		},
	};
	const migrateStudy = async (study: string) => {
		calls.push(`migrateStudy:${study}`);
		return buildSummary(study, errorsByStudy[study], !incompleteStudies.includes(study));
	};
	return { calls, errorLogs, infoLogs, logger, migrateStudy, songClient };
};

suite('runMigration', () => {
	suite('when SONG newest version equals the version the chain ends at', () => {
		test('checks the version, then lists the studies, then migrates each study in order', async () => {
			const { calls, logger, migrateStudy, songClient } = buildHarness(success(24));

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

		test('runs the dev chain against dev version 7', async () => {
			const { logger, migrateStudy, songClient } = buildHarness(success(7));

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
			assert.match(JSON.stringify(errorLogs[0]), /"chainEndVersion":24.*"chainName":"prod".*"songVersion":22/);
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
			assert.match(JSON.stringify(errorLogs[0]), /"chainEndVersion":24.*"chainName":"prod".*"songVersion":null/);
		});
	});
});

suite('runMigration outcome', () => {
	test('reports no failed analyses and no unfinished studies when every update succeeded', async () => {
		const { logger, migrateStudy, songClient } = buildHarness(success(24));

		const result = await runMigration({
			chain: migrationChains.prod,
			chainName: 'prod',
			logger,
			migrateStudy,
			songClient,
		});

		assert.deepEqual(result, { success: true, data: { failedAnalyses: 0, incompleteStudies: [] } });
	});

	test('reports the failed analyses summed over every study', async () => {
		const { logger, migrateStudy, songClient } = buildHarness(success(24), {
			errorsByStudy: { 'STUDY-A': 893, 'STUDY-B': 7 },
		});

		const result = await runMigration({
			chain: migrationChains.prod,
			chainName: 'prod',
			logger,
			migrateStudy,
			songClient,
		});

		assert.deepEqual(result, { success: true, data: { failedAnalyses: 900, incompleteStudies: [] } });
	});

	test('names the studies that did not finish', async () => {
		const { logger, migrateStudy, songClient } = buildHarness(success(24), { incompleteStudies: ['STUDY-B'] });

		const result = await runMigration({
			chain: migrationChains.prod,
			chainName: 'prod',
			logger,
			migrateStudy,
			songClient,
		});

		assert.deepEqual(result, { success: true, data: { failedAnalyses: 0, incompleteStudies: ['STUDY-B'] } });
	});

	test('keeps migrating the other studies and counts a study that throws as unfinished', async () => {
		const { errorLogs, logger, songClient } = buildHarness(success(24), {
			studies: success(['STUDY-A', 'STUDY-B', 'STUDY-C']),
		});
		const finished: string[] = [];
		const migrateStudy = async (study: string) => {
			await new Promise((resolve) => setImmediate(resolve));
			if (study === 'STUDY-B') {
				throw new Error('connection reset');
			}
			finished.push(study);
			return buildSummary(study, 1);
		};

		const result = await runMigration({
			chain: migrationChains.prod,
			chainName: 'prod',
			logger,
			migrateStudy,
			songClient,
		});

		assert.deepEqual(result, { success: true, data: { failedAnalyses: 2, incompleteStudies: ['STUDY-B'] } });
		assert.deepEqual(finished, ['STUDY-A', 'STUDY-C']);
		assert.equal(errorLogs.length, 1);
		assert.match(errorLogs[0].map(unknownToString).join(' - '), /STUDY-B.*connection reset/);
	});

	test('reports failure and logs the error when the studies cannot be listed', async () => {
		const { calls, errorLogs, infoLogs, logger, migrateStudy, songClient } = buildHarness(success(24), {
			studies: failure('request to SONG timed out'),
		});

		const result = await runMigration({
			chain: migrationChains.prod,
			chainName: 'prod',
			logger,
			migrateStudy,
			songClient,
		});

		assert.equal(result.success, false);
		assert.deepEqual(calls, ['getLatestSchemaVersion:consensus_sequence', 'listStudies']);
		assert.equal(errorLogs.length, 1);
		assert.match(JSON.stringify(errorLogs[0]), /request to SONG timed out/);
		assert.equal(
			infoLogs.some((messages) => JSON.stringify(messages).includes('completed without error')),
			false,
		);
	});
});

suite('reportRunEnd', () => {
	const buildRecordingLogger = () => {
		const errorLogs: string[] = [];
		const infoLogs: string[] = [];
		const logger: Logger = {
			debug: () => undefined,
			error: (...messages) => {
				errorLogs.push(messages.join(' '));
			},
			info: (...messages) => {
				infoLogs.push(messages.join(' '));
			},
			log: () => undefined,
			warn: () => undefined,
		};
		return { errorLogs, infoLogs, logger };
	};

	test('logs one error giving the number of failed analyses when any failed, and no completion line', () => {
		const { errorLogs, infoLogs, logger } = buildRecordingLogger();

		reportRunEnd(logger, { failedAnalyses: 893, incompleteStudies: [] });

		assert.deepEqual(errorLogs, [
			'Migration pipeline completed with failures. Failed analyses: 893. Unfinished studies: none.',
		]);
		assert.deepEqual(infoLogs, []);
	});

	test('reads a single failed analysis without a plural', () => {
		const { errorLogs, logger } = buildRecordingLogger();

		reportRunEnd(logger, { failedAnalyses: 1, incompleteStudies: [] });

		assert.match(errorLogs[0], /Failed analyses: 1\./);
	});

	test('logs one error naming the unfinished studies even when no analysis failed', () => {
		const { errorLogs, infoLogs, logger } = buildRecordingLogger();

		reportRunEnd(logger, { failedAnalyses: 0, incompleteStudies: ['STUDY-A', 'STUDY-B'] });

		assert.deepEqual(errorLogs, [
			'Migration pipeline completed with failures. Failed analyses: 0. Unfinished studies: STUDY-A, STUDY-B.',
		]);
		assert.deepEqual(infoLogs, []);
	});

	test('logs the completion line and no error when no analysis failed', () => {
		const { errorLogs, infoLogs, logger } = buildRecordingLogger();

		reportRunEnd(logger, { failedAnalyses: 0, incompleteStudies: [] });

		assert.deepEqual(errorLogs, []);
		assert.deepEqual(infoLogs, ['Migration pipeline completed without error.']);
	});
});
