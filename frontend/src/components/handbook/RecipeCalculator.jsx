import { useState } from 'react';
import { calculateRecipe, roundSmart, parseRecipeAmount } from '../../utils/recipeCalculator';
import { recipeCatalog, readRecipePreferences, rememberRecipe } from '../../utils/recipeCatalog';
import { stripVi } from '../../utils/textSearch';
import customExample from '../../data/customRecipeExample.json';
import { renderMarkdown } from '../ui/MarkdownText';
import Button from '../ui/Button';
import RecipeSpecFields from './RecipeSpecFields';

const input = 'mt-1.5 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base font-medium text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all';
const format = value => new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 3 }).format(value);
const QUICK_MULTIPLIERS = [0.5, 1, 1.5, 2, 3, 4];

export default function RecipeCalculator({ entries = [], identity = 'anonymous', loading = false, error = '' }) {
  const [preferences, setPreferences] = useState(() => readRecipePreferences(identity));
  const [choice, setChoice] = useState(preferences.selected);
  const [search, setSearch] = useState('');
  const catalog = recipeCatalog(entries).sort(
    (a, b) => (Number(preferences.counts[b.id]) || 0) - (Number(preferences.counts[a.id]) || 0) || a.name.localeCompare(b.name, 'vi')
  );
  const selected = choice ? catalog.find(r => r.id === choice) : catalog[0];
  const unavailable = choice && choice !== 'custom' && !selected;
  const filtered = catalog.filter(
    r => r.id === selected?.id || stripVi(`${r.name} ${r.baseIngredientName}`).includes(stripVi(search))
  );

  return (
    <section aria-label="Tính nhanh tỷ lệ công thức" data-testid="recipe-calculator" className="space-y-4">
      {loading ? (
        <p role="status" className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600 text-center">
          Đang tải công thức đã duyệt…
        </p>
      ) : error ? (
        <p role="alert" className="rounded-xl bg-rose-50 border border-rose-200 p-4 text-sm text-rose-800">
          Không tải được công thức mẫu. Hãy tải lại Sổ tay; không dùng bản cũ để tính.
        </p>
      ) : (
        <>
          {catalog.length > 5 && (
            <label className="block text-sm font-medium text-slate-700">
              Tìm công thức
              <input
                className={input}
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Tên món hoặc nguyên liệu…"
              />
            </label>
          )}
          <label className="block text-base font-bold text-slate-900">
            <Step n={1} />
            Chọn món cần pha
            <select
              data-testid="recipe-choice"
              className={input}
              value={selected?.id || 'custom'}
              onChange={e => {
                setChoice(e.target.value);
                setPreferences(rememberRecipe(identity, e.target.value, preferences));
              }}
            >
              {filtered.map(r => (
                <option key={r.id} value={r.id}>
                  {r.name}{r.storeId ? ` (cửa hàng ${r.storeId})` : ''}
                </option>
              ))}
              <option value="custom">Tự nhập công thức khác…</option>
            </select>
          </label>
          {!catalog.length && (
            <p className="text-xs sm:text-sm text-slate-600 bg-slate-50 border border-slate-200 rounded-xl p-3">
              Chưa có công thức đã duyệt đủ định lượng để tính. Quản lý có thể bổ sung trong Sổ tay.
            </p>
          )}
          {unavailable && (
            <p role="status" className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3">
              Công thức lần trước không còn khả dụng; hãy chọn lại.
            </p>
          )}
          {!unavailable && (
            <Calculation
              key={`${selected?.id || 'custom'}:${selected?.revision || 0}`}
              original={selected || customExample}
              approved={!!selected}
            />
          )}
        </>
      )}
    </section>
  );
}

const Step = ({ n, tone = 'bg-blue-600' }) => (
  <span aria-hidden="true" className={`mr-1.5 inline-flex h-6 w-6 items-center justify-center rounded-full text-sm text-white ${tone}`}>{n}</span>
);

