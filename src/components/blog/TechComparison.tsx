import React, { useState } from 'react';

interface CompanyExample {
  name: string;
  icon: React.ReactNode;
  use_case: string;
  details: string;
  impact: string;
  stats: string;
}

const companies: CompanyExample[] = [
  {
    name: 'Netflix',
    icon: (
      <>
        <rect x="3" y="3" width="18" height="18" rx="2" />
        <path d="M7 3v18M17 3v18M3 8h4M3 12h4M3 16h4M17 8h4M17 12h4M17 16h4" />
      </>
    ),
    use_case: 'Content Discovery',
    details:
      'Instantly filters out irrelevant movies/shows before expensive database searches. Powers the "Continue Watching" and recommendation systems.',
    impact: 'Sub-second search across 15,000+ titles',
    stats: '99.7% faster content lookup',
  },
  {
    name: 'Google',
    icon: (
      <>
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.5-3.5" />
      </>
    ),
    use_case: 'Web Crawling',
    details:
      'Prevents crawlers from revisiting the same URLs. Bloom filters check if a URL has been crawled before hitting the massive URL database.',
    impact: 'Crawls 50+ billion pages efficiently',
    stats: '90% reduction in duplicate crawls',
  },
  {
    name: 'Instagram',
    icon: (
      <>
        <path d="M4 8h3l2-3h6l2 3h3v11H4V8Z" />
        <circle cx="12" cy="13" r="3.5" />
      </>
    ),
    use_case: 'Username Validation',
    details:
      'Quick check if username "might be taken" before querying user database. Prevents most database hits during username selection.',
    impact: 'Handles 100M+ username checks daily',
    stats: '85% of checks never hit database',
  },
  {
    name: 'Facebook',
    icon: (
      <>
        <circle cx="9" cy="8" r="3.5" />
        <path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.4c2 .8 3.5 2.6 3.5 5.6" />
      </>
    ),
    use_case: 'Spam Detection',
    details:
      'Instantly identifies known spam patterns and malicious content before expensive ML model inference.',
    impact: 'Filters billions of posts in real-time',
    stats: '1000x faster than pure ML approach',
  },
  {
    name: 'Bitcoin',
    icon: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M9.5 7.5h4a2.25 2.25 0 0 1 0 4.5h-4V7.5Zm0 4.5h4.5a2.25 2.25 0 0 1 0 4.5H9.5V12ZM11 6v1.5M13 6v1.5M11 16.5V18M13 16.5V18" />
      </>
    ),
    use_case: 'Transaction Filtering',
    details:
      'Lightweight clients use Bloom filters to identify relevant transactions without downloading entire blockchain.',
    impact: 'Enables mobile Bitcoin wallets',
    stats: '99.9% bandwidth reduction',
  },
  {
    name: 'Chrome',
    icon: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M3 12h18M12 3a14 14 0 0 1 0 18 14 14 0 0 1 0-18Z" />
      </>
    ),
    use_case: 'Safe Browsing',
    details:
      "Local Bloom filter checks URLs against known malicious sites before querying Google's servers.",
    impact: 'Protects 3+ billion users instantly',
    stats: '95% of checks happen offline',
  },
];

const Icon: React.FC<{ className?: string; children: React.ReactNode }> = ({
  className,
  children,
}) => (
  <svg
    aria-hidden="true"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.8}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    {children}
  </svg>
);

export const TechComparison: React.FC = () => {
  const [selectedCompany, setSelectedCompany] = useState<CompanyExample>(companies[0]);

  return (
    <div className="bg-gradient-card border border-card-border p-6 rounded-lg my-8 shadow-card">
      <h3 className="text-xl font-bold mb-6 text-text-primary text-center">
        How Big Tech Uses Bloom Filters
      </h3>

      {/* Company Selector */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2 mb-6">
        {companies.map((company) => {
          const isSelected = selectedCompany.name === company.name;
          return (
            <button
              key={company.name}
              type="button"
              onClick={() => setSelectedCompany(company)}
              aria-pressed={isSelected}
              className={`p-3 rounded-lg text-center border transition-colors ${
                isSelected
                  ? 'bg-accent border-accent text-accent-foreground shadow-lg'
                  : 'bg-surface-2 border-card-border text-text-primary hover:border-accent hover:text-accent'
              }`}
            >
              <Icon className="mx-auto mb-1 h-7 w-7">{company.icon}</Icon>
              <div className="text-xs font-medium">{company.name}</div>
            </button>
          );
        })}
      </div>

      {/* Selected Company Details */}
      <div className="bg-surface-raised rounded-lg p-6 shadow-card border border-card-border">
        <div className="flex items-center mb-4">
          <Icon className="mr-4 h-10 w-10 shrink-0 text-accent">{selectedCompany.icon}</Icon>
          <div>
            <h4 className="text-2xl font-bold text-text-primary">{selectedCompany.name}</h4>
            <p className="text-accent font-semibold">{selectedCompany.use_case}</p>
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          <div>
            <h5 className="font-semibold text-text-primary mb-2">How They Use It:</h5>
            <p className="text-text-secondary leading-relaxed">{selectedCompany.details}</p>
          </div>

          <div className="space-y-4">
            <div className="bg-accent/20 border border-accent/30 p-4 rounded-lg">
              <h5 className="font-semibold text-accent mb-1">Business Impact</h5>
              <p className="text-text-secondary text-sm">{selectedCompany.impact}</p>
            </div>

            <div className="bg-surface-2 border border-card-border p-4 rounded-lg">
              <h5 className="font-semibold text-text-primary mb-1">Performance Stats</h5>
              <p className="text-accent text-sm font-mono">{selectedCompany.stats}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Performance Comparison */}
      <div className="mt-6 bg-surface-raised border border-card-border p-4 rounded-lg">
        <h4 className="font-semibold text-text-primary mb-3 text-center">
          Traditional Database vs Bloom Filter
        </h4>
        <div className="grid md:grid-cols-2 gap-4 text-sm">
          <div className="tech-comparison-danger-surface border p-3 rounded">
            <h5 className="tech-comparison-danger-heading flex items-center gap-2 font-semibold mb-2">
              <Icon className="h-4 w-4 shrink-0">
                <circle cx="12" cy="12" r="9" />
                <path d="m9 9 6 6m0-6-6 6" />
              </Icon>
              Without Bloom Filter
            </h5>
            <ul className="text-text-secondary space-y-1 list-disc pl-5">
              <li>Every check hits database</li>
              <li>O(log n) lookup time</li>
              <li>High server load</li>
              <li>Expensive at scale</li>
            </ul>
          </div>
          <div className="tech-comparison-accent-surface border p-3 rounded">
            <h5 className="flex items-center gap-2 font-semibold text-accent mb-2">
              <Icon className="h-4 w-4 shrink-0">
                <circle cx="12" cy="12" r="9" />
                <path d="m8.5 12.5 2.5 2.5 4.5-5" />
              </Icon>
              With Bloom Filter
            </h5>
            <ul className="text-text-secondary space-y-1 list-disc pl-5">
              <li>Most checks avoid database</li>
              <li>O(1) constant time</li>
              <li>Minimal memory usage</li>
              <li>Scales to billions of items</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};
