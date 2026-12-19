import { DEPTH_OPTIONS, TONE_OPTIONS } from '../lib/tones';

interface AboutViewProps {
  onStartWriting: () => void;
}

export function AboutView({ onStartWriting }: AboutViewProps) {
  return (
    <article className="max-w-[740px] mx-auto w-full px-4 sm:px-6 lg:px-8 py-12">
      <h1 className="font-display text-[32px] font-semibold tracking-[-0.02em] text-[#111827] dark:text-[#F3F4F6] text-balance">
        Clear rewriting without clutter or accounts.
      </h1>
      <p className="mt-4 text-[16px] leading-[1.7] text-[#4B5563] dark:text-[#A3AAB8]">
        Plainphrase is built to be the simplest way to reshape a draft into a voice that
        fits your reader. Paste any paragraph, choose a tone, and rewrite in one click. No
        sign-up, no subscription, and no API key required from you.
      </p>

      <div className="mt-10 pt-8 border-t border-[#E2E5E9] dark:border-[#222730]">
        <h2 className="text-lg font-semibold text-[#111827] dark:text-[#F3F4F6]">
          How natural rewriting works
        </h2>
        <p className="mt-3 text-[15px] leading-[1.7] text-[#4B5563] dark:text-[#A3AAB8]">
          Good writing rarely comes from swapping words with a thesaurus. Each rewrite
          preserves your core facts, numbers, and names while varying sentence length,
          breaking up repetitive openings, and cutting overused filler phrases so the
          result reads with genuine human cadence.
        </p>
        <p className="mt-3 text-[15px] leading-[1.7] text-[#4B5563] dark:text-[#A3AAB8]">
          We intentionally avoid claiming guaranteed scores against automated AI
          detectors, since every detector behaves differently. Instead, we focus on what
          actually matters to readers: clarity, natural rhythm, and faithful meaning—plus
          a built-in Compare view so you can inspect every change before using it.
        </p>
      </div>

      <div className="mt-10 pt-8 border-t border-[#E2E5E9] dark:border-[#222730]">
        <h2 className="text-lg font-semibold text-[#111827] dark:text-[#F3F4F6]">
          Available tones
        </h2>
        <dl className="mt-4 divide-y divide-[#E2E5E9] dark:divide-[#222730]">
          {TONE_OPTIONS.map((tone) => (
            <div
              key={tone.id}
              className="py-3 flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-6"
            >
              <dt className="w-32 shrink-0 text-sm font-medium text-[#111827] dark:text-[#E8EAED]">
                {tone.label}
              </dt>
              <dd className="text-sm text-[#5B6472] dark:text-[#949BA8] leading-relaxed">
                {tone.description}
              </dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="mt-10 pt-8 border-t border-[#E2E5E9] dark:border-[#222730]">
        <h2 className="text-lg font-semibold text-[#111827] dark:text-[#F3F4F6]">
          Rewrite depth
        </h2>
        <dl className="mt-4 divide-y divide-[#E2E5E9] dark:divide-[#222730]">
          {DEPTH_OPTIONS.map((depth) => (
            <div
              key={depth.id}
              className="py-3 flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-6"
            >
              <dt className="w-32 shrink-0 text-sm font-medium text-[#111827] dark:text-[#E8EAED]">
                {depth.label}
              </dt>
              <dd className="text-sm text-[#5B6472] dark:text-[#949BA8] leading-relaxed">
                {depth.description}
              </dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="mt-10 pt-8 border-t border-[#E2E5E9] dark:border-[#222730]">
        <h2 className="text-lg font-semibold text-[#111827] dark:text-[#F3F4F6]">
          Privacy
        </h2>
        <p className="mt-3 text-[15px] leading-[1.7] text-[#4B5563] dark:text-[#A3AAB8]">
          Your text is sent directly to the app’s server endpoint strictly to generate the
          rewrite and is not stored server-side. Optional rewrite history is saved solely
          in your own browser’s local storage, and you can turn it off or clear it at any
          time from the History tab.
        </p>
      </div>

      <div className="mt-10">
        <button
          type="button"
          onClick={onStartWriting}
          className="inline-flex items-center px-5 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] rounded-lg transition-colors cursor-pointer"
        >
          Back to editor
        </button>
      </div>
    </article>
  );
}
