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
import { failure, success } from '../types/result';
import { checkSchemaVersion } from './schemaVersionCheck';

suite('checkSchemaVersion', () => {
	test('passes when SONG newest registered version equals the version the chain ends at', () => {
		const result = checkSchemaVersion({ chainEndVersion: 23, chainName: 'prod', songVersion: success(23) });

		assert.deepEqual(result, { success: true, data: { chainEndVersion: 23, chainName: 'prod', songVersion: 23 } });
	});

	test('passes for the dev chain when SONG is at 6', () => {
		const result = checkSchemaVersion({ chainEndVersion: 6, chainName: 'dev', songVersion: success(6) });

		assert.equal(result.success, true);
	});

	test('stops the run when the chain ends at a version SONG has not registered yet', () => {
		const result = checkSchemaVersion({ chainEndVersion: 23, chainName: 'prod', songVersion: success(22) });

		assert.ok(!result.success);
		assert.match(result.errors.join(' '), /not registered/);
	});

	test('stops the run when SONG is ahead of the version the chain ends at', () => {
		const result = checkSchemaVersion({ chainEndVersion: 6, chainName: 'dev', songVersion: success(23) });

		assert.equal(result.success, false);
	});

	test('stops the run when a dev chain meets prod version numbers', () => {
		const result = checkSchemaVersion({ chainEndVersion: 6, chainName: 'dev', songVersion: success(22) });

		assert.equal(result.success, false);
	});

	test('stops the run when the version lookup fails', () => {
		const result = checkSchemaVersion({
			chainEndVersion: 23,
			chainName: 'prod',
			songVersion: failure('request to SONG timed out'),
		});

		assert.ok(!result.success);
		assert.match(result.errors.join(' '), /request to SONG timed out/);
	});

	[
		{ chainEndVersion: 23, chainName: 'prod', songVersion: success(22), songVersionText: '22' },
		{ chainEndVersion: 6, chainName: 'dev', songVersion: success(23), songVersionText: '23' },
	].forEach(({ chainEndVersion, chainName, songVersion, songVersionText }) => {
		test(`names the ${chainName} chain, its end version ${chainEndVersion} and SONG version ${songVersionText} on a mismatch`, () => {
			const result = checkSchemaVersion({ chainEndVersion, chainName: chainName as 'dev' | 'prod', songVersion });

			assert.ok(!result.success);
			const message = result.errors.join(' ');
			assert.ok(message.includes(chainName));
			assert.ok(message.includes(`${chainEndVersion}`));
			assert.ok(message.includes(songVersionText));
		});
	});

	test('names the chain and its end version when the version lookup fails', () => {
		const result = checkSchemaVersion({ chainEndVersion: 23, chainName: 'prod', songVersion: failure('no response') });

		assert.ok(!result.success);
		const message = result.errors.join(' ');
		assert.ok(message.includes('prod'));
		assert.ok(message.includes('23'));
	});
});
