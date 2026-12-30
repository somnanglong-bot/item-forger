import { t } from '@/core/i18n';
import { SHAPE_PRESETS } from '@/core/rules/gameRules';

interface MeridianGridProps {
  shape: string[];
  onChange: (nextShape: string[]) => void;
}

const GRID_SIZE = 5;

function shapeToGrid(rows: string[]): boolean[][] {
  const grid = Array.from({ length: GRID_SIZE }, () => new Array(GRID_SIZE).fill(false));
  rows.forEach((row, r) => {
    if (r >= GRID_SIZE) return;
    for (let c = 0; c < Math.min(GRID_SIZE, row.length); c++) {
      grid[r][c] = row[c].toUpperCase() === 'X';
    }
  });
  return grid;
}

function gridToTrimmedShape(grid: boolean[][]): string[] {
  let minR = GRID_SIZE;
  let maxR = -1;
  let minC = GRID_SIZE;
  let maxC = -1;

  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (grid[r][c]) {
        minR = Math.min(minR, r);
        maxR = Math.max(maxR, r);
        minC = Math.min(minC, c);
        maxC = Math.max(maxC, c);
      }
    }
  }

  if (maxR < 0) return ['X'];

  const out: string[] = [];
  for (let r = minR; r <= maxR; r++) {
    let line = '';
    for (let c = minC; c <= maxC; c++) {
      line += grid[r][c] ? 'X' : '.';
    }
    out.push(line);
  }
  return out;
}

export function MeridianGrid({ shape, onChange }: MeridianGridProps) {
  const grid = shapeToGrid(shape);
  const cellCount = grid.flat().filter(Boolean).length;

  const toggleCell = (r: number, c: number) => {
    const next = grid.map((row) => [...row]);
    next[r][c] = !next[r][c];
    onChange(gridToTrimmedShape(next));
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1.5">
        {SHAPE_PRESETS.map((preset) => (
          <button
            key={preset.name}
            type="button"
            onClick={() => onChange(preset.rows)}
            className="rounded border border-border-warm bg-paper px-2 py-0.5 text-[11px] font-medium text-ink-muted hover:border-vermilion hover:text-vermilion"
          >
            {preset.name}
          </button>
        ))}
        <span className="ml-auto font-mono text-[11px] text-ink-muted">{cellCount} {t('ô kinh mạch', 'cells')}</span>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <div
          className="grid w-fit grid-cols-5 gap-1 rounded-lg border border-border-warm bg-paper p-2"
          role="grid"
          aria-label={t('Lưới kinh mạch 5x5', '5x5 meridian grid')}
        >
          {grid.map((row, r) =>
            row.map((active, c) => (
              <button
                key={`${r}-${c}`}
                type="button"
                aria-label={t(`Hàng ${r + 1}, cột ${c + 1}`, `Row ${r + 1}, column ${c + 1}`)}
                aria-pressed={active}
                onClick={() => toggleCell(r, c)}
                className={`h-7 w-7 rounded border font-mono text-xs font-bold transition ${
                  active
                    ? 'border-vermilion bg-vermilion text-paper shadow-xs'
                    : 'border-border-warm bg-white text-ink-muted/40 hover:border-gold'
                }`}
              >
                {active ? 'X' : '·'}
              </button>
            )),
          )}
        </div>

        <div className="flex-1">
          <textarea
            rows={4}
            className="field-input font-mono text-xs tracking-widest"
            aria-label={t('Shape (các hàng X)', 'Shape (X rows)')}
            value={shape.join('\n')}
            onChange={(e) => {
              const lines = e.target.value
                .toUpperCase()
                .split(/\r?\n/)
                .map((l) => l.replace(/[^X.]/g, ''))
                .filter(Boolean);
              onChange(lines.length > 0 ? lines : ['X']);
            }}
            placeholder={'X\nX'}
          />
          <p className="mt-1 text-[11px] text-ink-muted">
            {t(
              'Mỗi X là một ô chiếm trên lưới kinh mạch, dấu . là ô trống. Mỗi dòng là một hàng.',
              'Each X is a cell on the meridian grid, each . is empty. Each line is a row.',
            )}
          </p>
        </div>
      </div>
    </div>
  );
}
