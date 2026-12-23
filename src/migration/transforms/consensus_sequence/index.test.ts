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
import { buildAnalysis, CONSENSUS_SEQUENCE_NAME, withSections } from '../../../../testing/fixtures/analysis';
import { migrationChains, parseMigrationChainName } from '.';

const versionOf = (version: number) => ({ name: CONSENSUS_SEQUENCE_NAME, version });

suite('parseMigrationChainName', () => {
	test('selects the dev chain when the variable is unset', () => {
		assert.deepEqual(parseMigrationChainName(undefined), { success: true, data: 'dev' });
	});

	test('selects the dev chain when the variable is empty', () => {
		assert.deepEqual(parseMigrationChainName(''), { success: true, data: 'dev' });
	});

	test('selects the dev chain for "dev"', () => {
		assert.deepEqual(parseMigrationChainName('dev'), { success: true, data: 'dev' });
	});

	test('selects the prod chain for "prod"', () => {
		assert.deepEqual(parseMigrationChainName('prod'), { success: true, data: 'prod' });
	});

	['production', 'PROD', 'Dev', ' prod', 'staging', 'true'].forEach((value) => {
		test(`refuses "${value}" and names MIGRATION_CHAIN and both accepted values`, () => {
			const result = parseMigrationChainName(value);

			assert.ok(!result.success);
			const message = result.errors.join(' ');
			assert.match(message, /MIGRATION_CHAIN/);
			assert.match(message, /dev/);
			assert.match(message, /prod/);
		});
	});
});

suite('migrationChains', () => {
	suite('prod', () => {
		test('starts at version 2 and ends at version 24', () => {
			assert.deepEqual(migrationChains.prod.getStart(), versionOf(2));
			assert.deepEqual(migrationChains.prod.getEnd(), versionOf(24));
		});

		test('migrates an analysis at version 22 to version 24 and corrects the picklist values', () => {
			const input = buildAnalysis(22, {
				pathogen_diagnostic_testing: { gene_name: 'nsp5 ' },
				sample_collection: { sample_collected_by: 'Nunuvut' },
			});

			const sliced = migrationChains.prod.from(versionOf(22));
			assert.ok(sliced.success);
			const result = sliced.data.apply(input);

			assert.ok(result.success);
			assert.deepEqual(result.data.analysisType, versionOf(24));
			assert.equal(withSections(result.data).pathogen_diagnostic_testing.gene_name, 'nsp5');
			assert.equal(withSections(result.data).sample_collection.sample_collected_by, 'Nunavut');
		});

		test('has no step from version 24', () => {
			assert.equal(migrationChains.prod.from(versionOf(24)).success, false);
		});

		test('has no step from version 23, which no analysis holds', () => {
			assert.equal(migrationChains.prod.from(versionOf(23)).success, false);
		});

		test('applies the age bin step to an analysis at version 5', () => {
			const input = buildAnalysis(5, { host: { host_age: 95, host_age_bin: '90 - 99' } });

			const sliced = migrationChains.prod.from(versionOf(5));
			assert.ok(sliced.success);
			const result = sliced.data.to(versionOf(6));
			assert.ok(result.success);
			const migrated = result.data.apply(input);

			assert.ok(migrated.success);
			assert.equal(withSections(migrated.data).host.host_age, null);
			assert.equal(withSections(migrated.data).host.host_age_bin, '90+');
		});
	});

	suite('dev', () => {
		test('starts at version 2 and ends at version 7', () => {
			assert.deepEqual(migrationChains.dev.getStart(), versionOf(2));
			assert.deepEqual(migrationChains.dev.getEnd(), versionOf(7));
		});

		test('keeps host_age and host_age_bin when migrating an analysis at version 5 to version 7', () => {
			const input = buildAnalysis(5, { host: { host_age: 95, host_age_bin: '90 - 99' } });

			const sliced = migrationChains.dev.from(versionOf(5));
			assert.ok(sliced.success);
			const result = sliced.data.apply(input);

			assert.ok(result.success);
			assert.deepEqual(result.data.analysisType, versionOf(7));
			assert.equal(withSections(result.data).host.host_age, 95);
			assert.equal(withSections(result.data).host.host_age_bin, '90 - 99');
		});

		test('corrects the picklist values of an analysis at version 5', () => {
			const input = buildAnalysis(5, {
				pathogen_diagnostic_testing: { gene_name: 'nsp10 ' },
				sample_collection: { sample_collected_by: 'Nunuvut' },
			});

			const sliced = migrationChains.dev.from(versionOf(5));
			assert.ok(sliced.success);
			const result = sliced.data.apply(input);

			assert.ok(result.success);
			assert.equal(withSections(result.data).pathogen_diagnostic_testing.gene_name, 'nsp10');
			assert.equal(withSections(result.data).sample_collection.sample_collected_by, 'Nunavut');
		});

		test('migrates an analysis at version 2 through to version 7', () => {
			const input = buildAnalysis(2, {
				host: { host_age: 95, host_age_bin: '90 - 99' },
				sample_collection: { fasta_header_name: 'hCoV-19/canada/ON-1/2021', sample_collected_by: 'Nunuvut' },
			});

			const result = migrationChains.dev.apply(input);

			assert.ok(result.success);
			assert.deepEqual(result.data.analysisType, versionOf(7));
			assert.equal(withSections(result.data).host.host_age, 95);
			assert.equal(withSections(result.data).sample_collection.sample_collected_by, 'Nunavut');
		});

		test('has no step from version 7', () => {
			assert.equal(migrationChains.dev.from(versionOf(7)).success, false);
		});

		test('has no step from version 6, which no analysis holds', () => {
			assert.equal(migrationChains.dev.from(versionOf(6)).success, false);
		});
	});
});