// Bố cục 3 bước (02/12/2026): chọn món → nhập lượng → kết quả ngay bên dưới.
// Định lượng gốc, chỉnh sửa và tài liệu gốc gom xuống cuối để không chen giữa ô nhập và kết quả.
function Calculation({ original, approved }) {
  const [recipe, setRecipe] = useState(() => structuredClone(original));
  const [target, setTarget] = useState(approved ? String(original.baseAmount) : '80');
  const [editing, setEditing] = useState(!approved);
  const dirty = JSON.stringify(recipe) !== JSON.stringify(original);
  let result, error;
  try {
    result = calculateRecipe(recipe, target);
    if (!result.isValid) error = result.error;
  } catch (e) {
    error = e.message;
  }

  const baseAmt = parseRecipeAmount(recipe.baseAmount);
  const unit = recipe.baseUnit;
  const baseName = recipe.baseIngredientName || 'nguyên liệu';

  return (
    <div className="space-y-4">
      {approved ? (
        <p className="-mt-2 text-xs text-slate-500">
          {original.storeId ? `Cửa hàng ${original.storeId}` : 'Toàn đơn vị'} · Bản {original.revision} · Công bố{' '}
          {new Date(original.publishedAt).toLocaleDateString('vi-VN')}
        </p>
      ) : (
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          Đang tự nhập công thức, chưa phải công thức đã duyệt. Sửa định lượng gốc ở phần cuối.
        </p>
      )}

      <div className="space-y-3 rounded-2xl border border-blue-200 bg-blue-50/50 p-3.5">
        <label className="block text-base font-bold text-slate-900">
          <Step n={2} />
          Lượng {baseName} muốn pha ({unit})
          <span className="relative mt-1.5 block">
            <input
              className="w-full min-w-0 rounded-xl border-2 border-blue-300 bg-white py-3 pl-4 pr-16 text-2xl font-bold tabular-nums text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20"
              data-testid="recipe-target"
              inputMode="decimal"
              value={target}
              onChange={e => setTarget(e.target.value)}
            />
            <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-lg font-semibold text-slate-500">{unit}</span>
          </span>
        </label>

        {Number.isFinite(baseAmt) && baseAmt > 0 && (
          <div>
            <p className="mb-1.5 text-xs font-semibold text-slate-600">Hoặc chạm chọn nhanh:</p>
            <div className="grid grid-cols-3 gap-1.5">
              {QUICK_MULTIPLIERS.map(mult => {
                const quickVal = roundSmart(baseAmt * mult, 2);
                const isSelected = Number(String(target).replace(',', '.')) === quickVal;
                return (
                  <button
                    key={mult}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setTarget(String(quickVal))}
                    className={`min-h-12 rounded-xl border-2 px-1 leading-tight cursor-pointer ${
                      isSelected ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-200 bg-white text-slate-800 hover:border-blue-300'
                    }`}
                  >
                    <span className="block text-sm font-bold tabular-nums">{format(quickVal)} {unit}</span>
                    <span className={`block text-xs ${isSelected ? 'text-blue-100' : 'text-slate-500'}`}>
                      {mult === 1 ? 'như công thức' : `gấp ${format(mult)}`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {error ? (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm font-medium text-rose-800">
          {error}
        </p>
      ) : (
        <div role="status" aria-live="polite" data-testid="recipe-result" className="rounded-2xl border-2 border-emerald-300 bg-emerald-50 p-3.5">
          <p className="text-base font-bold text-emerald-950">
            <Step n={3} tone="bg-emerald-600" />
            Cho thêm vào {format(result.targetAmount)} {unit} {baseName}:
          </p>
          <ul className="mt-2 divide-y divide-emerald-100 rounded-xl border border-emerald-200 bg-white">
            {result.scaledComponents.map((c, i) => (
              <li key={i} className="flex min-h-12 items-center justify-between gap-3 px-3 py-2">
                <span className="min-w-0 break-words text-base text-slate-800">{c.name || `Thành phần ${i + 1}`}</span>
                <strong className="shrink-0 text-xl font-extrabold tabular-nums text-emerald-700">
                  {format(c.scaledAmount)} {c.unit}
                </strong>
              </li>
            ))}
          </ul>
          <p className="mt-2 flex items-center justify-between gap-2 px-1 text-sm text-emerald-900">
            <span>Tổng chất lỏng thêm vào</span>
            <strong className="tabular-nums">{format(result.totalLiquid)} ml</strong>
          </p>
          <p className="mt-1 px-1 text-xs text-emerald-800">
            Gấp {format(result.multiplierExact)} lần công thức gốc ({format(result.baseAmount)} {unit} {baseName}).
          </p>
        </div>
      )}

      {dirty && (
        <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm font-semibold text-amber-800">
          Đã chỉnh so với công thức gốc — chỉ áp dụng lần pha này.
        </p>
      )}

      <details open={editing || undefined} className="rounded-2xl border border-slate-200 bg-white p-3">
        <summary className="flex min-h-10 cursor-pointer items-center text-sm font-semibold text-slate-700">
          {approved ? 'Xem công thức gốc / điều chỉnh' : 'Định lượng gốc (sửa tại đây)'}
        </summary>
        <div className="mt-2 space-y-3">
          {approved && (
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => setEditing(v => !v)}>{editing ? 'Xong, khóa lại' : 'Điều chỉnh cho lần pha này'}</Button>
              {(dirty || editing) && (
                <Button
                  onClick={() => {
                    setRecipe(structuredClone(original));
                    setEditing(false);
                  }}
                >
                  Khôi phục công thức gốc
                </Button>
              )}
            </div>
          )}
          <RecipeSpecFields value={recipe} onChange={setRecipe} disabled={!editing} />
          {approved && (
            <details className="rounded-lg border border-slate-200 p-2.5">
              <summary className="cursor-pointer text-sm font-semibold text-blue-700">Xem tài liệu Sổ tay gốc</summary>
              <div className="mt-2 text-sm text-slate-800">{renderMarkdown(original.source.content)}</div>
            </details>
          )}
          <p className="text-xs leading-relaxed text-slate-500">
            Chỉ nhân định lượng, không đổi thời gian hay nhiệt độ. Lượng gốc và lượng muốn pha dùng cùng đơn vị. Phép tính không sửa công thức đã duyệt.
          </p>
        </div>
      </details>
    </div>
  );
}
