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

import { Result } from '../types';
import { failure, success } from '../types/result';
import { MigrationChainName } from './transforms/consensus_sequence';

/** What the pre-run check compares: the selected chain and SONG's newest registered schema version. */
export type SchemaVersionCheck = {
	chainEndVersion: number;
	chainName: MigrationChainName;
	/** Outcome of asking SONG for its newest registered version of the schema */
	songVersion: Result<number>;
};

/**
 * Check that the selected chain ends at the newest schema version registered in SONG, so no analysis is
 * migrated to a version SONG does not have, or left behind one it does.
 * @returns the compared versions, or a failure naming the chain, its end version and what SONG reported
 */
export const checkSchemaVersion = ({
	chainEndVersion,
	chainName,
	songVersion,
}: SchemaVersionCheck): Result<{ chainEndVersion: number; chainName: MigrationChainName; songVersion: number }> => {
	if (!songVersion.success) {
		return failure(
			`Could not determine the newest schema version registered in SONG, so the ${chainName} chain, which ends at version ${chainEndVersion}, cannot be checked`,
			...songVersion.errors,
		);
	}
	if (songVersion.data < chainEndVersion) {
		return failure(
			`The ${chainName} chain ends at version ${chainEndVersion}, which is not registered in SONG yet: its newest version is ${songVersion.data}`,
		);
	}
	if (songVersion.data > chainEndVersion) {
		return failure(
			`The ${chainName} chain ends at version ${chainEndVersion}, but SONG's newest version is ${songVersion.data}: check MIGRATION_CHAIN, or add the missing transforms`,
		);
	}
	return success({ chainEndVersion, chainName, songVersion: songVersion.data });
};
