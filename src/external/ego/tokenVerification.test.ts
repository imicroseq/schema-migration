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
import { generateKeyPairSync } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { suite, test } from 'node:test';
import { verifyClientToken } from './tokenVerification';

const generateKeyPair = () =>
	generateKeyPairSync('rsa', {
		modulusLength: 2048,
		privateKeyEncoding: { format: 'pem', type: 'pkcs8' },
		publicKeyEncoding: { format: 'pem', type: 'spki' },
	});

const egoKeyPair = generateKeyPair();

const signToken = (privateKey: string, expiresInSeconds: number) =>
	jwt.sign({ context: { application: { name: 'schema-migration' } } }, privateKey, {
		algorithm: 'RS256',
		expiresIn: expiresInSeconds,
	});

suite('verifyClientToken', () => {
	test('accepts an unexpired RS256 token signed by the key matching the public key', () => {
		const token = signToken(egoKeyPair.privateKey, 3600);

		const result = verifyClientToken(token, egoKeyPair.publicKey);

		assert.deepEqual(result, { success: true, data: token });
	});

	test('refuses an expired RS256 token', () => {
		const token = signToken(egoKeyPair.privateKey, -60);

		const result = verifyClientToken(token, egoKeyPair.publicKey);

		assert.equal(result.success, false);
	});

	test('refuses a token signed by a different key', () => {
		const otherKeyPair = generateKeyPair();
		const token = signToken(otherKeyPair.privateKey, 3600);

		const result = verifyClientToken(token, egoKeyPair.publicKey);

		assert.equal(result.success, false);
	});

	test('refuses a token that is not a JWT', () => {
		const result = verifyClientToken('not-a-token', egoKeyPair.publicKey);

		assert.equal(result.success, false);
	});

	test('refuses an HS256 token signed with the public key as its secret', () => {
		const token = jwt.sign({}, egoKeyPair.publicKey, { algorithm: 'HS256', expiresIn: 3600 });

		const result = verifyClientToken(token, egoKeyPair.publicKey);

		assert.equal(result.success, false);
	});
});
