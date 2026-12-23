/*
 * Copyright (c) 2022-2026 The Ontario Institute for Cancer Research. All rights reserved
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

import { Result } from '../../../types';
import { failure, success } from '../../../types/result';
import { createTransformChain, Transform, TransformChain } from '../../transform';
import cs2to3 from './02_to_03';
import cs3to4 from './03_to_04';
import cs4to5 from './04_to_05';
import cs5to6Prod from './05_to_06_prod';
import cs5to7Dev from './05_to_07_dev';
import cs6to7Prod from './06_to_07_prod';
import cs7to8Prod from './07_to_08_prod';
import cs8to9Prod from './08_to_09_prod';
import cs9to10Prod from './09_to_10_prod';
import cs10to11Prod from './10_to_11_prod';
import cs11to12Prod from './11_to_12_prod';
import cs12to13Prod from './12_to_13_prod';
import cs13to14Prod from './13_to_14_prod';
import cs14to15Prod from './14_to_15_prod';
import cs15to16Prod from './15_to_16_prod';
import cs16to17Prod from './16_to_17_prod';
import cs17to18Prod from './17_to_18_prod';
import cs18to19Prod from './18_to_19_prod';
import cs19to20Prod from './19_to_20_prod';
import cs20to21Prod from './20_to_21_prod';
import cs21to22Prod from './21_to_22_prod';
import cs22to24Prod from './22_to_24_prod';

/** Each environment's SONG numbers its consensus_sequence schema versions independently, so each has its own chain. */
export type MigrationChainName = 'dev' | 'prod';

const buildChain = (name: MigrationChainName, ...transforms: Transform[]): TransformChain => {
	const chain = createTransformChain(...transforms);
	if (!chain.success) {
		throw new Error([`Unable to initialize the ${name} migration chain`, ...chain.errors].join(' -- '));
	}
	return chain.data;
};

/** The migration chain for each environment, ending at the version registered in that environment's SONG. */
export const migrationChains: Record<MigrationChainName, TransformChain> = {
	dev: buildChain('dev', cs2to3, cs3to4, cs4to5, cs5to7Dev),
	prod: buildChain(
		'prod',
		cs2to3,
		cs3to4,
		cs4to5,
		cs5to6Prod,
		cs6to7Prod,
		cs7to8Prod,
		cs8to9Prod,
		cs9to10Prod,
		cs10to11Prod,
		cs11to12Prod,
		cs12to13Prod,
		cs13to14Prod,
		cs14to15Prod,
		cs15to16Prod,
		cs16to17Prod,
		cs17to18Prod,
		cs18to19Prod,
		cs19to20Prod,
		cs20to21Prod,
		cs21to22Prod,
		cs22to24Prod,
	),
};

/**
 * Read the value of the MIGRATION_CHAIN setting. An unset or empty setting selects the dev chain.
 * @param value the setting as read from the environment
 * @returns the chain name, or a failure for any value other than `dev` or `prod`
 */
export const parseMigrationChainName = (value: string | undefined): Result<MigrationChainName> => {
	if (value === undefined || value === '' || value === 'dev') {
		return success('dev');
	}
	if (value === 'prod') {
		return success('prod');
	}
	return failure(`MIGRATION_CHAIN must be either 'dev' or 'prod', or unset to use 'dev'. Received '${value}'.`);
};
