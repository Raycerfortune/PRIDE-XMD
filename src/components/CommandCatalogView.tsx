import React, { useMemo, useState } from 'react';
import { Play, Search } from 'lucide-react';
import type { CategorySummary, CommandSummary } from '../types';

interface Props {
  authToken: string;
  categories: CategorySummary[];
  commands: CommandSummary[];
  prefix: string;
  onRunInConsole: (command: string) => void;
  onRefresh: () => Promise<void>;
}

export const CommandCatalogView: React.FC<Props> = ({
  authToken,
  categories,
  commands,
  prefix,
  onRunInConsole,
  onRefresh,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [query, setQuery] = useState('');

  async function handleTogglePlugin(cmd: CommandSummary) {
    await fetch(`/api/commands/${encodeURIComponent(cmd.name)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ enabled: Boolean(cmd.disabled) }),
    });
    await onRefresh();
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return commands.filter((c) => {
      if (selectedCategory !== 'ALL' && c.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        c.aliases.some((a) => a.toLowerCase().includes(q))
      );
    });
  }, [commands, selectedCategory, query]);

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-white/10 bg-[#080B20] p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-display font-semibold text-white">
              BWD-XMD V4 Command Directory ({commands.length} Commands · {categories.length} Categories)
            </h2>
            <p className="text-xs text-[#C0C0C0]/80">
              Browse every registered plugin across all {categories.length} categories, toggle active state, or launch in the Live Console.
            </p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-[#C0C0C0]/60 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter commands or aliases..."
              className="w-full h-10 pl-9 pr-3 rounded-lg bg-[#050510] border border-white/15 text-xs text-white placeholder:text-[#C0C0C0]/45 focus:outline-none focus:border-[#00E5FF]"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedCategory('ALL')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedCategory === 'ALL' ? 'bg-[#00E5FF] text-[#050510]' : 'bg-[#050510] text-[#C0C0C0] hover:text-white'
            }`}
          >
            All ({commands.length})
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedCategory === cat.id
                  ? 'bg-[#00E5FF] text-[#050510]'
                  : 'bg-[#050510] text-[#C0C0C0] hover:text-white'
              }`}
            >
              {cat.id} ({cat.count})
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-white/10 bg-[#080B20] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/10 text-xs text-[#C0C0C0]/75 bg-[#050510]/60">
                <th className="py-3 px-4 font-medium">Command</th>
                <th className="py-3 px-4 font-medium">Category</th>
                <th className="py-3 px-4 font-medium">Emoji</th>
                <th className="py-3 px-4 font-medium">Usage & Permissions</th>
                <th className="py-3 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-sm">
              {filtered.map((cmd) => (
                <tr key={cmd.name} className="hover:bg-white/[0.03] transition-colors">
                  <td className="py-3 px-4 font-mono text-xs text-[#00E5FF] whitespace-nowrap">
                    {prefix}{cmd.name}
                    {cmd.aliases.length > 0 && (
                      <span className="block text-[11px] text-[#C0C0C0]/60">
                        {cmd.aliases.slice(0, 3).map((a) => `${prefix}${a}`).join(' · ')}
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-xs text-[#C0C0C0] whitespace-nowrap">{cmd.category}</td>
                  <td className="py-3 px-4 text-base leading-none">
                    {cmd.shortDescription || '✦'}
                  </td>
                  <td className="py-3 px-4 text-xs font-mono text-[#C0C0C0]/80">
                    <span>{cmd.usage}</span>
                    {(cmd.ownerOnly || cmd.adminOnly || cmd.groupOnly) && (
                      <span className="block text-[11px] text-[#A020F0] mt-0.5">
                        {[cmd.ownerOnly && 'Owner', cmd.adminOnly && 'Admin', cmd.groupOnly && 'Group']
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-2">
                      {!['menu', 'help', 'plugin'].includes(cmd.name) && (
                        <button
                          type="button"
                          onClick={() => handleTogglePlugin(cmd)}
                          className={`px-2 py-1 rounded text-xs cursor-pointer ${
                            cmd.disabled
                              ? 'bg-white/5 text-[#C0C0C0]/60 hover:text-white'
                              : 'bg-[#39FF14]/10 text-[#39FF14] hover:bg-[#39FF14]/20'
                          }`}
                        >
                          {cmd.disabled ? 'Disabled' : 'Enabled'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onRunInConsole(`${prefix}${cmd.name}`)}
                        className="px-2.5 py-1 rounded bg-[#00E5FF]/15 text-[#00E5FF] hover:bg-[#00E5FF]/25 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Play className="w-3 h-3" />
                        <span>Run</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
