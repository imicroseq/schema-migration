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

import { Analysis } from '../../src/external/song/types';

export const CONSENSUS_SEQUENCE_NAME = 'consensus_sequence';

/** An analysis whose metadata sections, such as `host`, a test reads by name. */
export type AnalysisWithSections = Analysis & Record<string, any>;

/** View an analysis through its metadata sections. */
export const withSections = (analysis: Analysis): AnalysisWithSections => analysis;

/**
 * Picklist values CIDGOH Pathogen Genomics Package 5.6.5 corrected, each with the value it replaces.
 * Written out in full, so a test of the mapping does not take its expectation from the code under test.
 */
export const CORRECTED_SAMPLE_COLLECTED_BY: ReadonlyArray<readonly [string, string]> = [['Nunuvut', 'Nunavut']];

export const CORRECTED_GENE_NAME: ReadonlyArray<readonly [string, string]> = [
	['nsp1 ', 'nsp1'],
	['nsp2 ', 'nsp2'],
	['nsp3 ', 'nsp3'],
	['nsp4 ', 'nsp4'],
	['nsp5 ', 'nsp5'],
	['nsp6 ', 'nsp6'],
	['nsp7 ', 'nsp7'],
	['nsp8 ', 'nsp8'],
	['nsp9 ', 'nsp9'],
	['nsp10 ', 'nsp10'],
];

/**
 * Build a published analysis of the given consensus_sequence version. Fields beyond the common ones
 * are supplied by the test, so each test states the part of the metadata it depends on.
 */
export const buildAnalysis = (version: number, fields: Record<string, unknown> = {}): Analysis => ({
	analysisId: 'analysis-1',
	analysisState: 'PUBLISHED',
	analysisStateHistory: [],
	analysisType: { name: CONSENSUS_SEQUENCE_NAME, version },
	createdAt: '2026-01-01T00:00:00.000000',
	files: [],
	firstPublishedAt: null,
	publishedAt: null,
	samples: [],
	studyId: 'STUDY-A',
	updatedAt: '2026-01-01T00:00:00.000000',
	...fields,
});
