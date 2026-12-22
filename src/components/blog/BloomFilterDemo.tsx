import '../../styles/bloom-filter.css';
import React, { useMemo, useState } from 'react';

interface BloomFilterDemoProps {}

interface BloomFilterState {
  bits: boolean[];
  size: number;
  items: string[];
}

type CheckResult = {
  kind: 'absent' | 'present' | 'false-positive';
  item: string;
};

// Status surface per outcome. The sentence is always the primary signal; the colour and icon
// only reinforce it.
const resultStyles: Record<CheckResult['kind'], { box: string; icon: string }> = {
  absent: { box: 'border-info/45 bg-info-tint', icon: 'text-info' },
  present: { box: 'border-success/45 bg-success-tint', icon: 'text-success' },
  'false-positive': { box: 'border-danger/45 bg-danger-tint', icon: 'text-danger' },
};

function resultMessage({ kind, item }: CheckResult): string {
  if (kind === 'absent') return `"${item}" is DEFINITELY NOT in the filter (100% accurate)`;
  if (kind === 'present') return `"${item}" MIGHT be in the filter (and it actually is!)`;
  return `"${item}" MIGHT be in the filter (FALSE POSITIVE - it's not actually there!)`;
}

const ResultIcon: React.FC<{ kind: CheckResult['kind'] }> = ({ kind }) => (
  <svg
    aria-hidden="true"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={`mt-0.5 h-5 w-5 shrink-0 ${resultStyles[kind].icon}`}
  >
    {kind === 'present' && (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="m8.5 12.5 2.5 2.5 4.5-5" />
      </>
    )}
    {kind === 'absent' && (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="m9 9 6 6m0-6-6 6" />
      </>
    )}
    {kind === 'false-positive' && (
      <>
        <path d="M12 4 2.8 20h18.4L12 4Z" />
        <path d="M12 10v4.5M12 17.5v.01" />
      </>
    )}
  </svg>
);

function simpleHash(str: string, seed: number, size: number): number {
  let hash = seed;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) + hash + str.charCodeAt(i)) % size;
  }
  return Math.abs(hash);
}

