/*
 * Copyright (c) 2022 The Ontario Institute for Cancer Research. All rights reserved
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

import config, { getSecrets } from './config';
import createSongClient from './external/song';
import { migrationChains } from './migration/transforms/consensus_sequence';
import Logger from './logger';
import migrateAndUpdateStudy from './tasks/migrateAndUpdateStudy';
import { runMigration } from './tasks/runMigration';
const logger = Logger('Main');

const run = async () => {
	try {
		const secrets = await getSecrets();

		const songClient = createSongClient({
			host: config.song.host,
			name: config.song.name,
			ego: {
				host: config.ego.host,
				appCredentials: secrets.credentials,
			},
		});

		if (!secrets.credentials.id || !secrets.credentials.secret) {
			throw new Error('Cannot run migration script, no Application Credentials are available.');
		}

		logger.info(`Beginning Migration Script`);
		logger.info(`Song`, config.song.host);
		logger.info(`Ego`, config.ego.host);

		const chainName = config.migration.chainName;
		const chain = migrationChains[chainName];
		const outcome = await runMigration({
			chain,
			chainName,
			logger,
			migrateStudy: migrateAndUpdateStudy(songClient, chain),
			songClient,
		});
		if (!outcome.success) {
			// The failure is logged. The job exits 0 so Kubernetes does not respawn the pod.
			return;
		}

		logger.info('Migration pipeline completed without error.');
	} catch (e) {
		logger.error(`Uncaught error during pipeline execution`, e);
		// A non-zero exit status makes the job report as failed
		process.exitCode = 1;
	} finally {
		logger.info('All done! Exiting!');
	}
};

run();
