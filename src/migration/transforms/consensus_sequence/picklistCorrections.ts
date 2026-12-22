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

import { z as zod } from 'zod';
import { Analysis } from '../../../external/song/types';

/*
 * Picklist values that CIDGOH Pathogen Genomics Package 5.6.5 corrected, mapped to their replacements.
 * - sample_collection.sample_collected_by: "Nunuvut" becomes "Nunavut"
 * - pathogen_diagnostic_testing.gene_name: "nsp1 " through "nsp10 " lose their trailing space
 */

const SAMPLE_COLLECTED_BY_CORRECTIONS: ReadonlyMap<string, string> = new Map([['Nunuvut', 'Nunavut']]);

const GENE_NAME_CORRECTIONS: ReadonlyMap<string, string> = new Map(
	Array.from({ length: 10 }, (_, index): [string, string] => [`nsp${index + 1} `, `nsp${index + 1}`]),
);

/**
 * The parts of an analysis the corrections read: each containing object is an object when present, and
 * may be absent or null.
 */
export const PicklistContainersSchema = zod.object({
	pathogen_diagnostic_testing: zod.record(zod.unknown()).nullish(),
	sample_collection: zod.record(zod.unknown()).nullish(),
});
export type PicklistContainers = zod.infer<typeof PicklistContainersSchema>;

type Container = Record<string, unknown>;

const correctField = (container: Container, fieldName: string, corrections: ReadonlyMap<string, string>): Container => {
	const value = container[fieldName];
	const correction = typeof value === 'string' ? corrections.get(value) : undefined;
	return correction === undefined ? container : { ...container, [fieldName]: correction };
};

/**
 * Replace the picklist values that CIDGOH Pathogen Genomics Package 5.6.5 corrected. An absent or null
 * `sample_collection` or `pathogen_diagnostic_testing`, and any value that is not one of the corrected
 * ones, passes through untouched.
 * @param analysis consensus_sequence analysis to correct, which is not modified
 * @returns a copy of the analysis with the corrected values
 */
export const correctPicklistValues = (analysis: Analysis & PicklistContainers): Analysis => ({
	...analysis,
	...(analysis.pathogen_diagnostic_testing
		? {
				pathogen_diagnostic_testing: correctField(
					analysis.pathogen_diagnostic_testing,
					'gene_name',
					GENE_NAME_CORRECTIONS,
				),
			}
		: {}),
	...(analysis.sample_collection
		? {
				sample_collection: correctField(
					analysis.sample_collection,
					'sample_collected_by',
					SAMPLE_COLLECTED_BY_CORRECTIONS,
				),
			}
		: {}),
});
