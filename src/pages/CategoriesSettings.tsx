import { useState } from 'react';
import BottomSheet from '../components/BottomSheet';
import BudgetBar from '../components/BudgetBar';
import CategoryForm from '../components/CategoryForm';
import PageHeader from '../components/PageHeader';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import { formatCurrency } from '../lib/format';
import { updateCategory } from '../store/appSlice';
import { useAppDispatch, useAppSelector } from '../store/hooks';

export default function CategoriesSettings() {
  const dispatch = useAppDispatch();
  const { categories, settings } = useAppSelector((state) => state.app);
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const editingCategory = categories.find((c) => c.id === editingId);
  const money = (value: number) =>
    formatCurrency(value, settings.currency, { maximumFractionDigits: 0 });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Categories"
        back={{ to: '/settings', label: 'Back to settings' }}
        actions={
          <Button size="sm" onClick={() => setAdding(true)}>
            Add category
          </Button>
        }
      />
      <Card padding="none" className="p-2">
        {categories.length === 0 ? (
          <p className="text-muted text-[15px] p-3">No categories yet.</p>
        ) : null}
        {categories.map((category) => {
          const hasBudget = category.budgetEnabled && category.budget > 0;
          return (
            <button
              key={category.id}
              type="button"
              onClick={() => setEditingId(category.id)}
              className="w-full flex items-center gap-3 rounded-xl px-2 py-3 text-left hover:bg-surface-2"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[22px] text-muted">
                {category.icon}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="text-fg text-[16px] font-medium truncate">{category.name}</span>
                  <span className="shrink-0 text-muted text-[15px] tabular-nums">
                    {hasBudget
                      ? `${money(category.spent)} of ${money(category.budget)}`
                      : `${money(category.spent)} this month`}
                  </span>
                </span>
                {hasBudget ? (
                  <span className="mt-1.5 block">
                    <BudgetBar spent={category.spent} limit={category.budget} />
                  </span>
                ) : null}
              </span>
            </button>
          );
        })}
      </Card>
      <BottomSheet open={adding} title="Add category" onClose={() => setAdding(false)}>
        <CategoryForm onCreated={() => setAdding(false)} onCancel={() => setAdding(false)} />
      </BottomSheet>
      <BottomSheet
        open={editingCategory != null}
        title={editingCategory?.name}
        onClose={() => setEditingId(null)}
      >
        {editingCategory ? (
          <div className="p-4 pt-0 flex flex-col gap-4">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-fg text-[14px] font-medium">Enable budget</span>
              <input
                type="checkbox"
                className="h-5 w-5 accent-brand"
                checked={editingCategory.budgetEnabled}
                onChange={(e) =>
                  void dispatch(
                    updateCategory({
                      ...editingCategory,
                      budgetEnabled: e.target.checked,
                      budget: e.target.checked ? editingCategory.budget || 1 : 0,
                    }),
                  )
                }
              />
            </label>

            {editingCategory.budgetEnabled ? (
              <>
                <label className="flex flex-col gap-2">
                  <span className="text-fg text-[14px] font-medium">Monthly budget</span>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={String(editingCategory.budget || 0)}
                    onChange={(e) => {
                      const next = Number.parseFloat(e.target.value);
                      if (!Number.isFinite(next) || next <= 0) return;
                      void dispatch(updateCategory({ ...editingCategory, budget: next }));
                    }}
                    className="input-field"
                  />
                </label>
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <span className="text-fg text-[14px] font-medium">Rollover unused budget</span>
                  <input
                    type="checkbox"
                    className="h-5 w-5 accent-brand"
                    checked={Boolean(editingCategory.rolloverEnabled)}
                    onChange={(e) =>
                      void dispatch(
                        updateCategory({ ...editingCategory, rolloverEnabled: e.target.checked }),
                      )
                    }
                  />
                </label>
              </>
            ) : null}

            <Button variant="secondary" fullWidth onClick={() => setEditingId(null)}>
              Done
            </Button>
          </div>
        ) : null}
      </BottomSheet>
    </div>
  );
}
