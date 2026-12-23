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

import * as dotenv from 'dotenv';
import { parseMigrationChainName } from './migration/transforms/consensus_sequence';

import Logger from './logger';
const logger = Logger('Config');

dotenv.config();

/* ===== Secret Retrieval and Access */
type Secrets = {
	credentials: {
		id: string;
		secret: string;
	};
};

/** The Ego application credentials, read from the environment. */
export const getSecrets = (): Secrets => ({
	credentials: {
		id: process.env.EGO_CLIENT_ID || '',
		secret: process.env.EGO_CLIENT_SECRET || '',
	},
});

const readMigrationChainName = () => {
	const result = parseMigrationChainName(process.env.MIGRATION_CHAIN);
	if (!result.success) {
		logger.error(...result.errors);
		throw new Error(result.errors.join(' '));
	}
	return result.data;
};

const config = {
	ego: {
		host: process.env.EGO_HOST || '',
	},
	migration: {
		chainName: readMigrationChainName(),
	},
	song: {
		host: process.env.SONG_HOST || '',
		name: process.env.SONG_ENV,
		pageSize: Number(process.env.SONG_PAGE_SIZE) || 100,
		maxConcurrent: Number(process.env.SONG_CONCURRENT_REQUESTS) || 5,
	},
};
export default config;
