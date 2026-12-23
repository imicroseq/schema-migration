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

import type { SongClient } from '../external/song';
import type { Logger } from '../logger';
import { checkSchemaVersion } from '../migration/schemaVersionCheck';
import type { TransformChain } from '../migration/transform';
import type { MigrationChainName } from '../migration/transforms/consensus_sequence';
import { CS_NAME } from '../migration/transforms/consensus_sequence/constants';
import limitConcurrency from '../structures/limitConcurrency';
import { asyncPipe } from '../structures/pipe';
import type { Result } from '../types';
import { failure, success } from '../types/result';
import { mapAsync } from '../utils/arrayUtils';
import getAvailableStudies from './getAvailableStudies';
import type { MigrationSummary } from './migrateAndUpdateStudy';

/** What a migration run needs: the selected chain, SONG, and the function that migrates one study. */
export type MigrationRun = {
	chain: TransformChain;
	chainName: MigrationChainName;
	logger: Logger;
	migrateStudy: (study: string) => Promise<MigrationSummary>;
	songClient: Pick<SongClient, 'getLatestSchemaVersion' | 'listStudies'>;
};

/** What a finished migration run reports. */
export type MigrationOutcome = {
	/** The analyses whose update failed, summed over every study. */
	failedAnalyses: number;
	/** The studies that did not finish, so the pipeline may need to run again. */
	incompleteStudies: string[];
};

const logAndPass =
	<T>(log: (data: T) => void) =>
	(data: T): Result<T> => {
		log(data);
		return success(data);
	};

/**
 * Check that the chain ends at the schema version registered in SONG, then migrate every study, one at a
 * time. No study is listed and no analysis is read unless the check passes.
 * @returns a failure, after logging it, when the check fails or the pipeline cannot list or migrate the studies; otherwise the failed analyses and unfinished studies
 */
export const runMigration = async ({
	chain,
	chainName,
	logger,
	migrateStudy,
	songClient,
}: MigrationRun): Promise<Result<MigrationOutcome>> => {
	const chainEndVersion = chain.getEnd().version;
	const songVersion = await songClient.getLatestSchemaVersion(CS_NAME);
	const schemaVersionCheck = checkSchemaVersion({ chainEndVersion, chainName, songVersion });
	if (!schemaVersionCheck.success) {
		logger.error('Schema version check failed, no analysis was read', {
			chainEndVersion,
			chainName,
			errors: schemaVersionCheck.errors,
			schema: CS_NAME,
			songVersion: songVersion.success ? songVersion.data : null,
		});
		return failure(...schemaVersionCheck.errors);
	}
	logger.info('Schema version check passed', schemaVersionCheck.data);

	const migrateStudyOrLeaveIncomplete = async (study: string): Promise<MigrationSummary> => {
		try {
			return await migrateStudy(study);
		} catch (error) {
			logger.error(`Migration of study ${study} threw an error`, error);
			return {
				completed: false,
				counts: { error: 0, processed: 0, skipped: 0, successful: 0, total: 0 },
				study,
			};
		}
	};

	/**
	 * 1. Get all studies
	 * 2. Perform migration for all analyses in each study
	 *    - limit this to one study at a time
	 * 3. Log results and check for completion.
	 */
	const summary = await asyncPipe(getAvailableStudies(songClient))
		.into(logAndPass((studies: string[]) => logger.debug('Studies to Migrate', studies)))
		.await(mapAsync(limitConcurrency(1, migrateStudyOrLeaveIncomplete)))
		.into(logAndPass((summaries: MigrationSummary[]) => logger.info('Summary', summaries)))
		.run();

	if (!summary.success) {
		logger.error('Migration pipeline did not finish', summary.errors);
		return failure(...summary.errors);
	}

	return success({
		failedAnalyses: summary.data.reduce((total, study) => total + study.counts.error, 0),
		incompleteStudies: summary.data.filter((study) => !study.completed).map((study) => study.study),
	});
};

/**
 * Log how a run ended: one error line giving the number of failed analyses and naming the unfinished
 * studies when there are any of either, otherwise the completion line. It never changes the exit status, so a CronJob does not respawn the pod.
 */
export const reportRunEnd = (logger: Logger, { failedAnalyses, incompleteStudies }: MigrationOutcome): void => {
	if (failedAnalyses > 0 || incompleteStudies.length > 0) {
		logger.error(
			`Migration pipeline completed with failures. Failed analyses: ${failedAnalyses}. Unfinished studies: ${
				incompleteStudies.length > 0 ? incompleteStudies.join(', ') : 'none'
			}.`,
		);
	} else {
		logger.info('Migration pipeline completed without error.');
	}
};
