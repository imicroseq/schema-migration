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
import transform from './22_to_23_prod';
import {
	buildAnalysis,
	CONSENSUS_SEQUENCE_NAME,
	CORRECTED_GENE_NAME,
	CORRECTED_SAMPLE_COLLECTED_BY,
	withSections,
} from '../../../../testing/fixtures/analysis';

const START_VERSION = 22;
const END_VERSION = 23;

const migrate = (fields: Record<string, unknown>, version: number = START_VERSION) => {
	const result = transform.apply(buildAnalysis(version, fields));
	assert.ok(result.success, result.success ? '' : result.errors.join(' - '));
	return withSections(result.data);
};

suite('consensus_sequence 22 to 23 transform on the prod chain', () => {
	suite('sample_collection.sample_collected_by', () => {
		CORRECTED_SAMPLE_COLLECTED_BY.forEach(([oldValue, newValue]) => {
			test(`maps "${oldValue}" to "${newValue}"`, () => {
				const migrated = migrate({ sample_collection: { sample_collected_by: oldValue } });

				assert.equal(migrated.sample_collection.sample_collected_by, newValue);
			});
		});

		[
			'Nunavut',
			'nunuvut',
			'Nunuvut ',
			'Ontario Institute for Cancer Research (OICR)',
			'Missing',
			'constructor',
		].forEach((value) => {
			test(`leaves "${value}" unchanged`, () => {
				const migrated = migrate({ sample_collection: { sample_collected_by: value } });

				assert.equal(migrated.sample_collection.sample_collected_by, value);
			});
		});

		test('leaves the other sample_collection fields unchanged', () => {
			const sampleCollection = {
				isolate: 'isolate-1',
				sample_collected_by: 'Nunuvut',
				sample_collection_date: '2026-01-01',
			};

			const migrated = migrate({ sample_collection: sampleCollection });

			assert.deepEqual(migrated.sample_collection, { ...sampleCollection, sample_collected_by: 'Nunavut' });
		});

		test('adds no sample_collected_by when the field is absent', () => {
			const migrated = migrate({ sample_collection: { isolate: 'isolate-1' } });

			assert.deepEqual(migrated.sample_collection, { isolate: 'isolate-1' });
		});
	});

	suite('pathogen_diagnostic_testing.gene_name', () => {
		CORRECTED_GENE_NAME.forEach(([oldValue, newValue]) => {
			test(`maps "${oldValue}" to "${newValue}"`, () => {
				const migrated = migrate({ pathogen_diagnostic_testing: { gene_name: oldValue } });

				assert.equal(migrated.pathogen_diagnostic_testing.gene_name, newValue);
			});
		});

		['nsp1', 'nsp10', 'nsp11', 'nsp11 ', 'nsp1  ', ' nsp1', 'E gene (orf4)', 'Missing', 'toString'].forEach((value) => {
			test(`leaves "${value}" unchanged`, () => {
				const migrated = migrate({ pathogen_diagnostic_testing: { gene_name: value } });

				assert.equal(migrated.pathogen_diagnostic_testing.gene_name, value);
			});
		});

		test('leaves the other pathogen_diagnostic_testing fields unchanged', () => {
			const pathogenDiagnosticTesting = { diagnostic_pcr_ct_value: 21.5, gene_name: 'nsp3 ' };

			const migrated = migrate({ pathogen_diagnostic_testing: pathogenDiagnosticTesting });

			assert.deepEqual(migrated.pathogen_diagnostic_testing, { ...pathogenDiagnosticTesting, gene_name: 'nsp3' });
		});

		test('adds no gene_name when the field is absent', () => {
			const migrated = migrate({ pathogen_diagnostic_testing: { diagnostic_pcr_ct_value: 21.5 } });

			assert.deepEqual(migrated.pathogen_diagnostic_testing, { diagnostic_pcr_ct_value: 21.5 });
		});
	});

	suite('a missing or null containing object', () => {
		test('passes when sample_collection and pathogen_diagnostic_testing are both absent', () => {
			const migrated = migrate({ host: { host_age: 45 } });

			assert.equal('sample_collection' in migrated, false);
			assert.equal('pathogen_diagnostic_testing' in migrated, false);
			assert.deepEqual(migrated.host, { host_age: 45 });
		});

		test('passes when sample_collection and pathogen_diagnostic_testing are both null', () => {
			const migrated = migrate({ pathogen_diagnostic_testing: null, sample_collection: null });

			assert.equal(migrated.sample_collection, null);
			assert.equal(migrated.pathogen_diagnostic_testing, null);
		});

		test('still corrects pathogen_diagnostic_testing when sample_collection is null', () => {
			const migrated = migrate({ pathogen_diagnostic_testing: { gene_name: 'nsp2 ' }, sample_collection: null });

			assert.equal(migrated.sample_collection, null);
			assert.equal(migrated.pathogen_diagnostic_testing.gene_name, 'nsp2');
		});

		test('still corrects sample_collection when pathogen_diagnostic_testing is absent', () => {
			const migrated = migrate({ sample_collection: { sample_collected_by: 'Nunuvut' } });

			assert.equal(migrated.sample_collection.sample_collected_by, 'Nunavut');
			assert.equal('pathogen_diagnostic_testing' in migrated, false);
		});
	});

	suite('the rest of the analysis', () => {
		test('moves the version label to the end version', () => {
			const migrated = migrate({});

			assert.deepEqual(migrated.analysisType, { name: CONSENSUS_SEQUENCE_NAME, version: END_VERSION });
		});

		test('leaves every other field of the analysis unchanged', () => {
			const input = buildAnalysis(START_VERSION, {
				host: { host_age: 95, host_age_bin: '90 - 99' },
				sample_collection: { sample_collected_by: 'Nunuvut' },
			});

			const result = transform.apply(input);

			assert.ok(result.success);
			assert.deepEqual(
				{ ...result.data, analysisType: input.analysisType, sample_collection: undefined },
				{ ...input, sample_collection: undefined },
			);
		});

		test('does not modify the analysis it was given', () => {
			const input = buildAnalysis(START_VERSION, {
				pathogen_diagnostic_testing: { gene_name: 'nsp1 ' },
				sample_collection: { sample_collected_by: 'Nunuvut' },
			});
			const snapshot = structuredClone(input);

			transform.apply(input);

			assert.deepEqual(input, snapshot);
		});
	});

	suite('an input at the wrong version', () => {
		[START_VERSION - 1, END_VERSION, END_VERSION + 1].forEach((version) => {
			test(`is refused at version ${version}`, () => {
				const result = transform.apply(
					buildAnalysis(version, { sample_collection: { sample_collected_by: 'Nunuvut' } }),
				);

				assert.equal(result.success, false);
			});
		});

		test('is refused for a different analysis type name', () => {
			const input = { ...buildAnalysis(START_VERSION), analysisType: { name: 'other_type', version: START_VERSION } };

			assert.equal(transform.apply(input).success, false);
		});
	});

	test('starts at the start version and ends at the end version', () => {
		assert.deepEqual(transform.start, { name: CONSENSUS_SEQUENCE_NAME, version: START_VERSION });
		assert.deepEqual(transform.end, { name: CONSENSUS_SEQUENCE_NAME, version: END_VERSION });
	});
});
