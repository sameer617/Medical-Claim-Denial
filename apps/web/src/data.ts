import type { ActivityItem, DenialCase, EvidenceItem } from './types';

export const denialCases: DenialCase[] = [
  {
    id: 1,
    payer: 'Aetna',
    claimNumber: 'AET-4281-993',
    patientRef: 'PX-1042',
    billedAmount: 1840,
    serviceDate: '2026-06-19',
    cptCodes: ['97110', '97140'],
    status: 'new',
    denialReason: 'Medical necessity not supported by submitted documentation.',
    denialCode: '50',
    appealabilityScore: 82,
    likelihood: 'Strong',
    summary:
      'The letter cites missing rationale, but the chart notes and payer policy both support the requested therapy interval.',
  },
  {
    id: 2,
    payer: 'Cigna',
    claimNumber: 'CIG-7712-004',
    patientRef: 'PX-1088',
    billedAmount: 620,
    serviceDate: '2026-06-08',
    cptCodes: ['99214'],
    status: 'drafted',
    denialReason: 'Procedure considered investigational for the submitted diagnosis.',
    denialCode: '190',
    appealabilityScore: 68,
    likelihood: 'Moderate',
    summary:
      'This one needs tighter evidence mapping, but the policy language leaves room if the chart shows failed conservative treatment.',
  },
  {
    id: 3,
    payer: 'CMS Medicare',
    claimNumber: 'CMS-3301-211',
    patientRef: 'PX-1107',
    billedAmount: 2910,
    serviceDate: '2026-05-27',
    cptCodes: ['80053', '85025', '82306'],
    status: 'filed',
    denialReason: 'Service bundled under a prior authorization exception rule.',
    denialCode: '197',
    appealabilityScore: 54,
    likelihood: 'Borderline',
    summary:
      'A viable appeal exists, but it depends on whether the prior authorization trail can be reconstructed cleanly.',
  },
];

export const evidenceItems: EvidenceItem[] = [
  {
    id: 1,
    title: 'Aetna therapy policy: documented functional improvement',
    source: 'Hydra policy memory',
    snippet:
      'Coverage is supported when notes describe measurable functional gain and a care plan with reassessment intervals.',
    score: 0.94,
    tag: 'Policy',
  },
  {
    id: 2,
    title: 'Recent precedent: overturned after chart-note clarification',
    source: 'Appeal precedent',
    snippet:
      'A similar denial was reversed when the appeal letter tied each treatment date to the documented plan of care.',
    score: 0.88,
    tag: 'Precedent',
  },
  {
    id: 3,
    title: 'Live payer wording: no blanket exclusion found',
    source: 'You.com grounding',
    snippet:
      'The current payer guidance does not state an absolute exclusion for the billed therapy sequence.',
    score: 0.76,
    tag: 'Web',
  },
  {
    id: 4,
    title: 'Claim note: physician attestation attached',
    source: 'Internal intake',
    snippet:
      'The denial packet includes the supervising physician attestation, which strengthens the documentation trail.',
    score: 0.71,
    tag: 'Record',
  },
];

export const activityFeed: ActivityItem[] = [
  {
    label: 'Extracted denial fields',
    detail: 'Claim metadata and denial reason normalized from the incoming letter.',
    tone: 'success',
  },
  {
    label: 'Matched 4 evidence sources',
    detail: 'Policy, precedent, live web grounding, and intake record aligned on the same denial.',
    tone: 'success',
  },
  {
    label: 'Draft pending review',
    detail: 'Appeal language is ready once the final evidence citations are validated.',
    tone: 'warning',
  },
];