export const BloomFilterDemo: React.FC<BloomFilterDemoProps> = () => {
  const [filter, setFilter] = useState<BloomFilterState>({
    bits: Array.from({ length: 8 }, () => false),
    size: 8,
    items: [],
  });

  const [inputValue, setInputValue] = useState('');
  const [checkValue, setCheckValue] = useState('');
  const [checkResult, setCheckResult] = useState<CheckResult | null>(null);

  const addItem = (item: string) => {
    if (!item.trim()) return;

    const newBits = [...filter.bits];
    const hash1 = simpleHash(item, 1, filter.size);
    const hash2 = simpleHash(item, 2, filter.size);
    const hash3 = simpleHash(item, 3, filter.size);

    newBits[hash1] = true;
    newBits[hash2] = true;
    newBits[hash3] = true;

    setFilter({
      ...filter,
      bits: newBits,
      items: [...filter.items, item],
    });
    setInputValue('');
  };

  const checkItem = (item: string) => {
    if (!item.trim()) return;

    const hash1 = simpleHash(item, 1, filter.size);
    const hash2 = simpleHash(item, 2, filter.size);
    const hash3 = simpleHash(item, 3, filter.size);

    const exists = filter.bits[hash1] && filter.bits[hash2] && filter.bits[hash3];
    const actuallyExists = filter.items.includes(item);

    if (!exists) {
      setCheckResult({ kind: 'absent', item });
    } else if (actuallyExists) {
      setCheckResult({ kind: 'present', item });
    } else {
      setCheckResult({ kind: 'false-positive', item });
    }
  };

  const reset = () => {
    setFilter({
      bits: Array.from({ length: 8 }, () => false),
      size: 8,
      items: [],
    });
    setCheckResult(null);
    setInputValue('');
    setCheckValue('');
  };

  const presetItems = ['netflix', 'google', 'instagram'];

  // Memoize position labels array to avoid recreation on every render
  const positionLabels = useMemo(
    () => Array.from({ length: filter.size }, (_, i) => i),
    [filter.size],
  );

  return (
    <div className="bg-surface-raised border border-card-border p-6 rounded-lg my-8 max-w-full min-w-0">
      <h3 className="text-xl font-bold mb-4 text-text-primary">Interactive Bloom Filter Demo</h3>

      {/* Bit Array Visualization */}
      <div
        className="mb-6 overflow-x-auto"
        role="region"
        aria-label="Bloom filter bit array"
        tabIndex={0}
      >
        <h4 className="font-semibold mb-2 text-text-primary">Bit Array (8 bits):</h4>
        <div className="flex min-w-0 gap-2 mb-2">
          {[...filter.bits.entries()].map(([pos, bit]) => (
            <div
              key={`bit-${pos}`}
              role="img"
              aria-label={`bit ${pos}: ${bit ? 1 : 0}`}
              className={`bloom-filter-bit w-12 h-12 shrink-0 rounded-full flex items-center justify-center font-bold ${
                bit
                  ? 'bg-accent border border-accent text-accent-foreground'
                  : 'bg-surface-2 border border-input-border text-text-secondary'
              }`}
            >
              {bit ? '1' : '0'}
            </div>
          ))}
        </div>
        <div className="flex gap-2 text-sm text-text-secondary">
          {positionLabels.map((position) => (
            <div key={`position-label-${position}`} className="w-12 shrink-0 text-center">
              {position}
            </div>
          ))}
        </div>
      </div>

      {/* Add Item Section */}
      <div className="mb-6">
        <h4 className="font-semibold mb-2 text-text-primary">Add Item to Filter:</h4>
        <div className="bloom-filter-control-row flex min-w-0 gap-2 mb-2">
          <input
            type="text"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && addItem(inputValue)}
            placeholder="Enter a word (e.g., 'username123')"
            aria-label="Add item to filter"
            className="flex-1 min-w-0 p-2 border border-input-border rounded bg-bg text-text-primary placeholder:text-text-secondary focus:outline-none focus:ring-2 focus:ring-accent focus:border-accent"
          />
          <button type="button" onClick={() => addItem(inputValue)} className="btn-primary">
            Add
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          {presetItems.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => addItem(item)}
              className="btn-secondary text-sm px-3 py-1"
            >
              Add "{item}"
            </button>
          ))}
        </div>
      </div>

      {/* Check Item Section */}
      <div className="mb-6">
        <h4 className="font-semibold mb-2 text-text-primary">Check if Item Exists:</h4>
        <div className="bloom-filter-control-row flex min-w-0 gap-2 mb-2">
          <input
            type="text"
            value={checkValue}
            onChange={(e) => setCheckValue(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && checkItem(checkValue)}
            placeholder="Check if item exists"
            aria-label="Check if item exists in filter"
            className="flex-1 min-w-0 p-2 border border-input-border rounded bg-bg text-text-primary placeholder:text-text-secondary focus:outline-none focus:ring-2 focus:ring-accent focus:border-accent"
          />
          <button type="button" onClick={() => checkItem(checkValue)} className="btn-primary">
            Check
          </button>
        </div>
        <div role="status" aria-live="polite">
          {checkResult && (
            <div
              className={`flex items-start gap-3 rounded border p-3 ${resultStyles[checkResult.kind].box}`}
            >
              <ResultIcon kind={checkResult.kind} />
              <p className="text-text-primary">{resultMessage(checkResult)}</p>
            </div>
          )}
        </div>
      </div>

      {/* Current Items */}
      <div className="mb-6">
        <h4 className="font-semibold mb-2 text-text-primary">
          Items in Filter ({filter.items.length}):
        </h4>
        <div className="flex flex-wrap gap-2">
          {filter.items.map((item) => (
            <span
              key={item}
              className="bg-surface-2 border border-card-border text-text-primary px-2 py-1 rounded text-sm"
            >
              {item}
            </span>
          ))}
          {filter.items.length === 0 && (
            <span className="text-text-secondary italic">No items added yet</span>
          )}
        </div>
      </div>

      {/* Reset Button */}
      <button
        type="button"
        onClick={reset}
        className="min-h-11 rounded border border-danger/45 bg-surface-raised px-4 py-2 font-medium text-danger transition-colors duration-200 hover:border-danger hover:bg-danger-tint"
      >
        Reset Filter
      </button>

      {/* Explanation */}
      <div className="mt-4 p-4 bg-surface-2 border border-card-border rounded">
        <h5 className="font-semibold text-text-primary mb-2">How it works:</h5>
        <ul className="text-sm text-text-secondary space-y-1 list-disc pl-5">
          <li>Each item gets hashed to 3 different positions</li>
          <li>Those positions are set to 1 in the bit array</li>
          <li>To check: if ALL 3 positions are 1, item "might" exist</li>
          <li>If ANY position is 0, item "definitely doesn't" exist</li>
        </ul>
      </div>
    </div>
  );
};
