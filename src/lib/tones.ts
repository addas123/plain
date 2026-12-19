export type ToneId =
  | 'natural'
  | 'professional'
  | 'casual'
  | 'academic'
  | 'concise'
  | 'fluency'
  | 'creative';

export type DepthId = 'light' | 'balanced' | 'deep';
export type RefinementId = 'none' | 'shorter' | 'simpler' | 'variation';

export interface ToneOption {
  id: ToneId;
  label: string;
  description: string;
}

export interface DepthOption {
  id: DepthId;
  label: string;
  description: string;
}

export const TONE_OPTIONS: ToneOption[] = [
  {
    id: 'natural',
    label: 'Natural',
    description: 'Authentic, everyday human flow with varied sentence rhythm.',
  },
  {
    id: 'professional',
    label: 'Professional',
    description: 'Clear, direct, and composed for emails, briefs, and reports.',
  },
  {
    id: 'casual',
    label: 'Casual',
    description: 'Relaxed and conversational, like talking to a smart friend.',
  },
  {
    id: 'academic',
    label: 'Academic',
    description: 'Measured, precise prose suited for essays and research writing.',
  },
  {
    id: 'concise',
    label: 'Concise',
    description: 'Tight and trimmed with filler cut out and meaning preserved.',
  },
  {
    id: 'fluency',
    label: 'Fluency',
    description: 'Smooths awkward phrasing and grammar while keeping your voice.',
  },
  {
    id: 'creative',
    label: 'Creative',
    description: 'Fresh, vivid phrasing with stronger cadence and texture.',
  },
];

export const DEPTH_OPTIONS: DepthOption[] = [
  {
    id: 'light',
    label: 'Light',
    description: 'Small edits to smooth phrasing and flow.',
  },
  {
    id: 'balanced',
    label: 'Balanced',
    description: 'Noticeably fresher wording and rhythm.',
  },
  {
    id: 'deep',
    label: 'Deep',
    description: 'Re-expressed from scratch with new structure.',
  },
];

export const MAX_INPUT_CHARS = 20000;

export const SAMPLE_PASSAGES: Array<{ label: string; tone: ToneId; text: string }> = [
  {
    label: 'Work email',
    tone: 'professional',
    text: 'I am writing to follow up on our meeting from earlier this week regarding the timeline for the Q3 product rollout. As discussed, we still need final sign-off from the design team before engineering can begin implementing the updated checkout flow. Could you please share an estimate of when those assets might be ready so that we can adjust our sprint schedule accordingly? Thank you for your help with this.',
  },
  {
    label: 'Essay paragraph',
    tone: 'academic',
    text: 'Social media platforms have changed the way people receive news and form opinions about current events. Because algorithms prioritize content that gets the most clicks and comments, users often end up seeing articles that already match their beliefs. Over time, this makes it harder for communities to find common ground or have productive disagreements about important public issues.',
  },
  {
    label: 'Stiff draft',
    tone: 'natural',
    text: 'Furthermore, in today\'s fast-paced digital world, it is important to note that remote work offers a robust set of advantages for modern organizations. Moreover, employees can leverage flexible schedules to foster greater productivity and achieve a seamless balance between their personal and professional lives. In conclusion, companies that embrace this pivotal shift are well-positioned for long-term success.',
  },
];
